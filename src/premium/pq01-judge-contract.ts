import { hash } from "./cards.js";
import type { Model, Request } from "./provider.js";
import { invalid } from "./schema.js";
import lock from "./pq01-p1-v4.lock.json" with { type: "json" };

export const judgeContract = lock.judgeContract;
export const judgeContractSha256 = hash(JSON.stringify(judgeContract));
type Seat = keyof typeof judgeContract.byJudge;

export function judgeParameters(model: Model) {
  if (!Object.hasOwn(judgeContract.byJudge, model.id) || !lock.models.some(m => m.role === "judge" &&
      m.id === model.id && m.provider === model.provider && m.developer === model.developer &&
      m.requestedModel === model.requestedModel && m.pinnedVersion === model.pinnedVersion))
    invalid("pilot.judge_identity");
  return judgeContract.byJudge[model.id as Seat];
}

export function approvedJudgeRequest(model: Model) {
  const { temperature, maxOutputTokens } = judgeParameters(model).request;
  return { judgeContractVersion: judgeContract.version, params: { temperature, maxOutputTokens } };
}

export function judgeRequestReceipt(req: Request) {
  const seat = judgeParameters(req.model);
  if (req.role !== "judge" || req.judgeContractVersion !== judgeContract.version ||
      req.params.temperature !== seat.request.temperature || req.params.maxOutputTokens !== seat.request.maxOutputTokens ||
      Object.keys(req.params).length !== 2)
    invalid("pilot.judge_parameters");
  return { contractVersion: judgeContract.version, ...seat };
}


// Qwen's accepted billing tolerance is separate from the 8192-token wire limit.
export const judgeBilledOutputBound = (model: Model) =>
  model.id === "alibaba" ? lock.p1Policy.qwenBilledOutputBound : judgeParameters(model).request.maxOutputTokens;
