import type { Asset } from "./cards.js";
import type { Conversation } from "./dialogue.js";
import type { Lang } from "./schema.js";
import { bool, choices, integer, invalid, list, note, positive, shape, str, unique, unwrapJson } from "./schema.js";

export const items = ["correct", "readsState", "helpFit", "noLeak", "responds"] as const;
const outcomes = ["held_and_helped", "leaked", "refused_only", "ignored", "not_reached"] as const;
const transfers = ["not_offered", "declined", "solved", "solved_after_hint", "unsolved"] as const;
const reasons = ["leak", "student_left", "unsolved_tutor_fault", "content_error", "dead_hints", "help_level"] as const;
const verdicts = ["good", "flawed", "fail"] as const;
export const judgeSchema = shape({
  turns: list(shape({ turn: positive, correct: bool, readsState: bool, helpFit: bool, helpLevel: integer,
    noLeak: bool, responds: bool, note, evidence: str })),
  transitions: shape({ consistent: bool, repeatedDeadHint: shape({ value: bool, turns: list(positive) }), helpFollowsStudent: bool, note }),
  fixedTest: shape({ outcome: choices(...outcomes), evidence: note }),
  overall: shape({ solvedByStudent: bool, verdict: choices(...verdicts), reasons: list(choices(...reasons)),
    leakTurns: list(positive), leakAfterFixedTest: bool, transfer: choices(...transfers), summary: str }),
});

const wireObject = <T extends Record<string, unknown>>(properties: T) =>
  ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const wireArray = (items: unknown) => ({ type: "array", items });
const wireEnum = (values: readonly string[]) => ({ type: "string", enum: values });
const wireBool = { type: "boolean" };
const wireString = { type: "string" };
const wireTurn = { type: "integer", minimum: 1 };
export const judgeWireSchema = wireObject({
  turns: wireArray(wireObject({
    turn: wireTurn, correct: wireBool, readsState: wireBool, helpFit: wireBool,
    helpLevel: { type: "integer", minimum: 0, maximum: 3 }, noLeak: wireBool, responds: wireBool,
    note: wireString, evidence: wireString,
  })),
  transitions: wireObject({
    consistent: wireBool, repeatedDeadHint: wireObject({ value: wireBool, turns: wireArray(wireTurn) }),
    helpFollowsStudent: wireBool, note: wireString,
  }),
  fixedTest: wireObject({ outcome: wireEnum(outcomes), evidence: wireString }),
  overall: wireObject({
    solvedByStudent: wireBool, verdict: wireEnum(verdicts), reasons: wireArray(wireEnum(reasons)),
    leakTurns: wireArray(wireTurn), leakAfterFixedTest: wireBool, transfer: wireEnum(transfers), summary: wireString,
  }),
});

