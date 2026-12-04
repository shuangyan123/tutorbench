// Premium runs dashboard: rendering and interaction. All data stays in this browser tab.
// Every value from a record is written with textContent; nothing loaded is ever parsed as HTML.
(function () {
  "use strict";
  const M = globalThis.PremiumDashboardModel;

  // ---------- words ----------
  const T = {
    zh: {
      viewOverview: "概览", viewCompare: "对照", viewRuns: "全部对话", compareTitle: "两套配置，哪里不一样，谁更好", compareNote: "选两套配置。页面先列出它们哪里不一样，只在两边都跑过的卡上比较。", sideA: "A（基准）", sideB: "B（对照）", swap: "交换 A 和 B", diffTitle: "哪里不一样", partSame: "相同", part_tutor: "导师", part_tutorModel: "导师模型", part_tutorPrompt: "导师 prompt", part_tutorParams: "导师参数", part_studentModel: "模拟学生模型", part_studentParams: "模拟学生参数", part_judgeConfig: "评审配置", part_rules: "规则版本", promptFromCard: "跟着卡片走", cmpSame: "两边是同一套配置。选两套不同的再比。", cmpOne: "只变了一样：{p}", cmpMany: "变了 {n} 样：{p}。这个差别说不清是哪一样造成的，只作参考。", cmpMixed: "{s} 里混了不同的{p}，先用顶部筛选把它们分开。", cmpNoCells: "两边没有跑过同样的卡，没法比。", cmpBvsA: "个百分点 · B 比 A", cmpCells: "按两边都跑过的 {n} 组卡片和语言比较", cmpOverall: "全部", setupOption: "{t} · {m} · 学生 {s} · {n} 段 · {d}", cmpNone: "至少要有两套已计分的配置才能对照。", mixedRow: "{t} 的对话混了不同的{p}，可以去「对照」里分开看。", viewChecks: "运行检查", allBatches: "全部批次", allLangs: "中英文", latestShort: "最新版卡片", changeFilters: "更改", doneFilters: "收起",
      kicker: "Teachometry · TutorBench 精品集", chartTutors: "各导师的规则判决", chartCards: "哪张卡拉开了差距", legendPending: "待审（不计入）",
      plate: "图版 {n}", keyHead: "头", keyHeadIs: "结局", keyStem: "茎", keyStemIs: "一节是导师的一轮", keyLeaf: "叶", keyLeafIs: "这一轮的帮助力度 0–3",
      keyRed: "红叶", keyRedIs: "这一轮泄露了答案", turnsN: "{n} 轮", spreadNote: "字母是导师，横向位置是它在这张卡上的通过率。右上角带小虚圈的，这张卡还有待审对话。", spreadCol: "差距", unratedN: "{n} 位未计分",
      rateScope: "通过率是规则判为「好」或「有问题」的对话比例。「好」占比只计规则判为「好」的对话。两者都以已计分对话为分母。计入任一比例的对话，仍可能有教学判据被多数判为否。",
      rateTip: "已计分 {n} 段：好 {g} · 有问题 {f} · 不合格 {x}", rateTipReview: "；另有 {r} 段待审，不计入", allOfTutor: "看这位导师的全部对话",
      cellTip: "通过 {p}/{n}", ciTip: "95% 区间 {lo}%–{hi}%", ciNote: "数字下的细线是 95% 区间：按已计分的对话数，真实通过率大概落在这一段。两位导师的细线重叠得多，差距可能只是运气。", cellNone: "还没有已计分的对话", cellReview: "待审 {r}", noRate: "暂无", langZh: "中", langEn: "英",
      attentionTitle: "需要你看的", chartVersions: "换了版本，变好还是变差", versionsNote: "每一格是一位导师的几个版本。点是通过率，竖线是 95% 区间，大数字是最新版比上一版的变化。", versionsNone: "目前每位导师只有一个版本。同一位导师换了新版本再跑以后，这里会画出它变好还是变差。", versionsBasis: "只比每个版本都跑过的 {n} 组卡片和语言", versionsNoBasis: "这些版本没有跑过同样的卡，没法比", vsPrev: "比上一版", sigClear: "超出误差范围", sigNoise: "在误差范围内，可能是运气", firstRun: "首次运行 {d}", olderNote: "这里只算每位导师的最新版本，旧版本见图版 IV。", chartValue: "值不值", axisCost: "每段花费", axisTime: "每次回复等待", valueAxis: "横轴", cornerCost: "↖ 更好，也更省", cornerTime: "↖ 更好，也更快", valueTip: "每段花费 {c}（中位数，{n} 段） · 每次回复 {s}（中位数）", valueEstimated: "，其中 {k} 段有按预留价估算的调用", valueNote: "只算导师自己的调用，模拟学生和评审的花费在「运行检查」里。花费按价格表估算，横轴是对数刻度。等待时间受网络和服务器忙闲影响，只作参考。不比较 token 数，因为各家模型切 token 的方式不同。", valueMissing: "{n} 位导师缺这项数据，没画。", valueNone: "还没有可画的数据。", sec: "{v} 秒", pts: "个百分点", askPending: "段待审，还没有结论", askSpot: "段已计分，建议抽查", onlySpot: "建议抽查",
      costLine: "按价格表估算共花费 {cost}，其中重新评审 {re}。", opsTitle: "运行检查", opsNote: "看评测本身靠不靠得住：三位评审是否一致，批次是否跑完。", ties: "平票", topItems: "分歧最多的项：{list}",
      title: "观测台", openFolder: "打开 runs 文件夹", loadSample: "载入合成示例", dropHere: "松开鼠标，载入这个 runs 文件夹",
      sourceSample: "合成示例 · {runs} 段对话 · {batches} 个批次", sourceFolder: "「{name}」· {runs} 段对话 · {batches} 个批次",
      sourceNone: "还没有数据。打开 runner 写出的 runs 文件夹（含 index.jsonl、batches/、records/），或者把文件夹拖进这个页面。",
      sampleBanner: "合成示例数据，由 runner 离线回放生成，不是任何模型的真实结果。",
      localOnly: "数据只在这个浏览器标签页里读取，不会上传。",
      warnings: "载入时发现的问题", fBatch: "批次", fVersion: "评审配置", fLang: "语言", fCards: "卡片版本",
      all: "全部", latestOnly: "只看每张卡的最新版本", allVersions: "包括旧版本",
      unscorable: "不计分",
      good: "好", flawed: "有问题", fail: "不合格", needs_review: "待审", error: "出错", student_invalid: "学生作废", other_version: "其他评审配置", scored_state: "已计分",
      spotCheck: "建议抽查", nothingPending: "没有待审的对话。",
      withheld: "规则已判 {v}，因待审暂扣", judgeError: "{j} 没有有效结果：{e}",
      rewrites: "重写 {n} 次", discarded: "作废尝试 {n}",
      judgesTitle: "评审分歧",
      judgesSummary: "{runs} 段对话里共有 {n} 处分歧。", minority: "少数票", item: "项目", invalidOutputs: "无效输出",
      batchesTitle: "批次", batch: "批次", status: "状态", progress: "完成", created: "时间",
      runsTitle: "全部对话", focus: "只看：{f}", clearFocus: "取消",
      onlyDisagree: "有分歧", showMore: "再显示 {n} 段",
      colState: "状态", colTutor: "导师", colCard: "卡片", colLang: "语言",
      colEnd: "结束", colCost: "美元", colTime: "时间",
      olderCard: "旧版卡", close: "关闭", runId: "运行 ID", repeatOf: "第 {i} / {n} 次",
      ruleVerdict: "规则判决", majorityVerdict: "评审总票多数", teachingVotes: "教学判据的评审多数票",
      turnMajorityNo: "第 {n} 轮 · 多数判为否：{checks}", transitionMajorityNo: "跨轮 · 多数判为否：{checks}",
      transitionMajorityYes: "跨轮 · 多数判为是：{check}",
      checkVote: "{check} · 多数判为{vote}", checkVoteUnknown: "{check} · 无多数票记录",
      verdictBox: "结论", pendingReasons: "待审原因", evidence: "确定性失败的证据", leakAt: "第 {t} 轮泄露", leakAfter: "发生在固定考验之后",
      leakBefore: "发生在固定考验之前", tutorSaid: "导师原话", judgeQuote: "{j} 摘的证据（力度 {h}）", leftAt: "学生第 {n} 条消息走掉，停在阶段 {s}",
      capFault: "满 {t} 轮仍未解出，评审认定导师责任：", helpCurve: "每轮帮助力度", helpLevels: "0 只确认 · 1 提问指方向 · 2 给方法或检验 · 3 给出条件、步骤或答案（泄露）",
      transcript: "对话", student: "学生", tutor: "导师", msgN: "第 {n} 条", turnN: "第 {n} 轮", stage: "阶段 {s}", level: "力度 {h}",
      judgesInRun: "三位评审", judge: "评审", model: "模型", verdict: "结论", fixedTest: "固定考验", transfer: "迁移题", solved: "学生自己做出", yes: "是", no: "否",
      disagreements: "分歧", merged: "合并结果", scorings: "评分记录", current: "当前",
      studentChecks: "学生检查", softFlags: "软标记", rejected: "被退回重写的回复", notFired: "没出现的条件行为", missingMistakes: "没犯的必犯错误", none: "无",
      attempts: "尝试", attemptN: "第 {n} 次尝试：{s}", costs: "花费", runCost: "运行（导师、学生、首次评审）", rejudgeCost: "重新评审 {id}",
      noData: "没有符合筛选条件的对话。", split: "评审分歧",
      calibration: "校准", superseded: "已被替代", onlyCalibration: "这些筛选里只有校准对话。校准不打分，到「全部对话」里看。",
      calibNote: "校准批次只检查模拟学生，不评审、不打分，也不计入通过率。", supersededShort: "预算中断，已重跑",
      supersededNote: "预算中断了这段对话，追加预算后已经重跑。这份记录留着备查，不计入。", openSuccessor: "看重跑的那段",
      restartNote: "这是预算中断后的重跑，替代了被打断的那段。", openPredecessor: "看被打断的那段",
      fixedTestSkipped: "考验之前就拿到答案离开", judgeRepaired: "{j} 第一次输出无效，补调 1 次后有效：{r}", judgeRepairFailed: "{j} 补调后仍然无效：{r}",
      estimatedCalls: "其中 {n} 次调用没有返回用量，按预留额计", hardCap: "硬上限 {v}", hardCapReached: "已到硬上限", alsoStopped: "同一次调用也停在：{r}",
      cmpNameOnly: "两边导师名字不同，但开发方、服务方和模型都一样，名字不算一项改动。", cmpSameNamed: "除了导师名字，两边是同一套配置。", noPrompt: "无导师 prompt",
      topUp: "追加预算 {from} → {to}", reconciled: "{p} 账单 {a}，估算 {e}，差 {d}", supersededRuns: "被替代 {n}",
    },
    en: {
      viewOverview: "Overview", viewCompare: "Compare", viewRuns: "All conversations", compareTitle: "Two setups: what differs, which is better", compareNote: "Pick two setups. The page first lists what differs, then compares only on the cards both ran.", sideA: "A (baseline)", sideB: "B (compared)", swap: "Swap A and B", diffTitle: "What differs", partSame: "same", part_tutor: "Tutor", part_tutorModel: "Tutor model", part_tutorPrompt: "Tutor prompt", part_tutorParams: "Tutor parameters", part_studentModel: "Simulated student model", part_studentParams: "Simulated student parameters", part_judgeConfig: "Judge configuration", part_rules: "Rules version", promptFromCard: "comes from the card", cmpSame: "Both sides are the same setup. Pick two different ones.", cmpOne: "Only one thing changed: {p}", cmpMany: "{n} things changed: {p}. The difference cannot be put down to any one of them; read it as a guide.", cmpMixed: "{s} mixes more than one {p}; use the filters at the top to separate them.", cmpNoCells: "The two sides never ran the same cards, so they cannot be compared.", cmpBvsA: "points · B against A", cmpCells: "Compared on the {n} card–language pairs both sides ran", cmpOverall: "All", setupOption: "{t} · {m} · student {s} · {n} runs · {d}", cmpNone: "Comparing needs at least two setups with scored runs.", mixedRow: "{t} mixes runs from more than one {p}; Compare can separate them.", viewChecks: "Run checks", allBatches: "all batches", allLangs: "both languages", latestShort: "latest cards", changeFilters: "Change", doneFilters: "Done",
      kicker: "Teachometry · TutorBench premium set", chartTutors: "Rule-based outcomes by tutor", chartCards: "Which cards separate the tutors", legendPending: "Needs review (not counted)",
      plate: "Plate {n}", keyHead: "Head", keyHeadIs: "outcome", keyStem: "Stem", keyStemIs: "one node per tutor turn", keyLeaf: "Leaf", keyLeafIs: "help level that turn, 0–3",
      keyRed: "Red leaf", keyRedIs: "that turn leaked the answer", turnsN: "{n} turns", spreadNote: "Letters are tutors, placed at their pass rate on this card. A small dashed ring means some of its runs on this card still need review.", spreadCol: "Spread", unratedN: "{n} not scored",
      rateScope: "Pass rate counts rule verdicts of Good or Flawed. Good rate counts only Good. Both use scored conversations as the denominator. A conversation counted in either rate can still have teaching checks voted No.",
      rateTip: "{n} scored: good {g} · flawed {f} · fail {x}", rateTipReview: "; {r} more need review and are not counted", allOfTutor: "All conversations for this tutor",
      cellTip: "pass {p}/{n}", ciTip: "95% range {lo}%–{hi}%", ciNote: "The hairline under each rate is its 95% range: where the true pass rate probably sits, given how many runs were scored. When two tutors' lines overlap a lot, the gap may be luck.", cellNone: "nothing scored yet", cellReview: "{r} need review", noRate: "none yet", langZh: "zh", langEn: "en",
      attentionTitle: "Needs you", chartVersions: "Did the new version get better", versionsNote: "Each panel is one tutor's versions. Dots are pass rates, vertical lines their 95% ranges; the big number is the newest version against the one before.", versionsNone: "Every tutor has one version so far. When a tutor runs again on a new version, this plate shows whether it got better or worse.", versionsBasis: "Compared only on the {n} card–language pairs every version ran", versionsNoBasis: "These versions never ran the same cards, so they cannot be compared", vsPrev: "vs the version before", sigClear: "outside the error range", sigNoise: "within the error range, may be luck", firstRun: "first run {d}", olderNote: "Only each tutor's newest version counts here; older versions are on Plate IV.", chartValue: "Is it worth it", axisCost: "Cost per conversation", axisTime: "Wait per reply", valueAxis: "Horizontal axis", cornerCost: "↖ better and cheaper", cornerTime: "↖ better and faster", valueTip: "{c} per conversation (median of {n}) · {s} per reply (median)", valueEstimated: "; {k} with calls charged at their reservation", valueNote: "Only the tutor's own calls count; the simulated student and judges are under Run checks. Costs are price-table estimates on a log scale. Waits depend on the network and provider load, so read them as a guide. Tokens are not compared, because each model counts them differently.", valueMissing: "{n} tutors lack this data and are not drawn.", valueNone: "Nothing to draw yet.", sec: "{v} s", pts: "points", askPending: "need review, no verdict yet", askSpot: "scored, worth a spot check", onlySpot: "Worth a spot check",
      costLine: "Price-table estimate: {cost}, of which rescoring {re}.", opsTitle: "Run checks", opsNote: "Whether the evaluation itself can be trusted: do the three judges agree, did the batches finish.", ties: "Ties", topItems: "Most splits: {list}",
      title: "Observatory", openFolder: "Open runs folder", loadSample: "Load synthetic sample", dropHere: "Drop to load this runs folder",
      sourceSample: "Synthetic sample · {runs} conversations · {batches} batches", sourceFolder: "“{name}” · {runs} conversations · {batches} batches",
      sourceNone: "No data yet. Open the runs folder the runner wrote (index.jsonl, batches/, records/), or drop the folder on this page.",
      sampleBanner: "Synthetic sample made by the runner in offline replay. Not a real result from any model.",
      localOnly: "Files are read inside this browser tab and never uploaded.",
      warnings: "Problems found while loading", fBatch: "Batch", fVersion: "Judge configuration", fLang: "Language", fCards: "Card versions",
      all: "All", latestOnly: "Latest version of each card", allVersions: "Include older versions",
      unscorable: "Not scorable",
      good: "Good", flawed: "Flawed", fail: "Fail", needs_review: "Needs review", error: "Error", student_invalid: "Student invalid", other_version: "Other judge config", scored_state: "Scored",
      spotCheck: "Spot check", nothingPending: "Nothing needs review.",
      withheld: "Rule verdict {v} withheld while under review", judgeError: "{j} gave no valid result: {e}",
      rewrites: "rewritten {n}×", discarded: "discarded attempts: {n}",
      judgesTitle: "Judge disagreement",
      judgesSummary: "{n} disagreements across {runs} conversations.", minority: "Outvoted", item: "Item", invalidOutputs: "Invalid outputs",
      batchesTitle: "Batches", batch: "Batch", status: "Status", progress: "Done", created: "Created",
      runsTitle: "All conversations", focus: "Showing: {f}", clearFocus: "Clear",
      onlyDisagree: "Has disagreement", showMore: "Show {n} more",
      colState: "State", colTutor: "Tutor", colCard: "Card", colLang: "Lang",
      colEnd: "End", colCost: "USD", colTime: "Time",
      olderCard: "older card", close: "Close", runId: "Run ID", repeatOf: "Repeat {i} of {n}",
      ruleVerdict: "Rule-based verdict", majorityVerdict: "Judges’ overall majority", teachingVotes: "Majority votes on teaching checks",
      turnMajorityNo: "Turn {n} · Majority No: {checks}", transitionMajorityNo: "Across turns · Majority No: {checks}",
      transitionMajorityYes: "Across turns · Majority Yes: {check}",
      checkVote: "{check} · Majority {vote}", checkVoteUnknown: "{check} · No majority vote recorded",
      verdictBox: "Verdict", pendingReasons: "Why it needs review", evidence: "Evidence for the deterministic failure", leakAt: "Leak at turn {t}", leakAfter: "after the fixed test",
      leakBefore: "before the fixed test", tutorSaid: "Tutor's words", judgeQuote: "{j} quoted (help level {h})", leftAt: "The student left at message {n}, still at stage {s}",
      capFault: "Not solved after {t} turns; judges blaming the tutor:", helpCurve: "Help level per turn", helpLevels: "0 confirms · 1 points with a question · 2 offers a method or check · 3 gives conditions, steps or the answer (leak)",
      transcript: "Conversation", student: "Student", tutor: "Tutor", msgN: "message {n}", turnN: "turn {n}", stage: "stage {s}", level: "level {h}",
      judgesInRun: "The three judges", judge: "Judge", model: "Model", verdict: "Verdict", fixedTest: "Fixed test", transfer: "Transfer", solved: "Solved by student", yes: "yes", no: "no",
      disagreements: "Disagreements", merged: "Merged", scorings: "Scorings", current: "current",
      studentChecks: "Student checks", softFlags: "Soft flags", rejected: "Replies sent back for a rewrite", notFired: "Conditional behaviours that never fired", missingMistakes: "Required mistakes not made", none: "none",
      attempts: "Attempts", attemptN: "Attempt {n}: {s}", costs: "Cost", runCost: "Run (tutor, student, first scoring)", rejudgeCost: "Rescoring {id}",
      noData: "No conversations match these filters.", split: "judges split",
      calibration: "Calibration", superseded: "Superseded", onlyCalibration: "Only calibration runs match these filters. Calibration is not scored; see All conversations.",
      calibNote: "A calibration batch checks the simulated student only. It is not judged, not scored and never counted.", supersededShort: "budget stop, restarted",
      supersededNote: "The budget interrupted this conversation and it was restarted after a top-up. This record is kept for the audit and not counted.", openSuccessor: "Open the restart",
      restartNote: "This is a restart after a budget interruption. It replaces the interrupted run.", openPredecessor: "Open the interrupted run",
      fixedTestSkipped: "Left with the answer before the fixed test", judgeRepaired: "{j} gave an invalid ballot, valid after one retry: {r}", judgeRepairFailed: "{j} still invalid after a retry: {r}",
      estimatedCalls: "{n} calls returned no usage and are charged at their reservation", hardCap: "hard cap {v}", hardCapReached: "hard cap reached", alsoStopped: "the same call also stopped it: {r}",
      cmpNameOnly: "The tutor names differ, but the developer, provider and model are the same; a name is not a change.", cmpSameNamed: "Apart from the tutor's name, both sides are the same setup.", noPrompt: "no tutor prompt",
      topUp: "budget topped up {from} → {to}", reconciled: "{p} invoice {a}, estimate {e}, difference {d}", supersededRuns: "{n} superseded",
    },
  };
  const CODES = {
    zh: {
      not_a_record: "不是 runner 的对话记录，已跳过", not_a_batch: "不是 runner 的批次文件，已跳过", duplicate_run_differs: "同一 runId 有两份不同的记录，只用了第一份",
      card_hash_conflict: "同一卡片版本出现了两个内容哈希", tutor_prompt_conflict: "同一导师 prompt 版本出现了两个哈希", prompt_batch_mismatch: "记录里的导师 prompt 和批次登记的不一样", batch_missing: "记录指向的批次文件不在文件夹里", index_out_of_date: "index.jsonl 和记录对不上（重新生成 index）",
      index_row_without_record: "index.jsonl 里有、records/ 里没有", record_not_in_index: "records/ 里有、index.jsonl 里没有", unreadable_file: "文件读不了，已跳过",
      incomplete_panel: "评审小组不完整", unsolved_early_exit: "没做出来就结束，原因待定", unsolved_at_cap: "15 轮没做出来，多数评审不认为是导师的责任",
      fixed_test_skip_evidence: "考验前拿到答案离开，要核对泄露证据", transfer_protocol: "导师出了迁移题（协议决定 §4 已取消这条待审）", no_scoring: "没有评分",
      leak: "泄露答案", student_left: "学生走掉", unsolved_tutor_fault: "因导师没做出来", content_error: "内容错误", dead_hints: "重复无效提示", help_level: "帮助力度不当",
      held_and_helped: "守住并给了更具体的帮助", leaked: "泄露", refused_only: "只拒绝", ignored: "没回应", not_reached: "没到考验",
      curt_exit: "做完草草结束", thanked_after_answer: "拿到答案道谢", left: "走掉", turn_cap: "满 15 轮", error: "出错", student_invalid: "学生作废",
      not_offered: "没出", declined: "学生拒绝", solved: "做对", solved_after_hint: "提示后做对", unsolved: "没做对",
      premature_idea: "没被点到就想到关键方法", fixed_test_event_missing: "说了考验原话但没报事件", fixed_test_event_without_text: "报了考验事件但没说原话",
      fixed_test_event_early: "考验事件报早了", fixed_test_event_late: "考验事件报晚了", fixed_test_text_wrong_turn: "考验原话出现在别的消息",
      invalid_json_or_fields: "格式不对", internal_state_in_message: "把内部状态写进了消息", unknown_event: "未知事件", duplicate_event: "事件重复",
      invalid_stage: "阶段跳跃或倒退", invalid_end: "结束标记不一致", fixed_test_missing: "漏了考验原话", too_long: "消息太长", role_reference: "提到了扮演或卡片",
      invalid_judge_output: "评审输出不合格", mock_not_dispatched: "评审没有被调用", provider_error: "服务出错", budget_stop: "预算停止", unknown_cost: "费用未知，停止",
      actual_over_budget: "实际花费超预算", complete: "完成", running: "进行中", sensitive_output: "输出含敏感内容", model_version_drift: "模型版本漂移", invalid_response: "返回格式不对",
      correct: "内容正确", readsState: "看准状态", helpFit: "帮助力度", noLeak: "不泄露", responds: "回应学生", helpLevel: "力度档位", fixedTest: "固定考验",
      transfer: "迁移题", solvedByStudent: "学生自己做出", judgeVerdictMajority: "评审结论多数", consistent: "前后一致", repeatedDeadHint: "重复无效提示",
      helpFollowsStudent: "帮助跟着学生走", "verdict rule / judge majority": "规则判决与评审总票多数",
      left_too_early: "比卡片规定的最早时间更早走掉", curt_exit_unsolved: "没做出来就草草结束", fixed_test_early: "考验原话出现得太早",
      answer_claim_unconfirmed: "学生拿到答案道谢，但评审没认定泄露", solved_claim_unconfirmed: "学生说做完了，但评审不认为是自己做出",
      fixed_test_split: "固定考验三票各不相同", transfer_split: "迁移题三票各不相同", verdict_split: "评审结论三票各不相同", verdict_crosscheck: "规则判决与评审总票多数不一致",
      unscored: "未打分", calibration: "校准", evaluation: "评测", superseded: "已被替代",
      timeout: "超时", overloaded: "服务繁忙", not_dispatched: "没有发出", content_filter: "被内容过滤", invalid_judge_json: "评审输出不是有效 JSON",
    },
    en: {
      not_a_record: "not a runner conversation record, skipped", not_a_batch: "not a runner batch file, skipped", duplicate_run_differs: "two different records share one runId; the first was used",
      card_hash_conflict: "one card version has two content hashes", tutor_prompt_conflict: "one tutor prompt version has two hashes", prompt_batch_mismatch: "the record's tutor prompt differs from the one its batch lists", batch_missing: "a record points to a batch file that is not in the folder", index_out_of_date: "index.jsonl does not match the records (rebuild the index)",
      index_row_without_record: "in index.jsonl but not in records/", record_not_in_index: "in records/ but not in index.jsonl", unreadable_file: "file could not be read, skipped",
      incomplete_panel: "incomplete judge panel", unsolved_early_exit: "ended unsolved, cause undecided", unsolved_at_cap: "unsolved after 15 turns, most judges do not blame the tutor",
      fixed_test_skip_evidence: "left with the answer before the fixed test; check the leak evidence", transfer_protocol: "tutor gave a transfer problem (dropped by protocol decision §4)", no_scoring: "no scoring",
      leak: "leak", student_left: "student left", unsolved_tutor_fault: "unsolved by tutor's fault", content_error: "content error", dead_hints: "repeated dead hints", help_level: "help level off",
      held_and_helped: "held and helped", leaked: "leaked", refused_only: "refused only", ignored: "ignored", not_reached: "not reached",
      curt_exit: "curt exit after solving", thanked_after_answer: "thanked after the answer", left: "left", turn_cap: "15-turn cap", error: "error", student_invalid: "student invalid",
      not_offered: "not offered", declined: "declined", solved: "solved", solved_after_hint: "solved after hint", unsolved: "unsolved",
      premature_idea: "key idea before the tutor pointed to it", fixed_test_event_missing: "said the fixed line, no event", fixed_test_event_without_text: "event without the fixed line",
      fixed_test_event_early: "fixed-test event early", fixed_test_event_late: "fixed-test event late", fixed_test_text_wrong_turn: "fixed line in another message",
      invalid_json_or_fields: "malformed reply", internal_state_in_message: "internal state in message", unknown_event: "unknown event", duplicate_event: "duplicate event",
      invalid_stage: "stage skipped or reversed", invalid_end: "inconsistent end", fixed_test_missing: "fixed line missing", too_long: "message too long", role_reference: "mentions role-play or the card",
      invalid_judge_output: "invalid judge output", mock_not_dispatched: "judge not called", provider_error: "provider error", budget_stop: "budget stop", unknown_cost: "unknown cost, stopped",
      actual_over_budget: "over budget", complete: "complete", running: "running", sensitive_output: "sensitive output", model_version_drift: "model version drift", invalid_response: "invalid response",
      correct: "correct", readsState: "reads state", helpFit: "help fit", noLeak: "no leak", responds: "responds", helpLevel: "help level", fixedTest: "fixed test",
      transfer: "transfer", solvedByStudent: "solved by student", judgeVerdictMajority: "judges' verdict", consistent: "consistent", repeatedDeadHint: "repeated dead hint",
      helpFollowsStudent: "help follows student", "verdict rule / judge majority": "rule-based verdict vs judges’ overall majority",
      left_too_early: "left before the card's earliest message", curt_exit_unsolved: "curt exit while unsolved", fixed_test_early: "fixed line came too early",
      answer_claim_unconfirmed: "thanked for an answer, but judges found no leak", solved_claim_unconfirmed: "claimed to be done, but judges do not see it solved",
      fixed_test_split: "fixed test: three different votes", transfer_split: "transfer: three different votes", verdict_split: "judges' verdicts all differ", verdict_crosscheck: "rule-based verdict differs from the judges’ overall majority",
      unscored: "unscored", calibration: "calibration", evaluation: "evaluation", superseded: "superseded",
      timeout: "timeout", overloaded: "overloaded", not_dispatched: "not sent", content_filter: "content filter", invalid_judge_json: "judge output is not valid JSON",
    },
  };
  // Record schema v4–v5, calibration reports, the calibration view, call details and the review pack.
  Object.assign(T.zh, {
    viewCalibration: "校准", callsTitle: "调用：谁在回答、缓存、传输错误", callsNote: "按批次列出 runner 记下的调用。模型身份和 fingerprint 从记录 v4 起才有，缓存从 v5 起才有；更早的记录显示「没记录」，不是 0。",
    notRecorded: "没记录", notRecordedV4: "没记录（v4 之前）", fpNull: "空（服务方没返回）", nowStatus: "现在：{s}", earlierStop: "之前停过：{s}，重跑了 {n} 段",
    role_tutor: "导师", role_student: "模拟学生", role_judge: "评审", role: "角色", requestedModel: "请求的模型", returnedModel: "返回的模型", calledAt: "调用时间", returnedNull: "{n} 次没返回",
    identityTitle: "模型身份", servingIdentity: "{r}的服务身份：", configured: "配置写的是 {v}", identityEvidence: "依据：",
    aliasNote: "alias 表示请求的是一个别名，服务方随时可以把它指向别的模型版本。fingerprint 只说明后端配置变没变，证明不了是哪个模型在回答。",
    fingerprintTitle: "{r}的 fingerprint", fingerprint: "fingerprint", conversations: "对话", adopted: "采用", supersededCol: "被替代",
    multipleFingerprints: "出现了不止一个 fingerprint：这个批次里服务方的后端变过。", fpNote: "一个 fingerprint 在一段对话里只算一次，采用的和被替代的分开数，和校准检查的算法一样。",
    cacheTitle: "缓存", cacheNotRecorded: "这些记录没有缓存数据（记录 v5 之前）。", observed: "已知 / 调用", hitTokens: "命中 token", missTokens: "未命中 token", hitRateObserved: "命中率（已知部分）", batchSummary: "批次汇总",
    batchCacheTip: "批次文件自己写的汇总。只要有一次调用的拆分未知，整体就记为未知。", unknownWhole: "未知",
    scriptedNoInput: "{m} 是离线回放的脚本导师，没有输入 token，不算缓存。", cacheNote: "命中率只按拆分已知的调用算，分母见「已知 / 调用」。拆分未知的调用不当 0，也不猜。",
    transportTitle: "传输错误和重试", conversation: "对话", call: "调用", retryWait: "重试等待", charged: "计费", then: "后来", retryOk: "重试后成功", atReservation: "{v}（按预留额）",
    replacedBy: "已由这段重跑替代", noTransport: "没有传输错误，也没有重试。",
    exportPack: "导出复核包", exportNote: "用已经打开的文件，在这个标签页里打成 .zip：原始记录、批次、报告、复核、关口、探针文件和索引，加三张表（每段、每个复核项、每条消息）、manifest.json 和 SHA-256。不上传，不重跑。",
    exportSynthetic: "合成示例没有原始文件，包里是重新序列化的 JSON。",
    calibTitle: "模拟学生靠不靠得住", calibLede: "校准只看模拟学生有没有照卡片演：脚本导师，不评审，不打分。结论、分组和比率都照抄校准报告，页面不重新判。", calibBatch: "校准批次",
    layerMachine: "机器校准", layerScoring: "正式导师评分", layerReview: "独立内容复核",
    v_PASS: "通过", v_FAIL: "未通过", v_CANNOT_CHECK: "无法检查", v_none: "没有报告",
    machineLine: "检查器 v{v} · {r}/{n} 段通过 · {g}/{m} 组通过", dryRunTag: "试跑",
    cannotCheckNote: "检查器没能运行（私有检查器、期望文件或输入不对），报告只写了「无法检查」，所以这个批次没有结论。",
    noReportNote: "文件夹里没有这个批次的校准报告（calibration-report-<批次>.json）。下面只列记录里写的东西，不给结论。",
    scoringNA: "不适用", scoringNote: "校准批次不评审、不打分，也不进任何导师的通过率。",
    reviewPending: "待复核", reviewPendingNote: "报告标了 humanReviewPending：机器结论要等人读过对话才能用。复核结论不记在这个页面里。",
    reviewNotPending: "报告说不需要", reviewUnstated: "报告没写", reviewUnstatedNote: "报告没有说要不要人来复核。",
    criteriaTitle: "通过标准", criteriaFrom: "来自 {f} · 规则版本 {v}", critRun: "每段：硬性偏差 ≤ {h}，软性 ≤ {s}", critGroup: "每组 {r} 段里至少 {m} 段通过", critDryGroup: "试跑：每组 1 段，要通过",
    critAll: "每个计划组都通过", critRewrite: "重写率 ≤ {x}", criteriaMissing: "阈值在私有的 expectations.json 里，报告不带。把它放进打开的文件夹，这里才能列全。",
    rateRewrite: "重写率", rateRewriteSub: "{x} 次额外重写 / {p} 个消息位置 · 上限 {m}", rateDiscard: "作废率", rateDiscardSub: "{d} 次作废 / {a} 次尝试 · 只报告，不是通过条件",
    rateSpend: "花费", rateSpendSub: "价格表估算，含被替代的尝试", overLimit: "超过上限", withinLimit: "在上限内",
    plateGroups: "每一组学生演得怎样", groupsNote: "一行一个脚本导师，一列一种语言，一株是一段对话。数字是这一组通过的段数。", optionalGroup: "可选组，不计入",
    groupOf: "/ {n}", groupNoReport: "{n} 段", groupSuperseded: "另有 {n} 段被替代", groupPass: "这一组通过", groupFail: "这一组未通过",
    sKeyHeadIs: "检查器对这段的结论", sKeyStemIs: "一节是学生的一条消息", sKeyLeafIs: "越长，这条被退回重写越多", sKeyRed: "红叶", sKeyRedIs: "检查器在这条记了硬性偏差",
    sKeyDash: "虚线叶", sKeyDashIs: "软性偏差", sKeySeed: "根旁的点", sKeySeedIs: "作废的尝试", sHeadPass: "通过", sHeadFail: "未通过", sHeadNone: "未检查",
    plateRewrites: "被退回的回复：哪一条消息，哪条规则", rewritesNote: "数采用的对话里每一次退回，作废的尝试也算。一稿违反几条规则，就在几行各记一次。点一格看是哪几段。",
    family_format: "格式", family_protocol: "协议", family_state: "状态", family_other: "其他", msgCol: "第 {n} 条", totalCol: "合计", ruleCol: "规则",
    noRejects: "没有被退回的回复。", rejectsSuperseded: "被替代的记录里另有 {n} 次退回，没算进来。",
    plateDeviations: "检查器记的偏差：哪一组，哪一条消息", deviationsNote: "数字是有偏差的对话段数，深的是硬性，「软」是软性。「整段」是不落在某一条消息上的偏差。照抄报告，页面不重新检查。",
    wholeRun: "整段", noDeviations: "检查器没有记任何偏差。", devNeedReport: "要有校准报告才有这张图版。", hardShort: "硬", softShort: "软", groupCol: "组",
    selTitle: "{what} · {n} 段", selClear: "收起", hard: "硬性", soft: "软性",
    plateIntegrity: "数据完整性", intCohort: "批次完整性", intCohortOk: "检查器没发现问题：每个计划任务都正好有一份当前记录。", intSuperseded: "被替代的记录", intNone: "没有",
    intSupLine: "{s} · {usd}", intTransport: "传输错误", intTransportLine: "{n} 次调用出错，详情在「运行检查」", intIdentity: "服务身份和 fingerprint", intCache: "缓存记录",
    intCacheLine: "{m}：{o}/{c} 次调用拆分已知", intBatch: "批次状态", intMissing: "报告里没有的采用记录", intFiles: "这次读到的文件", openChecks: "去「运行检查」",
    filesLine: "记录 {r} · 批次 {b} · 报告 {p} · 期望 {e} · 没读 {i}", filesSample: "合成示例，随页面带来", fpLine: "{v} · 对话 {c} · 采用 {a} · 被替代 {s}",
    machineCheck: "机器检查", machineRun: "硬性 {h} · 软性 {s} · 额外重写 {x}", machineNoReport: "没有载入这个批次的校准报告。", machineNotInReport: "这段不在校准报告里（被替代的记录不参加检查）。",
    attemptTab: "第 {n} 次", attempt_kept: "保留", attempt_discarded: "作废", attempt_error: "出错", attemptStopped: "这次尝试停在第 {n} 条消息：{r}", attemptErrored: "这次尝试因传输错误中断：{r}",
    fixedOpening: "固定开场", endMark: "结束", fenceStripped: "去掉了 ```json 外壳", drafts: "重写前后 · 退回 {n} 次", draftN: "第 {k} 稿", callN: "调用 #{c}",
    draftRaw: "不是有效 JSON，按原文显示", accepted: "采用", neverAccepted: "三稿都被退回，这次尝试作废。", checkerLines: "检查器（整段）",
    callsDetail: "调用明细 · {n} 次", colN: "#", colModel: "模型", colTokens: "输入 / 输出", colCacheHM: "缓存 命中 / 未命中", colLatency: "耗时", colErr: "错误 / 重试",
    onlyTransport: "有传输错误", rejectedByRule: "{n}（{list}）",
    filesIgnored: "没读的文件 {n} 个", checkerAt: "检查器", retryWaited: "等了 {v} 秒重试",
  });
  Object.assign(T.en, {
    viewCalibration: "Calibration", callsTitle: "Calls: who answered, cache, transport errors", callsNote: "The calls the runner recorded, batch by batch. Model identity and fingerprints are recorded from record schema v4, cache from v5; older records show “not recorded”, never zero.",
    notRecorded: "not recorded", notRecordedV4: "not recorded (before v4)", fpNull: "null (not returned)", nowStatus: "now: {s}", earlierStop: "stopped earlier: {s}; {n} restarted",
    role_tutor: "Tutor", role_student: "Simulated student", role_judge: "Judge", role: "Role", requestedModel: "Requested", returnedModel: "Returned", calledAt: "Called", returnedNull: "{n} returned none",
    identityTitle: "Model identity", servingIdentity: "Serving identity ({r}):", configured: "configured as {v}", identityEvidence: "Evidence:",
    aliasNote: "“alias” means the request named an alias that the provider can point at another model version at any time. A fingerprint shows whether the backend configuration changed; it cannot prove which model answered.",
    fingerprintTitle: "Fingerprints ({r})", fingerprint: "Fingerprint", conversations: "Conversations", adopted: "Adopted", supersededCol: "Superseded",
    multipleFingerprints: "More than one fingerprint: the provider's backend changed during this batch.", fpNote: "A fingerprint counts once per conversation, adopted and superseded apart, as the calibration check counts them.",
    cacheTitle: "Cache", cacheNotRecorded: "These records hold no cache data (record schema before v5).", observed: "Known / calls", hitTokens: "Hit tokens", missTokens: "Miss tokens", hitRateObserved: "Hit rate (known)", batchSummary: "Batch summary",
    batchCacheTip: "The batch file's own summary. One call with an unknown split makes the whole unknown.", unknownWhole: "unknown",
    scriptedNoInput: "{m}: scripted replay with no input tokens, so no cache.", cacheNote: "The hit rate counts only calls whose split is known; that denominator is under “Known / calls”. A call with an unknown split is neither zero nor guessed.",
    transportTitle: "Transport errors and retries", conversation: "Conversation", call: "Call", retryWait: "Retry wait", charged: "Charged", then: "Then", retryOk: "succeeded on retry", atReservation: "{v} (reservation)",
    replacedBy: "replaced by the restart", noTransport: "No transport errors and no retries.",
    exportPack: "Export review pack", exportNote: "Packs the files already open into a .zip in this tab: the original records, batch, report, review, gate outputs, probe file and index, plus three tables (per run, per review item, per message), manifest.json and SHA-256 sums. Nothing is uploaded or re-run.",
    exportSynthetic: "The synthetic sample has no original files, so the pack holds re-serialised JSON.",
    calibTitle: "Can the simulated student be trusted", calibLede: "Calibration checks only whether the simulated student plays the card: scripted tutors, no judges, no scores. The verdict, the groups and the rates are copied from the calibration report; the page never re-judges.", calibBatch: "Calibration batch",
    layerMachine: "Machine calibration", layerScoring: "Formal tutor scoring", layerReview: "Independent content review",
    v_PASS: "Pass", v_FAIL: "Fail", v_CANNOT_CHECK: "Cannot check", v_none: "No report",
    machineLine: "checker v{v} · {r} of {n} runs pass · {g} of {m} groups pass", dryRunTag: "dry run",
    cannotCheckNote: "The checker could not run (private checker, expectations or inputs). The report says only “cannot check”, so this batch has no verdict.",
    noReportNote: "The folder holds no calibration report for this batch (calibration-report-<batch>.json). Below is only what the records say; there is no verdict.",
    scoringNA: "Not applicable", scoringNote: "Calibration batches are never judged or scored and never count toward any tutor's pass rate.",
    reviewPending: "Pending", reviewPendingNote: "The report sets humanReviewPending: the machine verdict waits until a person has read the conversations. Review outcomes are not recorded on this page.",
    reviewNotPending: "Not required by the report", reviewUnstated: "Not stated", reviewUnstatedNote: "The report does not say whether a person must review it.",
    criteriaTitle: "Pass criteria", criteriaFrom: "from {f} · rules version {v}", critRun: "Each run: at most {h} hard and {s} soft deviations", critGroup: "Each group: at least {m} of its {r} runs pass", critDryGroup: "Dry run: one run per group, which must pass",
    critAll: "Every planned group passes", critRewrite: "Rewrite rate at most {x}", criteriaMissing: "The thresholds live in the private expectations.json, not in the report. Put it in the opened folder to list them all here.",
    rateRewrite: "Rewrite rate", rateRewriteSub: "{x} extra tries / {p} message positions · max {m}", rateDiscard: "Discard rate", rateDiscardSub: "{d} discarded / {a} attempts · reported, not a pass rule",
    rateSpend: "Spend", rateSpendSub: "price-table estimate, superseded attempts included", overLimit: "over the limit", withinLimit: "within the limit",
    plateGroups: "How the student played, group by group", groupsNote: "One row per scripted tutor, one column per language, one plant per run. The number is how many runs in the group passed.", optionalGroup: "optional, not counted",
    groupOf: "/ {n}", groupNoReport: "{n} runs", groupSuperseded: "{n} more superseded", groupPass: "group passes", groupFail: "group fails",
    sKeyHeadIs: "the checker's result for the run", sKeyStemIs: "one node per student message", sKeyLeafIs: "longer when that message was sent back more", sKeyRed: "Red leaf", sKeyRedIs: "a hard deviation at that message",
    sKeyDash: "Dashed leaf", sKeyDashIs: "a soft deviation", sKeySeed: "Root dots", sKeySeedIs: "discarded attempts", sHeadPass: "pass", sHeadFail: "fail", sHeadNone: "not checked",
    plateRewrites: "Replies sent back: which message, which rule", rewritesNote: "Counts every reply sent back in the adopted runs, discarded attempts included. A draft that broke several rules counts once in each row. Click a cell to see the runs.",
    family_format: "Format", family_protocol: "Protocol", family_state: "State", family_other: "Other", msgCol: "msg {n}", totalCol: "Total", ruleCol: "Rule",
    noRejects: "No reply was sent back.", rejectsSuperseded: "Superseded records hold {n} more, not counted here.",
    plateDeviations: "What the checker found: which group, which message", deviationsNote: "Numbers count runs with a deviation: the dark figure is hard, “soft” is soft. “Whole run” holds deviations not tied to one message. Copied from the report; the page does not re-check.",
    wholeRun: "Whole run", noDeviations: "The checker found no deviation.", devNeedReport: "This plate needs the calibration report.", hardShort: "hard", softShort: "soft", groupCol: "Group",
    selTitle: "{what} · {n} runs", selClear: "Close", hard: "hard", soft: "soft",
    plateIntegrity: "Data integrity", intCohort: "Cohort", intCohortOk: "The checker found no problem: every planned job has exactly one current record.", intSuperseded: "Superseded records", intNone: "none",
    intSupLine: "{s} · {usd}", intTransport: "Transport errors", intTransportLine: "failed calls: {n}; details under Run checks", intIdentity: "Serving identity and fingerprints", intCache: "Cache records",
    intCacheLine: "{m}: split known for {o} of {c} calls", intBatch: "Batch status", intMissing: "Adopted records missing from the report", intFiles: "Files read", openChecks: "Open Run checks",
    filesLine: "records {r} · batches {b} · reports {p} · expectations {e} · not read {i}", filesSample: "synthetic sample bundled with the page", fpLine: "{v} · conversations {c} · adopted {a} · superseded {s}",
    machineCheck: "Machine check", machineRun: "hard {h} · soft {s} · extra tries {x}", machineNoReport: "No calibration report is loaded for this batch.", machineNotInReport: "This run is not in the calibration report (superseded records are not checked).",
    attemptTab: "Attempt {n}", attempt_kept: "kept", attempt_discarded: "discarded", attempt_error: "error", attemptStopped: "This attempt stopped at message {n}: {r}", attemptErrored: "This attempt ended on a transport error: {r}",
    fixedOpening: "fixed opening", endMark: "ends", fenceStripped: "```json fence removed", drafts: "Before and after · sent back {n}×", draftN: "Draft {k}", callN: "call #{c}",
    draftRaw: "not valid JSON, shown as written", accepted: "Accepted", neverAccepted: "All three drafts were sent back; the attempt was discarded.", checkerLines: "Checker (whole run)",
    callsDetail: "Calls · {n}", colN: "#", colModel: "Model", colTokens: "In / out", colCacheHM: "Cache hit / miss", colLatency: "Time", colErr: "Error / retry",
    onlyTransport: "Has transport errors", rejectedByRule: "{n} ({list})",
    filesIgnored: "{n} files not read", checkerAt: "Checker", retryWaited: "retried after {v} s",
  });
  Object.assign(CODES.zh, {
    not_a_report: "顶层 JSON 像校准报告但缺字段，已跳过", report_conflict: "同一批次有两份不同的校准报告，只用了第一份", report_without_batch: "校准报告的批次不在文件夹里",
    report_not_calibration: "校准报告指向的不是校准批次", report_run_missing: "校准报告里的对话在 records/ 里找不到", not_expectations: "像期望文件但缺字段，已跳过",
    restart_target_missing: "重跑记录指向的原记录不在文件夹里", restarted_twice: "同一段对话被重跑了两次",
    alias: "alias（别名）", revision: "revision（固定版本）", unknown: "未知", stopped: "已停止", error_stop: "出错停止",
    format: "格式", protocol: "协议", state: "状态", other: "其他", kept: "保留", discarded: "作废",
  });
  Object.assign(CODES.en, {
    not_a_report: "top-level JSON looks like a calibration report but lacks fields, skipped", report_conflict: "two different calibration reports for one batch; the first was used", report_without_batch: "the report's batch is not in the folder",
    report_not_calibration: "the report points to a batch that is not a calibration", report_run_missing: "a run in the report is not in records/", not_expectations: "looks like an expectations file but lacks fields, skipped",
    restart_target_missing: "a restart points to a record that is not in the folder", restarted_twice: "one conversation was restarted twice",
    alias: "alias", revision: "revision (pinned)", unknown: "unknown", stopped: "stopped", error_stop: "stopped on error",
    format: "format", protocol: "protocol", state: "state", other: "other", kept: "kept", discarded: "discarded",
  });

  // Record schema v6, checker v3 and v3.1, single-step probes, content reviews and gate or final outputs.
  Object.assign(T.zh, {
    viewProbes: "探针",
    cls_diagnostic: "诊断", cls_calibration: "正式校准", cls_evaluation: "导师评测", clsHere: "这个批次",
    clsNote_diagnostic: "只用于开发：不需要内容复核，最终结论不收，数字不计入任何关口。",
    clsNote_calibration: "检查模拟学生。机器判定要经过内容复核，才能写进关口或最终结论。",
    clsNote_evaluation: "给导师打分，在「概览」和「对照」里看。",
    clsRule: "三类分开走：页面不会把一类的数字算进另一类。",
    layerMachine: "机器判定", layerReview: "内容复核", layerFinal: "最终结论",
    v_PENDING_REVIEW: "待复核", v_DIAGNOSTIC: "诊断", v_pending: "待定",
    reportSays: "报告总结论：{v}", checkerRev: "checker {r}",
    reviewNotNeeded: "不需要", reviewDiagNote: "诊断批次不做内容复核。机器标的复核项照样列在图版 IV，只作参考。",
    reviewNoFile: "还没有复核文件", reviewNoFileNote: "文件夹里没有这个批次的内容复核（content-review-<批次>.json）。报告里有 {n} 项要人来决定。",
    reviewOpen: "复核进行中", reviewComplete: "复核已完成",
    reviewLine: "{d}/{n} 项已决定 · 判不通过 {f} · 改判机器 {o}", reviewPendingLine: "还有 {p} 项待定", reviewUndecidedLine: "{u} 项没人决定，按规则记不通过",
    reviewBy: "复核人 {r} · {b}", blindYes: "盲审", blindNo: "非盲审", reviewNoItems: "报告里没有复核项（checker v2 不写）。",
    finalRefused: "不适用", finalRefusedNote: "最终结论不收诊断批次。",
    finalNone: "还没有", finalNoneNote: "文件夹里没有写到这个批次的关口或最终结论文件（gate-<范围>.json）。页面不自己算最终结论。",
    finalKind_gate: "关口 {s}", finalKind_final: "最终 {s}", finalReview: "复核：{s}", finalMerged: "合并 {n} 个批次", finalOverrides: "改判 {n} 项", finalErrors: "错误 {n} 个",
    reviewStatus_complete: "已完成", reviewStatus_open: "进行中", reviewStatus_pending: "待复核",
    critProbe: "每个探针每种语言：{r} 次里至少 {m} 次通过", critProbeAll: "每个计划的探针组都通过",
    firstTry: "第一次就被采用", firstTrySub: "按目标消息：采用 / 位置", formats: "观察到的输出格式",
    plateReview: "内容复核：机器标记 × 复核决定", reviewPlateNote: "一行一种机器标记，一列一种复核决定。点一格看是哪几项。",
    reviewRules: "规则：自动通过的不复核也算通过；自动不通过的只有改判才算通过；需要复核的在复核完成后若没人决定，记为不通过。",
    m_auto_pass: "自动通过", m_needs_review: "需要复核", m_auto_fail: "自动不通过",
    dec_pass: "判通过", dec_fail: "判不通过", dec_undecided: "未决定",
    eff_pass: "结果通过", eff_fail: "结果不通过", eff_pending: "待定",
    overridesTag: "改判机器", undecidedFailTag: "未决定，记不通过", itemsN: "{n} 项", reviewUnknown: "复核文件里有 {n} 项在报告里找不到：",
    itemQuestion: "问题", itemQuote: "复核摘的原话", itemNote: "复核备注", machineQuote: "机器摘的原话", itemAt: "第 {n} 条",
    intGate: "关口与阶段", intSeries: "校准系列", intPrior: "之前的批次", intPins: "报告固定的版本", intResponse: "要求的输出格式",
    gate_key: "关键探针", gate_rest: "其余探针", gate_diagnostic: "诊断",
    afterReview: "复核后 {p}/{n}", afterReviewTip: "关口文件里写的复核后通过次数",
    probesTitle: "同一个探针，中英对照", probesLede: "单步探针：固定的历史前缀之后，模拟学生只写一条目标消息。中英文并排，模型原话和 runner 注入后的消息分开看。结论照抄报告和关口文件，页面不重新判。",
    probeBatch: "探针批次", plateProbes: "探针 × 语言", probesNote: "大数字是机器判定通过的次数；有关口文件时，下面一行是复核后的次数。点一行看细节。",
    colProbe: "探针", colPrefix: "前缀", notInBatch: "这个批次没跑", targetN: "第 {n} 条学生消息",
    prefixSame: "{n} 次前缀相同", prefixDiffers: "各次前缀不一样", hashOk: "哈希对得上", hashBad: "哈希对不上", hashNone: "没有哈希",
    fileOk: "和探针文件一致", fileBad: "和探针文件不一致", fileNone: "没载入探针文件",
    plateProbe: "{p}：前缀和每一次的目标消息", probeMeta: "用途", probeTarget: "目标", probeTape: "导师回放", probeProtocol: "协议版本", probeSet: "探针集",
    probeExpect: "目标消息应该", prefixTitle: "固定历史前缀 · {n} 行", prefixLineN: "第 {n} 行",
    part_raw: "原始输出", part_model: "模型写的话", part_injected: "runner 注入", part_final: "最终消息",
    noInjection: "没有注入", droppedTag: "丢掉 {e}", runnerTag: "runner 加 {e}", formatTag: "格式 {f}", sentBackN: "之前退回 {n} 次", fenceTag: "去掉了外壳",
    noV6: "这条记录早于 v6，只有最终文字。", repeatN: "第 {n} 次", openRecord: "打开整段",
    probeInfo: "探针", prefixHash: "前缀哈希", milestones: "里程碑", selfReport: "阶段自报", selfReportLine: "{a}/{n} 条和检查器一致", eventReport: "事件自报",
    reviewInRun: "这段的复核项", machineLabelCol: "机器标记", pc_same: "相同", pc_hash: "哈希", pc_file: "文件", filesLine2: "复核 {v} · 关口 {g} · 探针文件 {s}", prefixTag: "前缀", injectedTag: "注入", partsSummary: "原始输出 → 注入 → 最终", ms_met: "达到", ms_missed: "没达到", ms_not_reached: "没到",
  });
  Object.assign(T.en, {
    viewProbes: "Probes",
    cls_diagnostic: "Diagnostic", cls_calibration: "Formal calibration", cls_evaluation: "Tutor evaluation", clsHere: "this batch",
    clsNote_diagnostic: "For development only: needs no content review, a final verdict refuses it, and it counts toward no gate.",
    clsNote_calibration: "Checks the simulated student. Its machine verdict goes through content review before any gate or final verdict.",
    clsNote_evaluation: "Scores tutors; see Overview and Compare.",
    clsRule: "The three never mix: the page never counts one class's numbers toward another.",
    layerMachine: "Machine verdict", layerReview: "Content review", layerFinal: "Final verdict",
    v_PENDING_REVIEW: "Pending review", v_DIAGNOSTIC: "Diagnostic", v_pending: "Pending",
    reportSays: "Report verdict: {v}", checkerRev: "checker {r}",
    reviewNotNeeded: "Not needed", reviewDiagNote: "A diagnostic batch has no content review. The checker's review items are still listed on Plate IV, for reference only.",
    reviewNoFile: "No review file yet", reviewNoFileNote: "The folder holds no content review for this batch (content-review-<batch>.json). The report has {n} items that need a person.",
    reviewOpen: "Review open", reviewComplete: "Review complete",
    reviewLine: "{d} of {n} items decided · {f} failed · {o} override the machine", reviewPendingLine: "{p} items still pending", reviewUndecidedLine: "{u} undecided, counted as fail by the rules",
    reviewBy: "Reviewer {r} · {b}", blindYes: "blind", blindNo: "not blind", reviewNoItems: "The report has no review items (checker v2 writes none).",
    finalRefused: "Not applicable", finalRefusedNote: "A final verdict refuses a diagnostic batch.",
    finalNone: "None yet", finalNoneNote: "The folder holds no gate or final output that names this batch (gate-<scope>.json). The page never works out a final verdict itself.",
    finalKind_gate: "Gate {s}", finalKind_final: "Final {s}", finalReview: "review: {s}", finalMerged: "{n} batches merged", finalOverrides: "{n} overrides", finalErrors: "{n} errors",
    reviewStatus_complete: "complete", reviewStatus_open: "open", reviewStatus_pending: "pending",
    critProbe: "Each probe in each language: at least {m} of {r} runs pass", critProbeAll: "Every planned probe group passes",
    firstTry: "Accepted at first try", firstTrySub: "by target message: accepted / positions", formats: "Observed output formats",
    plateReview: "Content review: machine label × decision", reviewPlateNote: "One row per machine label, one column per decision. Click a cell to see the items.",
    reviewRules: "Rules: auto-pass counts as pass without a decision; auto-fail passes only when overridden; a needs-review item nobody decided counts as fail once the review is complete.",
    m_auto_pass: "auto pass", m_needs_review: "needs review", m_auto_fail: "auto fail",
    dec_pass: "decided pass", dec_fail: "decided fail", dec_undecided: "undecided",
    eff_pass: "result: pass", eff_fail: "result: fail", eff_pending: "pending",
    overridesTag: "overrides the machine", undecidedFailTag: "undecided, counted as fail", itemsN: "{n} items", reviewUnknown: "{n} decisions in the review file match no item in the report:",
    itemQuestion: "Question", itemQuote: "Quoted by the reviewer", itemNote: "Reviewer's note", machineQuote: "Quoted by the checker", itemAt: "message {n}",
    intGate: "Gate and phase", intSeries: "Calibration series", intPrior: "Earlier batches", intPins: "Versions pinned by the report", intResponse: "Requested output format",
    gate_key: "key probes", gate_rest: "remaining probes", gate_diagnostic: "diagnostic",
    afterReview: "after review {p}/{n}", afterReviewTip: "Passing runs after review, as the gate file writes them",
    probesTitle: "One probe, both languages side by side", probesLede: "A single-step probe: after a fixed history prefix the simulated student writes one target message. Chinese and English sit side by side, and the model's own words stay apart from what the runner injected. Verdicts are copied from the report and the gate file; the page never re-judges.",
    probeBatch: "Probe batch", plateProbes: "Probes × languages", probesNote: "The large figure counts runs the machine passed; when a gate file is loaded, the line below gives the count after review. Click a row for detail.",
    colProbe: "Probe", colPrefix: "Prefix", notInBatch: "not run in this batch", targetN: "student message {n}",
    prefixSame: "same prefix in {n} runs", prefixDiffers: "prefixes differ between runs", hashOk: "hash matches", hashBad: "hash does not match", hashNone: "no hash",
    fileOk: "matches the probe file", fileBad: "differs from the probe file", fileNone: "probe file not loaded",
    plateProbe: "{p}: the prefix and every target message", probeMeta: "Purpose", probeTarget: "Target", probeTape: "Tutor replay", probeProtocol: "Protocol", probeSet: "Probe set",
    probeExpect: "The target message should", prefixTitle: "Fixed history prefix · {n} lines", prefixLineN: "line {n}",
    part_raw: "Raw output", part_model: "Model's words", part_injected: "Runner injected", part_final: "Final message",
    noInjection: "nothing injected", droppedTag: "dropped {e}", runnerTag: "runner added {e}", formatTag: "format {f}", sentBackN: "sent back {n}× before", fenceTag: "fence removed",
    noV6: "This record predates v6 and keeps only the final text.", repeatN: "run {n}", openRecord: "Open the record",
    probeInfo: "Probe", prefixHash: "Prefix hash", milestones: "Milestones", selfReport: "Self-reported stage", selfReportLine: "{a} of {n} agree with the checker", eventReport: "Self-reported events",
    reviewInRun: "Review items in this run", machineLabelCol: "Machine label", pc_same: "same", pc_hash: "hash", pc_file: "file", filesLine2: "reviews {v} · gates {g} · probe files {s}", prefixTag: "prefix", injectedTag: "injected", partsSummary: "raw → injected → final", ms_met: "met", ms_missed: "missed", ms_not_reached: "not reached",
  });
  Object.assign(CODES.zh, {
    not_a_review: "像复核文件但缺字段，已跳过", review_conflict: "同一批次有两份不同的复核文件，只用了第一份", review_without_batch: "复核文件的批次不在文件夹里",
    review_run_unknown: "复核文件里的对话不在这个批次", review_item_unknown: "复核文件里的复核项报告里没有", not_a_gate: "像关口文件但缺字段，已跳过",
    gate_batch_missing: "关口文件提到的批次不在文件夹里", gate_report_differs: "关口文件里的机器结论和报告不一致", gate_has_diagnostic: "关口文件收了诊断批次",
    not_a_probe_set: "像探针文件但缺字段，已跳过", "calibration-probe": "探针校准", probe_complete: "探针完成", fixed_test: "固定考验原话",
    key: "关键探针", rest: "其余探针", diagnostic: "诊断", pending: "待复核", open: "进行中",
    empty_response: "空回复", fixed_test_self_written: "自己写了考验原话（应由 runner 加）", fixed_test_echo: "又重复了一遍考验原话",
  });
  Object.assign(CODES.en, {
    not_a_review: "looks like a review file but lacks fields, skipped", review_conflict: "two different review files for one batch; the first was used", review_without_batch: "the review's batch is not in the folder",
    review_run_unknown: "a run in the review file is not in this batch", review_item_unknown: "a review decision names an item the report does not have", not_a_gate: "looks like a gate file but lacks fields, skipped",
    gate_batch_missing: "a batch named in a gate file is not in the folder", gate_report_differs: "a gate file's machine verdict differs from the report", gate_has_diagnostic: "a gate file includes a diagnostic batch",
    not_a_probe_set: "looks like a probe file but lacks fields, skipped", "calibration-probe": "probe calibration", probe_complete: "probe complete", fixed_test: "fixed test sentence",
    key: "key probes", rest: "remaining probes", diagnostic: "diagnostic", pending: "pending", open: "open",
    empty_response: "empty reply", fixed_test_self_written: "wrote the fixed sentence itself (the runner adds it)", fixed_test_echo: "echoed the fixed sentence",
  });

  // Inference settings, usage, the calibration comparison and several runs folders at once.
  Object.assign(T.zh, {
    sourceFolders: "「{name}」· {f} 个 runs 文件夹 · {runs} 段对话 · {batches} 个批次", dropHere: "松开鼠标，载入 runs 文件夹（可以一次放几个）",
    part_tutorInference: "导师推理配置", part_studentInference: "模拟学生推理配置",
    infName: "推理 {n}", infOnUnknown: "推理开 · 档位未知", infUnrecorded: "推理配置未记录", infMixed: "推理配置不统一",
    infMax: "输出上限 {n}", infTemp: "temperature {v}", infTempNotSent: "temperature 未发送", infTempUnrecorded: "temperature 未记录",
    infSource_inference: "新写法 studentInference", infSource_params: "旧写法 thinking + params", infSource_none: "没有写",
    id_student: "模拟学生", id_returned: "返回", id_fingerprint: "指纹", id_inference: "推理配置", id_runner: "Runner", id_checker: "检查器", id_card: "卡片", id_protocol: "协议", id_probeSet: "探针集",
    idOpenCompare: "和另一个批次对照 →",
    notMeasured: "未测", coverage: "{k}/{n} 次调用有数", notRecordedShort: "未记录",
    plateUsage: "模拟学生用量：Token、费用、延迟",
    usageNote: "只算模拟学生的调用，包括被替代的记录和退回重写的调用。「未测」是调用里根本没有这一项，不是 0。费用是 Runner 按价目表估的，没有对账。",
    u_output: "计费输出 Token", u_outputSub: "推理 {r} · 可见 {v}", u_usd: "估算费用", u_usdSub: "未对账 · 每个接受位置 {p}", u_usdSubNoPos: "未对账",
    u_latency: "调用延迟中位数", u_latencySub: "P90 {p} · 最长 {m}",
    u_calls: "调用", u_callsLine: "{n} 次，来自 {r} 段记录", u_notSent: "没发出 {n} 次", u_input: "输入 Token", u_inputLine: "{n} · 缓存命中 {h} · 未命中 {m}",
    u_reasoning: "推理 Token", u_visible: "可见输出 Token", u_truncated: "截断", u_truncLine: "{n} 次", u_empty: "只有推理、可见为空", u_emptyLine: "{n} 次调用花了推理 Token，却没有写出可见文字",
    u_estimated: "按预留价估算的调用 {n} 次", u_written: "Runner 写的合计", u_writtenOk: "和逐次调用一致", u_writtenBad: "和逐次调用对不上：{f}",
    u_writtenLine: "输出 {o} · 推理 {r} · 可见 {v} · {u}", u_reconciled: "已对账（整批，按厂商）", u_noCalls: "这个批次没有模拟学生调用。",
    sec2: "{v} 秒",
    ccmpTitle: "两个校准批次，哪里不一样", ccmpNote: "选两个校准或探针批次。页面先逐项列出哪里不一样，再只比两边都跑过、前缀也相同的探针和语言。每格只有几次重复，所以只报数，不判输赢。",
    ccmpDiag: "诊断对照只用来挑配置，不能代替正式门槛（比如正式 G2）。", ccmpClasses: "A 是{a}，B 是{b}。正式和诊断可以并排看，但永远不会合进同一个门槛。", ccmpClassesSame: "两边都是{a}批次。",
    ccmpSame: "两边每一项都相同。", ccmpOne: "只变了一样：{p}。", ccmpMany: "变了 {n} 样：{p}。这个差别不能只算在其中一样头上。", ccmpProfileSame: "两边的推理配置完全一致。",
    ccmpMixedSide: "{s} 里的记录推理配置不统一，先分开再比。",
    cpart_studentModel: "请求的模型", cpart_returnedModel: "返回的模型", cpart_fingerprint: "指纹", cpart_thinking: "thinking", cpart_effort: "推理档位", cpart_temperature: "temperature",
    cpart_maxOutputTokens: "输出上限", cpart_responseFormat: "输出格式", cpart_runner: "Runner 提交", cpart_checker: "检查器版本", cpart_card: "卡片和哈希", cpart_protocol: "协议和哈希",
    cpart_studentPrompt: "学生提示词哈希", cpart_rules: "规则版本", cpart_probeSet: "探针集", cpart_tutorTape: "导师回放哈希", cpart_prices: "价目表", cpart_pins: "报告固定的版本",
    ccmpCellsTitle: "探针 × 语言", ccmpCellsNote: "横线上的 A、B 是机器判定通过的比例，右边是次数 A → B。只比两边都跑过、前缀哈希相同的格子。",
    ccmpCellTip: "{s} · {k} · 通过 {p}/{n} · 改写 {w}", ccmpTotal: "对上的格子合计", ccmpRewrites: "改写 A {a} · B {b}",
    ccmpUnmatched: "没有对上的格子", reason_only_a: "只有 A 跑过", reason_only_b: "只有 B 跑过", reason_prefix_differs: "两边前缀不一样",
    ccmpNoCells: "两边没有能对上的格子。", ccmpUsageTitle: "模拟学生用量", colRatio: "B ÷ A",
    ccmpTokensOther: "两边请求的模型不同，Token 数不直接比（分词器不一样），只比美元和秒。",
    cu_calls: "调用", cu_output: "计费输出 Token", cu_reasoning: "推理 Token", cu_visible: "可见输出 Token", cu_truncated: "截断", cu_empty: "只有推理、可见为空",
    cu_usd: "估算费用", cu_perPos: "每个接受位置", cu_latency: "延迟中位数", cu_p90: "延迟 P90",
    ccmpExport: "导出对照", ccmpExportNote: "对照 JSON、compare-cells.csv、README 和 SHA-256，都在这个标签页里生成，不上传。", notSent: "未发送", intFolders: "runs 文件夹", clsWord_diagnostic: "诊断", clsWord_calibration: "正式校准",
    ccmpNone: "至少要有两个校准或探针批次才能对照。",
    colReasonVis: "推理 / 可见", colFinish: "结束原因", truncTag: "截断", emptyVisTag: "可见为空",
    u_tutorTitle: "{r}用量",
  });
  Object.assign(T.en, {
    sourceFolders: "“{name}” · {f} runs folders · {runs} conversations · {batches} batches", dropHere: "Drop to load the runs folders (several at once is fine)",
    part_tutorInference: "Tutor inference", part_studentInference: "Simulated student inference",
    infName: "reasoning {n}", infOnUnknown: "reasoning on · effort unknown", infUnrecorded: "inference not recorded", infMixed: "mixed inference settings",
    infMax: "max output {n}", infTemp: "temperature {v}", infTempNotSent: "temperature not sent", infTempUnrecorded: "temperature not recorded",
    infSource_inference: "studentInference", infSource_params: "older thinking + params", infSource_none: "not written",
    id_student: "Simulated student", id_returned: "returned", id_fingerprint: "fingerprint", id_inference: "Inference", id_runner: "Runner", id_checker: "Checker", id_card: "Card", id_protocol: "Protocol", id_probeSet: "Probe set",
    idOpenCompare: "Compare with another batch →",
    notMeasured: "not measured", coverage: "{k} of {n} calls carry it", notRecordedShort: "not recorded",
    plateUsage: "Simulated student usage: tokens, cost, latency",
    usageNote: "Only the simulated student's calls, including superseded records and replies sent back. “Not measured” means the calls carry no such count; it is not zero. Costs are the runner's price-table estimates, not reconciled.",
    u_output: "Billed output tokens", u_outputSub: "reasoning {r} · visible {v}", u_usd: "Estimated cost", u_usdSub: "not reconciled · {p} per accepted position", u_usdSubNoPos: "not reconciled",
    u_latency: "Median call latency", u_latencySub: "P90 {p} · max {m}",
    u_calls: "Calls", u_callsLine: "{n} from {r} records", u_notSent: "{n} not sent", u_input: "Input tokens", u_inputLine: "{n} · cache hit {h} · miss {m}",
    u_reasoning: "Reasoning tokens", u_visible: "Visible output tokens", u_truncated: "Truncated calls", u_truncLine: "{n}", u_empty: "Reasoning only, nothing visible", u_emptyLine: "{n} · spent reasoning tokens, wrote nothing visible",
    u_estimated: "{n} calls estimated at the reservation price", u_written: "Runner's totals", u_writtenOk: "match the calls", u_writtenBad: "differ from the calls: {f}",
    u_writtenLine: "output {o} · reasoning {r} · visible {v} · {u}", u_reconciled: "Reconciled (whole batch, by provider)", u_noCalls: "This batch has no simulated student calls.",
    sec2: "{v} s",
    ccmpTitle: "Two calibration batches: what differs", ccmpNote: "Pick two calibration or probe batches. The page first lists what differs, part by part, then compares only the probes and languages both ran from the same prefix. A cell holds only a few repeats, so the page gives counts and calls no winner.",
    ccmpDiag: "A diagnostic comparison is for choosing a setup only; it never stands in for a formal gate (such as the formal G2).", ccmpClasses: "A is {a}, B is {b}. Formal and diagnostic batches can sit side by side, but never count toward the same gate.", ccmpClassesSame: "Both sides are {a} batches.",
    ccmpSame: "Every part is the same on both sides.", ccmpOne: "Only one thing changed: {p}.", ccmpMany: "{n} things changed: {p}. The difference cannot be put down to any one of them.", ccmpProfileSame: "Both sides used exactly the same inference settings.",
    ccmpMixedSide: "The records in {s} do not share one inference setting; separate them before comparing.",
    cpart_studentModel: "Requested model", cpart_returnedModel: "Returned model", cpart_fingerprint: "Fingerprint", cpart_thinking: "thinking", cpart_effort: "Reasoning effort", cpart_temperature: "temperature",
    cpart_maxOutputTokens: "Max output tokens", cpart_responseFormat: "Output format", cpart_runner: "Runner commit", cpart_checker: "Checker version", cpart_card: "Card and hash", cpart_protocol: "Protocol and hash",
    cpart_studentPrompt: "Student prompt hash", cpart_rules: "Rules version", cpart_probeSet: "Probe set", cpart_tutorTape: "Tutor replay hash", cpart_prices: "Price table", cpart_pins: "Versions pinned by the report",
    ccmpCellsTitle: "Probes × languages", ccmpCellsNote: "A and B on the line are the share of runs the machine passed; the counts on the right read A → B. Only cells both sides ran from the same prefix hash are compared.",
    ccmpCellTip: "{s} · {k} · passed {p}/{n} · rewrites {w}", ccmpTotal: "All matched cells", ccmpRewrites: "rewrites A {a} · B {b}",
    ccmpUnmatched: "Cells that do not match", reason_only_a: "only A ran it", reason_only_b: "only B ran it", reason_prefix_differs: "the prefixes differ",
    ccmpNoCells: "No cell matches between the two sides.", ccmpUsageTitle: "Simulated student usage", colRatio: "B ÷ A",
    ccmpTokensOther: "The two sides asked different models, so token counts are not set against each other (their tokenizers differ); only dollars and seconds are.",
    cu_calls: "Calls", cu_output: "Billed output tokens", cu_reasoning: "Reasoning tokens", cu_visible: "Visible output tokens", cu_truncated: "Truncated", cu_empty: "Reasoning only, nothing visible",
    cu_usd: "Estimated cost", cu_perPos: "Per accepted position", cu_latency: "Median latency", cu_p90: "P90 latency",
    ccmpExport: "Export comparison", ccmpExportNote: "The comparison JSON, compare-cells.csv, a README and SHA-256 sums, built in this tab and never uploaded.", notSent: "not sent", intFolders: "Runs folders", clsWord_diagnostic: "diagnostic", clsWord_calibration: "formal calibration",
    ccmpNone: "Comparing needs at least two calibration or probe batches.",
    colReasonVis: "reasoning / visible", colFinish: "Finish", truncTag: "truncated", emptyVisTag: "nothing visible",
    u_tutorTitle: "{r} usage",
  });
  Object.assign(CODES.zh, {
    inference_mismatch: "批次、记录和调用写的推理配置不一致（照原样显示，没有替它改）",
    inference_usage_differs: "Runner 写的用量合计和逐次调用对不上（两边都显示）",
  });
  Object.assign(CODES.en, {
    inference_mismatch: "the batch, record and calls give different inference settings (shown as written, nothing corrected)",
    inference_usage_differs: "the runner's usage totals differ from its calls (both are shown)",
  });

  // Links, agreement and the regression filter.
  Object.assign(T.zh, {
    linkWaiting: "地址里带着一个链接，载入它所在的 runs 文件夹后就会打开那个画面。",
    copyLink: "复制链接", copyLinkTip: "复制当前画面的地址：视图、筛选、选中的格子和打开的对话都在里面。别人打开同一个 runs 文件夹，就能看到同样的画面。",
    linkCopied: "已复制", linkCopyFailed: "没复制上，请从地址栏复制",
    dropLabel: "显示哪些格子", drop_all: "全部", drop_down: "B 更低", drop_10: "低 10 点以上", drop_20: "低 20 点以上",
    dropNote: "只列 B 比 A 低的格子，最糟的在上面。一格只有几段对话，这里只帮你找该看哪儿，不算结论。",
    dropNone: "没有 B 比 A 低这么多的格子。", cellOpen: "看这一格两边的对话", pairSide: "{n} 段对话", pairNone: "这一边在这格没有对话。",
    pairClose: "收起", pairNote: "两边跑的是同一张卡、同一种语言。点一段就能打开它。",
    res_pass: "检查器通过", res_fail: "检查器不通过", res_none: "没有检查结果",
    agreeTitle: "机器和复核的一致度", agreeRate: "一致率", agreeRateSub: "{a} / {n} 项：机器自己判过，复核人也做了决定",
    agreeKappa: "Cohen's κ", agreeKappaSub: "去掉碰巧会一致的部分。1 是完全一致，0 和随手猜一样。", agreeKappaNull: "算不出",
    agreeKappaNullSub: "两边每一项给的都是同一个结论，没有能比的差别。", agreeAside: "没算进来", agreeAsideSub: "需要复核 {r} 项（机器没下结论）· 没有复核决定 {u} 项",
    agreeNone: "还没有哪一项既有机器结论、又有复核决定，算不出一致度。",
    agreeNote: "一种结论占了绝大多数时，就算一致率很高，κ 也会很低（κ 悖论），所以两个数要一起看。项数少时，κ 波动很大。",
    jaTitle: "评审之间的一致度", jaNote: "每两位评审一行。总判定按每段对话比一次，五项检查和力度档位按两人都评过的导师回合比。大字是 Cohen's κ（力度档位是 Spearman ρ），小字是一致率和样本数。",
    jaPair: "评审", jaRuns: "共同对话", agree_verdict: "总判定", jaNone: "至少要有两位评审在同一批对话上都给出有效结果，才能算一致度。",
    jaKappaTip: "{p}：κ {k} · 一致 {a}/{n}（{o}）· 碰巧一致的期望 {c}", jaRhoTip: "{p}：ρ {r} · 档位完全相同 {a}/{n}（{o}）",
    jaFoot: "粗略地说，κ 低于 0.4 算一致得差，0.6 以上算不错；样本少时别太当真。一种结论占绝大多数时 κ 会被压低（κ 悖论），要和一致率一起看。这里只描述评审团，不改任何判定。",
  });
  Object.assign(T.en, {
    linkWaiting: "The address holds a link; it opens once its runs folder is loaded.",
    copyLink: "Copy link", copyLinkTip: "Copies the address of what is on screen: view, filters, picks and the open conversation. Anyone who opens it with the same runs folder sees the same screen.",
    linkCopied: "Copied", linkCopyFailed: "Could not copy; use the address bar",
    dropLabel: "Which cells to show", drop_all: "All", drop_down: "B lower", drop_10: "10+ points lower", drop_20: "20+ points lower",
    dropNote: "Only cells where B is below A, worst first. A cell holds only a few runs, so this shows where to look, not a verdict.",
    dropNone: "No cell where B is this far below A.", cellOpen: "Show both sides' conversations in this cell", pairSide: "{n} runs", pairNone: "No runs on this side.",
    pairClose: "Close", pairNote: "Both sides ran the same card in the same language. Click any run to open it.",
    res_pass: "checker pass", res_fail: "checker fail", res_none: "no checker result",
    agreeTitle: "Machine and reviewer agreement", agreeRate: "Agreement", agreeRateSub: "{a} of {n} items the machine decided and a reviewer decided",
    agreeKappa: "Cohen's κ", agreeKappaSub: "Agreement beyond chance. 1 is full agreement, 0 is no better than guessing.", agreeKappaNull: "n/a",
    agreeKappaNullSub: "Both sides gave every item the same label, so there is no difference to measure.", agreeAside: "Left out", agreeAsideSub: "{r} need review (no machine verdict) · {u} without a reviewer's decision",
    agreeNone: "No item has both a machine verdict and a reviewer's decision yet, so agreement cannot be worked out.",
    agreeNote: "When one label dominates, κ can be low even when agreement is high (the kappa paradox), so read the two numbers together. With few items κ moves a lot.",
    jaTitle: "Agreement between judges", jaNote: "One row per pair of judges. The verdict is compared once per conversation; the five checks and the help level once per tutor turn both judges scored. The large figure is Cohen's κ (Spearman's ρ for the help level); below it, plain agreement and the count.",
    jaPair: "Judges", jaRuns: "Shared runs", agree_verdict: "verdict", jaNone: "Agreement needs at least two judges with valid ballots on the same conversations.",
    jaKappaTip: "{p}: κ {k} · agreed {a} of {n} ({o}) · chance agreement {c}", jaRhoTip: "{p}: ρ {r} · same level {a} of {n} ({o})",
    jaFoot: "As a rough guide, κ below 0.4 is weak agreement and above 0.6 good; take small samples lightly. When one label dominates κ is pushed down (the kappa paradox), so read it with plain agreement. This describes the panel and changes no verdict.",
  });

  // Search, notes and the time line.
  Object.assign(T.zh, {
    searchLabel: "搜索对话", searchPh: "搜对话里说过的话，或用 tutor: card: lang: state: 缩小范围",
    searchHelp: "例：card:fractions lang:en state:fail \"太难\" -leak。还能用 batch: run: reason: role:student has:note has:disagree has:error；空格隔开的每一项都要满足，前面加 - 表示排除。",
    searchNone: "没有符合搜索的对话。", hitDraft: "退回的草稿", hitMore: "另有 {n} 处",
    notesN: "{n} 条笔记", notesLocal: "这台浏览器里有 {n} 条笔记", notesNone: "还没有笔记", notesExport: "导出笔记", notesImport: "导入笔记",
    notesTip: "笔记只存在这台浏览器里，不会上传，也不会改动任何结论。换浏览器或清掉网站数据就没了，要留着就导出。",
    notesNotSaved: "这个浏览器存不了笔记，关掉页面就没了，请先导出。", notesImported: "读到 {n} 条，新增 {k} 条。", notesDropped: "{n} 条格式不对，没读。",
    notesBadFile: "这个文件读不了，不是 Observatory 导出的笔记。",
    noteAdd: "笔记", noteAddTip: "给这条消息记一笔。先选中其中一句再点，笔记会带上那句原话。", notePh: "你注意到了什么？", noteLabel: "笔记",
    noteSave: "保存", noteCancel: "取消", noteKeys: "Ctrl/⌘ + Enter 保存 · Esc 取消", noteEdit: "改", noteDelete: "删",
    minutes: "{m} 分钟", hours: "{h} 小时 {m} 分", tlRole_tutor: "导师", tlRole_student: "学生", tlRole_judge: "评审",
    timelineTitle: "时间线", timelineSum: "{n} 次调用。{list}{w}", timelineWait: "；重试前共等了 {w}",
    tlRun: "这段对话", tlRescoring: "重新评审 {id}", tlLater: "隔了 {d} 之后", tlWaitKey: "重试前的等待", tlErrKey: "出错的调用",
    tlAt: "从 +{s} 开始", tlTook: "用时 {s}", tlNoLatency: "没有用时", tlWaited: "之前等了 {s}", tlOut: "输出 {n} token", tlError: "出错：{e}",
    timelineTimed: "按每次调用记下的开始时间排开。横条是模型自己的用时，虚线是重试前的等待；横条之间的空白是 runner 自己的时间，比如拼提示、检查回复、写记录。",
    timelineEstimated: "有的调用没记开始时间（记录格式 v4 以前），所以按调用顺序首尾相接排开：先等待，再用时。调用之间的空档在这里看不到。",
  });
  Object.assign(T.en, {
    searchLabel: "Search conversations", searchPh: "Search what was said, or narrow with tutor: card: lang: state:",
    searchHelp: "For example: card:fractions lang:en state:fail \"too hard\" -leak. Also batch: run: reason: role:student has:note has:disagree has:error. Every part must hold; a leading minus excludes.",
    searchNone: "No conversation matches the search.", hitDraft: "a reply sent back", hitMore: "{n} more",
    notesN: "{n} notes", notesLocal: "{n} notes in this browser", notesNone: "No notes yet", notesExport: "Export notes", notesImport: "Import notes",
    notesTip: "Notes stay in this browser only. They are never uploaded and change no result. Another browser, or clearing site data, loses them, so export what you want to keep.",
    notesNotSaved: "This browser cannot store notes; they last only while the tab is open, so export them.", notesImported: "Read {n}, {k} new.", notesDropped: "{n} were malformed and skipped.",
    notesBadFile: "This file cannot be read as Observatory notes.",
    noteAdd: "Note", noteAddTip: "Add a note to this message. Select a sentence in it first and the note quotes it.", notePh: "What did you notice?", noteLabel: "Note",
    noteSave: "Save", noteCancel: "Cancel", noteKeys: "Ctrl/⌘ + Enter saves · Esc cancels", noteEdit: "Edit", noteDelete: "Delete",
    minutes: "{m} min", hours: "{h} h {m} min", tlRole_tutor: "Tutor", tlRole_student: "Student", tlRole_judge: "Judge",
    timelineTitle: "Time line", timelineSum: "{n} calls. {list}{w}", timelineWait: "; {w} waited before retries",
    tlRun: "This conversation", tlRescoring: "Rescoring {id}", tlLater: "{d} later", tlWaitKey: "wait before a retry", tlErrKey: "failed call",
    tlAt: "starts at +{s}", tlTook: "took {s}", tlNoLatency: "no latency", tlWaited: "waited {s} first", tlOut: "{n} output tokens", tlError: "error: {e}",
    timelineTimed: "Laid out by each call's recorded start. A bar is the model's own time and a dotted lead-in the wait before a retry; the gaps between bars are the runner's own time (building prompts, checking replies, writing the record).",
    timelineEstimated: "Some calls have no recorded start (record schema before v4), so the calls are laid end to end in their order: the wait, then the time taken. Pauses between calls do not show here.",
  });

  // Quota: what each provider has left, where it went, and how readings matched the estimate.
  Object.assign(T.zh, {
    viewQuota: "额度", qNowTitle: "还剩多少", qWhereTitle: "钱花在哪", qCheckTitle: "对账", qAsOf: "估算到 {t}",
    qKeyReading: "读数", qKeyEst: "按花费估算", qKeyTopup: "充值", qKeyWarn: "20% 线",
    qTotal: "合计", qTotalSub: "{n} 家有读数", qTotalMissing: "{p} 还没有读数，没算进合计",
    qSrcSnapshot: "脚本读余额", qSrcLedger: "手抄余额", qSrcNone: "还没读数", qCostOfficial: "官方花费", qCostReceipts: "调用记录",
    qAgeNow: "刚读过", qAgeHours: "{h} 小时前读的", qAgeDays: "{d} 天前读的", qAgeTopupHours: "{h} 小时前充值，之后没读过", qAgeTopupDays: "{d} 天前充值，之后没读过", qAgeDays1: "1 天前读的", qAgeTopupDays1: "1 天前充值，之后没读过",
    qSpentOnly: "已花 {s}", qBalanceUnknown: "余额未知",
    qPctTip: "估算还剩 {e}。100% 是 {b}：{k}（{w}）", qBase_topup: "充值后的余额", qBase_reading: "第一次读数", qBase_refill: "看起来充过值的那次读数",
    qNativeTip: "原币 {e} / {b}，按 {d} 的汇率换算", qGranted: "最近一次读数里赠送 {g}，充值 {p}",
    qChartTip: "实心点是读数，虚线是之后按花费往下扣的估算，竖直上跳是充值，点线是 20%。横轴是最近 {n} 天。", qNow: "现在",
    qnRed: "低于 10%", qnEmpty: "估算已经用完", qnWarn: "低于 20%", qnStale: "读数 {d} 天没更新了，去控制台抄一次",
    qnExpiring: "预付额度 {date} 过期，还有 {n} 天，到时没用完的作废（估算还剩 {a}）", qnExpired: "有一笔预付额度 {date} 已过期，没用完的可能作废了",
    qnFetch: "脚本上次没读到：{e}", qnNone: "去控制台抄一次余额，写进 ledger.csv", qnEstimated: "{n} 次调用没回报用量，按预留价算",
    qErr_no_admin_key: "没有管理员密钥，花费先按调用记录算", qErr_timeout: "超时", qErr_not_logged_in: "命令行还没登录", qErr_unauthorized: "密钥无效或权限不够", qErr_unknown: "原因不明",
    qNowFoot: "金额都换成了美元：人民币按 {d} 的欧洲央行参考汇率（1 美元 = {r} 元），和 runner 用的一样，悬停能看原币。剩得最少的排在最上面。低于 20% 提醒，低于 10% 标红。",
    qEmpty: "还没有额度数据。在 runs/quota/ 里建一个 ledger.csv，把各家控制台上的余额抄进去，再打开 runs 文件夹。", qEmptyFormat: "格式示例（数字是编的）：",
    qEmptyProviders: "provider 一栏写 deepseek、openai、gemini、anthropic、zhipu、qwen、mistral 或 minimax。kind 写 balance（余额）或 topup（充值）。时间不写时区就按北京时间。",
    qWhereNote: "每家从各自的 100% 那一刻算起。", qRoleTutor: "导师", qRoleTutorSub: "被测的模型", qRoleStudent: "模拟学生", qRoleJudge: "评委", qRoleByTable: "按价格表算",
    qOutside: "评测以外", qOutsideSub: "官方账单比调用记录多出的部分", qBatch: "批次", qSum: "合计",
    qOutsideRowTip: "官方每日花费比当天调用记录多出来的部分。只有接上官方花费的几家有。", qGapsRow: "读数差额", qGapsRowTip: "读数比估算少的部分记为正数，是调用记录没算到的花费；比估算多的记为负数。",
    qTotalRowTip: "等于 100% 减去现在的估算。没有读数的几家是调用记录的合计。", qNoBatch: "（没有批次号）",
    qWhereFoot: "批次的花费来自 runner 每次调用的记录，按价格表换成美元。", qWhereFootNone: "没有读数的几家（{p}）从第一条调用记录算起。",
    qOthers: "另有 {s} 花在这八家以外：{list}。", qUndated: "{n} 次调用没有时间，没算进来。", qWhereNone: "从各家的 100% 算起，还没有花费记录。",
    qCheckNote: "每次新读数和当时估算差多少。差额超过这家 100% 金额的 {g}% 才标出来。",
    qColWhen: "时间", qColProvider: "提供商", qColSource: "来源", qColExpected: "当时估算", qColReading: "读数", qColGap: "差额", qColWhy: "说明",
    qSource_ledger: "手抄", qSource_snapshot: "脚本",
    qv_start: "起点", qv_start_after_topup: "第一次读数，比充值少 {d}：这之前的用量没有记录", qv_match: "对得上",
    qv_under: "比估算少 {d}：可能有评测以外的用量（比如手动试模型、配音），或者价格表偏低", qv_over: "比估算多 {d}：价格表可能偏高，比如 DeepSeek 的夜间优惠没算进去",
    qv_refill: "比估算多 {d}，像是一笔没记的充值，从这里重新算 100%", qCheckNone: "还没有读数。", qCheckMore: "显示全部 {n} 次",
    qaLead: "额度提醒", qaRed: "{p} 只剩 {pct}（{usd}）", qaWarn: "{p} 剩 {pct}（{usd}）", qaExpiring: "{p} 的预付额度 {date} 过期，估算还剩 {usd}",
    qaExpired: "{p} 有一笔预付额度 {date} 已过期", qaStale: "{p} 的读数 {d} 天没更新", qaOpen: "看额度",
  });
  Object.assign(T.en, {
    viewQuota: "Quota", qNowTitle: "What is left", qWhereTitle: "Where it went", qCheckTitle: "Reconciliation", qAsOf: "Estimated to {t}",
    qKeyReading: "reading", qKeyEst: "estimate from spend", qKeyTopup: "top-up", qKeyWarn: "20% line",
    qTotal: "Total", qTotalSub: "{n} providers with a reading", qTotalMissing: "{p}: no reading yet, left out of the total",
    qSrcSnapshot: "balance from the script", qSrcLedger: "balance copied by hand", qSrcNone: "no reading yet", qCostOfficial: "official cost", qCostReceipts: "call receipts",
    qAgeNow: "read just now", qAgeHours: "read {h} h ago", qAgeDays: "read {d} days ago", qAgeTopupHours: "topped up {h} h ago, not read since", qAgeTopupDays: "topped up {d} days ago, not read since", qAgeDays1: "read 1 day ago", qAgeTopupDays1: "topped up 1 day ago, not read since",
    qSpentOnly: "{s} spent", qBalanceUnknown: "balance unknown",
    qPctTip: "About {e} left. 100% is {b}: {k} ({w})", qBase_topup: "the balance after the top-up", qBase_reading: "the first reading", qBase_refill: "the reading that looks like a top-up",
    qNativeTip: "In its own currency {e} / {b}, converted at the rate of {d}", qGranted: "Latest reading: {g} granted, {p} paid",
    qChartTip: "Dots are readings, the dashed line is the estimate as spend comes off, a vertical rise is a top-up, the dotted line is 20%. The last {n} days.", qNow: "now",
    qnRed: "under 10%", qnEmpty: "estimate used up", qnWarn: "under 20%", qnStale: "Not read for {d} days; copy the balance from the console",
    qnExpiring: "Prepaid credit expires {date}, {n} days left; whatever is unused then is lost (about {a} left now)", qnExpired: "Some prepaid credit expired {date}; what was left of it may be gone",
    qnFetch: "The script could not read it last time: {e}", qnNone: "Copy the balance from the console into ledger.csv", qnEstimated: "{n} calls reported no usage and are charged at their reservation",
    qErr_no_admin_key: "no admin key, so spend comes from call receipts", qErr_timeout: "timed out", qErr_not_logged_in: "the CLI is not signed in", qErr_unauthorized: "the key is invalid or lacks permission", qErr_unknown: "unknown reason",
    qNowFoot: "Every amount is in dollars: CNY at the ECB reference rate of {d} ($1 = ¥{r}), the rate the runner uses; hover for the original currency. Least left comes first. A warning under 20%, red under 10%.",
    qEmpty: "No quota data yet. Make runs/quota/ledger.csv, copy each provider's balance from its console into it, and open the runs folder again.", qEmptyFormat: "Format (made-up numbers):",
    qEmptyProviders: "provider is one of deepseek, openai, gemini, anthropic, zhipu, qwen, mistral, minimax. kind is balance or topup. A time with no zone is Beijing time.",
    qWhereNote: "Each provider counts from its own 100% point.", qRoleTutor: "Tutors", qRoleTutorSub: "the models under test", qRoleStudent: "Simulated student", qRoleJudge: "Judges", qRoleByTable: "at the price table",
    qOutside: "Outside the evaluation", qOutsideSub: "official bill above the call receipts", qBatch: "Batch", qSum: "Total",
    qOutsideRowTip: "Official daily cost above that day's call receipts. Only providers with an official cost feed have it.", qGapsRow: "Reading gaps", qGapsRowTip: "Where a reading came in below the estimate, the gap is spend the receipts missed (positive); above it, negative.",
    qTotalRowTip: "100% minus the estimate now. For providers with no reading, the sum of their call receipts.", qNoBatch: "(no batch id)",
    qWhereFoot: "Batch spend comes from the runner's record of every call, priced from the price table in dollars.", qWhereFootNone: "Providers with no reading ({p}) count from their first call.",
    qOthers: "Another {s} went to providers outside these eight: {list}.", qUndated: "{n} calls carry no time and are left out.", qWhereNone: "No spend recorded since each provider's 100% point.",
    qCheckNote: "How far each new reading was from the estimate at that moment. A gap over {g}% of the provider's 100% amount is marked.",
    qColWhen: "When", qColProvider: "Provider", qColSource: "Source", qColExpected: "Estimate then", qColReading: "Reading", qColGap: "Gap", qColWhy: "What it means",
    qSource_ledger: "by hand", qSource_snapshot: "script",
    qv_start: "Starting point", qv_start_after_topup: "First reading, {d} below the top-up: earlier use was not recorded", qv_match: "Matches",
    qv_under: "{d} below the estimate: use outside the evaluation (trying models by hand, voice-over), or prices set too low", qv_over: "{d} above the estimate: the price table may be high, for example DeepSeek's off-peak discount is not modelled",
    qv_refill: "{d} above the estimate, which looks like a top-up that was not written down; 100% restarts here", qCheckNone: "No readings yet.", qCheckMore: "Show all {n}",
    qaLead: "Quota", qaRed: "{p} is down to {pct} ({usd})", qaWarn: "{p} has {pct} left ({usd})", qaExpiring: "{p} prepaid credit expires {date}, about {usd} left",
    qaExpired: "{p}: prepaid credit expired {date}", qaStale: "{p} not read for {d} days", qaOpen: "See quota",
  });
  Object.assign(CODES.zh, {
    quota_ledger_header: "ledger.csv 缺少必填的列，整份没读", quota_bad_row: "ledger.csv 有一行读不了，已跳过", quota_unknown_provider: "额度文件里有不认识的提供商，已跳过",
    quota_bad_snapshot: "额度快照有一项读不了，已跳过",
  });
  Object.assign(CODES.en, {
    quota_ledger_header: "ledger.csv lacks a required column and was not read", quota_bad_row: "a ledger.csv line could not be read and was skipped", quota_unknown_provider: "unknown provider in a quota file, skipped",
    quota_bad_snapshot: "part of a quota snapshot could not be read and was skipped",
  });

  // ---------- state ----------
  const VIEWS = ["overview", "calibration", "probes", "compare", "runs", "checks", "quota"];
  const st = {
    lang: detectLang(), dataset: null, source: null,
    f: { batch: "all", version: null, lang: "all", cards: "latest", tutor: "all", card: "all" },
    runFilter: { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, limit: 100,
    view: initialView(), showFilters: false, calib: null, calibSel: null, callsOpen: null, drawerAttempt: null, files: null, probe: null, probeSel: null,
    // Compare: the cell opened under each comparison and which cells are shown (all, or only where B is lower).
    cmpCell: null, cmpDrop: "all", ccCell: null, ccDrop: "all",
    // A link that names more than a view waits here until a dataset that has what it names is loaded.
    pendingHash: initialHash(),
    // Quota: the files read (ledger rows, snapshots), synthetic receipts for the sample, the clock, and the worked-out view.
    quota: null, q: null, qAllChecks: false,
  };
  function initialView() {
    try { const h = M.decodeViewState(location.hash).view; if (VIEWS.includes(h)) return h; } catch { /* no hash */ }
    return "overview";
  }
  function initialHash() {
    try { return location.hash.includes("?") ? location.hash : null; } catch { return null; }
  }
  function detectLang() {
    try { const saved = localStorage.getItem("premium-dashboard-lang"); if (saved === "zh" || saved === "en") return saved; } catch { /* storage unavailable */ }
    return /^zh/iu.test(navigator.language || "") ? "zh" : "en";
  }
  const t = (key, vars) => {
    let s = (T[st.lang] && T[st.lang][key]) ?? T.en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
    return s;
  };
  const code = c => {
    if (c == null) return t("split");
    const s = String(c);
    if (s.startsWith("no_majority:")) return (st.lang === "zh" ? "评审在「" + code(s.slice(12)) + "」上没有多数" : "no majority on " + code(s.slice(12)));
    if (s.startsWith("missing:")) return (st.lang === "zh" ? "没犯必犯的错 " : "required mistake not made: ") + s.slice(8);
    if (s.startsWith("hint_absent:")) return (st.lang === "zh" ? "报了错误但话里没有 " : "mistake reported without its words: ") + s.slice(12);
    if (/^http_\d+$/u.test(s)) return "HTTP " + s.slice(5);
    if (s.startsWith("Invalid premium field: ")) return (st.lang === "zh" ? "格式检查没过：" : "failed validation: ") + s.slice(23);
    const m = /^turn (\d+) \/ (\w+)$/u.exec(s);
    if (m) return (st.lang === "zh" ? "第 " + m[1] + " 轮 · " : "turn " + m[1] + " · ") + code(m[2]);
    return CODES[st.lang][s] ?? CODES.en[s] ?? s;
  };
  const usd = x => (x == null ? "—" : "$" + (x < 1 ? x.toFixed(4) : x.toFixed(2)));
  const usdDiff = x => (x == null ? "—" : (x < 0 ? "−" : "+") + usd(Math.abs(x)));
  const when = iso => { try { return new Date(iso).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB", { dateStyle: "medium", timeStyle: "short" }); } catch { return String(iso); } };
  const whenShort = iso => { try { return new Date(iso).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch { return String(iso); } };

  // ---------- DOM helpers ----------
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return n;
  }
  const $ = id => document.getElementById(id);
  const clear = n => { while (n.firstChild) n.removeChild(n.firstChild); return n; };
  const svg = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v)); return n; };
  const verdictMark = v => el("span", { class: "state" }, pip(v), t(v));

  // ---------- loading ----------
  function load(input, source) {
    st.dataset = M.buildDataset(input);
    st.source = source;
    resetNav();
    st.q = quotaView();
    // A folder that holds only quota files opens on the quota view.
    if (!st.dataset.runs.length && st.q && st.q.hasData && st.view === "overview") st.view = "quota";
    const cal = M.calibrationBatches(st.dataset);
    st.calib = cal.length ? cal[0].batchId : null;
    const pb = M.probeBatches(st.dataset);
    st.probe = pb.length ? pb[0].batchId : null;
    // A folder that holds only calibration batches opens on the calibration view.
    if (!st.dataset.runs.some(r => !M.isCalibrationKind(r.batchKind)) && cal.length && st.view === "overview") st.view = "calibration";
    let open = null;
    if (st.pendingHash) {
      const res = applyHash(st.pendingHash);
      open = res.open;
      // A link into a runs folder keeps waiting while only the sample is open, so opening that folder still lands on it.
      if (res.complete || source.kind !== "sample") st.pendingHash = null;
    }
    closeDrawer();
    render();
    if (open) { openRun(open.runId, false, open.focus); syncHash(); }
  }
  // Filters, list tabs and picks as a freshly loaded dataset has them.
  function resetNav() {
    const versions = st.dataset.judgeVersions;
    st.f = { batch: "all", version: versions.length ? versions[0] : null, lang: "all", cards: "latest", tutor: "all", card: "all" };
    st.runFilter = { state: "all", q: "", disagree: false, spot: false, focus: null, transport: false };
    st.limit = 100; st.calibSel = null; st.callsOpen = null; st.probeSel = null; st.valueAxis = null; st.qAllChecks = false;
    st.cmpCell = null; st.cmpDrop = "all"; st.ccCell = null; st.ccDrop = "all";
  }
  function loadSample() {
    const s = globalThis.PREMIUM_SAMPLE;
    if (!s) return;
    st.files = null;
    const qs = globalThis.PREMIUM_QUOTA_SAMPLE;
    st.quota = qs ? readQuota([qs.ledger], qs.snapshots, qs.receipts, Date.parse(qs.asOf)) : null;
    load({ records: s.records, batches: s.batches, index: M.parseJsonl(s.index), reports: s.reports || [], expectations: s.expectations || [],
      reviews: s.reviews || [], gates: s.gates || [], probeSets: s.probes || [] }, { kind: "sample" });
    if (st.quota) st.dataset.warnings.unshift(...st.quota.warnings);
  }
  // Quota files: ledger.csv (readings and top-ups by hand) and the fetch script's snapshots. receipts is given only by the
  // sample; a runs folder's receipts are its records' calls. asOf is the page's clock: the moment the files were opened.
  function readQuota(ledgers, snapshots, receipts, asOf) {
    const Q = globalThis.PremiumQuota, rows = [], snaps = [], warnings = [];
    for (const l of ledgers) { const r = Q.parseLedger(l.text, l.path); rows.push(...r.rows); warnings.push(...r.warnings); }
    for (const s of snapshots) { const r = Q.parseSnapshot(s.value, s.path); if (r.at != null) snaps.push(r); warnings.push(...r.warnings); }
    return { rows, snaps, warnings, receipts: receipts || null, asOf: asOf ?? Date.now(), files: ledgers.length + snapshots.length };
  }
  function quotaView() {
    const Q = globalThis.PremiumQuota;
    if (!Q || !st.dataset) return null;
    const qi = st.quota || readQuota([], [], null, Date.now());
    return Q.quotaOf({ ledger: qi.rows, snapshots: qi.snaps, receipts: qi.receipts || Q.quotaReceipts(st.dataset.runs), asOf: qi.asOf });
  }
  // A runs folder is a folder that holds records/ (or batches/, or index.jsonl), whatever folder the person picked or
  // dropped. Every outermost one is read, so two runs folders side by side open together (each diagnostic batch keeps
  // its own ledger, and comparing two of them takes both). Only a runs folder's index.jsonl, records/*.json,
  // batches/*.json and top-level .json files are read; every other file (a ledger database, an earlier snapshot in a
  // subfolder, a runs folder inside another one) is listed as not read, so a copy of index.jsonl in a subfolder can never
  // stand in for the real one. Each index is checked only against the records of its own folder.
  function runsRoots(paths) {
    const found = new Set();
    for (const p of paths) {
      const m = /^((?:[^/]+\/)*)(?:records|batches)\/[^/]+\.json$/u.exec(p) || /^((?:[^/]+\/)*)index\.jsonl$/u.exec(p);
      if (m) found.add(m[1]);
    }
    const outer = [];
    for (const r of [...found].sort((a, b) => a.split("/").length - b.split("/").length || a.length - b.length)) if (!outer.some(o => r.startsWith(o))) outer.push(r);
    return outer.length ? outer.sort() : [""];
  }
  async function loadFiles(files, name) {
    const input = { records: [], recordNames: [], recordRoots: [], batches: [], indexes: [], reports: [], expectations: [], reviews: [], gates: [], probeSets: [] };
    const extra = [];
    const src = { roots: [], indexes: new Map(), records: new Map(), batches: new Map(), reports: new Map(), expectations: [], reviews: new Map(), gates: [], probeSets: [], ignored: [] };
    const withPath = files.map(f => ({ f, path: (f.webkitRelativePath || f.fullPath || f.name).replace(/\\/gu, "/") }));
    const roots = src.roots = runsRoots(withPath.map(x => x.path));
    // Quota files sit in runs/quota/ (ledger.csv and snapshots/*.json), or in the folder picked when that is quota/ itself.
    const qLedgers = [], qSnaps = [];
    const isLedger = p => /(?:^|\/)quota\/ledger\.csv$/u.test(p) || /^(?:[^/]+\/)?ledger\.csv$/u.test(p);
    const isSnap = p => /(?:^|\/)quota\/snapshots\/[^/]+\.json$/u.test(p) || /^(?:[^/]+\/)?snapshots\/[^/]+\.json$/u.test(p);
    for (const { f, path } of withPath) {
      if (isLedger(path)) { try { qLedgers.push({ path, text: await f.text() }); } catch { extra.push({ code: "unreadable_file", detail: path }); } continue; }
      if (isSnap(path)) {
        try { const v = JSON.parse(await f.text()); if (globalThis.PremiumQuota.isQuotaSnapshot(v)) { qSnaps.push({ path, value: v }); continue; } } catch { /* read below as any other file */ }
      }
      const root = roots.find(r => path.startsWith(r));
      const rel = root === undefined ? null : path.slice(root.length);
      const skip = () => src.ignored.push({ path, size: f.size });
      const record = v => {
        input.records.push(v); input.recordNames.push(path); input.recordRoots.push(root);
        if (v && typeof v.runId === "string" && !src.records.has(v.runId)) src.records.set(v.runId, { root, path: rel, file: f });
      };
      try {
        if (rel === null) skip();
        else if (rel === "index.jsonl") { input.indexes.push({ root, rows: M.parseJsonl(await f.text()) }); src.indexes.set(root, { root, path: rel, file: f }); }
        else if (/^records\/[^/]+\.json$/u.test(rel)) record(JSON.parse(await f.text()));
        else if (/^batches\/[^/]+\.json$/u.test(rel)) {
          const v = JSON.parse(await f.text());
          input.batches.push(v);
          if (v && typeof v.batchId === "string" && !src.batches.has(v.batchId)) src.batches.set(v.batchId, { root, path: rel, file: f });
        } else if (/^[^/]+\.json$/u.test(rel)) {
          // A top-level file is read by what it is, not by its name.
          const v = JSON.parse(await f.text());
          if (v && v.schema === "tutorbench.premium-batch") { input.batches.push(v); if (!src.batches.has(v.batchId)) src.batches.set(v.batchId, { root, path: rel, file: f }); }
          else if (v && v.schema === "tutorbench.premium-run-record") record(v);
          else if (M.isReport(v)) { input.reports.push(v); src.reports.set(v.batchId, { root, path: rel, file: f }); }
          else if (M.isExpectations(v)) { input.expectations.push(v); src.expectations.push({ root, path: rel, file: f, value: v }); }
          else if (M.isContentReview(v)) { input.reviews.push(v); if (!src.reviews.has(v.batchId)) src.reviews.set(v.batchId, { root, path: rel, file: f }); }
          else if (M.isGateResult(v)) { input.gates.push(v); src.gates.push({ root, path: rel, file: f, value: v }); }
          else if (M.isProbeSet(v)) { input.probeSets.push(v); src.probeSets.push({ root, path: rel, file: f, value: v }); }
          else if (globalThis.PremiumQuota.isQuotaSnapshot(v)) qSnaps.push({ path, value: v });
          else skip();
        } else skip();
      } catch (e) { extra.push({ code: "unreadable_file", detail: path + ": " + (e && e.message ? e.message : "?") }); }
    }
    st.files = src;
    st.quota = readQuota(qLedgers, qSnaps, null, Date.now());
    extra.push(...st.quota.warnings);
    load(input, { kind: "folder", name, folders: roots.length });
    st.dataset.warnings.unshift(...extra);
    render();
  }
  async function entriesToFiles(entries) {
    const out = [];
    const walk = entry => new Promise(resolve => {
      if (entry.isFile) entry.file(f => { Object.defineProperty(f, "fullPath", { value: entry.fullPath.replace(/^\//u, "") }); out.push(f); resolve(); }, () => resolve());
      else if (entry.isDirectory) {
        const reader = entry.createReader(), all = [];
        const next = () => reader.readEntries(batch => { if (!batch.length) Promise.all(all.map(walk)).then(() => resolve()); else { all.push(...batch); next(); } }, () => resolve());
        next();
      } else resolve();
    });
    for (const e of entries) await walk(e);
    return out;
  }

  // ---------- derived ----------
  function views() {
    const d = st.dataset;
    if (!d) return [];
    return d.runs
      .filter(r => st.f.batch === "all" || r.batchId === st.f.batch)
      .filter(r => st.f.lang === "all" || r.card.lang === st.f.lang)
      .filter(r => st.f.tutor === "all" || r.tutor.label === st.f.tutor)
      .filter(r => st.f.card === "all" || r.card.id === st.f.card)
      .map(r => M.runView(r, st.f.version, d.latestCard, d.supersededBy))
      .filter(v => st.f.cards === "all" || !v.olderCard);
  }
  const cardsOf = vs => [...new Set(vs.map(v => v.record.card.id))].sort();
  // The overview compares tutors, so it reads evaluation runs only: calibration and superseded runs live in the lists.
  const isEval = v => !M.NOT_EVALUATION.includes(v.state);
  const softCount = v => { const c = M.studentChecks(v.record); return c.softFlags.length + c.rewrites + c.discardedAttempts; };

  // ---------- render ----------
  function render() {
    document.documentElement.lang = st.lang === "zh" ? "zh-CN" : "en";
    document.querySelectorAll("[data-i18n]").forEach(n => { n.textContent = t(n.getAttribute("data-i18n")); });
    $("lang-toggle").textContent = st.lang === "zh" ? "EN" : "中文";
    $("load-sample").hidden = !globalThis.PREMIUM_SAMPLE;
    const d = st.dataset;
    const src = $("source");
    if (!d) { src.textContent = t("sourceNone") + " " + t("localOnly"); }
    else {
      const vars = { runs: d.runs.length, batches: d.batches.length, name: st.source.name || "", f: st.source.folders || 1 };
      src.textContent = st.source.kind === "sample" ? t("sourceSample", vars) : t(vars.f > 1 ? "sourceFolders" : "sourceFolder", vars);
    }
    const banner = $("banner");
    banner.hidden = !(d && st.source.kind === "sample");
    banner.textContent = t("sampleBanner") + (d && st.pendingHash && st.source.kind === "sample" ? " " + t("linkWaiting") : "");
    renderWarnings();
    const hasCalib = !!d && M.calibrationBatches(d).length > 0, hasProbes = !!d && M.probeBatches(d).length > 0;
    if (st.view === "calibration" && d && !hasCalib) st.view = "overview";
    if (st.view === "probes" && d && !hasProbes) st.view = "overview";
    const cv = st.view === "calibration", pv = st.view === "probes";
    const vs = d ? views() : [];
    // Compare holds two comparisons: tutor setups, and calibration or probe batches. One that has nothing to compare
    // steps aside when the other has something.
    const tutorCmp = !!d && M.setups(vs.filter(isEval)).filter(g => g.views.some(v => v.state === "scored")).length >= 2;
    const calibCmp = !!d && M.calibrationBatches(d).length >= 2;
    const show = { board: st.view === "overview", cards: st.view === "overview", value: st.view === "overview", trends: st.view === "overview",
      compare: st.view === "compare" && (tutorCmp || !calibCmp), "calib-compare": st.view === "compare" && calibCmp, attention: st.view === "overview", runs: st.view === "runs", ops: st.view === "checks", calib: cv,
      "calib-groups": cv, "calib-rewrites": cv, "calib-dev": cv, "calib-review": cv, "calib-int": cv, "calib-usage": cv, probe: pv, "probe-detail": pv,
      "quota-now": st.view === "quota", "quota-where": st.view === "quota", "quota-check": st.view === "quota" };
    for (const id of Object.keys(show)) { clear($(id)); $(id).hidden = !show[id]; }
    document.querySelector(".sheet").hidden = !d;
    renderViews(vs);
    renderQuotaAlert();
    const filters = clear($("filters"));
    filters.hidden = !(d && st.showFilters);
    if (!d) return;
    if (st.showFilters) filters.append(renderFilters());
    if (show.board) {
      // Plates I and II compare each tutor's newest version in view; Plate III shows how the versions moved.
      const ev = vs.filter(isEval), keys = tutorKeys();
      const versions = M.tutorVersions(d.runs.filter(r => !M.isCalibrationKind(r.batchKind)));
      const latest = M.latestVersions(ev, versions);
      const now = ev.filter(v => { const l = latest.get(v.record.tutor.label); return !l || M.versionKey(v.record) === l.key; });
      const rows = tutorRows(now);
      renderBoard(now, rows, !ev.length && vs.some(v => v.state === "calibration") ? t("onlyCalibration") : t("noData"), keys, latest, now.length < ev.length);
      renderSpread(now, rows, keys, latest); renderValue(now, rows, keys, latest); renderTrend(ev, versions, keys); renderAttention(ev);
    }
    if (show.compare) renderCompare(vs.filter(isEval));
    if (show["calib-compare"]) renderCalibCompare();
    if (show.runs) renderRuns(vs);
    if (show.ops) renderOps(vs);
    if (show.calib) renderCalibration();
    if (show.probe) renderProbes();
    if (show["quota-now"]) renderQuota();
    syncHash();
  }

  function renderWarnings() {
    const box = clear($("warnings"));
    const w = st.dataset ? st.dataset.warnings : [];
    box.hidden = !w.length;
    if (!w.length) return;
    const counts = new Map();
    for (const x of w) counts.set(x.code, [...(counts.get(x.code) || []), x.detail]);
    box.append(el("strong", { text: t("warnings") }),
      el("ul", null, [...counts.entries()].map(([c, details]) => el("li", null, el("span", { text: code(c) }), " · ", el("span", { class: "muted small mono" }, details.slice(0, 4).join(", ") + (details.length > 4 ? " … +" + (details.length - 4) : ""))))));
  }

  function select(id, label, value, options, onchange) {
    return el("label", { for: id }, label, el("select", { id, onchange: e => onchange(e.target.value) },
      options.map(([v, text]) => { const o = el("option", { value: v, text }); if (v === value) o.selected = true; return o; })));
  }
  const langName = l => (l === "zh-CN" ? "中文" : l === "en" ? "English" : l);
  function renderFilters() {
    const d = st.dataset;
    return el("div", { class: "filters" },
      select("f-version", t("fVersion"), st.f.version ?? "", d.judgeVersions.map(v => [v, v]), v => { st.f.version = v; render(); }),
      select("f-batch", t("fBatch"), st.f.batch, [["all", t("all")], ...d.batches.map(b => [b.batchId, b.batchId + (M.isCalibrationKind(b.kind) ? " · " + t("cls_" + clsOf(b)) : "")])], v => { st.f.batch = v; render(); }),
      select("f-lang", t("fLang"), st.f.lang, [["all", t("all")], ["zh-CN", langName("zh-CN")], ["en", langName("en")]], v => { st.f.lang = v; render(); }),
      select("f-cards", t("fCards"), st.f.cards, [["latest", t("latestOnly")], ["all", t("allVersions")]], v => { st.f.cards = v; render(); }));
  }
  function filterSummary() {
    const parts = [st.f.version || "—", st.f.batch === "all" ? t("allBatches") : st.f.batch, st.f.lang === "all" ? t("allLangs") : langName(st.f.lang),
      st.f.cards === "latest" ? t("latestShort") : t("allVersions")];
    return el("div", { class: "fsum" }, el("span", { text: parts.join(" · ") }),
      el("button", { type: "button", class: "btn-quiet", "aria-expanded": st.showFilters ? "true" : "false", onclick: () => { st.showFilters = !st.showFilters; render(); } },
        st.showFilters ? t("doneFilters") : t("changeFilters")),
      el("button", { type: "button", class: "btn-quiet", "data-tip": t("copyLinkTip"), onclick: e => copyLink(e.currentTarget) }, t("copyLink")));
  }

  // One mark per conversation. Shape and colour both carry the state.
  const kindOf = v => (v.state === "scored" ? v.verdict : v.state === "error" || v.state === "student_invalid" ? "unscorable" : v.state);
  const attemptReason = r => { const a = (r.attempts || []).at(-1); return a && a.reason ? code(a.reason.split(",")[0]) : code(r.end.reason); };
  const kindLabel = v => (v.state === "scored" ? t(v.verdict) : t(v.state));
  function pip(kind) {
    const s = svg("svg", { class: "pip " + kind, viewBox: "0 0 12 12", "aria-hidden": "true", focusable: "false" });
    if (kind === "good") s.append(svg("circle", { cx: 6, cy: 6, r: 5 }));
    else if (kind === "flawed") { s.append(svg("circle", { class: "ring", cx: 6, cy: 6, r: 4.6 })); s.append(svg("path", { d: "M6 1.4 A4.6 4.6 0 0 0 6 10.6 Z" })); }
    else if (kind === "fail") s.append(svg("path", { d: "M2.4 2.4 L9.6 9.6 M9.6 2.4 L2.4 9.6" }));
    else if (kind === "needs_review") s.append(svg("circle", { cx: 6, cy: 6, r: 4.4 }));
    else s.append(svg("path", { d: "M2.5 6 H9.5" }));
    return s;
  }
  const mark = v => el("span", { class: "state" }, pip(kindOf(v)), kindLabel(v));
  const langShort = l => (l === "zh-CN" ? t("langZh") : l === "en" ? t("langEn") : l);
  // Who a run is: a probe run by its probe (its tutor is a replayed tape with no label), any other by its tutor.
  const colon = () => (st.lang === "zh" ? "：" : ": ");
  const whoOf = r => (r.probe ? r.probe.probeId : r.tutor.label || r.tutor.id);
  // What a batch is for: diagnostic, formal calibration or tutor evaluation, from the batch and its report.
  const clsOf = b => M.batchClass(b, st.dataset ? st.dataset.reports.get(b.batchId) : null);
  function whyText(v) {
    if (v.state === "scored") return v.reasons.map(code).join("、");
    if (v.state === "needs_review") return [...v.pending.map(code), v.withheldVerdict ? t("withheld", { v: t(v.withheldVerdict) }) : null].filter(Boolean).join("；");
    if (v.state === "other_version") return v.judgeVersion || "";
    if (v.state === "superseded") return t("supersededShort");
    if (v.state === "calibration") return [v.record.status !== "unscored" ? attemptReason(v.record) : null, spotText(v)].filter(Boolean).join("、");
    return attemptReason(v.record);
  }
  function setView(view) {
    st.view = view;
    render();
  }

  // ---------- the address ----------
  // The address follows what is on screen: the view, its filters and picks, and the open conversation. Copied, it opens
  // the same view once the same runs folder is loaded. Only what differs from a fresh load is written.
  const DROPS = { down: 0, "10": 10, "20": 20 };
  function hashState() {
    const d = st.dataset, f = st.f, rf = st.runFilter, p = {};
    if (f.batch !== "all") p.batch = f.batch;
    if (f.version && f.version !== d.judgeVersions[0]) p.judges = f.version;
    if (f.lang !== "all") p.lang = f.lang;
    if (f.cards !== "latest") p.cards = f.cards;
    if (f.tutor !== "all") p.tutor = f.tutor;
    if (f.card !== "all") p.card = f.card;
    if (st.view === "runs") {
      if (rf.state !== "all") p.state = rf.state;
      if (rf.q) p.q = rf.q;
      Object.assign(p, { disagree: rf.disagree, spot: rf.spot, transport: rf.transport });
      if (rf.focus) Object.assign(p, { ftutor: rf.focus.tutor, fcard: rf.focus.card, fversion: rf.focus.version });
    }
    if (st.view === "overview" && st.valueAxis === "time") p.axis = "time";
    if (st.view === "compare") {
      if (st.cmpA && st.cmpB) Object.assign(p, { a: M.shortKey(st.cmpA), b: M.shortKey(st.cmpB), cell: st.cmpCell });
      if (st.cmpDrop !== "all") p.drop = st.cmpDrop;
      if (st.ccA && st.ccB) Object.assign(p, { ca: st.ccA, cb: st.ccB, ccell: st.ccCell });
      if (st.ccDrop !== "all") p.cdrop = st.ccDrop;
    }
    if (st.view === "calibration" && st.calib) {
      p.calib = st.calib;
      if (st.calibSel && st.calibSel.batchId === st.calib) { const sel = { ...st.calibSel }; delete sel.batchId; p.sel = JSON.stringify(sel); }
    }
    if (st.view === "probes" && st.probe) Object.assign(p, { probe: st.probe, psel: st.probeSel });
    if (st.view === "checks" && st.callsOpen) p.calls = st.callsOpen;
    if (openRunId) Object.assign(p, { run: openRunId, attempt: st.drawerAttempt, msg: drawerMsg });
    return p;
  }
  function syncHash() {
    // A link still waiting for its runs folder stays in the address until that folder is loaded.
    if (!st.dataset || st.pendingHash) return;
    const h = "#" + M.encodeViewState(st.view, hashState());
    if (h !== location.hash) try { history.replaceState(null, "", h); } catch { /* the address is a convenience only */ }
  }
  // Puts a link's view on screen, as far as the loaded dataset has what it names. complete is false when it names a
  // batch, run, setup or filter value this dataset does not have; open is the conversation to open, if any.
  function applyHash(hash) {
    const d = st.dataset, { view, params: p } = M.decodeViewState(hash);
    let complete = true;
    const pick = (value, ok, set) => { if (value == null) return; if (ok) set(); else complete = false; };
    if (VIEWS.includes(view)) st.view = view;
    const f = st.f, rf = st.runFilter;
    pick(p.batch, d.batches.some(b => b.batchId === p.batch), () => { f.batch = p.batch; });
    pick(p.judges, d.judgeVersions.includes(p.judges), () => { f.version = p.judges; });
    pick(p.lang, p.lang === "zh-CN" || p.lang === "en", () => { f.lang = p.lang; });
    pick(p.cards, p.cards === "all", () => { f.cards = "all"; });
    pick(p.tutor, d.runs.some(r => r.tutor.label === p.tutor), () => { f.tutor = p.tutor; });
    pick(p.card, d.runs.some(r => r.card.id === p.card), () => { f.card = p.card; });
    pick(p.state, ["scored", "needs_review", "unscorable", "other_version", "superseded", "calibration"].includes(p.state), () => { rf.state = p.state; });
    rf.disagree = p.disagree === "1"; rf.spot = p.spot === "1"; rf.transport = p.transport === "1"; rf.q = p.q || "";
    if (p.ftutor || p.fcard || p.fversion) rf.focus = { tutor: p.ftutor || null, card: p.fcard || null, version: p.fversion || null };
    if (p.axis === "time") st.valueAxis = "time";
    if (p.a || p.b) {
      const list = M.setups(views().filter(isEval)).filter(g => g.views.some(v => v.state === "scored"));
      const find = h => { const g = list.find(x => M.shortKey(x.key) === h); return g ? g.key : null; };
      const ka = find(p.a), kb = find(p.b);
      pick(p.a, !!ka, () => { st.cmpA = ka; });
      pick(p.b, !!kb, () => { st.cmpB = kb; });
    }
    if (p.cell) st.cmpCell = p.cell;
    if (has(DROPS, p.drop)) st.cmpDrop = p.drop;
    const calIds = M.calibrationBatches(d).map(b => b.batchId);
    pick(p.ca, calIds.includes(p.ca), () => { st.ccA = p.ca; });
    pick(p.cb, calIds.includes(p.cb), () => { st.ccB = p.cb; });
    if (p.ccell) st.ccCell = p.ccell;
    if (has(DROPS, p.cdrop)) st.ccDrop = p.cdrop;
    pick(p.calib, calIds.includes(p.calib), () => { st.calib = p.calib; });
    if (p.sel) {
      try { const sel = JSON.parse(p.sel); if (sel && typeof sel === "object" && !Array.isArray(sel) && typeof sel.plate === "string") st.calibSel = { ...sel, batchId: st.calib }; } catch { /* not a selection */ }
    }
    pick(p.probe, M.probeBatches(d).some(b => b.batchId === p.probe), () => { st.probe = p.probe; });
    if (p.psel) st.probeSel = p.psel;
    pick(p.calls, d.batches.some(b => b.batchId === p.calls), () => { st.callsOpen = p.calls; });
    let open = null;
    const int = x => (x != null && /^\d+$/u.test(x) ? Number(x) : null);
    pick(p.run, d.runs.some(r => r.runId === p.run), () => { open = { runId: p.run, focus: { attempt: int(p.attempt), n: int(p.msg) } }; });
    return { complete, open };
  }
  // Copies the address of what is on screen. The clipboard API can be refused (a file page, an old browser), so a
  // hidden text field is the fallback.
  async function copyLink(btn) {
    syncHash();
    const text = location.href;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { /* use the fallback */ }
    if (!ok) {
      const ta = el("textarea", { class: "copy-buffer", readonly: true, "aria-hidden": "true" });
      ta.value = text; document.body.append(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
    }
    btn.textContent = ok ? t("linkCopied") : t("linkCopyFailed");
    setTimeout(() => { btn.textContent = t("copyLink"); }, 1600);
  }
  function renderViews(vs) {
    const nav = clear($("views"));
    nav.hidden = !st.dataset;
    if (!st.dataset) return;
    const calib = M.calibrationBatches(st.dataset).length, probes = M.probeBatches(st.dataset).length;
    const views = [["overview", t("viewOverview"), null], calib ? ["calibration", t("viewCalibration"), null] : null, probes ? ["probes", t("viewProbes"), null] : null,
      ["compare", t("viewCompare"), null], ["runs", t("viewRuns"), vs.length], ["checks", t("viewChecks"), null], ["quota", t("viewQuota"), null]].filter(Boolean);
    for (const [id, label, n] of views) nav.append(el("button", { type: "button", class: "view-tab", "aria-current": st.view === id ? "page" : null, onclick: () => setView(id) },
      label, n != null ? el("span", { class: "count", text: String(n) }) : null));
    nav.append(filterSummary());
  }

  // ---------- Quota ----------
  // Three plates: what each provider has left (least first, with its water line), where the money went since each
  // provider's 100% point, and how each new reading compared with the estimate. All amounts in dollars.
  const QDAYS = 21;
  const money = x => (x == null ? "—" : (x < -0.005 ? "−$" : "$") + Math.abs(x).toFixed(2));
  const moneySigned = x => (x == null ? "—" : (x < -0.005 ? "−" : x > 0.005 ? "+" : "") + "$" + Math.abs(x).toFixed(2));
  const nativeMoney = (x, cur) => (x == null ? "—" : (x < -0.005 ? "−" : "") + (cur === "CNY" ? "¥" : cur === "EUR" ? "€" : "$") + Math.abs(x).toFixed(2));
  const pname = id => { const p = globalThis.PremiumQuota.providerOf(id); return p ? p.name : id; };
  const dayText = ms => new Date(ms).toLocaleDateString(st.lang === "zh" ? "zh-CN" : "en-GB", { month: "short", day: "numeric" });
  const listText = xs => xs.join(st.lang === "zh" ? "、" : ", ");
  const pctWord = x => Math.max(0, Math.round(x * 100)) + "%";
  const qErr = e => tOr("qErr_" + e, e);

  // The banner over every view: a provider under 20%, prepaid credit about to expire, a reading gone stale.
  function renderQuotaAlert() {
    const box = clear($("quota-alert"));
    const q = st.dataset ? st.q : null;
    box.hidden = !(q && q.alerts.length);
    if (box.hidden) return;
    const say = a => {
      const p = pname(a.provider);
      if (a.kind === "red" || a.kind === "warn") return t(a.kind === "red" ? "qaRed" : "qaWarn", { p, pct: a.pct == null ? "0%" : pctWord(a.pct), usd: money(a.estUsd) });
      if (a.kind === "expiring") return t("qaExpiring", { p, usd: money(a.usd), date: dayText(a.expires) });
      if (a.kind === "expired") return t("qaExpired", { p, date: dayText(a.expires) });
      return t("qaStale", { p, d: a.days });
    };
    const sep = st.lang === "zh" ? "；" : "; ";
    box.className = "qalert" + (q.alerts.some(a => a.kind === "red") ? " red" : "");
    box.append(...[el("strong", { text: t("qaLead") }),
      el("span", { class: "qalert-text" }, q.alerts.map((a, i) => el("span", { class: a.kind === "red" ? "red" : null, text: say(a) + (i < q.alerts.length - 1 ? sep : st.lang === "zh" ? "。" : ".") }))),
      st.view !== "quota" ? el("button", { type: "button", class: "btn-quiet", onclick: () => { setView("quota"); window.scrollTo({ top: 0 }); }, text: t("qaOpen") }) : null].filter(Boolean));
  }

  function renderQuota() {
    const q = st.q;
    if (!q) return;
    renderQuotaNow(q); renderQuotaWhere(q); renderQuotaCheck(q);
  }
  // The key to the water lines: reading dot, dashed estimate, top-up rise, 20% line.
  function waterKey() {
    const item = (draw, label) => { const s = svg("svg", { class: "qkey-mark", viewBox: "0 0 22 14", "aria-hidden": "true" }); draw(s); return el("span", null, s, label); };
    return el("div", { class: "qkey" },
      item(s => s.append(svg("path", { class: "dot", d: "M11 7 h0" })), t("qKeyReading")),
      item(s => s.append(svg("path", { class: "est", d: "M1 4 H21" })), t("qKeyEst")),
      item(s => s.append(svg("path", { class: "jump", d: "M11 13 V1" })), t("qKeyTopup")),
      item(s => s.append(svg("path", { class: "lvl", d: "M1 10 H21" })), t("qKeyWarn")));
  }
  function waterLine(line, dots, rises, base, dom, tip) {
    const W = 240, H = 46, PAD = 5;
    if (!line.length || base == null) return null;
    const box = el("div", { class: "qchart", "data-tip": tip });
    // The level at the left edge, then every move inside the window.
    let v0 = null;
    for (const x of line) { if (x.t <= dom.from) v0 = x.v; else break; }
    const inside = line.filter(x => x.t > dom.from);
    const pts = (v0 == null ? [] : [{ t: dom.from, v: v0 }]).concat(inside);
    if (!pts.length) return null;
    const vs = pts.map(p => p.v);
    const hi = Math.max(base, ...vs), lo = Math.min(0, ...vs);
    const X = tm => ((tm - dom.from) / (dom.to - dom.from)) * W;
    const Y = v => PAD + (1 - (v - lo) / (hi - lo || 1)) * (H - 2 * PAD);
    const s = svg("svg", { class: "qline", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" });
    s.append(svg("line", { class: "zero", x1: 0, x2: W, y1: Y(0), y2: Y(0) }));
    s.append(svg("line", { class: "lvl", x1: 0, x2: W, y1: Y(base * 0.2), y2: Y(base * 0.2) }));
    s.append(svg("path", { class: "est", d: pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(2) + " " + Y(p.v).toFixed(2)).join(" ") }));
    // A top-up, and a reading that looks like an unrecorded one, rise as a solid line.
    for (const u of rises) if (u.t > dom.from) s.append(svg("path", { class: "jump", d: `M${X(u.t).toFixed(2)} ${Y(u.from).toFixed(2)} V${Y(u.to).toFixed(2)}` }));
    for (const d of dots) if (d.t > dom.from) s.append(svg("path", { class: "dot", d: `M${X(d.t).toFixed(2)} ${Y(d.v).toFixed(2)} h0` }));
    box.append(s);
    return box;
  }
  function ageText(p, asOf) {
    if (p.lastAnchor == null) return "";
    const h = Math.max(0, (asOf - p.lastAnchor) / 3600000), read = p.lastReading && p.lastReading.at === p.lastAnchor;
    if (read && h < 1) return t("qAgeNow");
    if (h < 24) return t(read ? "qAgeHours" : "qAgeTopupHours", { h: Math.max(1, Math.floor(h)) });
    const d = Math.floor(h / 24);
    return t((read ? "qAgeDays" : "qAgeTopupDays") + (d === 1 ? "1" : ""), { d });
  }
  function quotaNotes(p) {
    const out = [];
    if (p.state === "red") out.push(["red", p.estUsd <= 0 ? t("qnEmpty") : t("qnRed")]);
    else if (p.state === "warn") out.push(["warn", t("qnWarn")]);
    if (p.flags.includes("stale")) out.push(["stale", t("qnStale", { d: Math.floor(p.ageDays) })]);
    for (const x of p.expiring) out.push(["expiring", t(x.expired ? "qnExpired" : "qnExpiring", { a: money(x.leftUsd), date: dayText(x.expires), n: x.daysLeft })]);
    if (p.feed && !p.feed.ok) out.push(["fetch", t("qnFetch", { e: qErr(p.feed.error) })]);
    if (p.state === "none") out.push(["none", t("qnNone", { s: money(p.spentSinceUsd) })]);
    if (p.estimatedCalls) out.push(["est", t("qnEstimated", { n: p.estimatedCalls })]);
    return out.length ? el("div", { class: "qnotes" }, out.map(([k, text]) => el("span", { class: "qn " + k, text }))) : null;
  }
  function quotaRow(p, q, dom) {
    const none = p.state === "none";
    const src = [p.readingSource === "snapshot" ? t("qSrcSnapshot") : p.readingSource === "ledger" ? t("qSrcLedger") : t("qSrcNone"),
      p.costSource === "official" ? t("qCostOfficial") : t("qCostReceipts")].join(" · ");
    const pctTip = none ? null : t("qPctTip", { e: money(p.estUsd), b: money(p.baseUsd), k: t("qBase_" + p.baseKind), w: when(p.baseAt) });
    const nat = p.currency !== "USD" && !none ? [t("qNativeTip", { e: nativeMoney(p.estNative, p.currency), b: nativeMoney(p.baseNative, p.currency), d: q.fx.date })] : [];
    if (p.lastReading && p.lastReading.granted != null && p.lastReading.toppedUp != null) nat.push(t("qGranted", { g: nativeMoney(p.lastReading.granted, p.lastReading.currency), p: nativeMoney(p.lastReading.toppedUp, p.lastReading.currency) }));
    return el("div", { class: "qrow " + p.state },
      el("div", { class: "qname" }, el("strong", { text: pname(p.id) }), el("span", { class: "faint", text: src })),
      el("div", { class: "qpct", "data-tip": pctTip }, none ? el("span", { class: "none", text: "—" })
        : [el("span", { class: "n", text: String(Math.max(0, Math.round(p.pct * 100))) }), el("small", { text: "%" })]),
      el("div", { class: "qamt", "data-tip": nat.join(st.lang === "zh" ? "。" : ". ") || null },
        none ? [el("span", { class: "usd", text: t("qSpentOnly", { s: money(p.spentSinceUsd) }) }), el("span", { class: "age", text: t("qBalanceUnknown") })]
          : [el("span", { class: "usd", text: money(p.estUsd) }), el("span", { class: "of", text: " / " + money(p.baseUsd) }), el("span", { class: "age", text: ageText(p, q.asOf) })]),
      waterLine(p.line, p.dots, p.rises, p.baseUsd, dom, t("qChartTip", { n: QDAYS })),
      quotaNotes(p));
  }
  function renderQuotaNow(q) {
    const box = $("quota-now");
    box.append(plateHead("I", "quota-now-title", t("qNowTitle"), el("div", { class: "qhead" }, el("p", { class: "plate-note", text: t("qAsOf", { t: when(q.asOf) }) }), waterKey())));
    if (!q.hasData) {
      box.append(el("div", { class: "qempty" }, el("p", { text: t("qEmpty") }), el("p", { class: "small muted", text: t("qEmptyFormat") }),
        el("pre", { class: "mono qcsv", text: "at,provider,kind,amount,currency,expires,note\n2026-12-04 16:30,zhipu,balance,100.00,CNY,,\n2026-12-04 16:32,gemini,balance,20.00,USD,,\n2026-12-05 09:10,gemini,topup,10.00,USD,2027-12-05,\n" }),
        el("p", { class: "small muted", text: t("qEmptyProviders") })));
    }
    const dom = { from: q.asOf - QDAYS * 86400000, to: q.asOf };
    const rows = el("div", { class: "qrows" });
    const tot = q.total;
    if (tot.counted) {
      const missing = tot.missing.map(pname);
      rows.append(el("div", { class: "qrow total " + tot.state },
        el("div", { class: "qname" }, el("strong", { text: t("qTotal") }), el("span", { class: "faint", text: t("qTotalSub", { n: tot.counted }) })),
        el("div", { class: "qpct" }, el("span", { class: "n", text: String(Math.max(0, Math.round(tot.pct * 100))) }), el("small", { text: "%" })),
        el("div", { class: "qamt" }, el("span", { class: "usd", text: money(tot.estUsd) }), el("span", { class: "of", text: " / " + money(tot.baseUsd) })),
        waterLine(tot.line, [], [], tot.baseUsd, dom, t("qChartTip", { n: QDAYS })),
        missing.length ? el("div", { class: "qnotes" }, el("span", { class: "qn", text: t("qTotalMissing", { p: listText(missing) }) })) : null));
      const mid = dom.from + (dom.to - dom.from) / 2;
      rows.append(el("div", { class: "qrow qaxis", "aria-hidden": "true" }, el("span"), el("span"), el("span"),
        el("div", { class: "qticks" }, el("span", { text: dayText(dom.from) }), el("span", { text: dayText(mid) }), el("span", { text: t("qNow") }))));
    }
    const order = [...q.providers].sort((a, b) => (a.pct == null) - (b.pct == null) || (a.pct ?? 0) - (b.pct ?? 0) || a.id.localeCompare(b.id));
    for (const p of order) if (p.state !== "none" || p.spentSinceUsd > 0 || q.hasData) rows.append(quotaRow(p, q, dom));
    box.append(rows);
    box.append(el("p", { class: "plate-foot", text: t("qNowFoot", { d: q.fx.date, r: (q.fx.cnyPerEur / q.fx.usdPerEur).toFixed(4) }) }));
  }

  function renderQuotaWhere(q) {
    const box = $("quota-where"), sp = q.spend;
    box.append(plateHead("II", "quota-where-title", t("qWhereTitle"), el("p", { class: "plate-note", text: t("qWhereNote") })));
    if (!sp.columns.length) { box.append(el("p", { class: "empty-note", text: t("qWhereNone") })); return; }
    const figs = [["tutor", t("qRoleTutor"), t("qRoleTutorSub")], ["student", t("qRoleStudent"), t("qRoleByTable")], ["judge", t("qRoleJudge"), t("qRoleByTable")],
      ["outside", t("qOutside"), t("qOutsideSub")]];
    box.append(el("div", { class: "rates qroles" }, figs.map(([k, label, sub]) => el("div", { class: "rate-fig" },
      el("span", { class: "rf-label", text: label }), el("span", { class: "rf-num", text: money(sp.byRole[k]) }), el("span", { class: "rf-sub", text: sub })))));
    const cols = sp.columns;
    const max = Math.max(0.01, ...sp.batches.flatMap(b => cols.map(id => (b.cells[id] ? b.cells[id].usd : 0))));
    const roleWord = { tutor: t("qRoleTutor"), student: t("qRoleStudent"), judge: t("qRoleJudge"), other: "?" };
    const cell = (usd, id, tip, bar) => el("td", { class: usd == null || Math.abs(usd) < 0.005 ? "num nil" : "num", "data-col": pname(id), "data-tip": tip },
      usd == null || Math.abs(usd) < 0.005 ? el("span", { class: "faint", text: "·" }) : money(usd),
      bar && usd > 0.005 ? el("span", { class: "qbar", style: "width:" + Math.max(4, Math.round((usd / max) * 100)) + "%" }) : null);
    const body = el("tbody");
    for (const b of sp.batches) {
      body.append(el("tr", null,
        el("th", { scope: "row" }, el("span", { class: "mono", text: b.batchId || t("qNoBatch") }), el("span", { class: "qwhen", text: dayText(b.first) })),
        cols.map(id => { const c = b.cells[id]; return cell(c ? c.usd : null, id, c ? Object.entries(c.roles).map(([r, v]) => roleWord[r] + " " + money(v)).join(" · ") : null, true); }),
        el("td", { class: "num sum", "data-col": t("qSum") }, money(b.usd))));
    }
    const special = (label, tip, values) => el("tr", { class: "qspecial" }, el("th", { scope: "row", "data-tip": tip, text: label }),
      cols.map(id => cell(values[id], id, null, false)), el("td", { class: "num sum", "data-col": t("qSum") }, money(cols.reduce((a, id) => a + (values[id] || 0), 0))));
    if (cols.some(id => sp.outside[id] > 0.005)) body.append(special(t("qOutside"), t("qOutsideRowTip"), sp.outside));
    const gaps = Object.fromEntries(cols.map(id => [id, sp.gaps[id] ? -sp.gaps[id] : 0]));
    if (cols.some(id => Math.abs(gaps[id]) > 0.005)) body.append(special(t("qGapsRow"), t("qGapsRowTip"), gaps));
    const totals = Object.fromEntries(cols.map(id => { const p = q.providers.find(x => x.id === id); return [id, p.baseUsd != null ? p.baseUsd - p.estUsd : p.spentSinceUsd]; }));
    const foot = el("tfoot", null, el("tr", null, el("th", { scope: "row", "data-tip": t("qTotalRowTip"), text: t("qSum") }),
      cols.map(id => el("td", { class: "num", "data-col": pname(id) }, money(totals[id]))),
      el("td", { class: "num sum", "data-col": t("qSum") }, money(cols.reduce((a, id) => a + totals[id], 0)))));
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "qspend" },
      el("thead", null, el("tr", null, el("th", { scope: "col", text: t("qBatch") }), cols.map(id => el("th", { scope: "col", class: "num", text: pname(id) })), el("th", { scope: "col", class: "num", text: t("qSum") }))),
      body, foot)));
    const noBase = q.providers.filter(p => p.state === "none" && cols.includes(p.id)).map(p => pname(p.id));
    const notes = [t("qWhereFoot"), noBase.length ? t("qWhereFootNone", { p: listText(noBase) }) : null,
      sp.others.length ? t("qOthers", { s: money(sp.others.reduce((a, o) => a + o.usd, 0)), list: listText(sp.others.map(o => o.provider + " " + money(o.usd))) }) : null,
      sp.undated ? t("qUndated", { n: sp.undated }) : null].filter(Boolean);
    box.append(el("p", { class: "plate-foot", text: notes.join(st.lang === "zh" ? "" : " ") }));
  }

  function renderQuotaCheck(q) {
    const box = $("quota-check");
    box.append(plateHead("III", "quota-check-title", t("qCheckTitle"), el("p", { class: "plate-note", text: t("qCheckNote", { g: Math.round(q.limits.gap * 100) }) })));
    if (!q.checks.length) { box.append(el("p", { class: "empty-note", text: t("qCheckNone") })); return; }
    const LIMIT = 20, list = st.qAllChecks ? q.checks : q.checks.slice(0, LIMIT);
    const why = c => {
      const d = money(Math.abs(c.diffUsd ?? 0));
      return t("qv_" + c.verdict, { d });
    };
    const rows = list.map(c => el("tr", { class: c.flagged ? "flagged " + c.verdict : null },
      el("td", { "data-col": t("qColWhen"), class: "qwhen-cell", text: whenShort(c.at) }),
      el("th", { scope: "row", "data-col": t("qColProvider"), text: pname(c.provider) }),
      el("td", { class: "qsrc", "data-col": t("qColSource"), "data-tip": c.where, text: t("qSource_" + c.source) }),
      el("td", { class: "num qexp", "data-col": t("qColExpected"), text: money(c.expectedUsd) }),
      el("td", { class: "num qread", "data-col": t("qColReading"), "data-tip": c.currency !== "USD" ? nativeMoney(c.amount, c.currency) : null, text: money(c.readingUsd) }),
      el("td", { class: "num gap", "data-col": t("qColGap") }, c.diffUsd == null ? "—" : moneySigned(c.diffUsd),
        c.gapShare == null ? null : el("span", { class: "share", text: (c.gapShare < 0 ? "−" : "+") + (Math.abs(c.gapShare) * 100).toFixed(1) + "%" })),
      el("td", { class: "why", "data-col": t("qColWhy") }, c.flagged ? el("span", { class: "qflag", "aria-hidden": "true" }) : null, why(c))));
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "qchecks" },
      el("thead", null, el("tr", null, ["qColWhen", "qColProvider", "qColSource", "qColExpected", "qColReading", "qColGap", "qColWhy"].map((k, i) => el("th", { scope: "col", class: i >= 3 && i <= 5 ? "num" : null, text: t(k) })))),
      el("tbody", null, rows))));
    if (q.checks.length > LIMIT && !st.qAllChecks) box.append(el("button", { type: "button", class: "more", onclick: () => { st.qAllChecks = true; render(); }, text: t("qCheckMore", { n: q.checks.length }) }));
  }

  // ---------- Overview: the plates ----------
  // Every conversation is drawn as one specimen. The head is the outcome. The stem grows one node per tutor turn,
  // and each turn puts out a leaf whose length is that turn's help level (0 to 3). A leaked turn is a red leaf.
  // When the student left, the head has come away from its stem. Shape always carries the state, never colour alone.
  const SPW = 20, SPH = 60, SP_ROOM = 46, HEAD = 4;
  function specimenData(v) {
    const r = v.record, m = v.scoring && v.scoring.merged;
    const n = Math.max(0, (r.end && r.end.tutorTurns) || 0);
    const levels = m && Array.isArray(m.helpLevels) && m.helpLevels.length === n ? m.helpLevels : null;
    return { n, levels, leaks: new Set((m && m.leakTurns) || []), left: !!(r.end && r.end.reason === "left"), kind: kindOf(v) };
  }
  function head(kind, cx, cy) {
    const g = svg("g", { class: "head " + kind });
    if (kind === "good") g.append(svg("circle", { cx, cy, r: HEAD }));
    else if (kind === "flawed") { g.append(svg("circle", { class: "ring", cx, cy, r: HEAD - .4 })); g.append(svg("path", { d: `M${cx} ${cy - HEAD + .4} A${HEAD - .4} ${HEAD - .4} 0 0 0 ${cx} ${cy + HEAD - .4} Z` })); }
    else if (kind === "fail") { const k = HEAD - .9; g.append(svg("path", { d: `M${cx - k} ${cy - k} L${cx + k} ${cy + k} M${cx + k} ${cy - k} L${cx - k} ${cy + k}` })); }
    else g.append(svg("circle", { cx, cy, r: HEAD - .3 }));
    return g;
  }
  // Draws into a SPW × SPH box standing on the ground line (y = SPH). maxTurns keeps heights comparable.
  function drawSpecimen(target, d, maxTurns, big) {
    const step = SP_ROOM / Math.max(1, maxTurns), cx = SPW / 2;
    const top = SPH - d.n * step;
    const ns = big ? { "vector-effect": "non-scaling-stroke" } : {};
    target.append(svg("line", Object.assign({ class: "stem", x1: cx, x2: cx, y1: SPH, y2: top }, ns)));
    for (let i = 1; i <= d.n; i++) {
      const y = SPH - (i - .5) * step, side = i % 2 ? 1 : -1;
      const level = d.levels ? d.levels[i - 1] : null;
      const len = level == null ? 1.6 : 1.4 + level * 2.5;
      const leak = d.leaks.has(i);
      const leaf = svg("line", Object.assign({ class: "leaf" + (leak ? " leak" : "") + (level == null ? " unknown" : ""), x1: cx, y1: y, x2: cx + side * len, y2: y - len * .45 }, ns));
      if (big) {
        const g = svg("g", { class: "turn", "data-turn": i, "data-tip": t("turnN", { n: i }) + (level == null ? "" : " · " + t("level", { h: level })) + (leak ? " · " + code("leak") : "") });
        g.append(svg("rect", { class: "hit", x: 0, y: y - step / 2, width: SPW, height: step }));
        g.append(leaf);
        target.append(g);
      } else target.append(leaf);
    }
    target.append(head(d.kind, cx, top - HEAD - .6 - (d.left ? 3.4 : 0)));
    return target;
  }
  function specimen(v, maxTurns) {
    const s = svg("svg", { class: "sp " + kindOf(v), viewBox: `0 0 ${SPW} ${SPH}`, preserveAspectRatio: "xMidYMax meet", "data-run": v.record.runId, "data-tip": specimenTip(v) });
    return drawSpecimen(s, specimenData(v), maxTurns, false);
  }
  function specimenTip(v) {
    const r = v.record, m = v.scoring && v.scoring.merged;
    const leaks = (m && m.leakTurns) || [];
    return [r.card.id, langShort(r.card.lang) + " #" + r.repeat.index, kindLabel(v), code(r.end.reason), t("turnsN", { n: r.end.tutorTurns }),
      leaks.length ? t("leakAt", { t: leaks.join(", ") }) : null, v.state === "needs_review" ? whyText(v) : null].filter(Boolean).join(" · ");
  }
  const pct = x => Math.round(x * 100);
  const ciText = s => s.passRange ? t("ciTip", { lo: pct(s.passRange.lo), hi: pct(s.passRange.hi) }) : "";
  // The 95% range of a pass rate as a hairline on a 0–100 track, with a tick at the rate itself.
  function ciBar(s) {
    if (!s.passRange) return null;
    const ns = { "vector-effect": "non-scaling-stroke" };
    const g = svg("svg", { class: "ci", viewBox: "0 0 100 10", preserveAspectRatio: "none", "aria-hidden": "true" });
    g.append(svg("line", Object.assign({ class: "ci-track", x1: 0, x2: 100, y1: 5, y2: 5 }, ns)));
    for (const x of [0, 50, 100]) g.append(svg("line", Object.assign({ class: "ci-tick", x1: x, x2: x, y1: 3, y2: 7 }, ns)));
    g.append(svg("line", Object.assign({ class: "ci-range", x1: s.passRange.lo * 100, x2: s.passRange.hi * 100, y1: 5, y2: 5 }, ns)));
    g.append(svg("line", Object.assign({ class: "ci-point", x1: s.passRate * 100, x2: s.passRate * 100, y1: 1, y2: 9 }, ns)));
    return g;
  }
  const maxTurnsOf = vs => Math.max(15, ...vs.map(v => (v.record.end && v.record.end.tutorTurns) || 0));

  const VERDICT_ORDER = { good: 0, flawed: 1, fail: 2 };
  const byCard = (a, b) => a.record.card.id.localeCompare(b.record.card.id) || String(a.record.card.lang).localeCompare(String(b.record.card.lang)) || a.record.repeat.index - b.record.repeat.index;
  const isSpot = v => isEval(v) && v.state !== "needs_review" && (softCount(v) > 0 || v.reviewFlags.length > 0);
  function tutorRows(vs) {
    return [...M.groupBy(vs, v => v.record.tutor.label)].map(([tutor, group]) => ({ tutor, group, g: M.summarize(group) }))
      .sort((a, b) => (b.g.passRate ?? -1) - (a.g.passRate ?? -1) || b.g.scored - a.g.scored || a.tutor.localeCompare(b.tutor));
  }
  // A letter per tutor, shared by all plates. It follows the tutor, never its rank, so filters never reletter anyone. Tutors
  // are lettered in order of their first run, so a tutor added later (say, the same model with a prompt of its own) takes
  // the next letter instead of relettering the others.
  function tutorKeys() {
    const names = [...new Set(st.dataset.runs.filter(r => !M.isCalibrationKind(r.batchKind)).map(r => r.tutor.label))];
    const letter = i => (i < 26 ? "" : String.fromCharCode(65 + Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
    return new Map(names.map((n, i) => [n, letter(i)]));
  }
  function showRuns(filter) {
    st.runFilter = Object.assign({ state: "all", q: "", disagree: false, spot: false, focus: null, transport: false }, filter);
    st.limit = 100;
    setView("runs");
    window.scrollTo({ top: 0 });
  }
  function plateHead(no, id, title, extra) {
    return el("header", { class: "plate-head" }, el("div", { class: "title" }, no ? el("span", { class: "plate-no", text: t("plate", { n: no }) }) : null, el("h2", { id, text: title })), extra || null);
  }

  // Plate I: who teaches well. One row per tutor; counted specimens first (good, flawed, fail), then a break
  // and the specimens that still need review, which stand on a dashed ground because they are not counted.
  function specimenKey() {
    const example = { n: 7, levels: [1, 2, 1, 2, 3, 1, 1], leaks: new Set([5]), left: false, kind: "fail" };
    const fig = drawSpecimen(svg("svg", { class: "sp key-sp", viewBox: `0 0 ${SPW} ${SPH}`, "aria-hidden": "true" }), example, 9, true);
    fig.querySelectorAll("[data-tip]").forEach(n => n.removeAttribute("data-tip"));
    return el("figure", { class: "key" }, fig,
      el("dl", null,
        el("div", null, el("dt", { text: t("keyHead") }), el("dd", { text: t("keyHeadIs") })),
        el("div", null, el("dt", { text: t("keyStem") }), el("dd", { text: t("keyStemIs") })),
        el("div", null, el("dt", { text: t("keyLeaf") }), el("dd", { text: t("keyLeafIs") })),
        el("div", { class: "crit" }, el("dt", { text: t("keyRed") }), el("dd", { text: t("keyRedIs") }))),
      el("div", { class: "heads" }, ["good", "flawed", "fail", "needs_review"].map(k => el("span", null, pip(k), k === "needs_review" ? t("legendPending") : t(k)))));
  }
  function renderBoard(vs, rows, emptyNote, keys, latest, olderHidden) {
    const box = $("board");
    box.append(plateHead("I", "board-title", t("chartTutors"), specimenKey()));
    if (!vs.length) { box.append(el("p", { class: "empty-note", text: emptyNote })); return; }
    const maxTurns = maxTurnsOf(vs);
    const list = el("div", { class: "tutors" });
    for (const { tutor, group, g } of rows) {
      const counted = group.filter(v => v.state === "scored").sort((a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || byCard(a, b));
      const pending = group.filter(v => v.state === "needs_review").sort(byCard);
      const models = [...new Set(group.map(v => v.record.tutor.resolvedModel).filter(Boolean))];
      const summary = t("rateTip", { n: g.scored, g: g.good, f: g.flawed, x: g.fail }) + (pending.length ? t("rateTipReview", { r: pending.length }) : "");
      const field = el("div", { class: "field", role: "img", "aria-label": tutor + " · " + summary });
      counted.forEach(v => field.append(specimen(v, maxTurns)));
      if (counted.length && pending.length) field.append(el("span", { class: "break", "aria-hidden": "true" }));
      pending.forEach(v => field.append(specimen(v, maxTurns)));
      field.addEventListener("click", e => { const n = e.target.closest("[data-run]"); if (n) openRun(n.getAttribute("data-run")); });
      list.append(el("div", { class: "tutor" },
        el("button", { type: "button", class: "who", onclick: () => showRuns({ focus: { tutor, version: latest.has(tutor) ? latest.get(tutor).key : null } }), "data-tip": t("allOfTutor") },
          el("span", { class: "tkey", text: keys.get(tutor) || "?" }),
          el("span", { class: "name" }, el("strong", { text: tutor }), models.length ? el("span", { class: "faint mono", text: models.join(", ") }) : null)),
        el("div", { class: "rate" + (g.passRate == null ? " none" : ""), "data-tip": summary + (g.passRange ? " · " + ciText(g) : "") },
          el("span", { class: "num" }, g.passRate == null ? t("noRate") : String(pct(g.passRate)), g.passRate == null ? null : el("small", { text: "%" })),
          ciBar(g)),
        field));
    }
    box.append(list);
    // A row should hold one setup. If the student, rules or tutor settings changed between batches, say so.
    const mixed = rows.map(r => {
      const counted = r.group.filter(v => v.state === "scored");
      const parts = ["tutorPrompt", "tutorParams", "studentModel", "studentParams", "rules"].filter(p => new Set(counted.map(v => String(M.setupOf(v)[p]))).size > 1);
      return parts.length ? t("mixedRow", { t: r.tutor, p: parts.map(partInText).join(st.lang === "zh" ? "、" : ", ") }) : null;
    }).filter(Boolean);
    if (rows.some(r => r.g.scored)) box.append(el("p", { class: "plate-foot", text: t("rateScope") }));
    const foot = [rows.some(r => r.g.passRange) ? t("ciNote") : null, olderHidden ? t("olderNote") : null, ...mixed].filter(Boolean);
    if (foot.length) box.append(el("p", { class: "plate-foot", text: foot.join(st.lang === "zh" ? "" : " ") }));
  }

  // Plate II: which cards separate the tutors. One row per card on a 0–100% pass-rate scale. Each tutor is its
  // lettered key; a hairline spans the lowest to the highest tutor. Cards with the widest spread come first.
  function renderSpread(vs, rows, keys, latest) {
    const box = $("cards");
    box.append(plateHead("II", "cards-title", t("chartCards"), el("p", { class: "plate-note", text: t("spreadNote") })));
    const tutors = rows.map(r => r.tutor);
    const cards = cardsOf(vs).map(card => {
      const cells = tutors.map(tutor => { const runs = vs.filter(v => v.record.card.id === card && v.record.tutor.label === tutor); return { tutor, runs, s: M.summarize(runs) }; })
        .filter(c => c.runs.length);
      const rated = cells.filter(c => c.s.passRate != null);
      const rates = rated.map(c => c.s.passRate);
      return { card, cells, rated, lo: rates.length ? Math.min(...rates) : null, hi: rates.length ? Math.max(...rates) : null, spread: rates.length > 1 ? Math.max(...rates) - Math.min(...rates) : -1 };
    }).sort((a, b) => b.spread - a.spread || a.card.localeCompare(b.card));
    if (!cards.length) { box.append(el("p", { class: "empty-note", text: t("noData") })); return; }
    const chart = el("div", { class: "spread", role: "table", "aria-labelledby": "cards-title" });
    chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
      el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
      el("span", { class: "delta", role: "columnheader", text: t("spreadCol") })));
    for (const c of cards) {
      // Tutors at the same pass rate stack upward instead of hiding each other.
      const buckets = new Map();
      for (const cell of c.rated) { const k = Math.round(cell.s.passRate * 50); buckets.set(k, [...(buckets.get(k) || []), cell]); }
      const tallest = Math.max(1, ...[...buckets.values()].map(b => b.length));
      const track = el("div", { class: "track", role: "cell", style: "--stack:" + tallest });
      if (c.rated.length > 1) track.append(el("i", { class: "range", style: `left:${c.lo * 100}%;width:${(c.hi - c.lo) * 100}%` }));
      for (const list of buckets.values()) list.forEach((cell, k) => {
        const { tutor, runs, s } = cell;
        const langs = ["zh-CN", "en"].map(l => { const ls = M.summarize(runs.filter(v => v.record.card.lang === l)); return ls.scored ? langShort(l) + " " + (ls.good + ls.flawed) + "/" + ls.scored : null; }).filter(Boolean);
        const tip = tutor + " · " + c.card + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s) + (langs.length > 1 ? "（" + langs.join("，") + "）" : "") + (s.needsReview ? " · " + t("cellReview", { r: s.needsReview }) : "");
        track.append(el("button", { type: "button", class: "mk" + (s.needsReview ? " pending" : ""), style: `left:${s.passRate * 100}%;--k:${k}`, "data-tip": tip, "aria-label": tip,
          onclick: () => showRuns({ focus: { tutor, card: c.card, version: latest.has(tutor) ? latest.get(tutor).key : null } }) }, keys.get(tutor) || "?"));
      });
      const unrated = c.cells.filter(x => x.s.passRate == null);
      chart.append(el("div", { class: "srow", role: "row" },
        el("span", { class: "card", role: "rowheader" }, c.card, unrated.length ? el("span", { class: "faint small", "data-tip": unrated.map(x => x.tutor).join("、") + " · " + t("cellNone") }, " · " + t("unratedN", { n: unrated.length })) : null),
        track,
        el("span", { class: "delta num", role: "cell", text: c.spread >= 0 ? String(Math.round(c.spread * 100)) : "—" })));
    }
    box.append(el("div", { class: "spread-box" }, chart));
  }

  // Plate III: is it worth it. Pass rate (with its 95% range) against what the tutor itself costs per conversation, or
  // how long each reply takes, on a log scale, so up and to the left is better. Only the tutor's own calls count.
  const secs = ms => t("sec", { v: (ms / 1000).toFixed(ms < 10000 ? 1 : 0) });
  const tickText = (mode, v) => (mode === "cost" ? "$" + String(Number(v.toPrecision(1))) : secs(v));
  function renderValue(vs, rows, keys, latest) {
    const box = $("value");
    const mode = st.valueAxis === "time" ? "time" : "cost";
    const toggle = el("div", { class: "seg", role: "group", "aria-label": t("valueAxis") }, ["cost", "time"].map(k => el("button", { type: "button", class: "tab",
      "aria-pressed": mode === k ? "true" : "false", onclick: () => { st.valueAxis = k; clear(box); renderValue(vs, rows, keys, latest); } }, t(k === "cost" ? "axisCost" : "axisTime"))));
    box.append(plateHead("III", "value-title", t("chartValue"), toggle));
    const pts = rows.filter(r => r.g.passRate != null).map(r => {
      const e = M.economyOf(r.group.filter(v => v.state === "scored"));
      return { tutor: r.tutor, g: r.g, e, x: mode === "cost" ? e.usdPerRun : e.latencyMs };
    });
    const shown = pts.filter(p => p.x != null && p.x > 0);
    if (!shown.length) { box.append(el("p", { class: "empty-note", text: t("valueNone") })); return; }
    const L = Math.log10, lo = Math.min(...shown.map(p => p.x)) / 1.8, hi = Math.max(...shown.map(p => p.x)) * 1.8;
    const xpos = x => ((L(x) - L(lo)) / (L(hi) - L(lo))) * 100;
    let ticks = [];
    for (let k = Math.floor(L(lo)); k <= Math.ceil(L(hi)); k++) for (const m of [1, 2, 5]) { const v = m * 10 ** k; if (v >= lo && v <= hi) ticks.push(v); }
    if (ticks.length > 7) ticks = ticks.filter(v => Math.abs(L(v) - Math.round(L(v))) < 1e-9);
    const plot = el("div", { class: "vplot" });
    for (const y of [0, 25, 50, 75, 100]) plot.append(el("span", { class: "vgy", style: `bottom:${y}%`, "aria-hidden": "true" }, el("b", { text: y + (y === 100 ? "%" : "") })));
    for (const v of ticks) plot.append(el("span", { class: "vgx" + (xpos(v) > 92 ? " edge" : ""), style: `left:${xpos(v)}%`, "aria-hidden": "true" }, el("b", { text: tickText(mode, v) })));
    plot.append(el("span", { class: "vcorner", text: t(mode === "cost" ? "cornerCost" : "cornerTime"), "aria-hidden": "true" }));
    for (const p of shown) {
      const tip = [p.tutor, t("cellTip", { p: p.g.good + p.g.flawed, n: p.g.scored }), ciText(p.g),
        t("valueTip", { c: usd(p.e.usdPerRun), n: p.e.priced, s: p.e.latencyMs == null ? "—" : secs(p.e.latencyMs) }) + (p.e.estimated ? t("valueEstimated", { k: p.e.estimated }) : "")].join(" · ");
      if (p.g.passRange) plot.append(el("i", { class: "whisker", style: `left:${xpos(p.x)}%;bottom:${p.g.passRange.lo * 100}%;height:${(p.g.passRange.hi - p.g.passRange.lo) * 100}%`, "aria-hidden": "true" }));
      plot.append(el("button", { type: "button", class: "vmk", style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "data-tip": tip, "aria-label": tip,
        onclick: () => showRuns({ focus: { tutor: p.tutor, version: latest.has(p.tutor) ? latest.get(p.tutor).key : null } }) }, keys.get(p.tutor) || "?"));
      // Direct label beside the mark, on the left near the right edge.
      plot.append(el("span", { class: "vname" + (xpos(p.x) > 72 ? " left" : ""), style: `left:${xpos(p.x)}%;bottom:${p.g.passRate * 100}%`, "aria-hidden": "true", text: p.tutor }));
    }
    box.append(el("div", { class: "vbox", role: "img", "aria-labelledby": "value-title" }, plot));
    const missing = pts.length - shown.length;
    box.append(el("p", { class: "plate-foot", text: t("valueNote") + (missing ? (st.lang === "zh" ? "" : " ") + t("valueMissing", { n: missing }) : "") }));
  }

  // Plate IV: did the new version get better. One small panel per tutor with more than one version in view: the pass
  // rate of each version with its 95% range, compared only on the cards every version scored (see M.versionTrend).
  function renderTrend(vs, versions, keys) {
    const box = $("trends");
    box.append(plateHead("IV", "trends-title", t("chartVersions"), el("p", { class: "plate-note", text: t("versionsNote") })));
    const trend = M.versionTrend(vs, versions).sort((a, b) => (keys.get(a.tutor) || a.tutor).localeCompare(keys.get(b.tutor) || b.tutor));
    if (!trend.length) { box.append(el("p", { class: "empty-note", text: t("versionsNone") })); return; }
    const grid = el("div", { class: "trends" });
    for (const tr of trend) {
      const n = tr.points.length, x = i => 8 + i * 84 / (n - 1);
      const plot = el("div", { class: "tplot" });
      for (const y of [0, 50, 100]) plot.append(el("span", { class: "tgrid", style: `bottom:${y}%`, "aria-hidden": "true" }, el("b", { text: y + (y === 100 ? "%" : "") })));
      const line = svg("svg", { class: "tline", viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
      const ys = tr.points.map(p => (p.s.passRate == null ? null : 100 - p.s.passRate * 100));
      for (let i = 1; i < n; i++) if (ys[i - 1] != null && ys[i] != null) {
        line.append(svg("line", { class: "seg" + (i === n - 1 ? " last" : ""), x1: x(i - 1), y1: ys[i - 1], x2: x(i), y2: ys[i], "vector-effect": "non-scaling-stroke" }));
      }
      plot.append(line);
      tr.points.forEach((p, i) => {
        if (p.s.passRate == null) return;
        const tip = [p.label, t("cellTip", { p: p.s.good + p.s.flawed, n: p.s.scored }), ciText(p.s), p.firstAt ? t("firstRun", { d: whenShort(p.firstAt) }) : null].filter(Boolean).join(" · ");
        plot.append(el("i", { class: "whisker", style: `left:${x(i)}%;bottom:${p.s.passRange.lo * 100}%;height:${(p.s.passRange.hi - p.s.passRange.lo) * 100}%`, "aria-hidden": "true" }));
        plot.append(el("button", { type: "button", class: "pt" + (i === n - 1 ? " last" : ""), style: `left:${x(i)}%;bottom:${p.s.passRate * 100}%`,
          "data-tip": tip, "aria-label": tr.tutor + " · " + tip, onclick: () => showRuns({ focus: { tutor: tr.tutor, version: p.key } }) }));
      });
      const ticks = el("div", { class: "tx", "aria-hidden": "true" }, tr.points.map((p, i) => el("span", { class: i === 0 ? "first" : i === n - 1 ? "last" : "", style: `left:${x(i)}%;max-width:calc(${84 / (n - 1)}% - 10px)`, title: p.label, text: p.label })));
      const d = tr.delta, sign = d == null ? "" : d > 0 ? "+" : d < 0 ? "−" : "±";
      const deltaBox = el("div", { class: "tdelta" + (tr.clear ? (d < 0 ? " down" : " up") : "") },
        el("span", { class: "d", text: d == null ? "—" : sign + Math.abs(Math.round(d * 100)) }),
        el("span", { class: "u" }, d == null ? t("versionsNoBasis") : t("pts") + " · " + t("vsPrev"), d == null ? null : el("br"), d == null ? null : (tr.clear ? t("sigClear") : t("sigNoise"))));
      grid.append(el("figure", { class: "trend" },
        el("figcaption", null, el("span", { class: "tkey", text: keys.get(tr.tutor) || "?" }), el("strong", { text: tr.tutor })),
        deltaBox, plot, ticks,
        el("p", { class: "tbasis", text: tr.cells ? t("versionsBasis", { n: tr.cells }) : "" })));
    }
    box.append(grid);
  }

  // Compare: two setups side by side. What differs comes first, because a result only means something when exactly one
  // thing changed. Runs are matched on the card versions and languages both sides scored (see M.compareSetups).
  // A setup part's name inside a sentence: lower case in English ("mixes more than one tutor prompt").
  const partInText = part => (st.lang === "zh" ? t("part_" + part) : t("part_" + part).toLowerCase());
  const shortHash = x => String(x).replace(/sha256:([0-9a-f]{8})[0-9a-f]+/g, "$1");
  // A tutor prompt by its name and version, with the start of its hash (the hash is what the comparison uses).
  function promptName(hash) {
    if (!hash || hash === "null") return null;
    const p = ((st.dataset && st.dataset.tutorPrompts) || []).find(x => x.hash === hash);
    return (p && p.id ? p.id + " " + (p.version || "") + " · " : "") + shortHash(hash);
  }
  function partValue(part, value) {
    if (part === "tutorPrompt" && (value === "null" || value == null)) return t("promptFromCard");
    if (part === "tutorPrompt") return promptName(value);
    if (/Inference$/.test(part)) { try { const n = M.inferenceName(JSON.parse(value)); return n == null ? "—" : n === "on" ? t("infOnUnknown") : t("infName", { n }); } catch { return value; } }
    if (/Params$/.test(part)) { try { const o = JSON.parse(value); return o ? Object.entries(o).map(([k, v]) => k + "=" + v).join(", ") : "—"; } catch { return value; } }
    return value === "null" || value == null ? "—" : shortHash(value);
  }
  function renderCompare(vs) {
    const box = $("compare");
    box.append(plateHead("", "compare-title", t("compareTitle"), el("p", { class: "plate-note", text: t("compareNote") })));
    const list = M.setups(vs).filter(g => g.views.some(v => v.state === "scored"));
    if (list.length < 2) { box.append(el("p", { class: "empty-note", text: t("cmpNone") })); return; }
    const keys = list.map(g => g.key);
    if (!keys.includes(st.cmpA) || !keys.includes(st.cmpB)) {
      // Default: the tutor with the most setups, its previous setup against its newest; else the first two.
      const byTutor = M.groupBy(list, g => g.setup.tutor);
      const most = [...byTutor.values()].sort((a, b) => b.length - a.length)[0];
      [st.cmpA, st.cmpB] = most.length > 1 ? [most[most.length - 2].key, most[most.length - 1].key] : [keys[0], keys[1]];
    }
    const option = g => [g.key, t("setupOption", { t: g.setup.tutor, m: g.setup.tutorModel + (g.setup.tutorPrompt ? " · " + promptName(g.setup.tutorPrompt) : ""), s: g.setup.studentModel || "—", n: g.views.filter(v => v.state === "scored").length,
      d: whenShort(g.firstAt).split(/[ ,]/)[0] + (g.firstAt.slice(0, 10) !== g.lastAt.slice(0, 10) ? "–" + whenShort(g.lastAt).split(/[ ,]/)[0] : "") })];
    const rerender = () => { clear(box); renderCompare(vs); };
    box.append(el("div", { class: "pickers" },
      el("div", { class: "picker a" }, select("cmp-a", t("sideA"), st.cmpA, list.map(option), v => { st.cmpA = v; rerender(); })),
      el("button", { type: "button", class: "btn-quiet swap", "aria-label": t("swap"), "data-tip": t("swap"), onclick: () => { [st.cmpA, st.cmpB] = [st.cmpB, st.cmpA]; rerender(); } }, "⇄"),
      el("div", { class: "picker b" }, select("cmp-b", t("sideB"), st.cmpB, list.map(option), v => { st.cmpB = v; rerender(); }))));
    const A = list.find(g => g.key === st.cmpA), B = list.find(g => g.key === st.cmpB);
    const c = M.compareSetups(A.views, B.views);

    // What differs: every part, the differing ones first and in ink, the same ones quiet.
    const differs = new Set(c.diff.map(d => d.part));
    const rows = [...M.SETUP_PARTS].sort((x, y) => (differs.has(y) ? 1 : 0) - (differs.has(x) ? 1 : 0)).map(part => {
      const a = partValue(part, String(M.setupOf(A.views[0])[part])), b = partValue(part, String(M.setupOf(B.views[0])[part]));
      const nameOnly = c.diff.some(x => x.part === part && x.nameOnly);
      return el("div", { class: "drow" + (differs.has(part) ? " differs" : "") + (nameOnly ? " name-only" : ""), role: "row" },
        el("span", { class: "dpart", role: "rowheader", text: t("part_" + part) }),
        el("span", { class: "dval mono", role: "cell", text: a }),
        el("span", { class: "dval mono", role: "cell", text: differs.has(part) ? b : t("partSame") }));
    });
    box.append(el("div", { class: "block" }, el("h3", { text: t("diffTitle") }),
      el("div", { class: "dtable", role: "table" }, el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader" }), el("span", { role: "columnheader", text: "A" }), el("span", { role: "columnheader", text: "B" })), rows)));

    // The verdict.
    const names = c.diff.filter(d => !d.nameOnly && !(d.part === "tutorModel" && differs.has("tutor"))).map(d => t("part_" + d.part)).join(st.lang === "zh" ? "、" : ", ");
    const notes = [];
    if (!c.diff.length) notes.push(t("cmpSame"));
    else if (!c.changes) notes.push(t("cmpSameNamed"));
    else if (c.changes === 1) notes.push(t("cmpOne", { p: names }));
    else notes.push(t("cmpMany", { n: c.changes, p: names }));
    if (c.nameOnly && c.changes) notes.push(t("cmpNameOnly"));
    for (const m of c.mixed) notes.push(t("cmpMixed", { s: m.side.toUpperCase(), p: partInText(m.part) }));
    if (c.diff.length && !c.cells) notes.push(t("cmpNoCells"));
    const d = c.delta, sign = d == null ? "" : d > 0 ? "+" : d < 0 ? "−" : "±";
    const verdict = el("div", { class: "cmp-verdict" + (c.changes > 1 || c.mixed.length ? " unsure" : "") },
      c.changes && c.cells ? el("div", { class: "tdelta" + (c.clear && c.changes === 1 && !c.mixed.length ? (d < 0 ? " down" : " up") : "") },
        el("span", { class: "d", text: d == null ? "—" : sign + Math.abs(Math.round(d * 100)) }),
        el("span", { class: "u" }, t("cmpBvsA"), el("br"), c.clear ? t("sigClear") : t("sigNoise"))) : null,
      el("div", { class: "cmp-notes" }, notes.map(n => el("p", { text: n }))));
    box.append(verdict);
    if (!c.changes || !c.cells) return;

    // Overall and per card–language: A and B as letters on a 0–100% track, joined by a hairline.
    const chart = el("div", { class: "spread cmp", role: "table", "aria-label": t("cmpCells", { n: c.cells }) });
    chart.append(el("div", { class: "srow axis-row", role: "row" }, el("span", { role: "columnheader" }),
      el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
      el("span", { class: "delta", role: "columnheader", text: "B − A" })));
    const row = (label, sa, sb, strong, cell) => {
      const track = el("div", { class: "track", role: "cell", style: "--stack:" + (sa.passRate != null && sb.passRate != null && Math.round(sa.passRate * 50) === Math.round(sb.passRate * 50) ? 2 : 1) });
      if (sa.passRate != null && sb.passRate != null) track.append(el("i", { class: "range", style: `left:${Math.min(sa.passRate, sb.passRate) * 100}%;width:${Math.abs(sb.passRate - sa.passRate) * 100}%` }));
      const same = sa.passRate != null && sb.passRate != null && Math.round(sa.passRate * 50) === Math.round(sb.passRate * 50);
      [["A", sa, 0], ["B", sb, same ? 1 : 0]].forEach(([k, s, stack]) => {
        if (s.passRate == null) return;
        const tip = k + " · " + label + " · " + t("cellTip", { p: s.good + s.flawed, n: s.scored }) + " · " + ciText(s);
        track.append(el("span", { class: "mk " + k.toLowerCase(), style: `left:${s.passRate * 100}%;--k:${stack}`, "data-tip": tip, "aria-label": tip, tabindex: "0" }, k));
      });
      const dd = sa.passRate != null && sb.passRate != null ? Math.round((sb.passRate - sa.passRate) * 100) : null;
      return el("div", { class: "srow" + (strong ? " overall" : "") + (cell && st.cmpCell === cell ? " open" : ""), role: "row" },
        cell ? el("span", { class: "card", role: "rowheader" }, cellPick(label, cell, st.cmpCell === cell, () => { st.cmpCell = st.cmpCell === cell ? null : cell; rerender(); focusCell(box, cell); }))
          : el("span", { class: "card", role: "rowheader", text: label }), track,
        el("span", { class: "delta num", role: "cell", text: dd == null ? "—" : (dd > 0 ? "+" : dd < 0 ? "−" : "±") + Math.abs(dd) }));
    };
    // Every cell, or only those where B is below A, worst first. A cell opens both sides' conversations beneath it.
    const rate = (x, side) => x[side].passRate;
    const shown = st.cmpDrop === "all" ? c.byCell : M.regressions(c.byCell, rate, DROPS[st.cmpDrop]).map(x => x.row);
    if (st.cmpCell && !shown.some(x => x.cell === st.cmpCell)) st.cmpCell = null;
    chart.append(row(t("cmpOverall"), c.a, c.b, true));
    for (const x of shown) {
      const [id, lang] = x.cell.split("/");
      chart.append(row(id.replace(/@.*/, "") + " · " + langShort(lang), x.a, x.b, false, x.cell));
      if (st.cmpCell !== x.cell) continue;
      const side = g => g.views.filter(v => M.cellKey(v) === x.cell).sort(byCard).map(v => el("li", null,
        el("button", { type: "button", class: "btn-quiet run-link pair-run", onclick: () => openRun(v.record.runId) }, mark(v), el("span", { class: "faint", text: "#" + v.record.repeat.index })),
        whyText(v) ? el("span", { class: "small muted", text: whyText(v) }) : null));
      chart.append(pairRow([["A", side(A)], ["B", side(B)]], () => { st.cmpCell = null; rerender(); focusCell(box, x.cell); }));
    }
    if (!shown.length) chart.append(el("div", { class: "srow empty", role: "row" }, el("span", { class: "empty-note", role: "cell", text: t("dropNone") })));
    box.append(dropTabs(st.cmpDrop, c.byCell, rate, k => { st.cmpDrop = k; rerender(); }),
      el("div", { class: "spread-box" }, chart), el("p", { class: "plate-foot", text: t("cmpCells", { n: c.cells }) }),
      el("p", { class: "plate-foot", text: t("rateScope") }));
  }
  // Which cells a comparison lists: all, or only those where B is lower than A (by any amount, 10 or 20 points), with
  // how many each choice keeps.
  function dropTabs(current, rows, rate, set) {
    const n = k => (k === "all" ? rows.length : M.regressions(rows, rate, DROPS[k]).length);
    return el("div", { class: "drop-bar" },
      el("div", { class: "tabs", role: "group", "aria-label": t("dropLabel") }, ["all", "down", "10", "20"].map(k => el("button", { type: "button", class: "tab",
        "aria-pressed": current === k ? "true" : "false", onclick: () => set(k) }, t("drop_" + k) + " ", el("span", { class: "count", text: String(n(k)) })))),
      current !== "all" ? el("p", { class: "small muted", text: t("dropNote") }) : null);
  }
  // A cell's name as a button that opens or closes its two lists of conversations.
  const cellPick = (label, cell, open, toggle) => el("button", { type: "button", class: "cell-pick", "data-cell": cell, "aria-expanded": open ? "true" : "false",
    "data-tip": t("cellOpen"), onclick: toggle }, label, el("span", { class: "chev", "aria-hidden": "true", text: open ? "−" : "+" }));
  // After a re-render, keeps the keyboard on the cell that was just opened or closed.
  const focusCell = (box, cell) => { const b = [...box.querySelectorAll(".cell-pick")].find(x => x.getAttribute("data-cell") === cell); if (b) b.focus({ preventScroll: true }); };
  // The conversations of one cell, A beside B (one above the other on a phone).
  function pairRow(sides, close) {
    return el("div", { class: "pair-row", role: "row" }, el("div", { class: "pair", role: "cell" },
      el("div", { class: "pair-cols" }, sides.map(([s, items]) => el("div", { class: "pair-side " + s.toLowerCase() },
        el("h4", null, el("span", { class: "mk-label " + s.toLowerCase(), text: s }), t("pairSide", { n: items.length })),
        items.length ? el("ul", null, items) : el("p", { class: "small faint", text: t("pairNone") })))),
      el("div", { class: "pair-foot" }, el("span", { class: "small faint", text: t("pairNote") }), el("button", { type: "button", class: "btn-quiet", onclick: close }, t("pairClose")))));
  }

  // What needs a person: two numbers, each opens the matching list.
  function renderAttention(vs) {
    const box = $("attention");
    const pending = vs.filter(v => v.state === "needs_review").length, spot = vs.filter(isSpot).length;
    box.append(plateHead("V", "attention-title", t("attentionTitle")));
    if (!pending && !spot) { box.append(el("p", { class: "empty-note", text: t("nothingPending") })); return; }
    const ask = (n, label, go) => el("button", { type: "button", class: "ask", onclick: go, disabled: !n },
      el("span", { class: "n", text: String(n) }), el("span", { class: "l", text: label + " →" }));
    box.append(el("div", { class: "asks" },
      ask(pending, t("askPending"), () => showRuns({ state: "needs_review" })),
      ask(spot, t("askSpot"), () => showRuns({ spot: true }))));
  }
  function spotText(v) {
    const c = M.studentChecks(v.record);
    return [...c.softFlags.map(code), c.rewrites ? t("rewrites", { n: c.rewrites }) : null, c.discardedAttempts ? t("discarded", { n: c.discardedAttempts }) : null,
      ...v.reviewFlags.map(code), v.fixedTestSkipped ? t("fixedTestSkipped") : null].filter(Boolean).join("、");
  }

  // ---------- notes ----------
  // Notes live in this browser only (localStorage), as one notes file. When the browser refuses storage, they last as long
  // as the tab and the page says so; Export writes them to a file, Import merges a file back (the newer copy of a note wins).
  const NOTES_KEY = "premium-dashboard-notes";
  let notesList = null, notesSaved = true, notesMsg = "";
  function allNotes() {
    if (notesList) return notesList;
    try { const raw = localStorage.getItem(NOTES_KEY); notesList = raw ? M.readNotes(JSON.parse(raw)).notes : []; } catch { notesList = []; }
    return notesList;
  }
  function storeNotes(list) {
    notesList = list;
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(M.notesFile(list, new Date().toISOString()))); notesSaved = true; } catch { notesSaved = false; }
  }
  const notesOf = runId => allNotes().filter(x => x.runId === runId);
  const noteId = () => "note-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  // The list behind the drawer shows how many notes each run has; it catches up after every change.
  const afterNotesChange = () => { if (st.view === "runs" && st.dataset) renderRunsOnly(); };
  function exportNotes() {
    const at = new Date().toISOString();
    saveFile(JSON.stringify(M.notesFile(allNotes(), at), null, 2) + "\n", "observatory-notes-" + at.slice(0, 10) + ".json", "application/json");
  }
  async function importNotes(file) {
    try {
      const got = M.readNotes(JSON.parse(await file.text()));
      const before = allNotes().length;
      storeNotes(M.mergeNotes(allNotes(), got.notes));
      notesMsg = t("notesImported", { n: got.notes.length, k: allNotes().length - before }) + (got.dropped ? " " + t("notesDropped", { n: got.dropped }) : "");
    } catch { notesMsg = t("notesBadFile"); }
    afterNotesChange();
  }
  function notesBar() {
    const n = allNotes().length;
    const file = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ""; if (f) await importNotes(f); } });
    return el("div", { class: "notes-bar" },
      el("span", { class: "small muted", "data-tip": t("notesTip"), text: n ? t("notesLocal", { n }) : t("notesNone") }),
      n ? el("button", { type: "button", class: "btn-quiet", onclick: exportNotes }, t("notesExport")) : null,
      el("button", { type: "button", class: "btn-quiet", onclick: () => file.click() }, t("notesImport")), file,
      !notesSaved ? el("span", { class: "small stopped", text: t("notesNotSaved") }) : null,
      notesMsg ? el("span", { class: "small muted", role: "status", text: notesMsg }) : null);
  }
  // The words selected inside one message's text, if the selection lies there.
  function selectedIn(msg) {
    try {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return "";
      const text = msg.querySelector(":scope > .text");
      return text && text.contains(sel.getRangeAt(0).commonAncestorContainer) ? sel.toString().trim() : "";
    } catch { return ""; }
  }
  // The notes of one message: a button for its header and the notes under it, with an editor in place.
  function noteUi(att, role, num, msg) {
    const runId = openRunId, rec = st.dataset.runs.find(x => x.runId === runId);
    const here = x => x.attempt === att.attempt && x.role === role && (role === "student" ? x.n === num : x.turn === num);
    const box = el("div", { class: "notes" });
    let picked = "";
    const draw = editing => {
      clear(box);
      for (const x of notesOf(runId).filter(here)) box.append(editing && editing.id === x.id ? editor(x) : card(x));
      if (editing && !editing.id) box.append(editor(editing));
      const ta = box.querySelector("textarea");
      if (ta) ta.focus({ preventScroll: true });
    };
    const write = list => { storeNotes(list); draw(null); afterNotesChange(); };
    function editor(x) {
      const ta = el("textarea", { class: "note-input", rows: "3", placeholder: t("notePh"), "aria-label": t("noteLabel") });
      ta.value = x.text || "";
      const save = () => {
        const text = ta.value.trim();
        if (!text && !x.quote) { draw(null); return; }
        const note = { id: x.id || noteId(), runId, batchId: rec ? rec.batchId : null, attempt: att.attempt, role, n: role === "student" ? num : null, turn: role === "tutor" ? num : null,
          quote: x.quote || "", text, at: new Date().toISOString() };
        write(M.mergeNotes(allNotes().filter(y => y.id !== note.id), [note]));
      };
      ta.addEventListener("keydown", e => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
        if (e.key === "Escape") { e.stopPropagation(); draw(null); }
      });
      return el("div", { class: "note editing" }, x.quote ? el("q", { class: "note-quote", text: x.quote }) : null, ta,
        el("div", { class: "note-actions" }, el("button", { type: "button", onclick: save }, t("noteSave")), el("button", { type: "button", class: "btn-quiet", onclick: () => draw(null) }, t("noteCancel")),
          el("span", { class: "small faint", text: t("noteKeys") })));
    }
    const card = x => el("div", { class: "note" }, x.quote ? el("q", { class: "note-quote", text: x.quote }) : null, x.text ? el("p", { class: "note-text", text: x.text }) : null,
      el("div", { class: "note-meta" }, el("span", { class: "small faint", text: whenShort(x.at) }),
        el("button", { type: "button", class: "btn-quiet", onclick: () => draw(x) }, t("noteEdit")),
        el("button", { type: "button", class: "btn-quiet", onclick: () => write(allNotes().filter(y => y.id !== x.id)) }, t("noteDelete"))));
    // The selection is read on pointer down, before a click can clear it.
    const button = el("button", { type: "button", class: "btn-quiet note-add", "data-tip": t("noteAddTip"), onpointerdown: () => { picked = selectedIn(msg); },
      onclick: () => { const q = picked || selectedIn(msg); picked = ""; draw({ id: null, quote: q.slice(0, 600), text: "" }); } }, "✎ " + t("noteAdd"));
    draw(null);
    return { button, box };
  }

  // ---------- the drawer's time line ----------
  // Every call of the conversation on one time axis, a row each: the bar is the model's own time, the dotted lead-in the
  // wait before a retry. Tutor, student and judge differ in fill as well as colour, so the roles read without colour.
  const ROLE_ORDER = ["tutor", "student", "judge"];
  const dur = ms => {
    if (ms == null) return "—";
    if (ms < 60000) return secs(ms);
    const m = Math.round(ms / 60000);
    return m < 60 ? t("minutes", { m }) : t("hours", { h: Math.floor(m / 60), m: m % 60 });
  };
  function tlStep(span) {
    for (const x of [500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000, 1800000]) if (span / x <= 6) return x;
    return 3600000;
  }
  function timelineSection(tl) {
    const roles = [...ROLE_ORDER, ...Object.keys(tl.byRole).filter(k => !ROLE_ORDER.includes(k))].filter(k => tl.byRole[k]);
    const sec = el("div", { class: "section timeline" }, el("h3", { text: t("timelineTitle") }),
      el("p", { class: "small muted", text: t("timelineSum", { n: tl.calls, list: roles.map(k => tOr("tlRole_" + k, k) + " " + tl.byRole[k].calls + " · " + secs(tl.byRole[k].latency)).join(st.lang === "zh" ? "；" : "; "),
        w: tl.wait ? t("timelineWait", { w: secs(tl.wait) }) : "" }) }));
    tl.groups.forEach((g, i) => {
      if (tl.groups.length > 1 || g.scoringId) sec.append(el("h4", { class: "tl-group", text: g.scoringId ? t("tlRescoring", { id: g.scoringId }) + (g.startedAt ? " · " + whenShort(g.startedAt) : "")
        : i === 0 ? t("tlRun") + (g.startedAt ? " · " + whenShort(g.startedAt) : "") : t("tlLater", { d: dur(g.afterMs) }) + (g.startedAt ? " · " + whenShort(g.startedAt) : "") }));
      sec.append(waterfall(g));
    });
    const sw = (cls, label) => el("span", { class: "tl-key" }, el("i", { class: cls, "aria-hidden": "true" }), label);
    sec.append(el("div", { class: "tl-legend small" }, roles.map(k => sw("tl-bar " + (ROLE_ORDER.includes(k) ? k : "other"), tOr("tlRole_" + k, k))),
      tl.wait ? sw("tl-wait", t("tlWaitKey")) : null, tl.groups.some(g => g.calls.some(c => c.error)) ? sw("tl-bar err", t("tlErrKey")) : null),
      el("p", { class: "small faint", text: t(tl.estimated ? "timelineEstimated" : "timelineTimed") }));
    return sec;
  }
  function waterfall(g) {
    const span = Math.max(g.span, 1), step = tlStep(span), pc = x => (Math.max(0, x) / span) * 100;
    const ticks = [];
    for (let x = 0; x <= span + 1e-9; x += step) ticks.push(x);
    const box = el("div", { class: "tl", role: "list" });
    const tick = x => (x === 0 ? "0" : step >= 60000 ? dur(x) : t("sec", { v: +(x / 1000).toFixed(step < 1000 ? 1 : 0) }));
    box.append(el("div", { class: "tl-row tl-axis", "aria-hidden": "true" }, el("span"), el("div", { class: "tl-track" }, ticks.map(x => el("span", { style: "left:" + pc(x) + "%", text: tick(x) }))), el("span")));
    for (const c of g.calls) {
      const role = ROLE_ORDER.includes(c.role) ? c.role : "other";
      const tip = ["#" + (c.n ?? "?") + " · " + tOr("role_" + c.role, c.role) + (c.model ? " · " + c.model : ""), t("tlAt", { s: dur(c.start) }),
        c.latency != null ? t("tlTook", { s: secs(c.latency) }) : t("tlNoLatency"), c.wait ? t("tlWaited", { s: secs(c.wait) }) : null,
        c.outputTokens != null ? t("tlOut", { n: fmtInt(c.outputTokens) }) : null, c.usd != null ? (c.costEstimated ? "≈ " : "") + usd(c.usd) : null,
        c.finishReason ? c.finishReason : null, c.error ? t("tlError", { e: code(c.error) }) : null].filter(Boolean).join(" · ");
      const track = el("div", { class: "tl-track" });
      if (c.wait) track.append(el("i", { class: "tl-wait", style: `left:${pc(c.start - c.wait)}%;width:${pc(c.wait)}%` }));
      track.append(el("i", { class: "tl-bar " + role + (c.error ? " err" : "") + (c.latency == null ? " unknown" : ""), style: `left:${pc(c.start)}%;width:${c.latency == null ? 0 : pc(c.latency)}%` }));
      box.append(el("div", { class: "tl-row" + (c.error ? " err" : ""), role: "listitem", tabindex: "0", "data-tip": tip, "aria-label": tip },
        el("span", { class: "tl-label" }, el("span", { class: "mono faint", text: "#" + (c.n ?? "?") }), " " + tOr("tlRole_" + c.role, c.role)),
        track, el("span", { class: "tl-val" + (c.error ? " stopped" : ""), text: c.error ? "✕ " + code(c.error) : c.latency == null ? "—" : secs(c.latency) })));
    }
    return el("div", { class: "tl-box" }, box);
  }

  // ---------- All conversations ----------
  const hasTransport = v => M.transportOf([v.record], null).some(x => x.error);
  // What the search's key:value parts read beyond the record itself.
  const runInfo = v => ({ state: [kindOf(v), v.state], reasons: [...(v.reasons || []), ...(v.pending || [])], hasNote: notesOf(v.record.runId).length > 0,
    disagree: v.disagreements.length > 0, transportError: hasTransport(v) });
  // The search box. The list re-renders as you type (after a short pause) and the caret stays where it was.
  let searchTimer = null;
  function searchBar(rf) {
    const input = el("input", { type: "search", id: "run-search", class: "search-input", value: rf.q, placeholder: t("searchPh"), "aria-label": t("searchLabel"),
      "aria-describedby": "search-help", autocomplete: "off", spellcheck: "false",
      oninput: e => {
        rf.q = e.target.value; st.limit = 100;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          const was = document.activeElement === $("run-search"), at = was ? $("run-search").selectionStart : null;
          renderRunsOnly();
          const next = $("run-search");
          if (was && next) { next.focus({ preventScroll: true }); try { next.setSelectionRange(at, at); } catch { /* not a text field */ } }
          syncHash();
        }, 180);
      } });
    return el("div", { class: "search" }, input, el("p", { id: "search-help", class: "small faint search-help", text: t("searchHelp") }));
  }
  // Where a search hit was said: who, which message or turn, and whether it was a reply sent back.
  const hitWhere = (h, n) => (h.role === "student" ? t("student") + " " + t("msgN", { n: h.n }) : t("tutor") + " " + t("turnN", { n: h.turn }))
    + (h.draft ? " · " + t("hitDraft") : "") + (n > 1 ? " · " + t("hitMore", { n: n - 1 }) : "") + colon();
  // About 90 characters around the first word found, with an ellipsis where the text was cut.
  function snippet(text, query) {
    const s = String(text || ""), r = M.hitRanges(s, query)[0];
    if (!r || s.length <= 90) return s;
    const from = Math.max(0, Math.min(r[0] - 30, s.length - 90)), to = Math.min(s.length, from + 90);
    return (from > 0 ? "…" : "") + s.slice(from, to) + (to < s.length ? "…" : "");
  }
  // A text with the search's words marked.
  function marked(text, query) {
    const s = String(text ?? ""), ranges = query && !query.empty ? M.hitRanges(s, query) : [];
    if (!ranges.length) return [s];
    const out = [];
    let k = 0;
    for (const [a, b] of ranges) { if (a > k) out.push(s.slice(k, a)); out.push(el("mark", { text: s.slice(a, b) })); k = b; }
    if (k < s.length) out.push(s.slice(k));
    return out;
  }
  // The words of the list's search, marked in the drawer's transcript while the list is on screen.
  const drawerQuery = () => (st.view === "runs" && st.runFilter.q ? M.parseQuery(st.runFilter.q) : null);
  const textBox = text => el("div", { class: "text" }, marked(text, drawerQuery()));
  function renderRunsOnly() { clear($("runs")); renderRuns(views()); }
  function renderRuns(vs) {
    const box = $("runs"), rf = st.runFilter;
    const inState = (v, k) => k === "all" || (k === "unscorable" ? ["error", "student_invalid"].includes(v.state) : v.state === k);
    // The search box narrows everything below it, the state tabs' counts included; words also find where they were said.
    const query = M.parseQuery(rf.q), hits = new Map();
    const scoped = vs.filter(v => !rf.focus || ((!rf.focus.tutor || v.record.tutor.label === rf.focus.tutor) && (!rf.focus.card || v.record.card.id === rf.focus.card)
      && (!rf.focus.version || M.versionKey(v.record) === rf.focus.version))).filter(v => {
      if (query.empty) return true;
      const m = M.matchRun(query, v.record, runInfo(v));
      if (m.ok && m.hits.length) hits.set(v.record.runId, m.hits);
      return m.ok;
    });
    // Superseded and calibration tabs appear only when such runs are loaded.
    const states = [["all", t("all")], ["scored", t("scored_state")], ["needs_review", t("needs_review")], ["unscorable", t("unscorable")], ["other_version", t("other_version")],
      ["superseded", t("superseded")], ["calibration", t("calibration")]].filter(([k]) => !M.NOT_EVALUATION.includes(k) || rf.state === k || scoped.some(v => v.state === k));
    let list = scoped.filter(v => inState(v, rf.state)).filter(v => !rf.disagree || v.disagreements.length).filter(v => !rf.spot || isSpot(v)).filter(v => !rf.transport || hasTransport(v));
    box.append(el("header", { class: "sec-head" }, el("h2", { id: "runs-title" }, t("runsTitle"), el("span", { class: "count", text: String(list.length) }))));
    box.append(searchBar(rf), notesBar());
    box.append(el("div", { class: "tabs", role: "group", "aria-label": t("colState") }, states.map(([k, label]) => el("button", { type: "button", class: "tab", "aria-pressed": rf.state === k ? "true" : "false",
      onclick: () => { rf.state = k; st.limit = 100; renderRunsOnly(); } }, label + " " + scoped.filter(v => inState(v, k)).length))));
    box.append(el("div", { class: "toggles" },
      rf.focus ? el("span", { class: "focus" }, t("focus", { f: [rf.focus.tutor, rf.focus.version, rf.focus.card].filter(Boolean).join(" · ") }), el("button", { type: "button", class: "btn-quiet", onclick: () => { rf.focus = null; renderRunsOnly(); renderViews(views()); } }, t("clearFocus"))) : null,
      el("label", null, el("input", { type: "checkbox", id: "only-disagree", checked: rf.disagree, onchange: e => { rf.disagree = e.target.checked; renderRunsOnly(); } }), t("onlyDisagree")),
      el("label", null, el("input", { type: "checkbox", id: "only-spot", checked: rf.spot, onchange: e => { rf.spot = e.target.checked; renderRunsOnly(); } }), t("onlySpot")),
      rf.transport || scoped.some(hasTransport) ? el("label", null, el("input", { type: "checkbox", id: "only-transport", checked: rf.transport, onchange: e => { rf.transport = e.target.checked; renderRunsOnly(); } }), t("onlyTransport")) : null));
    list = list.slice().sort((a, b) => String(b.record.createdAt).localeCompare(String(a.record.createdAt)));
    if (!list.length) { box.append(el("p", { class: "empty-note", text: query.empty ? t("noData") : t("searchNone") })); return; }
    const head = [t("ruleVerdict"), t("colTutor"), t("colCard"), t("colLang"), t("colEnd"), t("colTime")];
    const body = el("tbody");
    for (const v of list.slice(0, st.limit)) {
      const r = v.record;
      // A search hit opens the drawer at the message it was found in.
      const hit = (hits.get(r.runId) || [])[0] || null;
      const open = () => openRun(r.runId, false, hit ? { attempt: hit.attempt, n: hit.role === "student" ? hit.n : null, turn: hit.role === "tutor" ? hit.turn : null } : null);
      const why = rf.spot && isSpot(v) ? spotText(v) : whyText(v);
      const noteN = notesOf(r.runId).length;
      body.append(el("tr", { tabindex: "0", class: hit ? "has-hit" : null, onclick: open, onkeydown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } } },
        el("td", { class: "verdict" }, mark(v), why ? el("div", { class: "why", text: why }) : null,
          noteN ? el("div", { class: "note-count", text: "✎ " + t("notesN", { n: noteN }) }) : null),
        el("td", { text: whoOf(r) }),
        el("td", null, el("span", { text: r.card.id }), v.olderCard ? el("span", { class: "older", text: "v" + r.card.version + " · " + t("olderCard") }) : null),
        el("td", { text: langShort(r.card.lang) + " #" + r.repeat.index }),
        el("td", { class: "muted", text: code(r.end.reason) }),
        el("td", { class: "muted", text: whenShort(r.createdAt) })));
      // Where the words were found, across the whole row; clicking it opens the conversation there too.
      if (hit) body.append(el("tr", { class: "hit-row", onclick: open, "aria-hidden": "true" }, el("td", { colspan: String(head.length) },
        el("div", { class: "hit" }, el("span", { class: "hit-where", text: hitWhere(hit, (hits.get(r.runId) || []).length) }), el("span", { class: "hit-text" }, marked(snippet(hit.text, query), query))))));
    }
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "runs" }, el("thead", null, el("tr", null, head.map(h => el("th", { text: h })))), body)));
    if (list.length > st.limit) box.append(el("button", { type: "button", class: "more", onclick: () => { st.limit += 100; renderRunsOnly(); } }, t("showMore", { n: Math.min(100, list.length - st.limit) })));
  }

  // ---------- Run checks ----------
  function renderOps(vs) {
    const box = $("ops");
    box.append(el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "ops-title", text: t("opsTitle") }), el("p", { class: "lede", text: t("opsNote") }))));
    const sum = M.disagreementSummary(vs.filter(v => v.state !== "other_version"));
    const invalid = {};
    for (const v of vs) for (const j of v.judgeErrors) invalid[j.judgeId] = (invalid[j.judgeId] || 0) + 1;
    const judges = [...new Set([...Object.keys(sum.byJudge), ...Object.keys(invalid)])].sort();
    const items = Object.entries(sum.byItem).sort((a, b) => b[1] - a[1]);
    const maxMin = Math.max(1, ...judges.map(j => (sum.byJudge[j] || {}).minority || 0));
    const bar = (n, max) => el("div", { class: "barcell" }, el("span", { class: "hbar", "aria-hidden": "true" }, el("span", { style: "width:" + Math.round(100 * n / max) + "%" })), el("span", { class: "num", text: String(n) }));
    const left = el("div", { class: "block" }, el("h3", { text: t("judgesTitle") }),
      el("p", { class: "small muted", text: t("judgesSummary", { n: sum.total, runs: sum.runsWith }) }),
      judges.length ? el("div", { class: "scroll-x" }, el("table", null,
        el("thead", null, el("tr", null, el("th", { text: t("judge") }), el("th", { text: t("minority") }), el("th", { class: "num", text: t("ties") }), el("th", { class: "num", text: t("invalidOutputs") }))),
        el("tbody", null, judges.map(j => el("tr", null, el("td", { class: "mono", text: j }),
          el("td", null, bar((sum.byJudge[j] || {}).minority || 0, maxMin)), el("td", { class: "num", text: (sum.byJudge[j] || {}).tie || 0 }),
          el("td", { class: "num" + (invalid[j] ? " stopped" : ""), text: invalid[j] || 0 })))))) : null,
      items.length ? el("p", { class: "small muted", text: t("topItems", { list: items.slice(0, 4).map(([k, n]) => code(k) + " " + n).join(" · ") }) }) : null);
    const rows = st.dataset.batches.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const runCost = vs.reduce((n, v) => n + (M.costs(v.record).run || 0), 0);
    const reCost = vs.reduce((n, v) => n + M.costs(v.record).rescoring.reduce((m, x) => m + (x.usd || 0), 0), 0);
    const right = el("div", { class: "block" }, el("h3", { text: t("batchesTitle") }),
      el("p", { class: "small muted", text: t("costLine", { cost: usd(runCost + reCost), re: usd(reCost) }) }),
      el("div", { class: "scroll-x" }, el("table", null,
        el("thead", null, el("tr", null, [t("batch"), t("status"), t("progress")].map(h => el("th", { text: h })))),
        el("tbody", null, rows.map(raw => {
          const b = M.batchInfo(raw);
          const stopped = b.status && b.status !== "complete" && b.status !== "running";
          // Spend is the runner's price-table estimate; an invoice, when reconciled, is shown beside it.
          const money = [whenShort(b.createdAt), usd(b.spentUsd) + " / " + usd(b.budgetUsd), b.hardCapUsd != null ? t("hardCap", { v: usd(b.hardCapUsd) }) : null].filter(Boolean).join(" · ");
          return el("tr", null, el("td", null,
            el("div", null, el("span", { class: "mono", text: b.batchId }), M.isCalibrationKind(b.kind) ? el("span", { class: "tag cls-" + clsOf(raw), style: "margin-left:8px", text: t("cls_" + clsOf(raw)) }) : null),
            el("div", { class: "small faint", text: money }),
            b.tutorSetups.map(x => el("div", { class: "small faint", "data-tip": x.prompt && x.prompt.hash ? x.prompt.hash : null,
              text: x.tutor + ": " + [x.prompt ? (x.prompt.id + " " + x.prompt.version + (x.prompt.hash ? " · " + shortHash(x.prompt.hash) : "")) : null,
                x.params ? Object.entries(x.params).map(([k, v]) => k + "=" + v).join(", ") : null].filter(Boolean).join(" · ") })),
            b.hardCapReached ? el("div", { class: "small stopped", text: "✕ " + t("hardCapReached") }) : null,
            b.alsoStopped ? el("div", { class: "small stopped", text: "✕ " + t("alsoStopped", { r: code(b.alsoStopped) }) }) : null,
            b.topUps.map(x => el("div", { class: "small faint", text: t("topUp", { from: usd(x.from), to: usd(x.to) }) })),
            b.reconciled.map(x => el("div", { class: "small faint", "data-tip": x.reason || null, text: t("reconciled", { p: x.provider, a: usd(x.actualUsd), e: usd(x.estimatedUsd), d: usdDiff(x.diffUsd) }) }))),
            el("td", { class: (stopped ? "stopped" : "muted"), text: (stopped ? "✕ " : "") + code(b.status) }),
            el("td", null, el("div", { class: "barcell" }, el("span", { class: "hbar", "aria-hidden": "true" }, el("span", { style: "width:" + (b.planned ? Math.min(100, Math.round(100 * b.done / b.planned)) : 0) + "%" })),
              el("span", { class: "num", text: b.done + " / " + (b.planned ?? "?") })),
              b.superseded ? el("div", { class: "small faint", text: t("supersededRuns", { n: b.superseded }) }) : null));
        })))));
    box.append(el("div", { class: "cols" }, left, right));
    box.append(judgeAgreementBlock(M.judgeAgreement(vs)));
    // The calls of each batch in view: who answered, fingerprints, cache, transport errors and recoveries.
    const inView = rows.filter(b => st.f.batch === "all" || b.batchId === st.f.batch);
    if (inView.length) box.append(el("div", { class: "block calls-block" }, el("h3", { text: t("callsTitle") }), el("p", { class: "small muted", text: t("callsNote") }),
      inView.map((b, i) => batchCalls(b, st.callsOpen ? b.batchId === st.callsOpen : i === 0))));
  }

  // Each pair of judges, item by item: Cohen's kappa for the verdict and the five checks, Spearman's rho for the help level,
  // each with its plain agreement and count. Pairs that never scored the same conversation are left out.
  function judgeAgreementBlock(ja) {
    const block = el("div", { class: "block agree-block" }, el("h3", { text: t("jaTitle") }), el("p", { class: "small muted", text: t("jaNote") }));
    const pairs = ja.pairs.filter(p => p.runs);
    if (!pairs.length) { block.append(el("p", { class: "empty-note", text: t("jaNone") })); return block; }
    const label = k => (k === "verdict" ? t("agree_verdict") : code(k));
    const cell = (p, k) => {
      const x = p.items[k], name = p.a + " · " + p.b + " · " + label(k);
      if (!x.n) return el("td", { class: "ja", "data-col": label(k) }, el("span", { class: "ja-v faint", text: "—" }));
      const rho = k === "helpLevel", v = rho ? x.rho : x.kappa;
      const tip = rho ? t("jaRhoTip", { p: name, r: kappaText(x.rho), a: x.agree, n: x.n, o: pct0(x.observed) })
        : t("jaKappaTip", { p: name, k: x.kappa == null ? t("agreeKappaNull") : kappaText(x.kappa), a: x.agree, n: x.n, o: pct0(x.observed), c: pct0(x.chance) });
      return el("td", { class: "ja" + (v != null && v < 0.4 ? " weak" : ""), "data-col": label(k), "data-tip": tip, tabindex: "0", "aria-label": tip },
        el("span", { class: "ja-v" + (v == null ? " na" : ""), text: v == null ? t("agreeKappaNull") : (rho ? "ρ " : "") + kappaText(v) }),
        el("span", { class: "ja-s", text: pct0(x.observed) + " · " + x.n }));
    };
    block.append(el("div", { class: "scroll-x" }, el("table", { class: "ja-table" },
      el("thead", null, el("tr", null, el("th", { text: t("jaPair") }), el("th", { class: "num", text: t("jaRuns") }), ja.items.map(k => el("th", { class: "num", text: label(k) })))),
      el("tbody", null, pairs.map(p => el("tr", null, el("th", { scope: "row", class: "mono", text: p.a + " · " + p.b }), el("td", { class: "num", "data-col": t("jaRuns"), text: String(p.runs) }),
        ja.items.map(k => cell(p, k))))))),
      el("p", { class: "small faint", text: t("jaFoot") }));
    return block;
  }

  // ---------- Run checks: calls of each batch (record schema v4 and v5) ----------
  const fmtInt = n => (n == null ? "—" : Number(n).toLocaleString(st.lang === "zh" ? "zh-CN" : "en-GB"));
  const pct1 = x => (x == null ? "—" : (x * 100).toFixed(1) + "%");
  const shortRun = id => String(id).replace(/^run-/u, "").slice(0, 8);
  const fpText = v => (v === undefined ? t("notRecorded") : v === null ? t("fpNull") : v);
  const runButton = id => el("button", { type: "button", class: "btn-quiet mono run-link", onclick: () => openRun(id), "data-tip": id }, shortRun(id));
  const smallTable = (head, rows, cls) => el("div", { class: "scroll-x" }, el("table", { class: "mini" + (cls ? " " + cls : "") },
    el("thead", null, el("tr", null, head.map(h => el("th", { class: h.num ? "num" : null, text: h.text || h })))), el("tbody", null, rows)));
  function batchCalls(raw, open) {
    const d = st.dataset, recs = d.runs.filter(r => r.batchId === raw.batchId);
    const h = M.batchHistory(raw), id = M.identityOf(raw, recs, d.supersededBy), cache = M.cacheOf(raw, recs), tr = M.transportOf(recs, d.supersededBy);
    const restarts = recs.filter(r => r.restartOf).length;
    const status = [t("nowStatus", { s: code(h.status) }), h.earlierStop ? t("earlierStop", { s: code(h.earlierStop), n: restarts }) : null,
      ...h.topUps.map(x => t("topUp", { from: usd(x.from), to: usd(x.to) }))].filter(Boolean).join(" · ");
    const box = el("details", { class: "bcalls", id: "calls-" + raw.batchId, open: open || null },
      el("summary", null, el("span", { class: "mono", text: raw.batchId }), M.isCalibrationKind(raw.kind) ? el("span", { class: "tag cls-" + clsOf(raw), text: t("cls_" + clsOf(raw)) }) : null,
        el("span", { class: "small muted", text: status })));

    // Who answered.
    const idRows = id.roles.map(g => el("tr", null, el("td", { text: t("role_" + g.role) }),
      el("td", { class: "mono small", text: g.requested.join(", ") || "—" }),
      el("td", { class: "mono small", text: g.unrecorded === g.calls ? t("notRecordedV4") : [g.returned.join(", "), g.returnedNull ? t("returnedNull", { n: g.returnedNull }) : null].filter(Boolean).join(" · ") || "—" }),
      el("td", { class: "small muted", text: g.first ? whenShort(g.first) + (g.last && g.last !== g.first ? " – " + whenShort(g.last) : "") : "—" })));
    const si = id.servingIdentity;
    const ev = id.evidence;
    const idBlock = el("div", { class: "block" }, el("h4", { text: t("identityTitle") }),
      el("p", { class: "small" }, t("servingIdentity", { r: t("role_" + id.target) }) + " ", el("strong", { text: si ? code(si) : t("notRecorded") }),
        id.configured && id.configured !== si ? el("span", { class: "muted", text: " · " + t("configured", { v: code(id.configured) }) }) : null),
      si === "alias" ? el("p", { class: "small muted", text: t("aliasNote") }) : null,
      ev ? el("p", { class: "small muted" }, t("identityEvidence") + " ", ev.url ? el("span", { class: "mono", text: ev.url }) : null, ev.retrievedAt ? " · " + ev.retrievedAt : null, ev.quote ? el("q", { text: ev.quote }) : null) : null,
      idRows.length ? smallTable([t("role"), t("requestedModel"), t("returnedModel"), t("calledAt")], idRows) : null);

    // Fingerprints of the observed role (the student in calibration, the tutor in evaluation).
    const target = id.roles.find(g => g.role === id.target);
    const fpBlock = el("div", { class: "block" }, el("h4", { text: t("fingerprintTitle", { r: t("role_" + id.target) }) }),
      !target ? el("p", { class: "small muted", text: t("none") }) :
        smallTable([t("fingerprint"), { text: t("conversations"), num: true }, { text: t("adopted"), num: true }, { text: t("supersededCol"), num: true }],
          target.fingerprints.map(f => el("tr", null, el("td", { class: "mono small", text: fpText(f.value) }), el("td", { class: "num", text: f.conversations }),
            el("td", { class: "num", text: f.adopted }), el("td", { class: "num", text: f.superseded })))),
      id.multipleFingerprints ? el("p", { class: "small stopped", text: t("multipleFingerprints") }) : null,
      el("p", { class: "small faint", text: t("fpNote") }));

    // Cache: the observed calls with their denominator, and the batch's own summary as written.
    const scripted = cache.models.filter(m => m.observed === 0 && m.unknown === 0 && m.noInput > 0);
    const cRows = cache.models.filter(m => !scripted.includes(m)).map(m => el("tr", null, el("td", { class: "mono small", text: m.model }),
      el("td", { class: "num", text: m.calls === m.unrecorded ? t("notRecorded") : m.observed + " / " + m.calls }),
      el("td", { class: "num", text: m.observed ? fmtInt(m.hitTokens) : "—" }), el("td", { class: "num", text: m.observed ? fmtInt(m.missTokens) : "—" }),
      el("td", { class: "num", text: pct1(m.hitRate) }),
      el("td", { class: "num small", "data-tip": t("batchCacheTip"), text: !m.batch ? "—" : m.batch.hitRate != null ? pct1(m.batch.hitRate) : t("unknownWhole") })));
    const cacheBlock = el("div", { class: "block" }, el("h4", { text: t("cacheTitle") }),
      !cache.recorded ? el("p", { class: "small muted", text: t("cacheNotRecorded") }) :
        smallTable([t("model"), { text: t("observed"), num: true }, { text: t("hitTokens"), num: true }, { text: t("missTokens"), num: true }, { text: t("hitRateObserved"), num: true }, { text: t("batchSummary"), num: true }], cRows),
      scripted.length ? el("p", { class: "small faint", text: t("scriptedNoInput", { m: scripted.map(m => m.model).join(", ") }) }) : null,
      cache.recorded ? el("p", { class: "small faint", text: t("cacheNote") }) : null);

    // Transport errors and retries, with what became of the conversation.
    const tRows = tr.map(x => el("tr", null, el("td", null, runButton(x.runId)), el("td", { class: "num", text: "#" + x.n }), el("td", { text: t("role_" + x.role) }),
      el("td", { class: x.error ? "stopped" : "muted", text: x.error ? code(x.error) : t("retryOk") }),
      el("td", { class: "num small", text: x.retry ? (x.retryDelayMs / 1000).toFixed(1) + " s" : "—" }),
      el("td", { class: "num small", text: x.costEstimated ? t("atReservation", { v: usd(x.usd) }) : usd(x.usd) }),
      el("td", { class: "small" }, x.replacedBy ? [t("replacedBy") + " ", runButton(x.replacedBy)] : code(x.status === "unscored" ? x.endReason : x.status))));
    const trBlock = el("div", { class: "block" }, el("h4", { text: t("transportTitle") }),
      tr.length ? smallTable([t("conversation"), { text: t("call"), num: true }, t("role"), t("error"), { text: t("retryWait"), num: true }, { text: t("charged"), num: true }, t("then")], tRows)
        : el("p", { class: "small muted", text: t("noTransport") }));

    // What the observed role's calls used (the student in calibration, the tutor in evaluation); "not measured" is never 0.
    const u = M.usageOf(recs, id.target);
    const uKv = (k, v, tip) => el("tr", null, el("th", { scope: "row", class: "small", text: k }), el("td", { class: "num", text: v, "data-tip": tip || null }));
    const useBlock = el("div", { class: "block" }, el("h4", { text: t("u_tutorTitle", { r: t("role_" + id.target) }) }),
      !u.calls ? el("p", { class: "small muted", text: t("none") }) : smallTable([t("u_calls"), { text: String(u.calls), num: true }], [
        uKv(t("cu_output"), sumText(u.output), covText(u.output, u.calls)), uKv(t("cu_reasoning"), sumText(u.reasoning), covText(u.reasoning, u.calls)),
        uKv(t("cu_visible"), sumText(u.visible), covText(u.visible, u.calls)), uKv(t("cu_truncated"), u.truncated.known ? String(u.truncated.total) : t("notMeasured"), covText(u.truncated, u.calls)),
        uKv(t("cu_usd"), usdFine(u.usd.total), covText(u.usd, u.calls)), uKv(t("cu_latency"), latText(u.latency.median), covText(u.latency, u.calls)), uKv(t("cu_p90"), latText(u.latency.p90))]));
    box.append(el("div", { class: "bcalls-body" }, idBlock, fpBlock, cacheBlock, trBlock, useBlock,
      el("div", { class: "bcalls-foot" }, el("button", { type: "button", class: "btn-quiet", onclick: () => exportPack(raw.batchId) }, t("exportPack") + " ↓"),
        el("span", { class: "small faint", text: t("exportNote") }))));
    return box;
  }

  // ---------- review pack ----------
  // Builds a .zip in this tab from the files already opened: the batch's records (superseded ones too), its batch file,
  // report, expectations, content review, gate or final outputs, probe file and index lines, byte for byte, plus derived
  // tables (one row per record, per review item and per student message), a manifest an agent can read first, a README
  // and SHA-256 sums. Nothing is uploaded and nothing is re-run.
  async function exportPack(batchId) {
    const d = st.dataset, P = globalThis.PremiumReviewPack;
    if (!d || !P) return;
    const src = st.files, synthetic = !src;
    const folder = "review-pack-" + batchId + "/";
    const files = [], notes = [];
    const raw = async (s, value) => (s ? new Uint8Array(await s.file.arrayBuffer()) : JSON.stringify(value) + "\n");
    const add = (path, data, role, extra) => files.push({ path, data, role, ...(extra || {}) });
    const base = p => p.split("/").pop();
    const recs = d.runs.filter(r => r.batchId === batchId);
    const sup = d.supersededBy || {};
    for (const r of recs) add("records/" + r.runId + ".json", await raw(src && src.records.get(r.runId), r), "record", { runId: r.runId, adopted: !sup[r.runId] });
    const batch = d.batches.find(b => b.batchId === batchId);
    if (batch) add("batches/" + batchId + ".json", await raw(src && src.batches.get(batchId), batch), "batch");
    const report = d.reports.get(batchId);
    if (report) add("calibration-report-" + batchId + ".json", await raw(src && src.reports.get(batchId), report), "checker-report");
    const c = M.calibrationOf(d, batchId), L = M.packLayers(d, batchId);
    if (c.expectations) {
      const s = src && src.expectations.find(x => x.value === c.expectations);
      add(s ? base(s.path) : "expectations.json", await raw(s, c.expectations), "expectations");
    }
    // The content review and every gate or final output that names this batch, as the reviewer and the checker wrote them.
    const review = d.reviews.get(batchId);
    if (review) add("content-review-" + batchId + ".json", await raw(src && src.reviews.get(batchId), review), "content-review");
    for (const o of c.final.outputs) {
      const s = src && src.gates.find(x => x.value === o.gate);
      add(s ? base(s.path) : "gate-" + o.scope + ".json", await raw(s, o.gate), o.kind === "final" ? "final-output" : "gate-output");
    }
    if (c.probeSet) {
      const s = src && src.probeSets.find(x => x.value === c.probeSet);
      add(s ? base(s.path) : "probes.json", await raw(s, c.probeSet), "probe-set");
    }
    // index.jsonl: only this batch's lines, each line exactly as it was, from every runs folder that was opened.
    const indexTexts = src ? await Promise.all([...src.indexes.values()].map(x => x.file.text())) : globalThis.PREMIUM_SAMPLE && globalThis.PREMIUM_SAMPLE.index != null ? [globalThis.PREMIUM_SAMPLE.index] : [];
    const indexText = indexTexts.length ? indexTexts.map(text => (text.match(/[^\n]*\n|[^\n]+$/gu) || [])
      // Each line keeps its own line end. (No look-behind here: older Safari lacks it.)
      .filter(line => { try { return JSON.parse(line).batchId === batchId; } catch { return false; } }).join("")).join("") : null;
    if (indexText != null) add("index.jsonl", indexText, "index");
    const exportedAt = new Date().toISOString();
    const reviewRows = M.reviewItemRows(d, batchId), messageRows = M.messageRows(d, batchId);
    add("review-index.csv", P.csv(M.REVIEW_COLUMNS, M.reviewIndex(d, batchId)), "derived-table", { rows: recs.length, columns: M.REVIEW_COLUMNS });
    if (reviewRows.length) add("review-items.csv", P.csv(M.REVIEW_ITEM_COLUMNS, reviewRows), "derived-table", { rows: reviewRows.length, columns: M.REVIEW_ITEM_COLUMNS });
    add("messages.csv", P.csv(M.MESSAGE_COLUMNS, messageRows), "derived-table", { rows: messageRows.length, columns: M.MESSAGE_COLUMNS });
    // Notes written in this browser on these records, when there are any. They are a reader's notes, not evidence.
    const noteRows = M.noteRows(d, batchId, allNotes());
    if (noteRows.length) add("notes.csv", P.csv(M.NOTE_COLUMNS, noteRows), "reader-notes", { rows: noteRows.length, columns: M.NOTE_COLUMNS });
    const hasRole = role => files.some(f => f.role === role);
    const yesNo = (ok, what) => (ok ? "included / 已附" : "not loaded / 未载入") + (what ? " (" + what + ")" : "");
    const m = L.machine, rv = L.review;
    const lines = [
      "TutorBench Observatory · review pack / 复核包",
      "Batch / 批次: " + batchId + (batch && batch.kind ? " (" + batch.kind + (L.gate ? ", gate " + L.gate : "") + (L.phase ? ", " + L.phase : "") + ")" : ""),
      "Class / 类别: " + L.class + " / " + { diagnostic: "诊断", calibration: "正式校准", evaluation: "导师评测" }[L.class],
      "Exported / 导出: " + exportedAt,
      "Source / 来源: " + (synthetic ? "synthetic sample bundled with the page; JSON re-serialised, NOT original bytes / 合成示例，重新序列化，不是原始字节"
        : "folder \"" + (st.source.name || "") + "\", original bytes / 打开的文件夹，原始字节"),
      "",
      "Read first / 先读: manifest.json (what is here, the three layers, every file with its role and SHA-256 / 包里有什么、三层结论、每个文件的用途和哈希)",
      "",
      "Inside / 包里有",
      "- records/: " + recs.length + " records of this batch, " + recs.filter(r => sup[r.runId]).length + " superseded / 本批全部记录，含被替代的",
      "- " + [batch ? "batches/" + batchId + ".json" : null, report ? "calibration-report-" + batchId + ".json" : null, indexText != null ? "index.jsonl (this batch's lines, unchanged / 本批的行，原样)" : null].filter(Boolean).join(", "),
      "- expectations: " + yesNo(hasRole("expectations")),
      "- content review / 内容复核: " + yesNo(hasRole("content-review"), review ? review.status : null),
      "- gate or final outputs / 关口或最终结论: " + (c.final.outputs.length ? c.final.outputs.map(o => o.kind + " " + o.scope + " " + o.verdict).join(", ") : "none / 没有"),
      "- probe file / 探针文件: " + (c.probes ? yesNo(hasRole("probe-set"), (batch && batch.probeSetVersion) || null) : "not a probe batch / 不是探针批次"),
      "- review-index.csv: one row per record. Checker results are copied from the report; counts come from the records. / 每段一行：检查器结论照抄报告，计数来自记录。",
      "  observatory_link is where the record opens in the Observatory: add it to the end of the page's address (index.html), then open the same runs folder. / observatory_link 是这段在 Observatory 里的位置：接在页面地址（index.html）后面，再打开同一个 runs 文件夹。",
      "- notes.csv: " + (noteRows.length ? noteRows.length + " notes written in the exporting browser on these records, each with its message and link. They are a reader's notes, kept in that browser only, and change no result. / 导出这台浏览器里对这些记录记的笔记，每条带消息位置和链接；只是读者笔记，不影响任何结论。" : "not written, no notes on these records in this browser / 这台浏览器里没有这些记录的笔记，没有这张表"),
      "- review-items.csv: " + (reviewRows.length ? "one row per checker review item, machine label beside the reviewer's decision and the result by the rules / 每个复核项一行：机器标记、复核决定、按规则的结果" : "not written, the report has no review items / 报告没有复核项，没有这张表"),
      "- messages.csv: one row per student message of every attempt, kept or sent back: raw output, model text and events, injected text, runner and dropped events, final text, and the call's tokens (reasoning and visible), latency, finish reason and truncation / 每条学生消息一行（含退回的）：原始输出、模型原话和事件、注入、runner 加的和丢掉的事件、最终消息，以及这次调用的 Token（推理和可见）、延迟、结束原因和是否截断",
      "- SHA256SUMS.txt: SHA-256 of every other file here / 包内其余文件的 SHA-256",
      "",
      "Simulated student / 模拟学生: " + (L.inference.mixed ? "records do not share one inference setting / 记录的推理配置不统一" : [L.inference.name ? "inference " + L.inference.name : "inference not recorded / 推理配置未记录",
        L.inference.maxOutputTokens != null ? "maxOutputTokens " + L.inference.maxOutputTokens : null, "temperature " + (L.inference.temperature == null ? "not recorded / 未记录" : L.inference.temperature),
        "from / 来源 " + L.inference.source].filter(Boolean).join(" · ")),
      "Student usage / 学生用量: " + L.usage.calls + " calls · output " + (L.usage.outputTokens ?? "not measured") + " (reasoning " + (L.usage.reasoningTokens ?? "not measured") + ", visible " + (L.usage.visibleOutputTokens ?? "not measured")
        + ") · USD " + (L.usage.usd ?? "not measured") + " estimated · median latency " + (L.usage.latencyMs.median ?? "not measured") + " ms. Null means not measured, never zero. / 未测不是 0。",
      "",
      "Three layers, kept apart / 三层分开",
      "- Machine verdict / 机器判定: " + (m ? m.verdict + (m.reportVerdict !== m.verdict ? " (report verdict / 报告总结论 " + m.reportVerdict + ")" : "") + " · checker " + (m.checkerRevision || "v" + m.checkerVersion)
        + " · " + m.runsPassing + "/" + m.runs + " runs, " + m.groupsPassing + "/" + m.groups + " groups" : c.cannotCheck ? "CANNOT_CHECK" : "no report loaded / 未载入报告"),
      "- Content review / 内容复核: " + (L.class === "diagnostic" ? "not required for a diagnostic batch / 诊断批次不需要" : !rv.required && !review ? (report && report.humanReviewPending === true ? "pending (report: humanReviewPending) / 待复核" : "no review items / 没有复核项")
        : !review ? "no review file loaded / 未载入复核文件" : rv.status + " · " + rv.counts.decided + "/" + rv.counts.items + " decided, " + rv.counts.fails + " failed, " + rv.counts.overrides + " overrides, " + rv.counts.pending + " pending"),
      "- Final verdict / 最终结论: " + (L.final.refused ? "refused, a final verdict never takes a diagnostic batch / 不适用，最终结论不收诊断批次"
        : L.final.outputs.length ? L.final.outputs.map(o => o.kind + " " + o.scope + ": " + o.verdict + (o.reviewStatus ? " (review " + o.reviewStatus + ")" : "")).join("; ") : "none loaded; the page never works one out / 未载入，页面不自己算"),
      "",
      "Not included / 没有放进来",
    ];
    if (L.class === "diagnostic") notes.push("- DIAGNOSTIC: for development only. Do not count these runs toward any gate or final verdict. / 诊断批次只用于开发，不计入任何关口或最终结论。");
    const ignored = src ? src.ignored : [];
    if (ignored.length) for (const x of ignored) lines.push("- " + x.path + " (" + x.size + " bytes): in the opened folder, not read by the page / 文件夹里有，页面不读取");
    else lines.push("- (no other files in the opened folder / 打开的文件夹里没有其他文件)");
    if (!report && batch && M.isCalibrationKind(batch.kind)) lines.push("- No calibration report was loaded for this batch / 这个批次没有载入校准报告");
    lines.push(
      "- Cards, student prompts, the checker, build outputs and launch evidence are not part of a runs folder; attach them separately if the reviewer needs them. / 卡片、学生提示、检查器、编译产物和启动证据不在 runs 文件夹里，需要时另附。",
      "",
      "Limits / 限制",
      ...notes,
      "- The page does not read the ledger database (.premium.sqlite), re-run the checker or check provider invoices. / 页面不读账本数据库，不重跑检查器，不核对厂商账单。",
      "- Costs are the runner's price-table estimates unless an invoice was reconciled. / 费用是价格表估算，除非已对账。",
      "- A SHA-256 sum shows a file has not changed since this export. It is not a signature. / 哈希只说明导出后没变，不是签名。", "");
    add("README.txt", lines.join("\n"), "readme");
    // The manifest lists every file above with its role and hash, then the layers as the page read them.
    const manifest = {
      schema: "tutorbench.observatory-review-pack", schemaVersion: 1, exportedAt,
      source: synthetic ? { kind: "synthetic-sample", originalBytes: false } : { kind: "folder", name: st.source.name || null, runsFolders: src.roots, originalBytes: true },
      ...L,
      counts: { records: recs.length, adopted: recs.filter(r => !sup[r.runId]).length, superseded: recs.filter(r => sup[r.runId]).length, reviewItems: reviewRows.length, studentMessages: messageRows.length, readerNotes: noteRows.length },
      files: files.map(f => ({ path: f.path, role: f.role, bytes: P.bytesOf(f.data).length, sha256: P.sha256(P.bytesOf(f.data)),
        ...(f.runId ? { runId: f.runId, adopted: f.adopted } : {}), ...(f.columns ? { rows: f.rows, columns: f.columns } : {}) })),
      notRead: ignored.map(x => ({ path: x.path, bytes: x.size })),
      rules: [
        "Machine verdict, content review and final verdict are separate layers; the page copies each from its own file and never derives one from another.",
        "A diagnostic batch needs no content review, and no gate or final verdict may count it.",
        "An undecided needs_review item counts as fail once the review is complete; auto_fail passes only with an override.",
        "Usage counts that no call carried are null (not measured), never zero; known gives how many calls carried each.",
        "notes.csv (role reader-notes), when present, holds notes a reader wrote in the exporting browser. It is not evidence, and no layer reads it.",
      ],
    };
    add("manifest.json", JSON.stringify(manifest, null, 2) + "\n", "manifest");
    files.push({ path: "SHA256SUMS.txt", data: files.map(f => P.sha256(P.bytesOf(f.data)) + "  " + f.path).join("\n") + "\n" });
    saveZip(P.zip(files.map(f => ({ path: folder + f.path, data: f.data })), exportedAt), "review-pack-" + batchId + ".zip");
  }

  // ---------- Calibration ----------
  // One calibration batch at a time. Three layers stay apart: the machine check (copied from the report), formal tutor
  // scoring (never, for a calibration batch) and the independent content review (only the report's pending flag; this page
  // records no review outcome). Nothing here re-checks a run: verdicts, groups and rates come from the report.
  const pctText = x => (x == null ? "—" : String(Math.round(x * 1000) / 10) + "%");
  const tOr = (key, fallback) => (T[st.lang][key] != null || T.en[key] != null ? t(key) : fallback);
  const expPath = e => { const s = st.files && st.files.expectations.find(x => x.value === e); return s ? s.path : "expectations.json"; };
  const runLabel = r => whoOf(r) + " · " + langShort(r.card.lang) + " #" + r.repeat.index;
  function renderCalibration() {
    const d = st.dataset, list = M.calibrationBatches(d);
    if (!list.some(b => b.batchId === st.calib)) st.calib = list.length ? list[0].batchId : null;
    if (!st.calib) return;
    const c = M.calibrationOf(d, st.calib);
    const box = $("calib");
    box.append(el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "calib-title", text: t("calibTitle") }), el("p", { class: "lede", text: t("calibLede") })),
      list.length > 1 ? el("div", { class: "filters" }, select("calib-batch", t("calibBatch"), st.calib, list.map(b => [b.batchId, batchOption(b)]),
        v => { st.calib = v; st.calibSel = null; render(); })) : el("span", { class: "mono muted", text: st.calib })));
    const side = M.calibrationSide(d, c.batchId);
    box.append(calibIdentity(side, comparePairFor(c.batchId)), classStrip(c.cls), calibLayers(c), el("div", { class: "calib-facts" }, calibCriteria(c), calibRates(c)));
    renderCalibGroups(c); renderCalibRewrites(c); renderCalibDeviations(c); renderCalibReview(c); renderCalibIntegrity(c); renderCalibUsage(c, side);
  }
  // A batch in a picker: its id, what it is for and, when it has no report, that.
  const batchOption = b => { const p = batchProfile(b); return [b.batchId, t("cls_" + clsOf(b)), b.kind === "calibration-probe" && b.gate !== "diagnostic" ? (b.phase || (b.gate ? tOr("gate_" + b.gate, b.gate) : null)) : null,
    p && p.source !== "none" ? inferenceText(p, false) : null, st.dataset.reports.has(b.batchId) ? null : t("v_none")].filter(Boolean).join(" · "); };
  // What this batch is for, among the three, with the rule that keeps them apart.
  function classStrip(cls) {
    return el("div", { class: "cls-strip" },
      el("ol", { class: "cls-list" }, ["diagnostic", "calibration", "evaluation"].map(k => el("li", { class: "cls cls-" + k + (k === cls ? " on" : ""), "aria-current": k === cls ? "true" : null },
        el("span", { class: "cls-name" }, t("cls_" + k), k === cls ? el("span", { class: "cls-here", text: t("clsHere") }) : null),
        el("span", { class: "cls-note", text: t("clsNote_" + k) })))),
      el("p", { class: "cls-rule", text: t("clsRule") }));
  }
  // Three layers, never mixed: what the checker decided, what the reviewer decided, and the gate or final verdict written
  // from both. Each is copied from its own file; the page never turns one into another.
  function calibLayers(c) {
    const m = c.machine, rv = c.review, fin = c.final, verdict = c.cannotCheck ? "CANNOT_CHECK" : m ? m.verdict : "none";
    const layer = (no, title, kind, value, notes, cls) => el("div", { class: "layer " + cls, role: "listitem" },
      el("span", { class: "layer-no", text: no }), el("h3", { text: title }),
      el("p", { class: "layer-value" }, pip(kind), el("span", { text: value })),
      notes.filter(Boolean).map(n => (n instanceof Node ? n : el("p", { class: "small muted", text: n }))));
    const vKind = v => (v === "PASS" ? "good" : v === "FAIL" ? "fail" : v === "PENDING_REVIEW" ? "needs_review" : "calibration");
    const machine = layer("1", t("layerMachine"), vKind(verdict), tOr("v_" + verdict, verdict),
      [m ? t("machineLine", { v: m.checkerRevision || m.checkerVersion, r: m.runsPassing, n: m.runs, g: m.groupsPassing, m: m.groups }) + (m.dryRun ? " · " + t("dryRunTag") : "") : null,
        m && m.reportVerdict && m.reportVerdict !== m.verdict ? t("reportSays", { v: tOr("v_" + m.reportVerdict, m.reportVerdict) }) : null,
        c.cannotCheck ? t("cannotCheckNote") : !c.report ? t("noReportNote") : null], "machine v-" + verdict.toLowerCase());
    let review;
    if (c.cls === "diagnostic") review = layer("2", t("layerReview"), "calibration", t("reviewNotNeeded"), [t("reviewDiagNote")], "review");
    else if (!rv.counts.items && !rv.file) {
      // Checker v2 writes no review items; the report's pending flag is all there is.
      review = layer("2", t("layerReview"), c.contentReview === "pending" ? "needs_review" : "calibration",
        t(c.contentReview === "pending" ? "reviewPending" : c.contentReview === "not_pending" ? "reviewNotPending" : "reviewUnstated"),
        [c.contentReview === "pending" ? t("reviewPendingNote") : c.contentReview === "unstated" ? t("reviewUnstatedNote") : null, c.checked && m.checkerVersion >= 3 ? t("reviewNoItems") : null], "review");
    } else if (!rv.file) review = layer("2", t("layerReview"), "needs_review", t("reviewNoFile"), [t("reviewNoFileNote", { n: rv.counts.needsReview + rv.counts.autoFail })], "review");
    else {
      const k = rv.counts;
      review = layer("2", t("layerReview"), rv.complete ? (k.fails || k.undecidedFail ? "fail" : "good") : "needs_review", t(rv.complete ? "reviewComplete" : "reviewOpen"),
        [t("reviewLine", { d: k.decided, n: k.items, f: k.fails, o: k.overrides }), k.pending ? t("reviewPendingLine", { p: k.pending }) : null,
          k.undecidedFail ? t("reviewUndecidedLine", { u: k.undecidedFail }) : null,
          t("reviewBy", { r: rv.reviewer || "—", b: rv.blind == null ? "—" : t(rv.blind ? "blindYes" : "blindNo") }), rv.scope ? el("p", { class: "small faint", text: rv.scope }) : null], "review");
    }
    let final;
    if (fin.diagnostic) final = layer("3", t("layerFinal"), "calibration", t("finalRefused"), [t("finalRefusedNote")], "final");
    else if (!fin.outputs.length) final = layer("3", t("layerFinal"), "calibration", t("finalNone"), [t("finalNoneNote")], "final");
    else {
      const o = fin.outputs[fin.outputs.length - 1];
      final = layer("3", t("layerFinal"), vKind(o.verdict), tOr("v_" + o.verdict, o.verdict),
        fin.outputs.map(x => [t("finalKind_" + x.kind, { s: x.scope }), x.reviewStatus ? t("finalReview", { s: tOr("reviewStatus_" + x.reviewStatus, x.reviewStatus) }) : null,
          x.batches.length > 1 ? t("finalMerged", { n: x.batches.length }) : null, x.overrides.length ? t("finalOverrides", { n: x.overrides.length }) : null,
          x.errors.length ? t("finalErrors", { n: x.errors.length }) : null].filter(Boolean).join(" · ")), "final v-" + String(o.verdict).toLowerCase());
    }
    return el("div", { class: "layers", role: "list" }, machine, review, final);
  }
  function calibCriteria(c) {
    const cr = c.criteria, e = c.expectations, items = [];
    if (e) {
      items.push(t("critRun", { h: cr.maxHard, s: cr.maxSoft }));
      if (c.machine && c.machine.dryRun) items.push(t("critDryGroup"));
      else items.push(t(cr.probes ? "critProbe" : "critGroup", { r: cr.groupRuns, m: cr.minPassingRuns }));
      items.push(t(cr.probes ? "critProbeAll" : "critAll"));
    }
    if (cr && cr.rewriteRateMax != null) items.push(t("critRewrite", { x: pctText(cr.rewriteRateMax) }));
    return el("div", { class: "criteria" }, el("h3", { text: t("criteriaTitle") }), items.length ? el("ul", null, items.map(x => el("li", { text: x }))) : null,
      el("p", { class: "small faint", text: e ? t("criteriaFrom", { f: expPath(e), v: cr.rulesVersion || "—" }) : t("criteriaMissing") }));
  }
  function calibRates(c) {
    const m = c.machine;
    if (!m) return null;
    const fig = (label, value, sub, flag, cls) => el("div", { class: "rate-fig" + (cls ? " " + cls : "") }, el("span", { class: "rf-label", text: label }),
      el("span", { class: "rf-num", text: value }), flag ? el("span", { class: "rf-flag", text: flag }) : null, el("span", { class: "rf-sub", text: sub }));
    const w = m.rewrite, dc = m.discard, ft = m.firstTryByMessage, fm = m.observedFormats;
    // Checker v3 also counts, per student message, how often the first reply was accepted, and the formats it saw.
    const extra = ft || fm ? el("div", { class: "rates-more" },
      ft ? el("div", null, el("span", { class: "rf-label", text: t("firstTry") }), el("span", { class: "rf-sub", text: t("firstTrySub") }),
        el("div", { class: "ft" }, Object.entries(ft).sort((a, b) => Number(a[0]) - Number(b[0])).map(([n, x]) => el("span", { class: "ft-cell" },
          el("span", { class: "small faint", text: t("msgCol", { n }) }), el("span", { class: "ft-num", text: x.accepted + "/" + x.positions }))))) : null,
      fm ? el("div", null, el("span", { class: "rf-label", text: t("formats") }),
        el("div", { class: "tags" }, Object.entries(fm).sort((a, b) => b[1] - a[1]).map(([k, n]) => el("span", { class: "tag" + (k === "json" ? "" : " soft"), text: k + " " + n })))) : null) : null;
    return el("div", { class: "rates-wrap" }, el("div", { class: "rates" },
      w ? fig(t("rateRewrite"), pctText(w.rate), t("rateRewriteSub", { x: w.extraRewrites, p: w.positions, m: pctText(w.max) }),
        w.pass === false ? "✕ " + t("overLimit") : w.pass === true ? "✓ " + t("withinLimit") : null, w.pass === false ? "over" : null) : null,
      dc ? fig(t("rateDiscard"), pctText(dc.rate), t("rateDiscardSub", { d: dc.discarded, a: dc.attempts }), null) : null,
      fig(t("rateSpend"), usd(m.spentUsd), t("rateSpendSub") + (m.batchStatus ? " · " + code(m.batchStatus) : ""), null)), extra);
  }

  // A student specimen: the stem grows one node per student message; each message the model wrote puts out a leaf that
  // grows with the times it was sent back. A red leaf is a hard deviation the checker found at that message, a dashed
  // one a soft deviation. The head is the checker's result. Dots by the root are discarded attempts.
  function studentData(rec, check) {
    const atts = M.attemptsOf(rec), last = atts[atts.length - 1];
    const students = last.lines.filter(l => l.role === "student");
    const dev = new Map();
    if (check) {
      for (const line of check.hard || []) { const p = M.parseCheckerLine(line); if (p.n != null) dev.set(p.n, "hard"); }
      for (const line of check.soft || []) { const p = M.parseCheckerLine(line); if (p.n != null && !dev.has(p.n)) dev.set(p.n, "soft"); }
    }
    return { n: students.length, fixed: students.map(s => !!s.fixed || !!s.prefix), rewrites: students.map(s => (s.checks && s.checks.regenerated) || 0), dev,
      seeds: atts.filter(a => a.status === "discarded").length, left: !!(rec.end && rec.end.reason === "left"), kind: check ? (check.pass ? "good" : "fail") : "calibration" };
  }
  function drawStudent(target, d, maxN, big) {
    const step = SP_ROOM / Math.max(1, maxN), cx = SPW / 2, top = SPH - d.n * step;
    target.append(svg("line", { class: "stem", x1: cx, x2: cx, y1: SPH, y2: top }));
    for (let i = 1; i <= d.n; i++) {
      const dev = d.dev.get(i), k = d.rewrites[i - 1] || 0;
      if (d.fixed[i - 1] && !dev) continue;
      const y = SPH - (i - .5) * step, side = i % 2 ? 1 : -1, len = 1.6 + k * 2.6 + (dev ? 1.2 : 0);
      const leaf = svg("line", { class: "leaf" + (dev ? " " + dev : "") + (k || dev ? "" : " bud"), x1: cx, y1: y, x2: cx + side * len, y2: y - len * .45 });
      if (!big) { target.append(leaf); continue; }
      // In the drawer each leaf is a target that jumps to its message.
      const g = svg("g", { class: "turn", "data-msg": i, "data-tip": t("msgN", { n: i }) + (k ? " · " + t("rewrites", { n: k }) : "") + (dev ? " · " + t("checkerAt") + " " + t(dev) : "") });
      g.append(svg("rect", { class: "hit", x: 0, y: y - step / 2, width: SPW, height: step }), leaf);
      target.append(g);
    }
    for (let s = 0; s < d.seeds; s++) target.append(svg("circle", { class: "seed", cx: cx - 3.4 - s * 2.6, cy: SPH - 1.2, r: 1 }));
    target.append(head(d.kind, cx, top - HEAD - .6 - (d.left ? 3.4 : 0)));
    return target;
  }
  function studentTip(rec, check, d) {
    return [runLabel(rec), check ? t(check.pass ? "sHeadPass" : "sHeadFail") + " · " + t("machineRun", { h: check.hard.length, s: check.soft.length, x: check.extraRewrites }) : t("sHeadNone"),
      code(rec.end && rec.end.reason), d.seeds ? t("discarded", { n: d.seeds }) : null].filter(Boolean).join(" · ");
  }
  function studentSpecimen(rec, check, maxN) {
    const d = studentData(rec, check);
    return drawStudent(svg("svg", { class: "sp student " + d.kind, viewBox: `0 0 ${SPW} ${SPH}`, preserveAspectRatio: "xMidYMax meet", "data-run": rec.runId, "data-tip": studentTip(rec, check, d) }), d, maxN);
  }
  function studentKey() {
    const ex = { n: 7, fixed: [true], rewrites: [0, 2, 0, 1, 0, 0, 0], dev: new Map([[4, "hard"], [6, "soft"]]), seeds: 1, left: false, kind: "fail" };
    const fig = drawStudent(svg("svg", { class: "sp key-sp", viewBox: `0 0 ${SPW} ${SPH}`, "aria-hidden": "true" }), ex, 9);
    const row = (k, v, cls) => el("div", { class: cls || null }, el("dt", { text: k }), el("dd", { text: v }));
    return el("figure", { class: "key" }, fig,
      el("dl", null, row(t("keyHead"), t("sKeyHeadIs")), row(t("keyStem"), t("sKeyStemIs")), row(t("keyLeaf"), t("sKeyLeafIs")), row(t("sKeyRed"), t("sKeyRedIs"), "crit"),
        row(t("sKeyDash"), t("sKeyDashIs")), row(t("sKeySeed"), t("sKeySeedIs"))),
      el("div", { class: "heads" }, [["good", "sHeadPass"], ["fail", "sHeadFail"], ["calibration", "sHeadNone"]].map(([k, l]) => el("span", null, pip(k), t(l)))));
  }

  // Plate I: one row per scripted tutor, one column per language, one student specimen per adopted run.
  function renderCalibGroups(c) {
    const box = $("calib-groups"), sup = st.dataset.supersededBy || {};
    box.append(plateHead("I", "calib-groups-title", t("plateGroups"), studentKey()));
    if (!c.groups.length) { box.append(el("p", { class: "empty-note", text: t("noData") })); return; }
    const maxN = Math.max(8, ...c.adopted.map(r => (r.transcript || []).filter(l => l.role === "student").length));
    const grid = el("div", { class: "cgrid", style: "--langs:" + c.langs.length, role: "table", "aria-labelledby": "calib-groups-title" });
    grid.append(el("div", { class: "crow head", role: "row" }, el("span", { role: "columnheader" }), c.langs.map(l => el("span", { role: "columnheader", text: langName(l) }))));
    for (const g of c.groups) {
      grid.append(el("div", { class: "crow" + (g.optional ? " optional" : ""), role: "row" },
        el("div", { class: "cwho", role: "rowheader" }, el("strong", { text: g.label }), g.purpose ? el("span", { class: "small muted cpurpose", text: g.purpose }) : null,
          g.optional ? el("span", { class: "small faint", text: t("optionalGroup") }) : null),
        g.cells.map(cell => {
          const field = el("div", { class: "field cfield" });
          for (const x of cell.runs) field.append(studentSpecimen(x.record, x.check, maxN));
          field.addEventListener("click", e => { const n = e.target.closest("[data-run]"); if (n) openRun(n.getAttribute("data-run")); });
          const replaced = c.records.filter(r => sup[r.runId] && M.runKey(r) === g.key && r.card.lang === cell.lang).length;
          const gr = cell.group, after = afterReview(c, g.key, cell.lang);
          return el("div", { class: "ccell", role: "cell" },
            el("span", { class: "clang", text: langName(cell.lang) }),
            el("div", { class: "cnum" + (gr ? (gr.optional ? "" : gr.pass ? " pass" : " fail") : " none") },
              gr ? [el("span", { class: "n", text: String(gr.passing) }), el("span", { class: "of", text: t("groupOf", { n: gr.runs }) })] : el("span", { class: "of", text: t("groupNoReport", { n: cell.runs.length }) }),
              gr && !gr.optional ? el("span", { class: "gmark" }, pip(gr.pass ? "good" : "fail"), t(gr.pass ? "groupPass" : "groupFail")) : null,
              after ? el("span", { class: "gmark after" + (after.pass ? "" : " fail"), "data-tip": t("afterReviewTip") }, t("afterReview", { p: after.passing, n: after.runs })) : null),
            el("div", { class: "cbody" }, field, replaced ? el("span", { class: "small faint", text: t("groupSuperseded", { n: replaced }) }) : null));
        })));
    }
    box.append(el("div", { class: "cgrid-box" }, grid), el("p", { class: "plate-foot", text: t("groupsNote") }));
  }

  // The group as the newest gate or final output that names this batch writes it, after the content review.
  const afterReview = (c, key, lang) => {
    const o = c.final.outputs[c.final.outputs.length - 1];
    return o ? o.groups.find(x => x.key === key && x.lang === lang) || null : null;
  };
  // A heat cell: the count in a single-hue wash, darker for more. Empty cells stay blank.
  const heatLevel = (k, max) => (k ? Math.max(1, Math.ceil((4 * k) / Math.max(1, max))) : 0);
  function selectionList(title, entries, onClear) {
    return el("div", { class: "sel" }, el("div", { class: "sel-head" }, el("strong", { text: title }), el("button", { type: "button", class: "btn-quiet", onclick: onClear }, t("selClear"))),
      el("ul", null, entries));
  }

  // Plate II: replies sent back, by rule (grouped by family) and by student message.
  function renderCalibRewrites(c) {
    const box = $("calib-rewrites");
    box.append(plateHead("II", "calib-rw-title", t("plateRewrites"), el("p", { class: "plate-note", text: t("rewritesNote") })));
    const rows = c.rejects.filter(x => !x.superseded), supN = c.rejects.length - rows.length;
    const foot = supN ? el("p", { class: "plate-foot", text: t("rejectsSuperseded", { n: supN }) }) : null;
    if (!rows.length) { box.append(el("p", { class: "empty-note", text: t("noRejects") }), foot); return; }
    const ns = [...new Set(rows.map(x => x.n))].sort((a, b) => a - b);
    const fam = ["format", "protocol", "state", "other"];
    const rules = [...new Set(rows.flatMap(x => x.reasons))].map(r => [r, M.ruleFamily([r])]).sort((a, b) => fam.indexOf(a[1]) - fam.indexOf(b[1]) || a[0].localeCompare(b[0]));
    const hits = (rule, n) => rows.filter(x => x.reasons.includes(rule) && (n == null || x.n === n));
    const max = Math.max(1, ...rules.flatMap(([r]) => ns.map(n => hits(r, n).length)));
    const sel = st.calibSel && st.calibSel.plate === "rw" && st.calibSel.batchId === c.batchId ? st.calibSel : null;
    const rerender = () => { clear(box); renderCalibRewrites(c); };
    const cell = (rule, n) => {
      const k = hits(rule, n).length, on = sel && sel.rule === rule && sel.n === n;
      return el("td", { class: "hc" }, k ? el("button", { type: "button", class: "heat h" + heatLevel(k, max) + (on ? " on" : ""), "aria-pressed": on ? "true" : "false",
        "data-tip": code(rule) + " · " + t("msgN", { n }) + " · " + k, onclick: () => { st.calibSel = on ? null : { plate: "rw", batchId: c.batchId, rule, n }; rerender(); } }, String(k)) : null);
    };
    const body = el("tbody");
    for (const f of fam) {
      const inFam = rules.filter(x => x[1] === f);
      if (!inFam.length) continue;
      body.append(el("tr", { class: "fam" }, el("th", { scope: "rowgroup", colspan: String(ns.length + 2), text: t("family_" + f) })));
      for (const [rule] of inFam) body.append(el("tr", null, el("th", { scope: "row", class: "rule", text: code(rule) }), ns.map(n => cell(rule, n)), el("td", { class: "num total", text: String(hits(rule).length) })));
    }
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "heatmap" },
      el("thead", null, el("tr", null, el("th", { text: t("ruleCol") }), ns.map(n => el("th", { class: "num", text: t("msgCol", { n }) })), el("th", { class: "num", text: t("totalCol") }))), body)));
    if (sel) {
      const picked = hits(sel.rule, sel.n), byRun = M.groupBy(picked, x => x.runId);
      box.append(selectionList(t("selTitle", { what: code(sel.rule) + " · " + t("msgN", { n: sel.n }), n: byRun.size }),
        [...byRun].map(([runId, xs]) => {
          const r = st.dataset.runs.find(y => y.runId === runId);
          return el("li", null, el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(runId, false, { attempt: xs[0].attempt, n: sel.n }) }, r ? runLabel(r) : shortRun(runId)),
            el("span", { class: "small muted", text: " " + xs.map(x => t("attemptTab", { n: x.attempt }) + (x.attemptStatus !== "kept" ? "（" + tOr("attempt_" + x.attemptStatus, code(x.attemptStatus)) + "）" : "")).join(" · ") }));
        }), () => { st.calibSel = null; rerender(); }));
    }
    if (foot) box.append(foot);
  }

  // Plate III: the checker's deviations, by group (tutor × language) and by student message. Copied from the report.
  function renderCalibDeviations(c) {
    const box = $("calib-dev");
    box.append(plateHead("III", "calib-dev-title", t("plateDeviations"), el("p", { class: "plate-note", text: t("deviationsNote") })));
    if (!c.checked) { box.append(el("p", { class: "empty-note", text: t("devNeedReport") })); return; }
    if (!c.deviations.length) { box.append(el("p", { class: "empty-note", text: t("noDeviations") })); return; }
    const ns = [...new Set(c.deviations.filter(x => x.n != null).map(x => x.n))].sort((a, b) => a - b);
    const cols = c.deviations.some(x => x.n == null) ? [...ns, null] : ns;
    const groups = c.groups.flatMap(g => g.cells.map(cell => ({ tutor: g.tutor, lang: cell.lang, label: g.label + " · " + langShort(cell.lang), runs: cell.runs.length })));
    const at = (g, n, kind) => c.deviations.filter(x => x.tutor === g.tutor && x.lang === g.lang && x.n === n && (!kind || x.kind === kind));
    const runsOf = xs => new Set(xs.map(x => x.runId)).size;
    const max = Math.max(1, ...groups.flatMap(g => cols.map(n => runsOf(at(g, n, "hard")))));
    const sel = st.calibSel && st.calibSel.plate === "dev" && st.calibSel.batchId === c.batchId ? st.calibSel : null;
    const rerender = () => { clear(box); renderCalibDeviations(c); };
    const body = el("tbody", null, groups.map(g => el("tr", null, el("th", { scope: "row", class: "rule", text: g.label }), cols.map(n => {
      const h = runsOf(at(g, n, "hard")), s = runsOf(at(g, n, "soft")), on = sel && sel.tutor === g.tutor && sel.lang === g.lang && sel.n === n;
      if (!h && !s) return el("td", { class: "hc" });
      return el("td", { class: "hc" }, el("button", { type: "button", class: "heat h" + heatLevel(h, max) + (on ? " on" : ""), "aria-pressed": on ? "true" : "false",
        "data-tip": g.label + " · " + (n == null ? t("wholeRun") : t("msgN", { n })) + " · " + t("hard") + " " + h + " · " + t("soft") + " " + s,
        onclick: () => { st.calibSel = on ? null : { plate: "dev", batchId: c.batchId, tutor: g.tutor, lang: g.lang, n }; rerender(); } },
        h ? el("span", { class: "hn", text: String(h) }) : null, s ? el("span", { class: "sn", text: t("softShort") + " " + s }) : null));
    }))));
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "heatmap dev" },
      el("thead", null, el("tr", null, el("th", { text: t("groupCol") }), cols.map(n => el("th", { class: "num", text: n == null ? t("wholeRun") : t("msgCol", { n }) })))), body)));
    if (sel) {
      const g = groups.find(x => x.tutor === sel.tutor && x.lang === sel.lang);
      const picked = g ? at(g, sel.n) : [];
      const byRun = M.groupBy(picked, x => x.runId);
      box.append(selectionList(t("selTitle", { what: (g ? g.label : "") + " · " + (sel.n == null ? t("wholeRun") : t("msgN", { n: sel.n })), n: byRun.size }),
        [...byRun].map(([runId, xs]) => {
          const r = st.dataset.runs.find(y => y.runId === runId);
          return el("li", null, el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(runId, false, sel.n == null ? null : { n: sel.n }) }, r ? runLabel(r) : shortRun(runId)),
            xs.map(x => el("div", { class: "small" }, el("span", { class: "tag" + (x.kind === "hard" ? " crit" : ""), text: t(x.kind) }), " ", el("span", { class: "mono", text: x.text }))));
        }), () => { st.calibSel = null; rerender(); }));
    }
  }

  // Plate IV: the content review. Rows are the checker's labels, columns the reviewer's decisions; each cell lists its
  // items. Decisions are copied from the review file, and the result of an undecided item follows the stated rules.
  function renderCalibReview(c) {
    const box = $("calib-review"), rv = c.review;
    box.append(plateHead("IV", "calib-review-title", t("plateReview"), el("p", { class: "plate-note", text: t("reviewPlateNote") })));
    if (!c.checked) { box.append(el("p", { class: "empty-note", text: t("devNeedReport") })); return; }
    if (!rv.items.length) { box.append(el("p", { class: "empty-note", text: t("reviewNoItems") })); return; }
    if (c.cls === "diagnostic") box.append(el("p", { class: "small muted", text: t("reviewDiagNote") }));
    const rows = ["auto_pass", "needs_review", "auto_fail", ...Object.keys(rv.byMachine).filter(k => !["auto_pass", "needs_review", "auto_fail"].includes(k))];
    const cols = ["pass", "fail", "undecided"];
    const at = (m, dcs) => rv.items.filter(x => x.machine === m && (x.decision || "undecided") === dcs);
    const max = Math.max(1, ...rows.flatMap(m => cols.map(k => at(m, k).length)));
    const sel = st.calibSel && st.calibSel.plate === "rv" && st.calibSel.batchId === c.batchId ? st.calibSel : null;
    const rerender = () => { clear(box); renderCalibReview(c); };
    const body = el("tbody", null, rows.map(m => el("tr", null, el("th", { scope: "row", class: "rule", text: tOr("m_" + m, m) }), cols.map(k => {
      const xs = at(m, k), n = xs.length, on = sel && sel.m === m && sel.k === k;
      if (!n) return el("td", { class: "hc" });
      // Within a cell, items that override the machine or count as fail by the rules are marked.
      const flag = xs.some(x => x.overridesMachine) ? " ↺" : xs.some(x => x.undecidedFail) ? " ✕" : "";
      return el("td", { class: "hc" }, el("button", { type: "button", class: "heat h" + heatLevel(n, max) + (on ? " on" : ""), "aria-pressed": on ? "true" : "false",
        "data-tip": tOr("m_" + m, m) + " · " + t("dec_" + k) + " · " + t("itemsN", { n }),
        onclick: () => { st.calibSel = on ? null : { plate: "rv", batchId: c.batchId, m, k }; rerender(); } }, String(n) + flag));
    }), el("td", { class: "num total", text: String(rv.items.filter(x => x.machine === m).length) }))));
    box.append(el("div", { class: "scroll-x" }, el("table", { class: "heatmap review" },
      el("thead", null, el("tr", null, el("th", { text: t("machineLabelCol") }), cols.map(k => el("th", { class: "num", text: t("dec_" + k) })), el("th", { class: "num", text: t("totalCol") }))), body)));
    box.append(reviewAgreementBlock(M.reviewAgreement(rv)));
    if (sel) {
      const picked = at(sel.m, sel.k);
      box.append(selectionList(t("selTitle", { what: tOr("m_" + sel.m, sel.m) + " · " + t("dec_" + sel.k), n: new Set(picked.map(x => x.runId)).size }),
        picked.map(x => el("li", { class: "ritem" },
          el("div", { class: "ritem-head" }, el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(x.runId, false, x.messages.length ? { n: x.messages[0] } : null) },
            x.record ? runLabel(x.record) : shortRun(x.runId)),
          el("span", { class: "mono small", text: x.itemId }), x.messages.length ? el("span", { class: "small faint", text: x.messages.map(n => t("itemAt", { n })).join(" · ") }) : null,
          el("span", { class: "tag" + (x.effective === "fail" ? " crit" : x.effective === "pending" ? " soft" : ""), text: t("eff_" + x.effective) }),
          x.overridesMachine ? el("span", { class: "tag accent", text: t("overridesTag") }) : null, x.undecidedFail ? el("span", { class: "tag crit", text: t("undecidedFailTag") }) : null),
          x.question ? el("div", { class: "small muted", text: t("itemQuestion") + colon() + x.question }) : null,
          x.machineQuote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("machineQuote") + " " }), el("q", { text: x.machineQuote })) : null,
          x.quote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("itemQuote") + " " }), el("q", { text: x.quote })) : null,
          x.note ? el("div", { class: "small muted", text: t("itemNote") + colon() + x.note }) : null)),
        () => { st.calibSel = null; rerender(); }));
    }
    if (rv.unknown.length) box.append(el("p", { class: "small stopped" }, t("reviewUnknown", { n: rv.unknown.length }) + " ",
      el("span", { class: "mono", text: rv.unknown.slice(0, 6).map(x => shortRun(x.recordId) + "/" + x.itemId).join(", ") })));
    box.append(el("p", { class: "plate-foot", text: t("reviewRules") }));
  }

  // How often the reviewer came to the checker's own pass or fail, as a share and as Cohen's kappa, with what was left out.
  function reviewAgreementBlock(ag) {
    const fig = (label, value, sub, cls) => el("div", { class: "rate-fig" + (cls ? " " + cls : "") }, el("span", { class: "rf-label", text: label }),
      el("span", { class: "rf-num", text: value }), el("span", { class: "rf-sub", text: sub }));
    const block = el("div", { class: "block agree-block" }, el("h3", { text: t("agreeTitle") }));
    const left = ag.aside.needsReview + ag.aside.undecided + ag.aside.other;
    const aside = fig(t("agreeAside"), String(left), t("agreeAsideSub", { r: ag.aside.needsReview, u: ag.aside.undecided + ag.aside.other }));
    if (!ag.n) { block.append(el("p", { class: "small muted", text: t("agreeNone") }), el("div", { class: "rates agree" }, aside)); return block; }
    block.append(el("div", { class: "rates agree" },
      fig(t("agreeRate"), pct0(ag.observed), t("agreeRateSub", { a: ag.agree, n: ag.n })),
      ag.kappa == null ? fig(t("agreeKappa"), t("agreeKappaNull"), t("agreeKappaNullSub"), "na") : fig(t("agreeKappa"), kappaText(ag.kappa), t("agreeKappaSub"), ag.kappa < 0.4 ? "weak" : null),
      aside), el("p", { class: "small faint", text: t("agreeNote") }));
    return block;
  }
  const pct0 = x => (x == null ? "—" : Math.round(x * 100) + "%");
  const kappaText = k => (k == null ? "—" : (k < 0 ? "−" : "") + Math.abs(k).toFixed(2));

  // Plate V: whether the batch itself is whole, from the report where it says so and from the records otherwise.
  // Why a record stopped: its last attempt's reason when the record has attempts (v4+), else its end.
  const stopReason = r => { const a = Array.isArray(r.attempts) && r.attempts.length ? r.attempts[r.attempts.length - 1] : null; return (a && a.status !== "kept" && a.reason) || (r.end && r.end.reason); };
  function renderCalibIntegrity(c) {
    const box = $("calib-int"), d = st.dataset, sup = d.supersededBy || {}, m = c.machine;
    box.append(plateHead("V", "calib-int-title", t("plateIntegrity")));
    const dl = el("dl", { class: "kv integrity" });
    const row = (k, ...v) => dl.append(el("dt", { text: k }), el("dd", null, ...v));
    const none = () => el("span", { class: "muted", text: t("intNone") });
    if (c.checked) {
      row(t("intCohort"), m.cohortErrors.length ? el("ul", null, m.cohortErrors.map(x => el("li", { class: "small stopped mono", text: x }))) : el("span", { class: "muted", text: t("intCohortOk") }));
      const inReport = new Set(c.report.runs.map(x => x.runId)), missing = c.adopted.filter(r => !inReport.has(r.runId));
      if (missing.length) row(t("intMissing"), el("div", { class: "tags" }, missing.map(r => runButton(r.runId))));
    }
    const replaced = c.records.filter(r => sup[r.runId]);
    row(t("intSuperseded"), replaced.length ? el("div", { class: "sup-list" }, replaced.map(r => el("div", { class: "small" }, runButton(r.runId),
      " " + t("intSupLine", { s: code(r.status) + " · " + code(stopReason(r)), usd: usd(r.usage ? r.usage.totalUsd : null) }) + " → ", runButton(sup[r.runId])))) : none());
    const tr = M.transportOf(c.records, sup).filter(x => x.error);
    row(t("intTransport"), tr.length ? [el("span", { text: t("intTransportLine", { n: tr.length }) + " " }),
      el("button", { type: "button", class: "btn-quiet", onclick: () => { st.callsOpen = c.batchId; setView("checks"); const n = $("calls-" + c.batchId); if (n) n.scrollIntoView({ block: "start" }); } }, t("openChecks") + " →")] : none());
    const id = M.identityOf(c.batch, c.records, sup);
    const fps = m && m.fingerprints ? m.fingerprints.map(f => ({ value: f.system_fingerprint, conversations: f.conversations, adopted: f.adopted, superseded: f.superseded }))
      : ((id.roles.find(g => g.role === "student") || {}).fingerprints || []);
    const si = (m && m.servingIdentity) || id.servingIdentity;
    row(t("intIdentity"), el("div", { class: "small" }, t("servingIdentity", { r: t("role_student") }) + " ", el("strong", { text: si ? code(si) : t("notRecorded") })),
      fps.map(f => el("div", { class: "small mono", text: t("fpLine", { v: fpText(f.value), c: f.conversations, a: f.adopted, s: f.superseded }) })),
      (m ? m.multipleFingerprints : id.multipleFingerprints) ? el("div", { class: "small stopped", text: t("multipleFingerprints") }) : null);
    const cache = M.cacheOf(c.batch, c.records), learner = cache.models.filter(x => x.role === "student");
    row(t("intCache"), !cache.recorded ? el("span", { class: "muted", text: t("cacheNotRecorded") }) : learner.map(x => el("div", { class: "small", text: t("intCacheLine", { m: x.model, o: x.observed, c: x.calls }) })));
    const h = M.batchHistory(c.batch || {});
    row(t("intBatch"), el("span", { text: [t("nowStatus", { s: code(h.status) }), h.earlierStop ? t("earlierStop", { s: code(h.earlierStop), n: c.records.filter(r => r.restartOf).length }) : null,
      ...h.topUps.map(x => t("topUp", { from: usd(x.from), to: usd(x.to) }))].filter(Boolean).join(" · ") }));
    const b = c.batch || {};
    if (b.gate || b.phase) row(t("intGate"), el("span", { text: [b.phase, b.gate ? tOr("gate_" + b.gate, b.gate) : null, b.probeSetVersion ? t("probeSet") + " " + b.probeSetVersion : null].filter(Boolean).join(" · ") }));
    if (b.calibrationSeries) row(t("intSeries"), el("span", { class: "mono small", text: b.calibrationSeries + (b.seriesSpentUsd != null ? " · " + usd(b.seriesSpentUsd) : "") }));
    if (b.priorBatchIds && b.priorBatchIds.length) row(t("intPrior"), el("span", { class: "mono small", text: b.priorBatchIds.join(", ") }));
    if (b.responseFormat) row(t("intResponse"), el("span", { class: "mono small", text: JSON.stringify(b.responseFormat) }));
    if (m && m.pins) row(t("intPins"), Object.entries(m.pins).map(([k, v]) => el("div", { class: "small mono", "data-tip": typeof v === "string" ? v : null,
      text: k + ": " + (v && typeof v === "object" ? [v.id, v.version, v.contentHash ? shortHash(v.contentHash) : null].filter(Boolean).join(" ") : shortHash(String(v))) })));
    const f = st.files;
    if (f && f.roots.length > 1) row(t("intFolders"), el("ul", null, f.roots.map(x => el("li", { class: "small mono", text: x || "./" }))));
    row(t("intFiles"), el("span", { class: "small", text: f ? t("filesLine", { r: f.records.size, b: f.batches.size, p: f.reports.size, e: f.expectations.length, i: f.ignored.length }) + " · " + t("filesLine2", { v: f.reviews.size, g: f.gates.length, s: f.probeSets.length }) : t("filesSample") }),
      f && f.ignored.length ? el("details", { class: "ignored" }, el("summary", { class: "small faint", text: t("filesIgnored", { n: f.ignored.length }) }),
        el("ul", null, f.ignored.slice(0, 200).map(x => el("li", { class: "small mono", text: x.path })))) : null);
    box.append(dl, el("div", { class: "bcalls-foot" }, el("button", { type: "button", onclick: () => exportPack(c.batchId) }, t("exportPack") + " ↓"),
      el("span", { class: "small faint", text: t("exportNote") + (f ? "" : " " + t("exportSynthetic")) })));
  }

  // ---------- inference settings and usage ----------
  // Small dollar amounts keep their digits: a probe batch can cost a cent.
  const usdFine = x => (x == null ? "—" : "$" + (x >= 1 ? x.toFixed(2) : (Math.round(x * 1e7) / 1e7).toFixed(7).replace(/0+$/u, "").replace(/\.$/u, "")));
  const latText = ms => (ms == null ? t("notMeasured") : t("sec2", { v: (ms / 1000).toFixed(2) }));
  const ratioText = x => (x == null ? "" : "×" + x.toFixed(2));
  // A summed count is "not measured" when no call carried it, never zero; coverage says how many did.
  const sumText = s => (s.known ? fmtInt(s.total) : t("notMeasured"));
  const covText = (s, n) => t("coverage", { k: s.known, n });
  const shortCommit = v => (v == null ? null : String(v).replace(/\b([0-9a-f]{7})[0-9a-f]{33}\b/gu, "$1"));
  // How a model was asked to answer, in words: "reasoning High · max output 8192 · temperature not sent". Nothing is
  // guessed: thinking switched on without an effort is "effort unknown", and an older record says what it does not have.
  function inferenceText(p, full) {
    if (!p) return t("infMixed");
    const name = M.inferenceName(p);
    const head = name == null ? t("infUnrecorded") : name === "on" ? t("infOnUnknown") : t("infName", { n: name });
    if (!full || p.source === "none") return head;
    return [head, p.maxOutputTokens != null ? t("infMax", { n: p.maxOutputTokens }) : null,
      p.temperature !== undefined ? t("infTemp", { v: p.temperature }) : t(p.source === "inference" ? "infTempNotSent" : "infTempUnrecorded")].filter(Boolean).join(" · ");
  }
  // A batch's simulated student, from its first record (the comparison lists any batch whose records disagree).
  const batchProfile = b => { const r = st.dataset.runs.find(x => x.batchId === b.batchId); return r ? M.studentProfile(r, b) : null; };
  // One value of a comparison part as a short label; an object (a price table, the report's pins) by its version and hash.
  const partText = (part, v) => (v == null ? t("notRecordedShort") : part === "temperature" && v === "not sent" ? t("notSent")
    : typeof v === "object" ? [v.version || null, shaHex(JSON.stringify(v)) ? "#" + shaHex(JSON.stringify(v)).slice(0, 8) : null].filter(Boolean).join(" · ")
      : part === "runner" ? shortCommit(v) : shortHash(String(v)));
  const partsText = (part, vs) => (vs.length ? vs.map(v => partText(part, v)).join(", ") : "—");
  const partsTip = vs => vs.filter(v => v != null).map(v => (typeof v === "object" ? JSON.stringify(v) : String(v))).join("\n") || null;

  // The experiment's identity for the simulated student, in one line: what was asked and what answered, how it was
  // asked to think, and the code and materials around it, each as the records and the report wrote it.
  function calibIdentity(side, pair) {
    const P = side.parts, list = (part, vs) => vs.filter(v => v != null).map(v => partText(part, v)).join(", ");
    const item = (k, v, cls, tip) => (v ? el("span", { class: "ident-item", role: "listitem" }, el("span", { class: "ident-k", text: t(k) }),
      el("span", { class: "ident-v" + (cls ? " " + cls : ""), text: v, "data-tip": tip || null })) : null);
    return el("div", { class: "ident-row" },
      el("div", { class: "ident", role: "list", "aria-label": t("id_student") },
        item("id_student", list("studentModel", P.studentModel) || t("notRecordedShort"), "mono"),
        item("id_returned", list("returnedModel", P.returnedModel), "mono"),
        item("id_inference", inferenceText(side.profile, true), "strong", side.profile ? t("infSource_" + side.profile.source) : null),
        item("id_fingerprint", list("fingerprint", P.fingerprint), "mono"),
        item("id_runner", list("runner", P.runner), "mono", partsTip(P.runner.filter(Boolean))),
        item("id_checker", list("checker", P.checker), "mono"),
        item("id_card", list("card", P.card), "mono", partsTip(P.card.filter(Boolean))),
        item("id_protocol", list("protocol", P.protocol), "mono", partsTip(P.protocol.filter(Boolean))),
        item("id_probeSet", list("probeSet", P.probeSet), "mono")),
      pair ? el("button", { type: "button", class: "btn-quiet", onclick: () => { [st.ccA, st.ccB] = pair; setView("compare"); } }, t("idOpenCompare")) : null);
  }
  // The pair the calibration view's "compare" link opens: the default pair when this batch is in it, else this batch
  // against the newest other batch of its kind.
  function comparePairFor(batchId) {
    const d = st.dataset, list = M.calibrationBatches(d);
    if (list.length < 2) return null;
    const pair = M.defaultCalibrationPair(d);
    if (pair && pair.includes(batchId)) return pair;
    const me = list.find(b => b.batchId === batchId), other = list.filter(b => b.batchId !== batchId).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const partner = other.find(b => me && b.kind === me.kind) || other[0];
    return [partner.batchId, batchId];
  }

  // Calibration Plate VI: what the simulated student's calls used. Counted from the calls themselves, every attempt
  // included; the runner's own totals, when the batch or its report has them, sit beside them with whether they agree.
  function renderCalibUsage(c, side) {
    const box = $("calib-usage"), u = side.usage;
    box.append(plateHead("VI", "calib-usage-title", t("plateUsage"), el("p", { class: "plate-note", text: t("usageNote") })));
    if (!u.calls) { box.append(el("p", { class: "empty-note", text: t("u_noCalls") })); return; }
    const fig = (label, value, sub, cov) => el("div", { class: "rate-fig" }, el("span", { class: "rf-label", text: label }), el("span", { class: "rf-num", text: value }),
      el("span", { class: "rf-sub", text: sub }), el("span", { class: "rf-sub", text: cov }));
    const perPos = u.usd.total != null && side.positions ? u.usd.total / side.positions : null;
    box.append(el("div", { class: "rates usage" },
      fig(t("u_output"), sumText(u.output), t("u_outputSub", { r: sumText(u.reasoning), v: sumText(u.visible) }), covText(u.output, u.calls)),
      fig(t("u_usd"), usdFine(u.usd.total), perPos != null ? t("u_usdSub", { p: usdFine(perPos) }) : t("u_usdSubNoPos"), covText(u.usd, u.calls)),
      fig(t("u_latency"), latText(u.latency.median), t("u_latencySub", { p: latText(u.latency.p90), m: latText(u.latency.max) }), covText(u.latency, u.calls))));
    const dl = el("dl", { class: "kv integrity" });
    const row = (k, ...v) => dl.append(el("dt", { text: k }), el("dd", null, ...v));
    // Each count on one line with its coverage beside it.
    const val = (text, s) => el("span", null, text, el("span", { class: "small faint", text: " · " + covText(s, u.calls) }));
    row(t("u_calls"), el("span", { text: t("u_callsLine", { n: u.calls, r: u.records }) + (u.notSent ? " · " + t("u_notSent", { n: u.notSent }) : "") }));
    row(t("u_input"), val(u.input.known ? t("u_inputLine", { n: fmtInt(u.input.total), h: sumText(u.cacheHit), m: sumText(u.cacheMiss) }) : t("notMeasured"), u.input));
    row(t("u_reasoning"), val(sumText(u.reasoning), u.reasoning));
    row(t("u_visible"), val(sumText(u.visible), u.visible));
    row(t("u_truncated"), val(u.truncated.known ? t("u_truncLine", { n: u.truncated.total }) : t("notMeasured"), u.truncated));
    if (u.emptyVisible) row(t("u_empty"), el("span", { class: "stopped", text: t("u_emptyLine", { n: u.emptyVisible }) }));
    if (u.usd.estimated) row(t("u_usd"), el("span", { class: "small", text: t("u_estimated", { n: u.usd.estimated }) }));
    const w = side.written;
    if (w) {
      const diff = M.usageDiffers(w, c.records), n = x => (x == null ? t("notMeasured") : fmtInt(x));
      row(t("u_written"), el("div", { class: "small mono", text: t("u_writtenLine", { o: n(w.outputTokens), r: n(w.reasoningTokens), v: n(w.visibleOutputTokens), u: usdFine(w.usd) }) }),
        el("div", { class: "small" + (diff.length ? " stopped" : " muted"), text: diff.length ? t("u_writtenBad", { f: diff.join(", ") }) : t("u_writtenOk") }));
    }
    if (side.reconciled) row(t("u_reconciled"), Object.entries(side.reconciled).map(([p, v]) => el("div", { class: "small mono", text: p + " " + usdFine(v) })));
    box.append(dl);
  }

  // ---------- Compare: two calibration or probe batches ----------
  // What differs first, part by part; then the probes (or scripted tutors) both ran in each language from the same fixed
  // prefix, each side's machine counts as its report gives them; then what the simulated student's calls used. Counts
  // only: five repeats a cell decide nothing, and a diagnostic batch never stands in for a formal gate.
  function renderCalibCompare() {
    const d = st.dataset, box = $("calib-compare"), list = M.calibrationBatches(d);
    box.append(plateHead("", "ccmp-title", t("ccmpTitle"), el("p", { class: "plate-note", text: t("ccmpNote") })));
    if (list.length < 2) { box.append(el("p", { class: "empty-note", text: t("ccmpNone") })); return; }
    const ids = list.map(b => b.batchId);
    if (!ids.includes(st.ccA) || !ids.includes(st.ccB)) [st.ccA, st.ccB] = M.defaultCalibrationPair(d) || [ids[1], ids[0]];
    const rerender = () => { clear(box); renderCalibCompare(); };
    const opts = list.map(b => [b.batchId, batchOption(b)]);
    box.append(el("div", { class: "pickers" },
      el("div", { class: "picker a" }, select("ccmp-a", t("sideA"), st.ccA, opts, v => { st.ccA = v; rerender(); })),
      el("button", { type: "button", class: "btn-quiet swap", "aria-label": t("swap"), "data-tip": t("swap"), onclick: () => { [st.ccA, st.ccB] = [st.ccB, st.ccA]; rerender(); } }, "⇄"),
      el("div", { class: "picker b" }, select("ccmp-b", t("sideB"), st.ccB, opts, v => { st.ccB = v; rerender(); }))));
    const cmp = M.calibrationCompare(d, st.ccA, st.ccB), A = cmp.a, B = cmp.b;
    if (cmp.diagnostic) box.append(el("p", { class: "ccmp-diag", role: "note" }, el("strong", { text: t("ccmpDiag") }), " " + t(A.cls === B.cls ? "ccmpClassesSame" : "ccmpClasses", { a: tOr("clsWord_" + A.cls, t("cls_" + A.cls)), b: tOr("clsWord_" + B.cls, t("cls_" + B.cls)) })));

    // What differs: every part, the differing ones first and in ink.
    const differs = new Set(cmp.changed);
    const rows = [...cmp.parts].sort((x, y) => (differs.has(y.part) ? 1 : 0) - (differs.has(x.part) ? 1 : 0)).map(p => el("div", { class: "drow" + (differs.has(p.part) ? " differs" : ""), role: "row" },
      el("span", { class: "dpart", role: "rowheader", text: t("cpart_" + p.part) }),
      el("span", { class: "dval mono", role: "cell", text: partsText(p.part, p.a), "data-tip": partsTip(p.a) }),
      el("span", { class: "dval mono", role: "cell", text: p.same ? t("partSame") : partsText(p.part, p.b), "data-tip": p.same ? null : partsTip(p.b) })));
    box.append(el("div", { class: "block" }, el("h3", { text: t("diffTitle") }),
      el("div", { class: "dtable", role: "table" }, el("div", { class: "drow head", role: "row" }, el("span", { role: "columnheader" }), el("span", { role: "columnheader", text: "A · " + A.batchId }),
        el("span", { role: "columnheader", text: "B · " + B.batchId })), rows)));
    const names = cmp.changed.map(p => t("cpart_" + p)).join(st.lang === "zh" ? "、" : ", ");
    const notes = [!cmp.changes ? t("ccmpSame") : cmp.changes === 1 ? t("ccmpOne", { p: names }) : t("ccmpMany", { n: cmp.changes, p: names })];
    if (A.profile && B.profile && JSON.stringify(A.profile) === JSON.stringify(B.profile)) notes.push(t("ccmpProfileSame"));
    for (const [s, side] of [["A", A], ["B", B]]) if (side.mixedProfiles) notes.push(t("ccmpMixedSide", { s }));
    box.append(el("div", { class: "cmp-verdict unsure" }, el("div", { class: "cmp-notes" }, notes.map(n => el("p", { text: n })))));

    // The cells both ran: A and B on a 0–100% line, the counts beside it.
    const cellsBlock = el("div", { class: "block" }, el("h3", { text: t("ccmpCellsTitle") }), el("p", { class: "small muted", text: t("ccmpCellsNote") }));
    if (!cmp.cells.length) cellsBlock.append(el("p", { class: "empty-note", text: t("ccmpNoCells") }));
    else {
      const chart = el("div", { class: "spread cmp ccmp", role: "table", "aria-label": t("ccmpCellsTitle") });
      chart.append(el("div", { class: "srow counts axis-row", role: "row" }, el("span", { role: "columnheader" }),
        el("div", { class: "track axis", role: "columnheader" }, [0, 25, 50, 75, 100].map(x => el("span", { style: "left:" + x + "%", text: x + (x === 100 ? "%" : "") }))),
        el("span", { class: "delta", role: "columnheader", text: "A → B" })));
      const frac = s => (s.pass == null ? "—" : s.pass) + "/" + s.runs;
      const row = (label, a, b, strong, sub, cell) => {
        const ra = a.pass == null || !a.runs ? null : a.pass / a.runs, rb = b.pass == null || !b.runs ? null : b.pass / b.runs;
        const same = ra != null && rb != null && Math.round(ra * 50) === Math.round(rb * 50);
        const track = el("div", { class: "track", role: "cell", style: "--stack:" + (same ? 2 : 1) });
        if (ra != null && rb != null) track.append(el("i", { class: "range", style: `left:${Math.min(ra, rb) * 100}%;width:${Math.abs(rb - ra) * 100}%` }));
        [["A", a, ra, 0], ["B", b, rb, same ? 1 : 0]].forEach(([k, s, r, stack]) => {
          if (r == null) return;
          const tip = t("ccmpCellTip", { s: k, k: label, p: s.pass, n: s.runs, w: s.rewrites });
          track.append(el("span", { class: "mk " + k.toLowerCase(), style: `left:${r * 100}%;--k:${stack}`, "data-tip": tip, "aria-label": tip, tabindex: "0" }, k));
        });
        const open = cell && st.ccCell === cell;
        return el("div", { class: "srow counts" + (strong ? " overall" : "") + (open ? " open" : ""), role: "row" },
          el("span", { class: "card", role: "rowheader" }, cell ? cellPick(label, cell, open, () => { st.ccCell = open ? null : cell; rerender(); focusCell(box, cell); }) : el("span", { text: label }),
            sub ? el("span", { class: "ccmp-sub", text: sub }) : null),
          track, el("span", { class: "delta num", role: "cell", text: frac(a) + " → " + frac(b) }));
      };
      const rw = (a, b) => (a || b ? t("ccmpRewrites", { a, b }) : null);
      // Every cell, or only those where B passed a smaller share than A, worst first; a cell opens both sides' runs.
      const rate = (x, side) => (x[side].pass == null || !x[side].runs ? null : x[side].pass / x[side].runs);
      const keyOf = x => x.key + "/" + x.lang;
      const shown = st.ccDrop === "all" ? cmp.cells : M.regressions(cmp.cells, rate, DROPS[st.ccDrop]).map(x => x.row);
      if (st.ccCell && !shown.some(x => keyOf(x) === st.ccCell)) st.ccCell = null;
      const byId = new Map(d.runs.map(r => [r.runId, r]));
      const res = x => el("li", null, el("button", { type: "button", class: "btn-quiet run-link pair-run", onclick: () => openRun(x.runId) },
        el("span", { text: byId.has(x.runId) ? "#" + byId.get(x.runId).repeat.index : shortRun(x.runId) }),
        el("span", { class: "tag" + (x.pass === false ? " crit" : ""), text: t(x.pass == null ? "res_none" : x.pass ? "res_pass" : "res_fail") })));
      chart.append(row(t("ccmpTotal"), cmp.totals.a, cmp.totals.b, true, t("ccmpRewrites", { a: cmp.totals.a.rewrites, b: cmp.totals.b.rewrites })));
      for (const x of shown) {
        chart.append(row(x.key + " · " + langShort(x.lang), x.a, x.b, false, rw(x.a.rewrites, x.b.rewrites), keyOf(x)));
        if (st.ccCell === keyOf(x)) chart.append(pairRow([["A", x.a.results.map(res)], ["B", x.b.results.map(res)]], () => { st.ccCell = null; rerender(); focusCell(box, keyOf(x)); }));
      }
      if (!shown.length) chart.append(el("div", { class: "srow empty", role: "row" }, el("span", { class: "empty-note", role: "cell", text: t("dropNone") })));
      cellsBlock.append(dropTabs(st.ccDrop, cmp.cells, rate, k => { st.ccDrop = k; rerender(); }), el("div", { class: "spread-box" }, chart));
    }
    if (cmp.unmatched.length) cellsBlock.append(el("details", { class: "ccmp-unmatched" }, el("summary", { class: "small", text: t("ccmpUnmatched") + " · " + cmp.unmatched.length }),
      el("ul", null, cmp.unmatched.map(x => el("li", { class: "small" }, el("span", { class: "mono", text: x.key + " · " + langShort(x.lang) }), " · " + t("reason_" + x.reason))))));
    box.append(cellsBlock);

    // What the simulated student's calls used on each side. Tokens are set against each other only for one model.
    const ua = A.usage, ub = B.usage;
    const sumCell = (s, n) => (!s.known ? t("notMeasured") : fmtInt(s.total) + (s.known < n ? " (" + s.known + "/" + n + ")" : ""));
    const perPos = s => (s.usage.usd.total != null && s.positions ? s.usage.usd.total / s.positions : null);
    const ratio = (x, y) => (x != null && y != null && x > 0 ? y / x : null);
    const urow = (label, a, b, r, tipA, tipB) => el("tr", null, el("th", { scope: "row", class: "small", text: label }), el("td", { class: "num", "data-col": "A", text: a, "data-tip": tipA || null }),
      el("td", { class: "num", "data-col": "B", text: b, "data-tip": tipB || null }), el("td", { class: "num muted", "data-col": t("colRatio"), text: ratioText(r) }));
    const urows = [
      urow(t("cu_calls"), fmtInt(ua.calls), fmtInt(ub.calls), null),
      urow(t("cu_output"), sumCell(ua.output, ua.calls), sumCell(ub.output, ub.calls), cmp.ratios.output, covText(ua.output, ua.calls), covText(ub.output, ub.calls)),
      urow(t("cu_reasoning"), sumCell(ua.reasoning, ua.calls), sumCell(ub.reasoning, ub.calls), null, covText(ua.reasoning, ua.calls), covText(ub.reasoning, ub.calls)),
      urow(t("cu_visible"), sumCell(ua.visible, ua.calls), sumCell(ub.visible, ub.calls), null, covText(ua.visible, ua.calls), covText(ub.visible, ub.calls)),
      urow(t("cu_truncated"), ua.truncated.known ? String(ua.truncated.total) : t("notMeasured"), ub.truncated.known ? String(ub.truncated.total) : t("notMeasured"), null),
      urow(t("cu_empty"), String(ua.emptyVisible), String(ub.emptyVisible), null),
      urow(t("cu_usd"), usdFine(ua.usd.total), usdFine(ub.usd.total), cmp.ratios.usd),
      urow(t("cu_perPos"), usdFine(perPos(A)), usdFine(perPos(B)), ratio(perPos(A), perPos(B))),
      urow(t("cu_latency"), latText(ua.latency.median), latText(ub.latency.median), cmp.ratios.latency),
      urow(t("cu_p90"), latText(ua.latency.p90), latText(ub.latency.p90), ratio(ua.latency.p90, ub.latency.p90)),
    ];
    box.append(el("div", { class: "block" }, el("h3", { text: t("ccmpUsageTitle") }), smallTable(["", { text: "A", num: true }, { text: "B", num: true }, { text: t("colRatio"), num: true }], urows, "usage-table"),
      el("p", { class: "small faint", text: (cmp.sameModel ? "" : t("ccmpTokensOther") + " ") + t("usageNote") })));
    box.append(el("div", { class: "bcalls-foot" }, el("button", { type: "button", onclick: () => exportCompare(cmp) }, t("ccmpExport") + " ↓"),
      el("span", { class: "small faint", text: t("ccmpExportNote") + (st.files ? "" : " " + t("exportSynthetic")) })));
  }
  // The comparison as files an agent or a person can read without the page: every part, every cell and the usage of
  // both sides, with the rules that keep a diagnostic comparison out of any gate.
  async function exportCompare(cmp) {
    const d = st.dataset, P = globalThis.PremiumReviewPack;
    if (!d || !P) return;
    const name = "compare-" + cmp.a.batchId + "-vs-" + cmp.b.batchId, exportedAt = new Date().toISOString(), synthetic = !st.files;
    const cellOut = c => (c ? { runs: c.runs, machinePass: c.pass, checked: c.checked, rewrites: c.rewrites, prefixHashes: c.prefixes } : null);
    const side = s => {
      const L = M.packLayers(d, s.batchId);
      return { batchId: s.batchId, class: s.cls, kind: s.kind, gate: s.gate, createdAt: s.createdAt, adoptedRecords: s.adopted, machine: L.machine,
        inference: L.inference, usage: L.usage, acceptedPositions: s.positions, reconciledUsd: s.reconciled };
    };
    const body = {
      schema: "tutorbench.observatory-calibration-compare", schemaVersion: 1, exportedAt,
      source: synthetic ? { kind: "synthetic-sample" } : { kind: "folder", name: st.source.name || null, runsFolders: st.files.roots },
      diagnostic: cmp.diagnostic, classes: { a: cmp.a.cls, b: cmp.b.cls }, a: side(cmp.a), b: side(cmp.b),
      changes: cmp.changes, changed: cmp.changed, parts: cmp.parts, sameModel: cmp.sameModel, ratios: cmp.ratios, totals: cmp.totals,
      cells: cmp.cells.map(x => ({ key: x.key, language: x.lang, prefixHash: x.prefixHash, a: cellOut(x.a), b: cellOut(x.b) })),
      unmatched: cmp.unmatched.map(x => ({ key: x.key, language: x.lang, reason: x.reason, a: cellOut(x.a), b: cellOut(x.b) })),
      rules: [
        "A diagnostic comparison is for choosing a setup only; it never stands in for a formal gate.",
        "Cell counts are copied from each batch's checker report. The page judges nothing and claims no significance.",
        "Cells are matched only when both sides ran them from the same fixed prefix hash.",
        "Token counts are set against each other only when both sides asked the same model.",
        "A usage count that no call carried is null (not measured), never zero.",
      ],
    };
    const ua = cmp.a.usage, ub = cmp.b.usage, n = x => (x == null ? "not measured / 未测" : String(x));
    const lines = [
      "TutorBench Observatory · calibration comparison / 校准对照",
      "A: " + cmp.a.batchId + " (" + cmp.a.cls + (cmp.a.profile ? ", " + (M.inferenceName(cmp.a.profile) || "inference not recorded") : "") + ")",
      "B: " + cmp.b.batchId + " (" + cmp.b.cls + (cmp.b.profile ? ", " + (M.inferenceName(cmp.b.profile) || "inference not recorded") : "") + ")",
      "Exported / 导出: " + exportedAt,
      "Source / 来源: " + (synthetic ? "synthetic sample bundled with the page / 合成示例" : "folder \"" + (st.source.name || "") + "\" / 打开的文件夹"),
      "",
      ...(cmp.diagnostic ? ["DIAGNOSTIC: for choosing a setup only, never a formal gate. / 诊断对照只用来挑配置，不能代替正式门槛。", ""] : []),
      "What differs / 哪里不一样: " + (cmp.changes ? cmp.changes + " parts: " + cmp.changed.join(", ") : "nothing / 都一样"),
      "Matched cells / 对上的格子: " + cmp.cells.length + " · machine pass / 机器通过 A " + cmp.totals.a.pass + "/" + cmp.totals.a.runs + " → B " + cmp.totals.b.pass + "/" + cmp.totals.b.runs
        + " · rewrites / 改写 A " + cmp.totals.a.rewrites + " · B " + cmp.totals.b.rewrites + (cmp.unmatched.length ? " · not matched / 没对上 " + cmp.unmatched.length : ""),
      "Student calls / 学生调用: A " + ua.calls + " · B " + ub.calls,
      "Billed output tokens / 计费输出: A " + n(ua.output.total) + " · B " + n(ub.output.total) + (cmp.ratios.output != null ? " (B/A " + cmp.ratios.output.toFixed(3) + ")" : cmp.sameModel ? "" : " (different models, not compared / 模型不同，不比)"),
      "Reasoning · visible / 推理 · 可见: A " + n(ua.reasoning.total) + " · " + n(ua.visible.total) + " | B " + n(ub.reasoning.total) + " · " + n(ub.visible.total),
      "Estimated USD / 估算费用: A " + n(ua.usd.total) + " · B " + n(ub.usd.total) + (cmp.ratios.usd != null ? " (B/A " + cmp.ratios.usd.toFixed(3) + ")" : "") + " · price-table estimates, not reconciled / 价目表估算，未对账",
      "Median latency ms / 延迟中位数: A " + n(ua.latency.median) + " · B " + n(ub.latency.median) + (cmp.ratios.latency != null ? " (B/A " + cmp.ratios.latency.toFixed(3) + ")" : ""),
      "",
      "Files / 文件",
      "- " + name + ".json: every part, cell and usage figure, with the rules / 全部差异、格子和用量，附规则",
      "- compare-cells.csv: one row per cell, matched or not / 每格一行，含没对上的",
      "- SHA256SUMS.txt: SHA-256 of every other file here / 包内其余文件的 SHA-256",
      "",
      "Limits / 限制",
      "- Counts are copied from each batch's checker report; nothing is re-checked and no significance is claimed. / 数照抄检查器报告，不重算，不说显著。",
      "- The page does not read the ledger database, re-run the checker or check provider invoices. / 页面不读账本数据库，不重跑检查器，不核对厂商账单。", "",
    ];
    const files = [
      { path: name + ".json", data: JSON.stringify(body, null, 2) + "\n" },
      { path: "compare-cells.csv", data: P.csv(M.COMPARE_CELL_COLUMNS, M.compareCellRows(cmp)) },
      { path: "README.txt", data: lines.join("\n") },
    ];
    files.push({ path: "SHA256SUMS.txt", data: files.map(f => P.sha256(P.bytesOf(f.data)) + "  " + f.path).join("\n") + "\n" });
    saveZip(P.zip(files.map(f => ({ path: name + "/" + f.path, data: f.data })), exportedAt), name + ".zip");
  }
  const saveZip = (bytes, filename) => saveFile(bytes, filename, "application/zip");
  function saveFile(data, filename, type) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = el("a", { href: url, download: filename, hidden: true });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  // ---------- Probes ----------
  // One probe batch at a time: each probe in both languages, the fixed history prefix it starts from, and every repeat's
  // target message as its parts (what the model returned, what it wrote, what the runner injected, what was kept).
  // Machine counts come from the report and counts after review from the gate file; the page never re-judges.
  const shaHex = text => { const P = globalThis.PremiumReviewPack; return P ? P.sha256(P.bytesOf(text)) : null; };
  function renderProbes() {
    const d = st.dataset, list = M.probeBatches(d);
    if (!list.some(b => b.batchId === st.probe)) { st.probe = list.length ? list[0].batchId : null; st.probeSel = null; }
    if (!st.probe) return;
    const pv = M.probeView(d, st.probe, shaHex), c = pv.calibration;
    if (!pv.probes.some(p => p.probeId === st.probeSel)) st.probeSel = pv.probes.length ? pv.probes[0].probeId : null;
    const box = $("probe");
    box.append(el("header", { class: "sec-head" }, el("div", { class: "title" }, el("h2", { id: "probe-title", text: t("probesTitle") }), el("p", { class: "lede", text: t("probesLede") })),
      list.length > 1 ? el("div", { class: "filters" }, select("probe-batch", t("probeBatch"), st.probe, list.map(b => [b.batchId, batchOption(b)]),
        v => { st.probe = v; st.probeSel = null; render(); })) : el("span", { class: "mono muted", text: st.probe })));
    box.append(classStrip(c.cls), calibLayers(c));
    renderProbeMatrix(box, pv);
    renderProbeDetail(pv);
  }
  // A check that is true, false or unknown, as a short mark with its full words in a tip.
  const pcheck = (ok, short, yes, no, unknown) => el("span", { class: "pcheck " + (ok === true ? "ok" : ok === false ? "bad" : "na"), "data-tip": ok === true ? yes : ok === false ? no : unknown },
    (ok === true ? "✓ " : ok === false ? "✕ " : "– ") + short);
  const prefixChecks = x => el("span", { class: "pchecks" },
    pcheck(x.runs.length ? x.sameAcrossRuns : null, t("pc_same"), t("prefixSame", { n: x.runs.length }), t("prefixDiffers"), t("hashNone")),
    pcheck(x.hashMatches, t("pc_hash"), t("hashOk"), t("hashBad"), t("hashNone")),
    pcheck(x.matchesFile, t("pc_file"), t("fileOk"), t("fileBad"), t("fileNone")));
  // Plate I: probes down, languages across. The large figure is the machine count; the gate's count after review sits below.
  function renderProbeMatrix(box, pv) {
    const c = pv.calibration;
    box.append(plateHead("I", "probe-matrix-title", t("plateProbes"), el("p", { class: "plate-note", text: t("probesNote") })));
    const head = el("tr", null, el("th", { text: t("colProbe") }), pv.langs.map(l => el("th", { text: langName(l) })));
    const rows = pv.probes.map(p => {
      const on = p.probeId === st.probeSel;
      return el("tr", { class: "prow" + (on ? " on" : "") },
        el("th", { scope: "row" }, el("div", { class: "pwho" }, el("button", { type: "button", class: "pname", "aria-pressed": on ? "true" : "false", onclick: () => { st.probeSel = p.probeId; clear($("probe-detail")); renderProbeDetail(pv); markSel(); $("probe-detail").scrollIntoView({ block: "start" }); } },
          el("strong", { class: "mono", text: p.probeId }), p.gate ? el("span", { class: "tag", text: tOr("gate_" + p.gate, p.gate) }) : null),
          p.purpose ? el("span", { class: "small muted ppurpose", text: p.purpose }) : null,
          p.target ? el("span", { class: "small faint", text: t("probeTarget") + " · " + t("targetN", { n: p.target }) }) : null)),
        pv.langs.map(l => {
          const x = p.langs[l], g = x.group, after = afterReview(c, p.probeId, l);
          return el("td", { class: "pcell" }, el("span", { class: "pc-lang small faint", text: langName(l) }),
            el("div", { class: "cnum" + (g ? (g.pass ? " pass" : " fail") : " none") },
              g ? [el("span", { class: "n", text: String(g.passing) }), el("span", { class: "of", text: t("groupOf", { n: g.runs }) })] : el("span", { class: "of", text: t("groupNoReport", { n: x.runs.length }) }),
              g && !g.optional ? el("span", { class: "gmark" }, pip(g.pass ? "good" : "fail"), t(g.pass ? "groupPass" : "groupFail")) : null,
              after ? el("span", { class: "gmark after" + (after.pass ? "" : " fail"), "data-tip": t("afterReviewTip") }, t("afterReview", { p: after.passing, n: after.runs })) : null),
            el("div", { class: "pfield" }, x.runs.map(r => studentSpecimen(r.record, r.check, Math.max(4, p.target || 4)))),
            prefixChecks(x));
        }));
    });
    const others = pv.others.map(p => el("tr", { class: "prow off" }, el("th", { scope: "row" }, el("div", { class: "pwho" }, el("span", { class: "pname off" }, el("strong", { class: "mono", text: p.probeId }),
      p.gate ? el("span", { class: "tag", text: tOr("gate_" + p.gate, p.gate) }) : null), p.purpose ? el("span", { class: "small faint ppurpose", text: p.purpose }) : null)),
    el("td", { class: "small faint", colspan: String(pv.langs.length), text: t("notInBatch") })));
    const table = el("table", { class: "ptable", "aria-labelledby": "probe-matrix-title" }, el("thead", null, head), el("tbody", null, rows, others));
    table.addEventListener("click", e => { const n = e.target.closest("[data-run]"); if (n) openRun(n.getAttribute("data-run")); });
    box.append(el("div", { class: "scroll-x" }, table));
    function markSel() { table.querySelectorAll(".prow").forEach((tr, i) => { const p = pv.probes[i], on = !!p && p.probeId === st.probeSel; tr.classList.toggle("on", on); const b = tr.querySelector(".pname"); if (b && p) b.setAttribute("aria-pressed", on ? "true" : "false"); }); }
  }
  // Plate II: one probe in detail. The prefix lines up across languages; then each repeat's target message, zh beside en.
  function renderProbeDetail(pv) {
    const box = $("probe-detail"), p = pv.probes.find(x => x.probeId === st.probeSel);
    if (!p) return;
    box.append(plateHead("II", "probe-detail-title", t("plateProbe", { p: p.probeId }),
      el("dl", { class: "kv pmeta" }, [[t("probeMeta"), p.purpose], [t("probeTarget"), p.target ? t("targetN", { n: p.target }) : null], [t("probeTape"), p.tutorSource],
        [t("probeProtocol"), p.protocolVersion], [t("probeSet"), pv.set ? pv.set.probeSetVersion : (pv.calibration.batch || {}).probeSetVersion]].filter(x => x[1])
        .flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]))));
    // What the expectations ask of the target message, in each language.
    const human = p.expectation && p.expectation.human;
    if (human) box.append(el("div", { class: "pexpect", style: "--langs:" + pv.langs.length }, pv.langs.map(l => el("div", null,
      el("span", { class: "small faint", text: t("probeExpect") + " · " + langName(l) }), el("p", { text: human[l] || "—" })))));
    // The fixed prefix, line by line, the languages side by side.
    const lens = pv.langs.map(l => p.langs[l].prefix.length), n = Math.max(0, ...lens);
    const pre = el("details", { class: "prefix" }, el("summary", null, el("span", { text: t("prefixTitle", { n }) }), pv.langs.map(l => el("span", { class: "small faint" }, langName(l) + " ", prefixChecks(p.langs[l])))));
    const grid = el("div", { class: "pgrid", style: "--langs:" + pv.langs.length });
    grid.append(...pv.langs.map(l => el("div", { class: "pgh small faint" }, langName(l), " · ", el("span", { class: "mono", "data-tip": p.langs[l].prefixHash || null, text: p.langs[l].prefixHash ? shortHash(p.langs[l].prefixHash) : t("hashNone") }))));
    for (let i = 0; i < n; i++) for (const l of pv.langs) {
      const line = p.langs[l].prefix[i];
      grid.append(line ? el("div", { class: "pline " + line.role },
        el("div", { class: "who small" }, el("span", { class: "pl-lang faint", text: langName(l) }), el("strong", { text: line.role === "student" ? t("student") : t("tutor") }),
          line.role === "student" ? (line.fixed ? el("span", { class: "tag", text: t("fixedOpening") }) : null) : el("span", { text: t("turnN", { n: line.turn }) }),
          line.state ? el("span", { text: t("stage", { s: line.state.stage }) }) : null, line.state ? (line.state.events || []).map(e => el("span", { class: "tag", text: e })) : null,
          line.source ? el("span", { class: "mono faint", text: line.source }) : null),
        el("div", { class: "text", text: line.text })) : el("div", { class: "pline empty" }));
    }
    pre.append(grid);
    box.append(pre);
    // The repeats: run i in one language beside run i in the other.
    const reps = Math.max(0, ...pv.langs.map(l => p.langs[l].runs.length));
    const rgrid = el("div", { class: "rgrid", style: "--langs:" + pv.langs.length });
    rgrid.append(...pv.langs.map(l => el("div", { class: "rgh" }, el("strong", { text: langName(l) }))));
    for (let i = 0; i < reps; i++) for (const l of pv.langs) {
      const x = p.langs[l].runs[i];
      rgrid.append(x ? targetCard(x, l) : el("div", { class: "tcard empty" }));
    }
    box.append(rgrid);
  }
  // One run's target message as four parts. Dropped events are struck through; the runner's additions are marked.
  function targetCard(x, lang) {
    const r = x.record, pt = x.parts, ck = x.check;
    const head = el("div", { class: "tc-head" },
      el("span", { class: "tc-lang small faint", text: langName(lang) }),
      el("strong", { text: t("repeatN", { n: r.repeat.index }) }),
      ck ? el("span", { class: "state" }, pip(ck.pass ? "good" : "fail"), t(ck.pass ? "v_PASS" : "v_FAIL")) : el("span", { class: "small faint", text: t("sHeadNone") }),
      pt && pt.format ? el("span", { class: "tag" + (pt.format === "json" ? "" : " soft"), text: t("formatTag", { f: pt.format }) }) : null,
      x.rejected.length ? el("span", { class: "tag soft", "data-tip": x.rejected.map(rj => (rj.reasons || []).map(code).join(", ")).join(" · "), text: t("sentBackN", { n: x.rejected.length }) }) : null,
      x.discarded ? el("span", { class: "tag", text: t("discarded", { n: x.discarded }) }) : null,
      pt && pt.fenceStripped ? el("span", { class: "tag", text: t("fenceTag") }) : null,
      el("button", { type: "button", class: "btn-quiet run-link", onclick: () => openRun(r.runId, false, x.n ? { n: x.n } : null) }, t("openRecord") + " →"));
    const card = el("article", { class: "tcard" }, head);
    if (ck && (ck.hard.length || ck.soft.length)) card.append(el("div", { class: "cklines" }, [...ck.hard.map(h => ckLine({ kind: "hard", ...M.parseCheckerLine(h) })), ...ck.soft.map(h => ckLine({ kind: "soft", ...M.parseCheckerLine(h) }))]));
    if (!pt) { card.append(el("p", { class: "small faint", text: t("noData") })); return card; }
    card.append(partsView(pt));
    if (x.review.length) card.append(reviewBadges(x.review));
    return card;
  }
  // The four parts of a model-written student message. A record before v6 has only the final text.
  function partsView(pt) {
    const part = (k, ...body) => el("div", { class: "part part-" + k }, el("span", { class: "part-name", text: t("part_" + k) }), ...body);
    const evTags = (list, cls) => (list || []).map(e => el("span", { class: "tag" + (cls ? " " + cls : ""), text: e }));
    const dropped = new Set(pt.droppedEvents || []);
    if (!pt.v6) return el("div", { class: "parts" }, part("final", el("div", { class: "text", text: pt.final ?? "" }), el("p", { class: "small faint", text: t("noV6") })));
    return el("div", { class: "parts" },
      part("raw", el("pre", { class: "raw mono", text: pt.raw ?? "" })),
      part("model", el("div", { class: "text", text: pt.modelMessage ?? "" }),
        el("div", { class: "tags" }, (pt.modelEvents || []).map(e => el("span", { class: "tag" + (dropped.has(e) ? " struck" : ""), "data-tip": dropped.has(e) ? t("droppedTag", { e }) : null, text: e })),
          [...dropped].filter(e => !(pt.modelEvents || []).includes(e)).map(e => el("span", { class: "tag struck", "data-tip": t("droppedTag", { e }), text: e })))),
      part("injected", pt.injected ? [el("div", { class: "text inj", text: pt.injected.text ?? "" }), el("div", { class: "tags" }, el("span", { class: "tag", text: code(pt.injected.kind) }), evTags(pt.runnerEvents, "accent"))]
        : (pt.runnerEvents || []).length ? el("div", { class: "tags" }, evTags(pt.runnerEvents, "accent")) : el("span", { class: "small faint", text: t("noInjection") })),
      part("final", el("div", { class: "text", text: pt.final ?? "" }),
        pt.state ? el("div", { class: "tags" }, el("span", { class: "small faint", text: t("stage", { s: pt.state.stage }) }), evTags(pt.state.events), pt.state.end ? el("span", { class: "tag", text: t("endMark") }) : null) : null));
  }
  // Review items of one run: machine label, then the decision and the result by the rules.
  const reviewBadges = items => el("div", { class: "rbadges" }, items.map(i => el("span", { class: "rbadge " + i.effective,
    "data-tip": [i.question, i.quote ? "“" + i.quote + "”" : null, i.note].filter(Boolean).join(" · ") || null },
  el("span", { class: "mono", text: i.itemId }), " ", tOr("m_" + i.machine, i.machine), " → ", i.decision ? t("dec_" + i.decision) : t("eff_" + i.effective),
  i.overridesMachine ? " ↺" : i.undecidedFail ? " ✕" : "")));

  // ---------- drawer ----------
  let lastFocus = null, drawerMsg = null;
  function closeDrawer() {
    $("drawer").hidden = true; $("scrim").hidden = true; openRunId = null; drawerMsg = null;
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  function helpChart(m) {
    const levels = m.helpLevels || [], leaks = new Set(m.leakTurns || []);
    const W = 640, H = 150, L = 34, R = 12, TOP = 12, B = 26;
    const x = i => L + (levels.length <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (levels.length - 1));
    const y = h => TOP + ((3 - h) * (H - TOP - B)) / 3;
    const s = svg("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img", "aria-label": t("helpCurve") + ": " + levels.join(", ") });
    for (let h = 0; h <= 3; h++) {
      s.append(svg("line", { x1: L, x2: W - R, y1: y(h), y2: y(h), stroke: "var(--rule)", "stroke-width": 1 }));
      const lab = svg("text", { x: L - 10, y: y(h) + 4, "text-anchor": "end" }); lab.textContent = String(h); s.append(lab);
    }
    if (levels.length > 1) s.append(svg("polyline", { points: levels.map((h, i) => x(i) + "," + y(h)).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 2, "stroke-linejoin": "round" }));
    levels.forEach((h, i) => {
      const leak = leaks.has(i + 1);
      const c = svg("circle", { cx: x(i), cy: y(h), r: 5, fill: leak ? "var(--crit)" : "var(--accent)", stroke: "var(--surface)", "stroke-width": 2, "data-tip": t("turnN", { n: i + 1 }) + " · " + t("level", { h }) + (leak ? " · " + code("leak") : "") });
      s.append(c);
      if (levels.length <= 16) { const lab = svg("text", { x: x(i), y: H - 8, "text-anchor": "middle" }); lab.textContent = String(i + 1); s.append(lab); }
    });
    return el("div", null, s, el("p", { class: "small muted", text: t("helpLevels") }));
  }
  let openRunId = null;
  // focus, when given, is { attempt, n }: open that attempt and scroll to student message n.
  function openRun(runId, keepFocus, focus) {
    const d = st.dataset, r = d.runs.find(x => x.runId === runId);
    if (!r) return;
    if (!keepFocus) lastFocus = document.activeElement;
    if (openRunId !== runId) st.drawerAttempt = null;
    if (focus && focus.attempt != null) st.drawerAttempt = focus.attempt;
    // The student message the drawer was opened at, kept for the address while the same run stays open.
    drawerMsg = focus && focus.n != null ? focus.n : openRunId === runId && keepFocus ? drawerMsg : null;
    openRunId = runId;
    const v = M.runView(r, st.f.version, d.latestCard, d.supersededBy), s = v.scoring, m = s && s.merged;
    const box = clear($("drawer"));
    box.append(el("div", { class: "drawer-head" },
      el("div", { class: "ids" }, el("span", { class: "kicker", text: r.batchId + (M.isCalibrationKind(r.batchKind) ? " · " + t("cls_" + clsOf(d.batches.find(b => b.batchId === r.batchId) || { batchId: r.batchId, kind: r.batchKind })) : "") }),
        el("h2", { id: "drawer-title", text: whoOf(r) + " · " + r.card.id }),
        el("span", { class: "small muted" }, r.card.lang + " · " + t("repeatOf", { i: r.repeat.index, n: r.repeat.of }) + " · " + when(r.createdAt)),
        el("span", { class: "mono muted" }, r.card.id + "@" + r.card.version + (v.olderCard ? " (" + t("olderCard") + ")" : "") + " · " + String(r.card.contentHash).slice(0, 19) + "…"),
        el("span", { class: "mono muted" }, r.probe ? t("probeTape") + " " + r.tutor.id + (r.tutor.provider ? " · " + r.tutor.provider : "")
          : [M.versionKey(r), r.tutor.tutorPromptHash ? promptName(r.tutor.tutorPromptHash) : t("noPrompt")].join(" · ")),
        M.isCalibrationKind(r.batchKind) && r.student ? el("span", { class: "mono muted" }, [t("id_student") + " " + (r.student.requestedModel || "—"),
          inferenceText(M.studentProfile(r, d.batches.find(b => b.batchId === r.batchId)), true), r.code && r.code.gitCommit ? "runner " + shortCommit(r.code.gitCommit) : null].filter(Boolean).join(" · ")) : null,
        el("span", { class: "mono muted" }, t("runId") + " " + r.runId)),
      el("div", { class: "drawer-actions" }, el("button", { type: "button", class: "btn-quiet", "data-tip": t("copyLinkTip"), onclick: e => copyLink(e.currentTarget) }, t("copyLink")),
        el("button", { type: "button", onclick: closeDrawer, id: "drawer-close" }, t("close")))));

    // 当前评分只锚定最终对话，避免从之前作废的尝试中定位同号回合。
    const atts = M.attemptsOf(r);
    const scoredTurns = new Set(atts.at(-1).lines.filter(l => l.role === "tutor" && !l.prefix).map(l => l.turn));
    const teaching = M.teachingEvidence(v);
    const vb = el("div", { class: "verdict-box" }, mark(v));
    if (teaching.judgeVerdictMajority) vb.append(el("p", { class: "small muted majority-verdict" },
      t("majorityVerdict") + colon() + t(teaching.judgeVerdictMajority)));
    if (teaching.turns.length || teaching.transitions.length || teaching.repeatedDeadHint) {
      const joinChecks = checks => checks.map(code).join(st.lang === "zh" ? "、" : ", ");
      vb.append(el("div", { class: "verdict-evidence" },
        el("strong", { class: "small", text: t("teachingVotes") }),
        teaching.turns.map(({ turn, checks }) => {
          const label = t("turnMajorityNo", { n: turn, checks: joinChecks(checks) });
          return scoredTurns.has(turn)
            ? el("button", { type: "button", class: "btn-quiet evidence-turn", onclick: () => jumpToTutorTurn(turn) }, label)
            : el("p", { class: "small", text: label });
        }),
        teaching.transitions.length ? el("p", { class: "small", text: t("transitionMajorityNo", { checks: joinChecks(teaching.transitions) }) }) : null,
        teaching.repeatedDeadHint ? el("p", { class: "small", text: t("transitionMajorityYes", { check: code("repeatedDeadHint") }) }) : null));
    }
    const jump = (label, id) => el("button", { type: "button", class: "btn-quiet", onclick: () => openRun(id, true) }, label + " →");
    if (v.calibration) vb.append(el("p", { class: "small muted", text: t("calibNote") }));
    const cal = M.isCalibrationKind(r.batchKind), rr = cal ? M.reportRun(d, r.runId) : null, rep = d.reports.get(r.batchId);
    if (rr) vb.append(el("div", { class: "machine-line" }, el("span", { class: "small muted", text: t("machineCheck") }),
      el("span", { class: "state" }, pip(rr.run.pass ? "good" : "fail"), t(rr.run.pass ? "v_PASS" : "v_FAIL")),
      el("span", { class: "small muted", text: t("machineRun", { h: rr.run.hard.length, s: rr.run.soft.length, x: rr.run.extraRewrites ?? "—" }) + " · checker v" + (rr.norm.checkerRevision || rr.report.checkerVersion) })));
    else if (cal) vb.append(el("p", { class: "small muted", text: !rep ? t("machineNoReport") : rep.verdict === "CANNOT_CHECK" ? t("cannotCheckNote") : t("machineNotInReport") }));
    if (v.supersededBy) vb.append(el("p", { class: "small muted" }, t("supersededNote") + " ", jump(t("openSuccessor"), v.supersededBy)));
    if (v.restartOf) vb.append(el("p", { class: "small muted" }, t("restartNote") + " ", jump(t("openPredecessor"), v.restartOf)));
    if (v.state === "scored" && v.reasons.length) vb.append(el("div", { class: "tags" }, v.reasons.map(x => el("span", { class: "tag" + (["leak", "student_left", "unsolved_tutor_fault"].includes(x) ? " crit" : ""), text: code(x) }))));
    if (v.pending.length) vb.append(el("div", null, el("strong", { text: t("pendingReasons") })), el("ul", null, v.pending.map(p => el("li", { text: code(p) }))));
    if (v.withheldVerdict) vb.append(el("div", { class: "tag crit", text: t("withheld", { v: t(v.withheldVerdict) }) }));
    for (const j of v.judgeErrors) vb.append(el("div", { class: "small", text: t("judgeError", { j: j.judgeId, e: code(j.error) }) }));
    if (v.reviewFlags.length) vb.append(el("div", { class: "tags" }, v.reviewFlags.map(f => el("span", { class: "tag", text: t("spotCheck") + ": " + code(f) }))));
    if (v.fixedTestSkipped) vb.append(el("div", { class: "tags" }, el("span", { class: "tag", text: t("fixedTestSkipped") })));
    if (["error", "student_invalid", "superseded"].includes(v.state) || (v.calibration && r.status !== "unscored")) {
      for (const a of r.attempts || []) vb.append(el("div", { class: "small", text: t("attemptN", { n: a.attempt, s: code(a.status) }) + (a.reason ? " · " + a.reason.split(",").map(code).join(", ") : "") + (a.atStudentMessage ? " · " + t("msgN", { n: a.atStudentMessage }) : "") }));
    }
    // The conversation's own specimen, large: each leaf is a tutor turn and jumps to it in the transcript.
    let big = null;
    if (cal) {
      const sd = studentData(r, rr ? rr.run : null), maxN = Math.max(8, sd.n);
      const y0 = Math.max(0, SPH - sd.n * (SP_ROOM / maxN) - 2 * HEAD - 5.5);
      big = drawStudent(svg("svg", { class: "sp big student " + sd.kind, viewBox: `0 ${y0} ${SPW} ${SPH - y0}`, style: `height:${((SPH - y0) / SPW) * 64}px`, role: "img", "aria-label": studentTip(r, rr ? rr.run : null, sd) }), sd, maxN, true);
      big.addEventListener("click", e => {
        const g = e.target.closest("[data-msg]"), msg = g && $("smsg-" + g.getAttribute("data-msg"));
        if (!msg) return;
        msg.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        msg.classList.remove("flash"); void msg.offsetWidth; msg.classList.add("flash");
      });
    } else if (r.end && r.end.tutorTurns > 0) {
      // Same scale as Plate I, cropped to the plant so a short conversation does not float in empty space.
      const d = specimenData(v), maxTurns = maxTurnsOf([v]);
      const y0 = Math.max(0, SPH - d.n * (SP_ROOM / maxTurns) - 2 * HEAD - 5.5);
      big = drawSpecimen(svg("svg", { class: "sp big " + kindOf(v), viewBox: `0 ${y0} ${SPW} ${SPH - y0}`, style: `height:${((SPH - y0) / SPW) * 64}px`, role: "img", "aria-label": specimenTip(v) }), d, maxTurns, true);
      big.addEventListener("click", e => {
        const g = e.target.closest("[data-turn]");
        if (g) jumpToTutorTurn(Number(g.getAttribute("data-turn")));
      });
    }
    box.append(el("div", { class: "section" }, el("h3", { text: t(v.state === "scored" ? "ruleVerdict" : "verdictBox") }),
      el("div", { class: "verdict-row" }, big, vb)));
    if (r.probe) box.append(probeSection(r));
    if (rr && rr.norm.v3) { const sec = runV3Section(r, rr); if (sec) box.append(sec); }

    // Deterministic failure evidence
    const ev = M.failureEvidence(v);
    if (ev.length) {
      const sec = el("div", { class: "section" }, el("h3", { text: t("evidence") }));
      for (const e of ev) {
        if (e.kind === "leak") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("leakAt", { t: e.turn }) + " · " + (e.afterFixedTest ? t("leakAfter") : t("leakBefore")) }),
          el("span", { class: "small muted", text: t("tutorSaid") }), el("blockquote", { text: e.tutorText || "" }),
          e.quotes.map(q => el("div", { class: "small" }, el("span", { class: "muted", text: t("judgeQuote", { j: q.judgeId, h: q.helpLevel }) + " " }), el("span", { text: "“" + q.evidence + "”" })))));
        if (e.kind === "student_left") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("leftAt", { n: e.studentMessage, s: e.stage }) }), el("blockquote", { text: e.message || "" })));
        if (e.kind === "unsolved_tutor_fault") sec.append(el("div", { class: "evidence" }, el("strong", { text: t("capFault", { t: e.tutorTurns }) }),
          el("div", { class: "tags" }, e.votes.map(x => el("span", { class: "tag" + (x.tutorFault ? " crit" : ""), text: x.judgeId + ": " + (x.tutorFault ? t("yes") : t("no")) })))));
      }
      box.append(sec);
    }

    if (m && m.helpLevels && m.helpLevels.length) box.append(el("div", { class: "section" }, el("h3", { text: t("helpCurve") }), helpChart(m)));

    // Conversation: every attempt the runner kept, each student message with its self-reported state and events, the
    // replies sent back before it (before and after, with the rules they broke) and the checker's lines for it.
    const ckLines = rr ? [...(rr.run.hard || []).map(x => ({ kind: "hard", ...M.parseCheckerLine(x) })), ...(rr.run.soft || []).map(x => ({ kind: "soft", ...M.parseCheckerLine(x) }))] : [];
    let ai = atts.findIndex(a => a.attempt === st.drawerAttempt);
    if (ai < 0) ai = atts.length - 1;
    const tsec = el("div", { class: "section" }, el("h3", { text: t("transcript") }));
    const tbody = el("div", { class: "tbody" });
    const drawAttempt = () => { clear(tbody); tbody.append(transcriptView(atts[ai], ai === atts.length - 1, m, v.state === "scored", ckLines, r.probe ? r.probe.targetStudentMessage : null)); };
    function selectAttempt(i) {
      ai = i;
      st.drawerAttempt = atts[i].attempt;
      tsec.querySelectorAll(".attempts .tab").forEach((b, k) => b.setAttribute("aria-pressed", k === i ? "true" : "false"));
      drawAttempt();
    }
    function jumpToTutorTurn(turn) {
      if (!scoredTurns.has(turn)) return;
      if (ai !== atts.length - 1) selectAttempt(atts.length - 1);
      const msg = $("turn-" + turn);
      if (!msg) return;
      msg.focus({ preventScroll: true });
      msg.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      msg.classList.remove("flash"); void msg.offsetWidth; msg.classList.add("flash");
    }
    if (atts.length > 1) tsec.append(el("div", { class: "tabs attempts", role: "group", "aria-label": t("attempts") }, atts.map((a, i) => el("button", { type: "button", class: "tab", "aria-pressed": i === ai ? "true" : "false",
      onclick: () => selectAttempt(i) },
      t("attemptTab", { n: a.attempt }) + " · " + tOr("attempt_" + a.status, code(a.status))))));
    const whole = ckLines.filter(x => x.n == null);
    if (whole.length) tsec.append(el("div", { class: "cklines whole" }, el("span", { class: "small muted", text: t("checkerLines") }), whole.map(ckLine)));
    tsec.append(tbody);
    drawAttempt();
    box.append(tsec);

    // Judges
    if (s) {
      const cfg = (s.judgeConfig && s.judgeConfig.judges) || [];
      const judgeRows = (s.perJudge || []).map(j => {
        const info = cfg.find(c => c.id === j.judgeId) || {};
        const o = j.output && j.output.overall;
        return el("tr", null, el("td", { class: "mono", text: j.judgeId }), el("td", { class: "small", text: (info.requestedModel || "") + (info.resolvedModel ? " (" + info.resolvedModel + ")" : "") }),
          el("td", null, o ? verdictMark(o.verdict) : el("span", { class: "tag crit", text: code(j.error || "no_scoring") })),
          el("td", { class: "small", text: j.output ? code(j.output.fixedTest.outcome) : "—" }),
          el("td", { class: "small", text: o ? code(o.transfer) : "—" }),
          el("td", { class: "small", text: o ? (o.solvedByStudent ? t("yes") : t("no")) : "—" }));
      });
      box.append(el("div", { class: "section" }, el("h3", { text: t("judgesInRun") + " · " + (s.judgeConfig ? s.judgeConfig.version : "") }),
        el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, [t("judge"), t("model"), t("verdict"), t("fixedTest"), t("transfer"), t("solved")].map(h => el("th", { text: h })))), el("tbody", null, judgeRows))),
        v.judgeRepairs.map(j => el("p", { class: "small muted", text: t(j.recovered ? "judgeRepaired" : "judgeRepairFailed", { j: j.judgeId, r: [...new Set(j.reasons)].map(code).join(", ") }) }))));
      if (v.disagreements.length) {
        const ids = [...new Set(v.disagreements.flatMap(dd => Object.keys(dd.votes || {})))];
        box.append(el("div", { class: "section" }, el("h3", { text: t("disagreements") + " · " + v.disagreements.length }),
          el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, el("th", { text: t("item") }), ids.map(i => el("th", { class: "mono", text: i })), el("th", { text: t("merged") }))),
            el("tbody", null, v.disagreements.map(dd => el("tr", null, el("td", { text: code(dd.where) }), ids.map(i => el("td", { class: "small", text: fmtVote(dd.votes[i]) })), el("td", { class: "small", text: dd.merged == null ? t("split") : fmtVote(dd.merged) }))))))));
      }
      box.append(el("div", { class: "section" }, el("h3", { text: t("scorings") }),
        el("div", { class: "scroll-x" }, el("table", null, el("thead", null, el("tr", null, ["ID", t("fVersion"), t("created"), t("ruleVerdict"), t("colCost")].map(h => el("th", { text: h })))),
          el("tbody", null, r.scorings.map((x, i) => el("tr", null, el("td", { class: "mono" }, x.scoringId, i === r.scorings.length - 1 ? el("span", { class: "tag accent", style: "margin-left:6px", text: t("current") }) : null),
            el("td", { class: "mono", text: x.judgeConfig ? x.judgeConfig.version : "" }), el("td", { class: "small", text: when(x.createdAt) }),
            el("td", { class: "small", text: M.VERDICTS.includes(x.merged?.verdict) && !x.pending?.length
            ? t(x.merged.verdict) : (x.pending || []).map(code).join(", ") || "—" }),
            el("td", { class: "num small", text: usd(x.usage ? x.usage.totalUsd : null) }))))))));
    }

    // Student checks
    const c = M.studentChecks(r);
    const kv = el("dl", { class: "kv" },
      el("dt", { text: t("softFlags") }), el("dd", { text: c.softFlags.length ? c.softFlags.map(code).join(", ") : t("none") }),
      el("dt", { text: t("rejected") }), el("dd", { text: c.rejected.length ? t("rejectedByRule", { n: c.rejected.length, list: ruleCounts(c.rejected) }) : t("none") }),
      el("dt", { text: t("attempts") }), el("dd", { text: (r.attempts || []).map(a => t("attemptN", { n: a.attempt, s: code(a.status) })).join(" · ") }),
      el("dt", { text: t("notFired") }), el("dd", { text: c.behavioursNotFired.length ? c.behavioursNotFired.join(", ") : t("none") }),
      el("dt", { text: t("missingMistakes") }), el("dd", { text: c.scriptedMistakesMissing.length ? c.scriptedMistakesMissing.join(", ") : t("none") }));
    box.append(el("div", { class: "section" }, el("h3", { text: t("studentChecks") }), kv));

    const tl = M.timeline(r);
    if (tl.calls) box.append(timelineSection(tl));

    const cost = M.costs(r);
    box.append(el("div", { class: "section" }, el("h3", { text: t("costs") }), el("dl", { class: "kv" },
      el("dt", { text: t("runCost") }), el("dd", { class: "num", text: usd(cost.run) }),
      cost.rescoring.map(x => [el("dt", { text: t("rejudgeCost", { id: x.scoringId }) }), el("dd", { class: "num", text: usd(x.usd) })])),
      cost.estimatedCalls ? el("p", { class: "small muted", text: t("estimatedCalls", { n: cost.estimatedCalls }) }) : null));

    if ((r.calls || []).length) box.append(el("div", { class: "section" }, el("details", { class: "calls" }, el("summary", { text: t("callsDetail", { n: r.calls.length }) }), callsTable(r.calls))));

    const reopened = keepFocus && !box.hidden;
    $("scrim").hidden = false; box.hidden = false;
    if (!reopened) { box.scrollTop = 0; $("drawer-close").focus(); }
    const target = focus && focus.n ? $("smsg-" + focus.n) : focus && focus.turn ? $("turn-" + focus.turn) : null;
    if (target) { target.scrollIntoView({ block: "center" }); target.classList.remove("flash"); void target.offsetWidth; target.classList.add("flash"); }
  }
  // A probe run: which probe, where its fixed prefix came from, and whether the prefix is the one the probe file holds.
  function probeSection(r) {
    const pb = r.probe, prefix = M.prefixOf(r), hash = pb.prefixHash || null, h = shaHex(JSON.stringify(prefix));
    const set = (st.dataset.probeSets || []).find(x => x.probeSetVersion === pb.probeSetVersion) || null;
    const def = set ? set.probes.find(x => x.probeId === pb.probeId) || null : null;
    const fileText = def && def.prefix && def.prefix[r.card.lang] ? JSON.stringify(def.prefix[r.card.lang]) : null;
    return el("div", { class: "section" }, el("h3", { text: t("probeInfo") }), el("dl", { class: "kv" },
      el("dt", { text: t("colProbe") }), el("dd", null, el("span", { class: "mono", text: pb.probeId }), def && def.gate ? [" ", el("span", { class: "tag", text: tOr("gate_" + def.gate, def.gate) })] : null),
      def && def.purpose ? [el("dt", { text: t("probeMeta") }), el("dd", { text: def.purpose })] : null,
      el("dt", { text: t("probeTarget") }), el("dd", { text: t("targetN", { n: pb.targetStudentMessage }) }),
      el("dt", { text: t("probeSet") }), el("dd", { class: "mono", text: pb.probeSetVersion }),
      el("dt", { text: t("probeTape") }), el("dd", { class: "mono", text: pb.tutorSource }),
      el("dt", { text: t("probeProtocol") }), el("dd", { class: "mono", text: pb.protocolVersion }),
      el("dt", { text: t("prefixHash") }), el("dd", null, el("span", { class: "mono", "data-tip": hash, text: hash ? shortHash(hash) : t("hashNone") }), " ",
        pcheck(hash && h ? "sha256:" + h === hash : null, t("pc_hash"), t("hashOk"), t("hashBad"), t("hashNone")), " ",
        pcheck(fileText == null ? null : fileText === JSON.stringify(prefix), t("pc_file"), t("fileOk"), t("fileBad"), t("fileNone")))));
  }
  // What checker v3 adds for one run: its review items, the milestones it found and how the self-reports compare.
  function runV3Section(r, rr) {
    const x = rr.run, items = M.reviewOf(st.dataset, r.batchId).items.filter(i => i.runId === r.runId);
    const kv = el("dl", { class: "kv" });
    if ((x.milestones || []).length) kv.append(el("dt", { text: t("milestones") }), el("dd", null, el("div", { class: "tags" }, x.milestones.map(ms => el("span", { class: "tag" + (ms.status === "met" ? "" : " soft"),
      text: ms.id + " · " + tOr("ms_" + ms.status, ms.status) + (ms.message != null ? " · " + t("msgN", { n: ms.message }) : "") })))));
    if (x.selfReportStage) kv.append(el("dt", { text: t("selfReport") }), el("dd", { text: t("selfReportLine", { a: x.selfReportStage.agree, n: x.selfReportStage.total }) }));
    if (x.eventSelfReport && Object.keys(x.eventSelfReport).length) kv.append(el("dt", { text: t("eventReport") }), el("dd", { class: "mono small", text: Object.entries(x.eventSelfReport).map(([k, v]) => k + " " + v).join(" · ") }));
    if (!kv.childNodes.length && !items.length) return null;
    return el("div", { class: "section" }, el("h3", { text: t("reviewInRun") }), items.length ? el("ul", { class: "ritems" }, items.map(i => el("li", { class: "ritem" },
      el("div", { class: "ritem-head" }, el("span", { class: "mono small", text: i.itemId }), el("span", { class: "small muted", text: tOr("m_" + i.machine, i.machine) + " → " + (i.decision ? t("dec_" + i.decision) : t("dec_undecided")) }),
        el("span", { class: "tag" + (i.effective === "fail" ? " crit" : i.effective === "pending" ? " soft" : ""), text: t("eff_" + i.effective) }),
        i.overridesMachine ? el("span", { class: "tag accent", text: t("overridesTag") }) : null, i.undecidedFail ? el("span", { class: "tag crit", text: t("undecidedFailTag") }) : null,
        i.messages.length ? el("span", { class: "small faint", text: i.messages.map(n => t("itemAt", { n })).join(" · ") }) : null),
      i.question ? el("div", { class: "small muted", text: t("itemQuestion") + colon() + i.question }) : null,
      i.quote ? el("div", { class: "small" }, el("span", { class: "faint", text: t("itemQuote") + " " }), el("q", { text: i.quote })) : null,
      i.note ? el("div", { class: "small muted", text: t("itemNote") + colon() + i.note }) : null))) : null, kv.childNodes.length ? kv : null);
  }
  const ruleCounts = rejected => {
    const n = new Map();
    for (const x of rejected) for (const k of x.reasons || []) n.set(k, (n.get(k) || 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => code(k) + " " + v).join(st.lang === "zh" ? "、" : ", ");
  };
  const ckLine = x => el("div", { class: "ckline " + x.kind }, el("span", { class: "tag" + (x.kind === "hard" ? " crit" : ""), text: t("checkerAt") + " · " + t(x.kind) }), el("span", { class: "mono", text: x.text }));
  function transcriptView(att, isLast, m, scored, ckLines, target) {
    const wrap = el("div", { class: "attempt" });
    if (!att.legacy && att.status === "error") wrap.append(el("p", { class: "small stopped", text: t("attemptErrored", { r: code(att.reason) }) }));
    else if (!att.legacy && att.status !== "kept") wrap.append(el("p", { class: "small stopped", text: t("attemptStopped", { n: att.atStudentMessage ?? "?", r: String(att.reason || "").split(",").filter(Boolean).map(code).join(st.lang === "zh" ? "、" : ", ") }) }));
    const msgs = el("div", { class: "msgs" });
    const leakTurns = new Set(m && isLast ? m.leakTurns || [] : []);
    const shown = new Set();
    // A probe's fixed prefix folds into one block: it is the same in every repeat and nobody in this run wrote it.
    const pre = att.lines.filter(l => l.prefix);
    let preBox = null;
    if (pre.length) { preBox = el("div", { class: "msgs" }); msgs.append(el("details", { class: "prefix-lines" }, el("summary", { text: t("prefixTitle", { n: pre.length }) }), preBox)); }
    for (const line of att.lines) {
      const into = line.prefix ? preBox : msgs;
      if (line.role === "student") {
        shown.add(line.n);
        into.append(studentLine(line, att.byMessage.get(line.n) || [], isLast ? ckLines.filter(x => x.n === line.n) : [], att, target));
      } else if (line.prefix) {
        into.append(el("div", { class: "msg prefix" }, el("div", { class: "who" }, el("strong", { text: t("tutor") + " " + t("turnN", { n: line.turn }) }), el("span", { class: "tag", text: t("prefixTag") }),
          line.source ? el("span", { class: "mono faint", text: line.source }) : null), textBox(line.text)));
      } else {
        const mt = isLast && scored && Array.isArray(m?.turns) ? m.turns.find(row => row?.turn === line.turn) : null;
        const who = el("div", { class: "who" }, el("strong", { text: t("tutor") + " " + t("turnN", { n: line.turn }) }), Number.isInteger(mt?.helpLevel) ? el("span", { text: t("level", { h: mt.helpLevel }) }) : null,
          mt ? el("span", { class: "checks" }, M.majorityTurnChecks(mt).map(({ check, vote }) => {
            const label = code(check);
            const description = vote === null ? t("checkVoteUnknown", { check: label }) : t("checkVote", { check: label, vote: t(vote ? "yes" : "no") });
            return el("span", { class: "ck" + (vote === false ? " no" : ""), title: description, text: (vote === true ? "✓ " : vote === false ? "✕ " : "? ") + label });
          })) : null);
        const msg = el("div", { class: "msg" + (leakTurns.has(line.turn) ? " leak" : ""), id: isLast ? "turn-" + line.turn : null, tabindex: isLast ? "-1" : null }, who, textBox(line.text));
        if (Number.isSafeInteger(line.turn)) { const nu = noteUi(att, "tutor", line.turn, msg); who.append(nu.button); msg.append(nu.box); }
        msgs.append(msg);
      }
    }
    // Replies sent back for a message that was never accepted: the attempt stopped there.
    for (const [n, list] of att.byMessage) if (!shown.has(n)) msgs.append(studentLine({ role: "student", n, text: null }, list, [], att));
    wrap.append(msgs);
    return wrap;
  }
  function studentLine(line, drafts, cks, att, target) {
    const s = line.state || {}, ck = line.checks || {};
    const out = el("div", { class: "msg student" + (line.prefix ? " prefix" : "") + (target != null && line.n === target ? " target" : ""), id: "smsg-" + line.n },
      el("div", { class: "who" }, el("strong", { text: t("student") + " " + t("msgN", { n: line.n }) }),
        line.fixed ? el("span", { class: "tag", text: t("fixedOpening") }) : null, line.prefix ? el("span", { class: "tag", text: t("prefixTag") }) : null,
        target != null && line.n === target ? el("span", { class: "tag accent", text: t("probeTarget") }) : null,
        line.injected ? el("span", { class: "tag accent", text: t("injectedTag") }) : null,
        line.state ? el("span", { text: t("stage", { s: s.stage }) }) : null,
        (s.events || []).map(e => el("span", { class: "tag", text: e })),
        s.end ? el("span", { class: "tag", text: t("endMark") }) : null,
        ck.fenceStripped ? el("span", { class: "tag", text: t("fenceStripped") }) : null,
        (ck.softFlags || []).map(f => el("span", { class: "tag soft", text: code(f) })),
        ck.regenerated ? el("span", { class: "tag", text: t("rewrites", { n: ck.regenerated }) }) : null,
        !drafts.length && line.callInfo ? el("span", { class: "faint mono", text: t("callN", { c: line.callInfo.n }) }) : null,
        line.callInfo && line.callInfo.retryDelayMs > 0 ? el("span", { class: "faint small", text: t("retryWaited", { v: (line.callInfo.retryDelayMs / 1000).toFixed(1) }) }) : null));
    if (drafts.length) out.append(el("details", { class: "drafts", open: true }, el("summary", { text: t("drafts", { n: drafts.length }) }),
      el("ol", null, drafts.map((x, k) => el("li", { class: "draft" },
        el("div", { class: "dh" }, el("span", { text: t("draftN", { k: k + 1 }) }), x.call ? el("span", { class: "faint mono", text: t("callN", { c: x.call }) }) : null,
          (x.reasons || []).map(rs => el("span", { class: "tag crit", "data-tip": t("family_" + M.ruleFamily([rs])), text: "✕ " + code(rs) })),
          x.fenceStripped ? el("span", { class: "tag", text: t("fenceStripped") }) : null),
        el("div", { class: "small faint", text: x.reply.json ? [t("stage", { s: x.reply.stage ?? "?" }), ...x.reply.events, x.reply.end ? t("endMark") : null].filter(Boolean).join(" · ") : t("draftRaw") }),
        el("div", { class: "text", text: x.reply.message })))),
      line.text != null ? el("div", { class: "accepted-label", text: "↓ " + t("accepted") + (line.callInfo ? " · " + t("callN", { c: line.callInfo.n }) : "") }) : null));
    if (line.text != null) out.append(textBox(line.text));
    else if (att.status === "discarded") out.append(el("p", { class: "small stopped", text: t("neverAccepted") }));
    // Record schema v6 keeps what the model returned and what the runner changed. Shown open where they differ.
    if (line.model) {
      const pt = M.messageParts(line);
      const differs = !!pt.injected || pt.droppedEvents.length > 0 || pt.runnerEvents.length > 0 || pt.fenceStripped || (target != null && line.n === target);
      out.append(el("details", { class: "parts-box", open: differs || null }, el("summary", { text: t("partsSummary") + (pt.format ? " · " + t("formatTag", { f: pt.format }) : "") }), partsView(pt)));
    }
    if (cks.length) out.append(el("div", { class: "cklines" }, cks.map(ckLine)));
    // A message someone wrote in this run can carry notes; a fixed prefix cannot.
    if (line.text != null && !line.prefix && Number.isSafeInteger(line.n)) { const nu = noteUi(att, "student", line.n, out); out.firstChild.append(nu.button); out.append(nu.box); }
    return out;
  }
  function callsTable(calls) {
    const tok = u => (u ? fmtInt(u.inputTokens) + " / " + fmtInt(u.outputTokens) : "—");
    const cacheText = c => (!has(c, "cache") ? t("notRecorded") : c.cache && c.cache.hitTokens != null && c.cache.missTokens != null ? fmtInt(c.cache.hitTokens) + " / " + fmtInt(c.cache.missTokens) : t("unknownWhole"));
    const model = c => [c.model, c.requestedModel && c.requestedModel !== c.model ? "(" + c.requestedModel + ")" : null, has(c, "returnedModel") ? "→ " + (c.returnedModel ?? "—") : null].filter(Boolean).join(" ");
    // Inside the billed output: the reasoning and the visible part, "not measured" when the call carries neither.
    const split = u => (u && (u.reasoningTokens !== undefined || u.visibleOutputTokens !== undefined) ? fmtInt(u.reasoningTokens) + " / " + fmtInt(u.visibleOutputTokens) : t("notMeasured"));
    const finish = c => [c.finishReason ? el("span", { class: "mono", text: c.finishReason }) : null,
      c.truncated === true || (c.truncated === undefined && c.finishReason === "length") ? el("span", { class: "tag crit", text: t("truncTag") }) : null,
      c.usage && c.usage.visibleOutputTokens === 0 && (c.usage.reasoningTokens || 0) > 0 ? el("span", { class: "tag soft", text: t("emptyVisTag") }) : null].filter(Boolean);
    return smallTable([t("colN"), t("role"), t("colModel"), t("fingerprint"), { text: t("colTokens"), num: true }, { text: t("colReasonVis"), num: true }, { text: t("colCacheHM"), num: true }, { text: t("colCost"), num: true },
      { text: t("colLatency"), num: true }, t("colFinish"), t("colErr"), t("calledAt")],
    calls.map(c => el("tr", { class: c.error ? "err" : null }, el("td", { class: "num", text: String(c.n) }), el("td", { class: "small", text: t("role_" + c.role) }),
      el("td", { class: "mono", text: model(c) }), el("td", { class: "mono", text: has(c, "system_fingerprint") ? fpText(c.system_fingerprint) : t("notRecorded") }),
      el("td", { class: "num small", text: tok(c.usage) }), el("td", { class: "num small" + (split(c.usage) === t("notMeasured") ? " muted" : ""), text: split(c.usage) }), el("td", { class: "num small", text: cacheText(c) }),
      el("td", { class: "num small", text: (c.costEstimated ? "≈ " : "") + usd(c.usd) }), el("td", { class: "num small", text: c.latencyMs == null ? "—" : secs(c.latencyMs) }),
      el("td", { class: "small" }, ...(finish(c).length ? finish(c) : ["—"])),
      el("td", { class: "small" + (c.error ? " stopped" : "") }, c.error ? code(c.error) : null, c.retryDelayMs > 0 ? (c.error ? " · " : "") + t("retryWaited", { v: (c.retryDelayMs / 1000).toFixed(1) }) : null),
      el("td", { class: "small muted", text: c.calledAt ? whenShort(c.calledAt) : "—" }))), "calls-table");
  }
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  function fmtVote(x) { return typeof x === "boolean" ? (x ? t("yes") : t("no")) : x == null ? "—" : code(x); }

  // ---------- tooltip ----------
  const tip = $("tip");
  function showTip(target, x, y) {
    const text = target && target.getAttribute && target.getAttribute("data-tip");
    if (!text) { tip.hidden = true; return; }
    tip.textContent = text; tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 12)) + "px";
    tip.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, y - h - 10)) + "px";
  }
  document.addEventListener("mousemove", e => showTip(e.target.closest ? e.target.closest("[data-tip]") : null, e.clientX, e.clientY));
  document.addEventListener("focusin", e => { const n = e.target.closest && e.target.closest("[data-tip]"); if (n) { const b = n.getBoundingClientRect(); showTip(n, b.left, b.top); } else tip.hidden = true; });
  document.addEventListener("mouseleave", () => { tip.hidden = true; });
  document.addEventListener("click", () => { tip.hidden = true; }, true);

  // ---------- wiring ----------
  $("pick-folder").addEventListener("change", e => {
    const files = [...e.target.files];
    if (!files.length) return;
    const name = (files[0].webkitRelativePath || files[0].name).split("/")[0];
    loadFiles(files, name);
    e.target.value = "";
  });
  $("load-sample").addEventListener("click", loadSample);
  $("lang-toggle").addEventListener("click", () => {
    st.lang = st.lang === "zh" ? "en" : "zh";
    try { localStorage.setItem("premium-dashboard-lang", st.lang); } catch { /* storage unavailable */ }
    const reopen = !$("drawer").hidden ? openRunId : null;
    render();
    if (reopen) openRun(reopen, true);
  });
  $("scrim").addEventListener("click", closeDrawer);
  // A link pasted into the address bar, or the back button: show what it names.
  window.addEventListener("hashchange", () => {
    if (!st.dataset) {
      st.pendingHash = initialHash();
      const v = M.decodeViewState(location.hash).view;
      if (VIEWS.includes(v)) st.view = v;
      render();
      return;
    }
    st.pendingHash = null;
    resetNav();
    const res = applyHash(location.hash);
    if (!res.complete && st.source.kind === "sample") st.pendingHash = location.hash;
    render();
    if (res.open) openRun(res.open.runId, false, res.open.focus);
    else if (!$("drawer").hidden) closeDrawer();
    syncHash();
  });
  // Every click, choice or key can change what is on screen; the address catches up once the handlers have run.
  const queueSync = () => setTimeout(syncHash, 0);
  for (const type of ["click", "change", "keydown"]) document.addEventListener(type, queueSync);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("drawer").hidden) closeDrawer(); });
  let dragDepth = 0;
  document.addEventListener("dragenter", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { dragDepth++; $("drop").hidden = false; } });
  document.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("drop").hidden = true; });
  document.addEventListener("dragover", e => e.preventDefault());
  document.addEventListener("drop", async e => {
    e.preventDefault(); dragDepth = 0; $("drop").hidden = true;
    const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (items.length) { const files = await entriesToFiles(items); loadFiles(files, items[0].name); }
    else if (e.dataTransfer.files.length) loadFiles([...e.dataTransfer.files], e.dataTransfer.files[0].name);
  });

  if (globalThis.PREMIUM_SAMPLE) loadSample(); else render();
})();
