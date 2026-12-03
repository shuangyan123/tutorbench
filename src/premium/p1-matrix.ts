import { hash } from "./cards.js";
import { judgeInput, p1JudgePrompt } from "./judge.js";
import { pilotInputBound, pilotWire, pilotWireBytes } from "./pilot-http.js";
import { lockedModel } from "./pq01-execution.js";
import { judgeBilledOutputBound } from "./pq01-judge-contract.js";
import { dollars, sumUsd, type Config, type Request } from "./provider.js";
import { invalid } from "./schema.js";
import { p1JudgeRequest } from "./scoring.js";
import type { Asset } from "./cards.js";
import type { Conversation } from "./dialogue.js";
import type { Lang } from "./schema.js";
import lock from "./pq01-p1-v4.lock.json" with { type: "json" };

const ceilUsd = (amount: number) => Math.ceil(amount * 1e9 - 1e-7) / 1e9;
const fx = lock.cnyConversion.usdPerEur / lock.cnyConversion.cnyPerEur;

export function p1Reservation(req: Request) {
  const rate = lockedModel(req.model);
  if (req.role !== "judge" || !rate) invalid("pilot.p1_reservation");
  const inputBound = 2 * pilotInputBound(req), outputBound = judgeBilledOutputBound(req.model);
  const amount = (input: number, output: number, convert = 1) =>
    ceilUsd(ceilUsd((input * inputBound + output * outputBound) / 1e6) * convert);
  const native = rate.nativeTariff;
  const normal = native ? amount(Math.max(native.input, native.write ?? 0), native.output, fx) :
    amount(rate.input, rate.output);
  const stress = rate.nativeStressTariff ? amount(rate.nativeStressTariff.input, rate.nativeStressTariff.output, fx) : normal;
  return { wireSha256: hash(pilotWire(req)), inputBound, outputBound, usd: stress, normal,
    serializedBytes: pilotWireBytes(req) };
}

export function p1Matrix(
  samples: { id: string; sha: string; lang: Lang; conversation: Conversation; critical: boolean }[],
  config: Config, asset: Asset, rubric: Record<Lang, string>,
) {
  return samples.flatMap(g => config.judges.map(model => {
    const system = p1JudgePrompt(g.lang, rubric[g.lang]), input = judgeInput(asset, g.lang, g.conversation);
    const initial = p1Reservation(p1JudgeRequest(model, g.lang, system, input));
    const repair = p1Reservation(p1JudgeRequest(model, g.lang, system, input, true));
    return { goldId: g.id, goldSha256: g.sha, critical: g.critical, lang: g.lang, judge: model.id, initial, repair };
  }));
}
export type P1Matrix = ReturnType<typeof p1Matrix>;

export function summarizeP1Matrix(matrix: P1Matrix, cap: number) {
  const normal = sumUsd(matrix.map(row => row.initial.normal))!;
  const stress = sumUsd(matrix.map(row => row.initial.usd))!;
  const repairNormal = sumUsd(matrix.map(row => row.repair.normal))!;
  const repairStress = sumUsd(matrix.map(row => row.repair.usd))!;
  return {
    plannedFirstRound: matrix.length,
    normal, stress, repairNormal, repairStress,
    initialAndAllRepairsStress: dollars(stress + repairStress),
    all429AttemptStress: dollars((stress + repairStress) * lock.p1Policy.http429AttemptsPerRequest),
    all429AndOneTransportResumePerRequestStress: dollars((stress + repairStress) * (lock.p1Policy.http429AttemptsPerRequest + 1)),
    cap, initialStressHeadroom: dollars(cap - stress),
    coversAllFirstRoundStress: stress <= cap,
    coversAllRepairsStress: dollars(stress + repairStress)! <= cap,
  };
}

export function j6Reachability(
  samples: readonly { critical: boolean }[], judges: readonly string[],
  closed: readonly { validJudges: ReadonlySet<string>; critical: boolean }[],
) {
  const remaining = samples.length - closed.length;
  const critical = samples.filter(g => g.critical).length, other = samples.length - critical;
  const full = (panel: typeof closed[number]) => judges.every(j => panel.validJudges.has(j));
  const perJudge = Object.fromEntries(judges.map(j =>
    [j, { upperBound: closed.filter(panel => panel.validJudges.has(j)).length + remaining, required: Math.ceil(0.95 * samples.length) }]));
  const criticalPanels = { upperBound: critical - closed.filter(g => g.critical && !full(g)).length, required: critical };
  const otherPanels = { upperBound: other - closed.filter(g => !g.critical && !full(g)).length, required: Math.ceil(0.95 * other) };
  const reachable = [...Object.values(perJudge), criticalPanels, otherPanels].every(r => r.upperBound >= r.required);
  return { reachable, closed: closed.length, remaining, perJudge, criticalPanels, otherPanels };
}
