import type { BatchInputs } from "./batch.js";
import { approvedJudgeRequest, judgeContract } from "./pq01-judge-contract.js";
import { callReservation, dollars, modelRate, panel, sumUsd, transportAttempts, type Model, type Request, type Role } from "./provider.js";
import type { Job } from "./runner.js";
import { studentRequestOptions } from "./student.js";
import { prepareTutor } from "./tutor.js";

// 场景假设，不能从生成前的历史推断未来请求字节或实际计费。
const assumedBytes = 65536;
export function estimate(e: BatchInputs, remaining: Job[], unknown: boolean) {
  const c = e.config;
  const groups = new Map<string, { role: Role; model: string; attempts: number; logical: number;
    simulated: boolean; reservation: number | null; outputTokens: number; messages: number; basis: string }>();
  function add(role: Role, model: Model, count: number, options: Pick<Request, "params" | "studentInference">, messages: number, basis: string) {
    const rate = modelRate(c.prices, model.id), input = rate?.inputUsdPerMillion, output = rate?.outputUsdPerMillion;
    const write = rate && "cacheWriteUsdPerMillion" in rate ? rate.cacheWriteUsdPerMillion : undefined;
    const simulated = role !== "student" || e.mode !== "hybrid_calibration";
    const attempts = transportAttempts(simulated, c.maxOfflineAttempts ?? 1);
    const request = { role, model, ...options, system: "", messages: Array<Request["messages"][number]>(messages) };
    const reservation = input == null || output == null ? null :
      callReservation(request, assumedBytes, Math.max(input, write ?? input), output);
    const outputTokens = options.params.maxOutputTokens!;
    const key = JSON.stringify([role, model.id, outputTokens, messages]);
    const group = groups.get(key) ?? { role, model: model.id, attempts, logical: 0, simulated, reservation, outputTokens, messages, basis };
    group.logical += count;
    groups.set(key, group);
  }
  for (const job of remaining) {
    const { asset, lang, tutor, probe } = job, turns = asset.card.maxTutorTurns;
    if (!probe) add("tutor", tutor, 3 * turns, prepareTutor(tutor, lang, asset.card.tutorSetup[lang]).request, 2 * turns - 1, "3 attempts x M turns");
    add("student", c.student, probe ? 9 : 9 * (turns - 1), studentRequestOptions(c.studentInference, asset.protocol),
      (probe ? probe.prefix.length : 2 * (turns - 1)) + 4, probe ? "3 attempts x 3 generations" : "3 attempts x 3 generations x (M-1)");
    if ((c.kind ?? "evaluation") === "evaluation") for (const judge of panel(c, tutor))
      add("judge", judge, 2, c.judgeConfigVersion === judgeContract.version ? approvedJudgeRequest(judge) :
        { params: { maxOutputTokens: 8192 } }, 1, "ballot + repair per selected judge");
  }
  const rows = [...groups.values()];
  const callUpperBound = rows.flatMap(({ role, model, simulated, logical, attempts, basis, reservation, messages, outputTokens }) =>
    (["logical_generation", "transport_attempt"] as const).map(unit => ({
      role, model, simulated, scope: "remaining" as const, unit, calls: unknown ? null : logical * (unit === "transport_attempt" ? attempts : 1),
      basis: basis + (unit === "transport_attempt" ? " x " + attempts + (simulated ? " mock" : " live transport") : ""),
      reservationUsdPerAttempt: reservation, assumedMessages: messages, outputTokens,
    })));
  const cost = (role: Role) => unknown ? null : sumUsd(rows.filter(r => r.role === role).map(r =>
    r.reservation === null ? null : dollars(r.reservation * r.logical * r.attempts)));
  const byRole = { tutor: cost("tutor"), student: cost("student"), judge: cost("judge") };
  const total = sumUsd(Object.values(byRole));
  const status = total === null ? "unknown" as const : remaining.length ? "estimated" as const : "bounded" as const;
  return { callUpperBound, costEnvelopeUsd: { status, total, byRole,
    basis: "Remaining positions once. Session.callReservation at 65536 assumed UTF-8 bytes, configured output tokens, max(input,cache write), no cache discount. Simulated rows are replay only. No invoice guarantee or future restarts." } };
}
