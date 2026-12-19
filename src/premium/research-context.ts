import { hash, loadCards } from "./cards.js";
import { evaluationSpec, readRegisteredText } from "./evaluation-spec.js";
import { items, judgePrompt } from "./judge.js";
import { configHash } from "./materials.js";
import { configSchema, type Model } from "./provider.js";
import { invalid } from "./schema.js";
import { readSpec, specCapabilities } from "./spec-reader.js";
import { safeJson } from "./store.js";
import { join } from "node:path";

// 独立绑定已审查的公开输入。禁止从可编辑规格选择本机私有登记，即使它能通过 B5。
const examplePin = "sha256:ad482276b47757d6f4ac9898bed249bff76a6ff7f9abb9898144bc654afdefb0";
const schemaPin = "sha256:c9b729dc859bbfd5375705986c8905cfc5d8059f168c55b2313254d59b0ba815";
const releasePin = "sha256:ee4f7147a74c72f5137f554034ff455e3550174614f67f3b520f5e48bc3c4f81";

function reviewed(root: string, path: string, pin: string) {
  const source = readRegisteredText(root, path, 256 * 1024);
  if (configHash(source) !== pin) invalid("context.drift");
  return source;
}

const member = ({ id, pinnedVersion }: Model) => ({ id, version: pinnedVersion });

function registration(root: string) {
  const source = reviewed(root, "examples/premium/evaluation-spec.v0.1.json", examplePin);
  const specExample = readSpec(source);
  if (specExample.materials.profile !== "synthetic-tiles" || !evaluationSpec(root, source, false).valid)
    invalid("context.registration");
  const specSchema: unknown = JSON.parse(reviewed(root, "docs/evaluation-spec.v0.1.schema.json", schemaPin));
  const base = configSchema(JSON.parse(reviewed(root, "examples/premium/config.json",
    specExample.materials.configSha256)), "config");
  const assets = loadCards(join(root, "examples/premium/cards"));
  const { protocol, languages, maxPositions } = specCapabilities;
  return {
    schema: "tutorbench.research-context", schemaVersion: "0.1",
    protocols: [{
      id: protocol, kind: "evaluation", unit: ["case", "language", "subject", "repeat"],
      caseSelection: ["one", "all-in-lock-order"], languages: [...languages], maxPositions,
      requires: ["check-spec", "compile-spec", "plan", "local-confirmation"],
      unsupported: ["live", "calibration", "custom-criteria", "execution-in-spec"],
    }],
    profiles: [{
      visibility: "synthetic", materials: specExample.materials, suite: assets[0]!.card.suite,
      cases: assets.map(({ card, contentHash }) => ({ id: card.id, version: card.version, contentHash })),
      subjects: base.tutors.map(member), student: member(base.student),
      scoring: specExample.scoring, turnCriteria: [...items],
      judges: base.judges.map(member), alternates: base.alternates.map(member),
      judgePromptSha256: { en: hash(judgePrompt("en")), "zh-CN": hash(judgePrompt("zh-CN")) },
    }],
    privateMaterials: [],
    claimLimits: {
      scope: "Synthetic offline replay for protocol checks only. No results or execution authority.",
      unsupported: ["real learner outcomes", "teaching quality generalization", "causal effects", "judge calibration", "model rankings"],
      preserve: ["denominators", "CANNOT_CHECK", "PARTIAL COVERAGE", "abstentions", "errors"],
    },
    specSchema, specExample,
  };
}

export function researchContext(root: string) {
  try {
    const context = registration(root);
    // 自由文本无法单靠模式识别排除学生信息。只允许逐字节审核过的确定性投影。
    if (hash(safeJson(context)) !== releasePin) invalid("context.release");
    return context;
  } catch {
    throw new Error("context_blocked");
  }
}
