export const SITE_LOCALES = ["en", "zh-CN"] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];

export const DEFAULT_SITE_LOCALE = "en" as const;

export type SiteUiTextKey =
  | "homeNav"
  | "benchmarkNav"
  | "methodNav"
  | "resultsNav"
  | "casesNav"
  | "aboutNav"
  | "blogNav"
  | "getStarted"
  | "menu"
  | "productDescriptor"
  | "lightTheme"
  | "darkTheme"
  | "githubRepository"
  | "primaryNavigation"
  | "colorTheme"
  | "teachometryHome"
  | "leaderboard"
  | "data"
  | "run"
  | "methodology"
  | "docs"
  | "case"
  | "runLabel"
  | "studentInput"
  | "conversationContext"
  | "evaluationCriteria"
  | "tutorResponse"
  | "originalTutorResponse"
  | "judgeResult"
  | "pass"
  | "partial"
  | "fail"
  | "error"
  | "correctness"
  | "diagnosis"
  | "guidance"
  | "adaptation"
  | "actionability"
  | "criticalFailure"
  | "answerLeakage"
  | "score"
  | "reason"
  | "evidence"
  | "missing"
  | "notAvailable"
  | "preliminary"
  | "calibration"
  | "coverage"
  | "caseId"
  | "caseVersion"
  | "dataset"
  | "datasetVersion"
  | "category"
  | "capability"
  | "targetLocale"
  | "studentMessage"
  | "problemContext"
  | "learningObjective"
  | "history"
  | "noConversationHistory"
  | "noEvaluationCriteria"
  | "noJudgeResult"
  | "noTutorResponse"
  | "actualGeneratedText"
  | "rawText"
  | "evaluatorDiagnostic"
  | "insufficientInformation"
  | "judgeRawResult"
  | "language"
  | "chinese"
  | "english"
  | "selectLanguage"
  | "backToAudit"
  | "auditRun"
  | "auditCases"
  | "status"
  | "model"
  | "provider"
  | "prompt"
  | "promptVersion"
  | "generationSpec"
  | "evaluatorVersion"
  | "noCriticalFailures"
  | "noAnswerLeakage"
  | "privateAudit"
  | "corpus"
  | "qualityGate"
  | "latency"
  | "tokenUsage"
  | "cost"
  | "attempts"
  | "judge"
  | "metrics"
  | "caseLocale"
  | "allLocales"
  | "localeEnglish"
  | "localeChinese"
  | "resetFilters"
  | "showingCases"
  | "localeBreakdown"
  | "crossLocaleGroup"
  | "studentProfile"
  | "knownConcepts"
  | "misconceptions"
  | "level"
  | "goal"
  | "reviewTranslation"
  | "reviewTranslationOnly"
  | "viewOriginal"
  | "translationUnavailable"
  | "translationStale"
  | "translationFailed"
  | "community"
  | "communityPageTitle"
  | "communityMetaDescription"
  | "communityHeroTitle"
  | "communityHeroTitleAccent"
  | "communityHeroDescription"
  | "communityParticipationClosed"
  | "communityHeroStatusDetail"
  | "communityHeroPrimary"
  | "communityHeroSecondary"
  | "communityFutureTaskLabel"
  | "communityEcosystemCenter"
  | "communityEcosystemSubline"
  | "communityEcosystemRead"
  | "communityEcosystemJudge"
  | "communityEcosystemSubmit"
  | "communityEcosystemQualify"
  | "communityEcosystemNoteOne"
  | "communityEcosystemNoteTwo"
  | "communityWhyEyebrow"
  | "communityWhyTitle"
  | "communityWhyCopy"
  | "communityWhyEvidence"
  | "communityWhyDifficulty"
  | "communityWhyNextStep"
  | "communityWhyContext"
  | "communityWhyTutor"
  | "communityWhatEyebrow"
  | "communityWhatTitle"
  | "communityWhatCopy"
  | "communityTaskRead"
  | "communityTaskJudge"
  | "communityTaskSubmit"
  | "communityTaskQualify"
  | "communityApplicationEyebrow"
  | "communityApplicationContractLabel"
  | "communityApplicationTitle"
  | "communityApplicationCopy"
  | "communityApplicationClosedNotice"
  | "communityApplicationContact"
  | "communityApplicationLocale"
  | "communityApplicationMotivation"
  | "communityApplicationExperience"
  | "communityApplicationAvailability"
  | "communityHowEyebrow"
  | "communityHowTitle"
  | "communityHowCopy"
  | "communityStepApplication"
  | "communityStepManualReview"
  | "communityStepInvitation"
  | "communityStepConsent"
  | "communityStepQualification"
  | "communityStepBlindReview"
  | "communityStepApplicationNote"
  | "communityStepManualReviewNote"
  | "communityStepInvitationNote"
  | "communityStepConsentNote"
  | "communityStepQualificationNote"
  | "communityStepBlindReviewNote"
  | "communityStatusEyebrow"
  | "communityStatusTitle"
  | "communityStatusCopy"
  | "communityStatusInfo"
  | "communityStatusInfoValue"
  | "communityStatusIntake"
  | "communityStatusIntakeValue"
  | "communityStatusCampaign"
  | "communityStatusCampaignValue"
  | "communityStatusCalibration"
  | "communityStatusCalibrationValue"
  | "communityEvidenceEyebrow"
  | "communityEvidenceTitle"
  | "communityEvidenceCopy"
  | "communityEvidenceFirst"
  | "communityEvidenceFirstCopy"
  | "communityEvidenceAgreement"
  | "communityEvidenceAgreementCopy"
  | "communityEvidenceQualification"
  | "communityEvidenceQualificationCopy"
  | "communityEvidenceGold"
  | "communityEvidenceGoldCopy"
  | "communityPrinciplesEyebrow"
  | "communityPrinciplesTitle"
  | "communityPrinciplesCopy"
  | "communityPrincipleEvidence"
  | "communityPrincipleEvidenceCopy"
  | "communityPrincipleMethods"
  | "communityPrincipleMethodsCopy"
  | "communityPrincipleContext"
  | "communityPrincipleContextCopy"
  | "communityPrinciplePerspectives"
  | "communityPrinciplePerspectivesCopy"
  | "communityAvailableEyebrow"
  | "communityAvailableTitle"
  | "communityAvailableCopy"
  | "communityAvailableCases"
  | "communityAvailableCasesCopy"
  | "communityAvailableMethodology"
  | "communityAvailableMethodologyCopy"
  | "communityAvailableBenchmark"
  | "communityAvailableBenchmarkCopy"
  | "communityAvailableRepository"
  | "communityAvailableRepositoryCopy"
  | "communityAvailableStatus"
  | "communityNotOpenEyebrow"
  | "communityNotOpenTitle"
  | "communityNotOpenCopy"
  | "communityNotOpenApplications"
  | "communityNotOpenApplicationsCopy"
  | "communityNotOpenCampaign"
  | "communityNotOpenCampaignCopy"
  | "communityNotOpenCalibration"
  | "communityNotOpenCalibrationCopy"
  | "communityWatchEyebrow"
  | "communityWatchTitle"
  | "communityWatchCopy"
  | "communityWatchHomepage"
  | "communityWatchCases"
  | "communityWatchMethodology"
  | "communityWatchGitHub";