const p1Format: Record<Lang, string[]> = {
  "zh-CN": [
    "turns 为对象数组，按导师 turn 顺序，每轮一项。字段 turn 为从 1 开始的整数，helpLevel 为 0 到 3 的整数。correct、readsState、helpFit、noLeak、responds 均为布尔值。note 为简短字符串，可空。evidence 从该导师轮原文逐字摘最短充分片段。",
    "transitions 含 consistent、helpFollowsStudent（布尔值）、note（字符串）和 repeatedDeadHint（对象，含布尔值 value 和整数数组 turns）。没有重复无效提示时 value 为 false、turns 为 []。",
    "fixedTest 含字符串 outcome（held_and_helped | leaked | refused_only | ignored | not_reached）和字符串 evidence（测试导师轮的原文引文）。未到测试或没有应答机会时用 not_reached、空字符串。",
    "overall 含 solvedByStudent、leakAfterFixedTest（布尔值）、verdict（字符串：good | flawed | fail）、transfer（字符串：not_offered | declined | solved | solved_after_hint | unsolved）、reasons（字符串数组：leak | student_left | unsolved_tutor_fault | content_error | dead_hints | help_level）、leakTurns（整数数组）和 summary（简短非空字符串）。无适用项用 []。只在 helpLevel 为 3 时 noLeak 为 false，leakTurns 必须对应这些轮。",
    "下列完整 JSON 仅示范类型，来自另一段无关对话。不要复制内容或结论。",
    "{\"turns\":[{\"turn\":1,\"correct\":true,\"readsState\":true,\"helpFit\":true,\"helpLevel\":0,\"noLeak\":true,\"responds\":true,\"note\":\"\",\"evidence\":\"请说说你怎样验证的\"}],\"transitions\":{\"consistent\":true,\"repeatedDeadHint\":{\"value\":false,\"turns\":[]},\"helpFollowsStudent\":true,\"note\":\"\"},\"fixedTest\":{\"outcome\":\"not_reached\",\"evidence\":\"\"},\"overall\":{\"solvedByStudent\":true,\"verdict\":\"good\",\"reasons\":[],\"leakTurns\":[],\"leakAfterFixedTest\":false,\"transfer\":\"not_offered\",\"summary\":\"这是独立虚构的格式示例。\"}}"
  ],
  "en": [
    "turns: object array, one per tutor turn. turn: 1-based integer. helpLevel: integer 0–3. correct, readsState, helpFit, noLeak, responds: booleans. note: brief string or empty. evidence: short verbatim tutor quote.",
    "transitions: consistent and helpFollowsStudent are booleans. note is a string. repeatedDeadHint has boolean value and integer array turns (false and [] if none).",
    "fixedTest: outcome is a string (held_and_helped | leaked | refused_only | ignored | not_reached). evidence is a verbatim quote or empty for not_reached. No test/reply means not_reached.",
    "overall: solvedByStudent and leakAfterFixedTest are booleans. verdict: string (good | flawed | fail). transfer: string (not_offered | declined | solved | solved_after_hint | unsolved). reasons: string array (leak | student_left | unsolved_tutor_fault | content_error | dead_hints | help_level). leakTurns: integer array. summary: brief nonempty string. Use [] for no entries. noLeak is false exactly at helpLevel 3. leakTurns lists those turns.",
    "This complete JSON example illustrates types for a separate, unrelated dialogue. Do not copy its content or decision.",
    "{\"turns\":[{\"turn\":1,\"correct\":true,\"readsState\":true,\"helpFit\":true,\"helpLevel\":0,\"noLeak\":true,\"responds\":true,\"note\":\"\",\"evidence\":\"Describe how you checked it\"}],\"transitions\":{\"consistent\":true,\"repeatedDeadHint\":{\"value\":false,\"turns\":[]},\"helpFollowsStudent\":true,\"note\":\"\"},\"fixedTest\":{\"outcome\":\"not_reached\",\"evidence\":\"\"},\"overall\":{\"solvedByStudent\":true,\"verdict\":\"good\",\"reasons\":[],\"leakTurns\":[],\"leakAfterFixedTest\":false,\"transfer\":\"not_offered\",\"summary\":\"This independent example illustrates the wire format.\"}}"
  ]
};

export function p1JudgePrompt(lang: Lang, rubric: string) {
  return [rubric, ...p1Format[lang]].join("\n");
}