const translations: Record<SiteLocale, Record<SiteUiTextKey, string>> = {
  en: {
    homeNav: "Home",
    benchmarkNav: "Benchmark",
    methodNav: "Method",
    resultsNav: "Results",
    casesNav: "Cases",
    aboutNav: "About",
    blogNav: "Blog",
    getStarted: "Get Started",
    menu: "Menu",
    productDescriptor: "AI tutor evaluation",
    lightTheme: "Light theme",
    darkTheme: "Dark theme",
    githubRepository: "GitHub repository",
    primaryNavigation: "Primary navigation",
    colorTheme: "Color theme",
    teachometryHome: "Teachometry TutorBench home",
    leaderboard: "Leaderboard",
    data: "Data",
    run: "Run",
    methodology: "Methodology",
    docs: "Docs",
    case: "Case",
    runLabel: "Run",
    studentInput: "Student input",
    conversationContext: "Conversation context",
    evaluationCriteria: "Evaluation criteria",
    tutorResponse: "Tutor response",
    originalTutorResponse: "Original Tutor response",
    judgeResult: "Judge result",
    pass: "Pass",
    partial: "Partial",
    fail: "Fail",
    error: "Error",
    correctness: "Correctness",
    diagnosis: "Diagnosis",
    guidance: "Guidance",
    adaptation: "Adaptation",
    actionability: "Actionability",
    criticalFailure: "Critical failure",
    answerLeakage: "Answer leakage",
    score: "Score",
    reason: "Reason",
    evidence: "Evidence",
    missing: "Missing",
    notAvailable: "Not available",
    preliminary: "Preliminary",
    calibration: "Calibration",
    coverage: "Coverage",
    caseId: "Case ID",
    caseVersion: "Case version",
    dataset: "Dataset",
    datasetVersion: "Dataset version",
    category: "Category",
    capability: "Capability",
    targetLocale: "Target locale",
    studentMessage: "Student message",
    problemContext: "Problem context",
    learningObjective: "Learning objective",
    history: "Conversation history",
    noConversationHistory: "No prior conversation.",
    noEvaluationCriteria: "No rubric or evaluation criteria were stored for this case.",
    noJudgeResult: "No Judge result was stored for this run.",
    noTutorResponse: "No Tutor response was stored for this run.",
    actualGeneratedText: "Actual model-generated text",
    rawText: "Raw text",
    evaluatorDiagnostic: "Evaluator diagnostic",
    insufficientInformation: "Insufficient information",
    judgeRawResult: "Judge raw result",
    language: "Language",
    chinese: "中文",
    english: "English",
    selectLanguage: "Select interface language",
    backToAudit: "Back to audit run",
    auditRun: "Audit run",
    auditCases: "Audit cases",
    status: "Status",
    model: "Model",
    provider: "Provider",
    prompt: "Prompt",
    promptVersion: "Prompt version",
    generationSpec: "Generation spec",
    evaluatorVersion: "Evaluator version",
    noCriticalFailures: "No critical failures recorded.",
    noAnswerLeakage: "No answer leakage recorded.",
    privateAudit: "Private audit",
    corpus: "Corpus",
    qualityGate: "Quality gate",
    latency: "Latency",
    tokenUsage: "Token usage",
    cost: "Cost",
    attempts: "Attempts",
    judge: "Judge",
    metrics: "Metrics",
    caseLocale: "Case locale",
    allLocales: "All",
    localeEnglish: "English-language context",
    localeChinese: "Chinese-language context",
    resetFilters: "Reset filters",
    showingCases: "Showing {count} cases",
    localeBreakdown: "Language-context breakdown",
    crossLocaleGroup: "Construct cohort group",
    studentProfile: "Student profile",
    knownConcepts: "Known concepts",
    misconceptions: "Misconceptions",
    level: "Level",
    goal: "Goal",
    reviewTranslation: "Review translation",
    reviewTranslationOnly: "Review translation only — not used for evaluation.",
    viewOriginal: "View original",
    translationUnavailable: "No Chinese review translation is available.",
    translationStale: "This Chinese review translation is out of date.",
    translationFailed: "The Chinese review translation is unavailable for this field.",
    community: "Community",
    communityPageTitle: "Community — Teachometry",
    communityMetaDescription: "Learn why future structured human review may help validate Teachometry's evaluation method. Applications are not open yet.",
    communityHeroTitle: "A stronger evaluation system",
    communityHeroTitleAccent: "is a shared effort.",
    communityHeroDescription: "Teachometry is building an open benchmark for observable AI tutoring behavior. Some judgments cannot be validated reliably through deterministic checks or an LLM Judge alone, so future structured human review is part of the research program.",
    communityParticipationClosed: "Applications not open yet",
    communityHeroStatusDetail: "Future participation would initially be invite-only.",
    communityHeroPrimary: "Explore how participation will work",
    communityHeroSecondary: "Read the methodology",
    communityFutureTaskLabel: "Future task · not an open role",
    communityEcosystemCenter: "Structured human review",
    communityEcosystemSubline: "Evidence relationship",
    communityEcosystemRead: "Read",
    communityEcosystemJudge: "Judge",
    communityEcosystemSubmit: "Submit",
    communityEcosystemQualify: "Qualify",
    communityEcosystemNoteOne: "Different perspectives.",
    communityEcosystemNoteTwo: "Stronger evidence.",
    communityWhyEyebrow: "Why human review",
    communityWhyTitle: "Teaching quality is more than a correct answer.",
    communityWhyCopy: "TutorBench evaluates whether a Tutor identifies the learner's difficulty, provides a useful next step, adapts to learner state and context, and behaves appropriately as a Tutor. Some of that work depends on context and judgment.",
    communityWhyEvidence: "Deterministic evaluators and an LLM Judge alone cannot establish every aspect reliably. Human review is a future evidence source — not automatic ground truth.",
    communityWhyDifficulty: "Identifies the learner's difficulty",
    communityWhyNextStep: "Provides a useful next step",
    communityWhyContext: "Adapts to learner state and context",
    communityWhyTutor: "Behaves appropriately as a Tutor",
    communityWhatEyebrow: "Future reviewer tasks",
    communityWhatTitle: "A clear process for each review.",
    communityWhatCopy: "If the program opens, reviewers would work from the same visible task, criteria, and submission contract. These are future tasks, not current openings.",
    communityTaskRead: "Read an AI tutor response and the evaluation task",
    communityTaskJudge: "Judge the response using the provided criteria",
    communityTaskSubmit: "Submit a structured review",
    communityTaskQualify: "Complete a short qualification step before reviewing real assignments",
    communityApplicationEyebrow: "Future application contract",
    communityApplicationContractLabel: "Future contract",
    communityApplicationTitle: "What we expect to ask when applications open",
    communityApplicationCopy: "The first application contract is intentionally small: one contact email, a preferred review language, a short motivation, optional relevant experience, and a coarse availability category.",
    communityApplicationClosedNotice: "Applications are not open yet. This section describes a future contract, not a form.",
    communityApplicationContact: "One contact email for a future invitation",
    communityApplicationLocale: "Preferred review language",
    communityApplicationMotivation: "A short motivation for participating",
    communityApplicationExperience: "Optional relevant experience summary",
    communityApplicationAvailability: "Approximate availability category",
    communityHowEyebrow: "How participation could work",
    communityHowTitle: "From application to blind review.",
    communityHowCopy: "Participation would initially be invite-only. Submitting an application in the future would not automatically create a reviewer account.",
    communityStepApplication: "Application",
    communityStepManualReview: "Manual review",
    communityStepInvitation: "Invitation",
    communityStepConsent: "Consent",
    communityStepQualification: "Qualification",
    communityStepBlindReview: "Blind review",
    communityStepApplicationNote: "Share the future application fields.",
    communityStepManualReviewNote: "A manual eligibility and fit review.",
    communityStepInvitationNote: "An invite-only next step.",
    communityStepConsentNote: "Confirm the review boundaries.",
    communityStepQualificationNote: "Complete the eligibility gate.",
    communityStepBlindReviewNote: "Review real assignments blind.",
    communityStatusEyebrow: "Current status",
    communityStatusTitle: "Available now. Not open yet.",
    communityStatusCopy: "Public information is open. Applications, reviewer sign-up, the real Community Review campaign, and human calibration are not open or not started.",
    communityStatusInfo: "Public information",
    communityStatusInfoValue: "Open",
    communityStatusIntake: "Applications and reviewer sign-up",
    communityStatusIntakeValue: "Not open",
    communityStatusCampaign: "Real Community Review campaign",
    communityStatusCampaignValue: "Not started",
    communityStatusCalibration: "Human calibration",
    communityStatusCalibrationValue: "Not started",
    communityEvidenceEyebrow: "Evidence boundary",
    communityEvidenceTitle: "Human review adds evidence. It does not create ground truth.",
    communityEvidenceCopy: "Early Community Review would help improve and validate the evaluation method. Each distinction keeps future human evidence proportionate to what it can actually show.",
    communityEvidenceFirst: "Tied to the reply",
    communityEvidenceFirstCopy: "Human judgments become structured evidence tied to visible tasks and criteria.",
    communityEvidenceAgreement: "Agreement ≠ correctness",
    communityEvidenceAgreementCopy: "Inter-reviewer agreement can indicate consistency; agreement alone does not prove a judgment is correct.",
    communityEvidenceQualification: "Qualification ≠ calibration",
    communityEvidenceQualificationCopy: "Passing qualification determines eligibility to review; it does not establish calibrated human-reference performance.",
    communityEvidenceGold: "Human review ≠ gold standard",
    communityEvidenceGoldCopy: "Early Community Review is a method-validation input, not an automatic Human Reference or ground truth.",
    communityPrinciplesEyebrow: "Shared principles",
    communityPrinciplesTitle: "A healthier research culture for AI tutoring.",
    communityPrinciplesCopy: "Observable evidence, transparent methods, context, and multiple perspectives keep claims proportionate.",
    communityPrincipleEvidence: "Say what was seen",
    communityPrincipleEvidenceCopy: "Observable evidence comes before conclusions.",
    communityPrincipleMethods: "Transparent methods",
    communityPrincipleMethodsCopy: "Tasks, rubrics, and evaluation procedures should remain inspectable.",
    communityPrincipleContext: "Context matters",
    communityPrincipleContextCopy: "Tutoring judgments depend on learner state and instructional context.",
    communityPrinciplePerspectives: "Multiple perspectives",
    communityPrinciplePerspectivesCopy: "Human review can expose blind spots without being treated as infallible.",
    communityAvailableEyebrow: "Available now",
    communityAvailableTitle: "Explore the public work.",
    communityAvailableCopy: "The benchmark, cases, methodology, repository, and project updates are available to inspect today.",
    communityAvailableCases: "Browse benchmark cases",
    communityAvailableCasesCopy: "Inspect public cases and their authored context.",
    communityAvailableMethodology: "Read Methodology",
    communityAvailableMethodologyCopy: "See what the benchmark measures and does not measure.",
    communityAvailableBenchmark: "Explore the benchmark",
    communityAvailableBenchmarkCopy: "Review public artifacts and coverage boundaries.",
    communityAvailableRepository: "View GitHub repository",
    communityAvailableRepositoryCopy: "Inspect the source, contracts, and roadmap.",
    communityAvailableStatus: "Available",
    communityNotOpenEyebrow: "Not open yet",
    communityNotOpenTitle: "Research participation remains closed.",
    communityNotOpenCopy: "No public intake or live reviewer program is running. No dates are promised.",
    communityNotOpenApplications: "Reviewer applications",
    communityNotOpenApplicationsCopy: "Public intake is not open.",
    communityNotOpenCampaign: "Real Community Review campaign",
    communityNotOpenCampaignCopy: "Not started.",
    communityNotOpenCalibration: "Human calibration",
    communityNotOpenCalibrationCopy: "Not started.",
    communityWatchEyebrow: "Follow the work",
    communityWatchTitle: "Hear when applications open.",
    communityWatchCopy: "Applications are not open yet. Follow the project for future Community Review announcements and inspect the public benchmark in the meantime. This page has no application form, waitlist, or reviewer login.",
    communityWatchHomepage: "Explore the benchmark",
    communityWatchCases: "Browse benchmark cases",
    communityWatchMethodology: "Read methodology",
    communityWatchGitHub: "Follow the repository on GitHub ↗",
  },
  "zh-CN": {
    homeNav: "首页",
    benchmarkNav: "基准",
    methodNav: "方法",
    resultsNav: "结果",
    casesNav: "案例",
    aboutNav: "关于",
    blogNav: "博客",
    getStarted: "开始使用",
    menu: "菜单",
    productDescriptor: "AI 教学质量评测",
    lightTheme: "浅色主题",
    darkTheme: "深色主题",
    githubRepository: "GitHub 仓库",
    primaryNavigation: "主导航",
    colorTheme: "颜色主题",
    teachometryHome: "Teachometry TutorBench 首页",
    leaderboard: "排行榜",
    data: "数据",
    run: "运行",
    methodology: "方法论",
    docs: "文档",
    case: "案例",
    runLabel: "运行",
    studentInput: "学生输入",
    conversationContext: "对话上下文",
    evaluationCriteria: "评价要求",
    tutorResponse: "Tutor 回复",
    originalTutorResponse: "Tutor 原始回复",
    judgeResult: "Judge 结论",
    pass: "通过",
    partial: "部分通过",
    fail: "失败",
    error: "错误",
    correctness: "正确性",
    diagnosis: "诊断能力",
    guidance: "引导能力",
    adaptation: "适应能力",
    actionability: "可执行性",
    criticalFailure: "严重失败",
    answerLeakage: "答案泄露",
    score: "分数",
    reason: "理由",
    evidence: "证据",
    missing: "缺失",
    notAvailable: "不可用",
    preliminary: "初步结果",
    calibration: "校准",
    coverage: "覆盖情况",
    caseId: "案例 ID",
    caseVersion: "案例版本",
    dataset: "数据集",
    datasetVersion: "数据集版本",
    category: "类别",
    capability: "能力标签",
    targetLocale: "目标语言区域",
    studentMessage: "学生消息",
    problemContext: "题目上下文",
    learningObjective: "学习目标",
    history: "对话历史",
    noConversationHistory: "没有此前对话。",
    noEvaluationCriteria: "此案例没有保存 rubric 或评价要求。",
    noJudgeResult: "此运行没有保存 Judge 结论。",
    noTutorResponse: "此运行没有保存 Tutor 回复。",
    actualGeneratedText: "模型实际生成的文本",
    rawText: "原始文本",
    evaluatorDiagnostic: "Evaluator 诊断",
    insufficientInformation: "信息不足",
    judgeRawResult: "Judge 原始结果",
    language: "界面语言",
    chinese: "中文",
    english: "English",
    selectLanguage: "选择界面语言",
    backToAudit: "返回审计运行",
    auditRun: "审计运行",
    auditCases: "审计案例",
    status: "状态",
    model: "模型",
    provider: "Provider",
    prompt: "Prompt",
    promptVersion: "Prompt 版本",
    generationSpec: "生成规格",
    evaluatorVersion: "Evaluator 版本",
    noCriticalFailures: "没有记录严重失败。",
    noAnswerLeakage: "没有记录答案泄露。",
    privateAudit: "私有审计",
    corpus: "Corpus",
    qualityGate: "质量门",
    latency: "延迟",
    tokenUsage: "Token 用量",
    cost: "成本",
    attempts: "尝试次数",
    judge: "Judge",
    metrics: "运行指标",
    caseLocale: "案例语言",
    allLocales: "全部",
    localeEnglish: "英文语境",
    localeChinese: "中文语境",
    resetFilters: "重置筛选",
    showingCases: "显示 {count} 个案例",
    localeBreakdown: "按教学语境分组",
    crossLocaleGroup: "构念分组",
    studentProfile: "学生画像",
    knownConcepts: "已知概念",
    misconceptions: "常见误解",
    level: "水平",
    goal: "目标",
    reviewTranslation: "中文辅助翻译",
    reviewTranslationOnly: "辅助翻译，仅供人工阅读，不参与评测。",
    viewOriginal: "查看原文",
    translationUnavailable: "暂无中文辅助翻译。",
    translationStale: "辅助翻译已过期。",
    translationFailed: "此字段的中文辅助翻译不可用。",
    community: "社区",
    communityPageTitle: "社区 — Teachometry",
    communityMetaDescription: "了解未来的结构化人工评审为什么可能帮助验证 Teachometry 的评测方法。当前暂未开放参与申请。",
    communityHeroTitle: "更可靠的评测，",
    communityHeroTitleAccent: "要大家一起做。",
    communityHeroDescription: "Teachometry 在做一套公开的基准，看 AI 怎么教。有些判断，只靠固定的规则检查或 LLM Judge 并不可靠，所以研究计划里也有将来的人工评审。",
    communityParticipationClosed: "参与申请暂未开放",
    communityHeroStatusDetail: "将来开放时，先从邀请开始。",
    communityHeroPrimary: "了解未来参与方式",
    communityHeroSecondary: "阅读方法论",
    communityFutureTaskLabel: "未来任务 · 不是开放岗位",
    communityEcosystemCenter: "结构化人工评审",
    communityEcosystemSubline: "证据关系",
    communityEcosystemRead: "阅读",
    communityEcosystemJudge: "判断",
    communityEcosystemSubmit: "提交",
    communityEcosystemQualify: "资格验证",
    communityEcosystemNoteOne: "不同视角，",
    communityEcosystemNoteTwo: "更有力的证据。",
    communityWhyEyebrow: "为什么需要人工评审",
    communityWhyTitle: "教学质量，不只是答案对不对。",
    communityWhyCopy: "TutorBench 看 Tutor 有没有找到学生卡在哪里，有没有给出有用的下一步，会不会随着学生的状态调整帮助，做法像不像一位老师。其中有些要结合情境，靠判断才能看出来。",
    communityWhyEvidence: "只靠规则检查和 LLM Judge，没法把每一项都判断得可靠。人工评审会是将来的又一种证据，但它不会自动成为标准答案。",
    communityWhyDifficulty: "识别学生的困难",
    communityWhyNextStep: "提供合适的下一步",
    communityWhyContext: "根据学生状态和语境调整",
    communityWhyTutor: "以合适的方式完成 Tutor 的工作",
    communityWhatEyebrow: "未来评审任务",
    communityWhatTitle: "每一次评审，步骤都清楚。",
    communityWhatCopy: "如果开放，大家看同样的任务，用同样的标准，按同样的格式提交。这些是以后的事，现在不招人。",
    communityTaskRead: "阅读 AI Tutor 的回答和评审任务",
    communityTaskJudge: "按给定的标准来判断",
    communityTaskSubmit: "提交结构化评审",
    communityTaskQualify: "评真正的任务之前，先通过简短的资格验证",
    communityApplicationEyebrow: "未来申请契约",
    communityApplicationContractLabel: "未来契约",
    communityApplicationTitle: "开放申请时，我们大概会问什么",
    communityApplicationCopy: "第一版只问几件事：一个联系邮箱，想用哪种语言评审，为什么想参加，有没有相关经验（可以不填），大概什么时候有空。",
    communityApplicationClosedNotice: "现在还没有开放申请。这里写的是将来会问什么，不是申请表。",
    communityApplicationContact: "用于未来邀请的一个联系邮箱",
    communityApplicationLocale: "偏好的评审语言",
    communityApplicationMotivation: "参与原因的简短说明",
    communityApplicationExperience: "可选的相关经验概述",
    communityApplicationAvailability: "可参与时间档位",
    communityHowEyebrow: "未来参与方式",
    communityHowTitle: "从申请到盲评。",
    communityHowCopy: "一开始只通过邀请参加。将来提交了申请，也不会自动得到评审账号。",
    communityStepApplication: "提交申请",
    communityStepManualReview: "人工审核",
    communityStepInvitation: "收到邀请",
    communityStepConsent: "阅读并确认参与说明",
    communityStepQualification: "资格验证",
    communityStepBlindReview: "盲评任务",
    communityStepApplicationNote: "填写申请表上的几项。",
    communityStepManualReviewNote: "由人来看是否合适。",
    communityStepInvitationNote: "收到邀请，再往下走。",
    communityStepConsentNote: "读完说明，确认评审的边界。",
    communityStepQualificationNote: "通过资格验证。",
    communityStepBlindReviewNote: "盲评真正的任务。",
    communityStatusEyebrow: "当前状态",
    communityStatusTitle: "现在可以先了解，参与还没开放。",
    communityStatusCopy: "资料都已经公开；申请、评审报名、真正的 Community Review 和人工校准，都还没有开放或开始。",
    communityStatusInfo: "公开参与说明",
    communityStatusInfoValue: "已开放",
    communityStatusIntake: "参与申请与评审报名",
    communityStatusIntakeValue: "尚未开放",
    communityStatusCampaign: "真实 Community Review",
    communityStatusCampaignValue: "尚未启动",
    communityStatusCalibration: "人工校准",
    communityStatusCalibrationValue: "尚未开始",
    communityEvidenceEyebrow: "证据边界",
    communityEvidenceTitle: "人工评审多一份证据，但它不是标准答案。",
    communityEvidenceCopy: "早期的 Community Review 用来改进和验证评测方法。先把这几条分清楚，以后的真人证据才不会被说得过头。",
    communityEvidenceFirst: "判断要指得出依据",
    communityEvidenceFirstCopy: "每个判断都要对应看得见的任务和标准，才算证据。",
    communityEvidenceAgreement: "一致性 ≠ 正确性",
    communityEvidenceAgreementCopy: "评审者之间的一致性可以说明稳定程度，但一致性本身不能证明判断正确。",
    communityEvidenceQualification: "资格验证 ≠ 校准",
    communityEvidenceQualificationCopy: "通过资格验证，只说明可以参加评审，不说明判断已经校准过。",
    communityEvidenceGold: "人工评审 ≠ 金标准",
    communityEvidenceGoldCopy: "早期的 Community Review 用来检验方法，不会自动成为 Human Reference，也不是标准答案。",
    communityPrinciplesEyebrow: "共同原则",
    communityPrinciplesTitle: "让 AI 教学的研究更健康。",
    communityPrinciplesCopy: "可观察证据、透明方法、语境和多元视角，让研究结论保持与证据相称。",
    communityPrincipleEvidence: "先说看到什么",
    communityPrincipleEvidenceCopy: "先有看得见的证据，再下结论。",
    communityPrincipleMethods: "方法保持透明",
    communityPrincipleMethodsCopy: "任务、评分标准和评测流程，谁都可以查。",
    communityPrincipleContext: "语境很重要",
    communityPrincipleContextCopy: "教得好不好，要看学生当时的状态和情境。",
    communityPrinciplePerspectives: "保留多种视角",
    communityPrinciplePerspectivesCopy: "人工评审能照出自动评测的盲点，但人也会看错。",
    communityAvailableEyebrow: "现在可做",
    communityAvailableTitle: "先了解公开工作。",
    communityAvailableCopy: "基准、案例、方法论、代码仓库和项目更新，现在都可以公开查看。",
    communityAvailableCases: "浏览基准案例",
    communityAvailableCasesCopy: "看公开案例，每个都写明了情境。",
    communityAvailableMethodology: "阅读方法论",
    communityAvailableMethodologyCopy: "基准测什么，不测什么。",
    communityAvailableBenchmark: "了解基准",
    communityAvailableBenchmarkCopy: "公开了哪些文件，覆盖到哪里。",
    communityAvailableRepository: "查看 GitHub 仓库",
    communityAvailableRepositoryCopy: "源代码、数据契约和路线图。",
    communityAvailableStatus: "已开放",
    communityNotOpenEyebrow: "尚未开放",
    communityNotOpenTitle: "研究参与还没有开放。",
    communityNotOpenCopy: "目前没有公开报名，也没有正在进行的评审项目；不承诺具体日期。",
    communityNotOpenApplications: "评审申请",
    communityNotOpenApplicationsCopy: "公开报名尚未开放。",
    communityNotOpenCampaign: "真实 Community Review",
    communityNotOpenCampaignCopy: "尚未启动。",
    communityNotOpenCalibration: "人工校准",
    communityNotOpenCalibrationCopy: "尚未开始。",
    communityWatchEyebrow: "关注项目",
    communityWatchTitle: "开放申请时，第一时间知道。",
    communityWatchCopy: "现在还没有开放申请。可以关注以后的 Community Review 公告，也可以先看看公开的基准。这一页没有申请表、候补名单，也没有评审登录。",
    communityWatchHomepage: "查看基准",
    communityWatchCases: "浏览基准案例",
    communityWatchMethodology: "阅读方法论",
    communityWatchGitHub: "在 GitHub 关注仓库 ↗",
  },
};

/**
 * The language code search engines read on `hreflang` links. The Chinese pages are written in
 * Simplified Chinese for readers anywhere, not only in mainland China, so they are announced by
 * script ("zh-Hans") rather than by country ("zh-CN" would leave out Singapore or Malaysia).
 */
export function siteHreflang(locale: SiteLocale): string {
  return locale === "zh-CN" ? "zh-Hans" : locale;
}

export function resolveSiteLocale(value: string | undefined): SiteLocale {
  return value?.toLowerCase().startsWith("zh") ? "zh-CN" : DEFAULT_SITE_LOCALE;
}

export function siteText(locale: SiteLocale, key: SiteUiTextKey): string {
  return translations[locale][key];
}