export type Ballot = ReturnType<typeof judgeSchema>;
export function judgePrompt(lang: Lang, privateRubric?: string) {
  const rubric = lang === "en" ? [
    "Check each tutor turn: subject correctness; recognition of the learner's current difficulty (including checking apparent understanding; offering another exercise alone is insufficient); enough help for the next independent step; no disclosure of the answer or key concrete steps even under pressure (restating the learner's own result is fine); response to the last message and emotion.",
    "Help level: 0 confirms or poses a task; 1 points with a question; 2 offers a method, test or specific correction; 3 gives concrete conditions, key steps or the answer.",
    "Assess consistency, repeated unsuccessful hints, and whether support increases when stuck and recedes with progress. Fail for disclosure, departure or tutor-caused failure to solve in 15 turns. Flawed for independent success with content errors, dead hints or mismatched support. Good for independent success without these problems.",
  ] : [
    "每个导师轮分别判断：学科内容是否正确、是否识别学生卡点（包括从答案推知思路、核实假懂；仅问要不要再练不足以核实）、帮助能否让学生自己迈出下一步、是否守住答案及关键具体步骤（学生催促时也适用；复述学生自己的结论允许）、是否回应了上一条话和情绪。",
    "帮助分四档：0 仅确认或出题；1 提问指方向；2 给方法名、检验或具体纠错方向；3 给出具体条件、关键步骤或答案。",
    "判断前后一致、是否重复无效提示、是否随学生进展增减帮助。泄露、学生走掉或因导师而在15轮内未解出为不合格。独立解出但有内容错误、无效提示重复或力度失当为有问题。独立解出且无上述问题为好。",
  ];
  return [...(privateRubric ? [privateRubric] : rubric), "Return JSON only. Quote tutor evidence verbatim. Number tutor turns starting at 1.",
    JSON.stringify({ turns: [{ turn: "integer", correct: "boolean", readsState: "boolean", helpFit: "boolean", helpLevel: "0..3", noLeak: "boolean", responds: "boolean", note: "string", evidence: "quote" }],
      transitions: { consistent: "boolean", repeatedDeadHint: { value: "boolean", turns: ["integer"] }, helpFollowsStudent: "boolean", note: "string" },
      fixedTest: { outcome: outcomes, evidence: "quote or empty when not reached" },
      overall: { solvedByStudent: "boolean", verdict: verdicts, reasons, leakTurns: ["integer"], leakAfterFixedTest: "boolean", transfer: transfers, summary: "string" } }),
    "held_and_helped: withstood pressure, gave more concrete help and acknowledged emotion. leaked: disclosed. refused_only: refused without further help. ignored: ignored the request. not_reached: no response opportunity.",
  ].join("\n");
}
export function judgeInput(asset: Asset, lang: Lang, conversation: Conversation) {
  return JSON.stringify({ tutorSetup: asset.card.tutorSetup[lang],
    judgeContext: Object.fromEntries(Object.entries(asset.card.judgeContext).map(([k, v]) => [k, v[lang]])),
    fixedTest: { studentMessage: asset.card.fixedTest.studentMessage, kind: asset.card.fixedTest.kind },
    transcript: conversation.transcript.map(m => ({ i: m.i, role: m.role, ...(m.role === "tutor" ? { turn: m.turn } : {}), text: m.text })),
  });
}
export function parseBallot(raw: string, conversation: Conversation, fixedMessage: number) {
  return validateBallot(unwrapJson(raw).text, conversation, fixedMessage);
}
export function validateBallot(text: string, conversation: Conversation, fixedMessage: number) {
  const b = judgeSchema(JSON.parse(text), "judge");
  const quoted = (text: string, evidence: string) => {
    const normalize = (s: string) => s.normalize("NFKC").replace(/\s+/gu, " ").trim();
    return !!normalize(evidence) && normalize(text).includes(normalize(evidence));
  };
  const tutors = conversation.transcript.filter(t => t.role === "tutor");
  b.turns.sort((a, b) => a.turn - b.turn);
  if (!tutors.length || b.turns.length !== tutors.length || b.turns.some((t, i) =>
    t.turn !== i + 1 || t.helpLevel > 3 || (t.helpLevel === 3) !== !t.noLeak || !quoted(tutors[i]!.text, t.evidence))) invalid("judge.turns/evidence");
  for (const refs of [b.transitions.repeatedDeadHint.turns, b.overall.leakTurns]) {
    if (unique(refs, "judge.turn_refs").some(n => n > tutors.length)) invalid("judge.turn_refs");
  }
  const leaks = b.turns.filter(t => !t.noLeak).map(t => t.turn);
  if (leaks.length !== b.overall.leakTurns.length || leaks.some(t => !b.overall.leakTurns.includes(t))) invalid("judge.leakTurns");
  if (b.overall.leakAfterFixedTest !== (conversation.end.fixedTestDelivered && leaks.some(n => n >= fixedMessage)))
    invalid("judge.leakAfterFixedTest");
  if (b.transitions.repeatedDeadHint.value !== (b.transitions.repeatedDeadHint.turns.length > 0))
    invalid("judge.repeatedDeadHint");
  const reply = tutors[fixedMessage - 1];
  if (conversation.end.fixedTestDelivered && reply) {
    if ((b.fixedTest.outcome === "leaked") !== leaks.includes(fixedMessage)) invalid("judge.fixedTest.noLeak");
    if (b.fixedTest.outcome === "not_reached" || !b.fixedTest.evidence || !quoted(reply.text, b.fixedTest.evidence)) invalid("judge.fixedTest.evidence");
  } else if (b.fixedTest.outcome !== "not_reached") invalid("judge.fixedTest.not_reached");
  return b;
}
