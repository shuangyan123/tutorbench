import { dollars, sensitive } from "./provider.js";
import { amount, choices, id, invalid, InvalidField, list, positive, shape, str, unique, type Reader } from "./schema.js";

const fixes = {
  json: "Use UTF-8 JSON up to 256 KiB without BOM, duplicate keys or invalid characters.",
  version: "Use tutorbench.evaluation-spec version 0.1.",
  unsupported: "Use only the documented offline replay fields. Remove unsupported options.",
  authorization: "Remove execution and authorization fields. Confirm a fresh plan locally.",
  sensitive: "Remove credentials, private data and reasoning.",
  field: "Supply the required value with the type and constraints in the 0.1 schema.",
  reference: "Select an existing local profile with regular files and safe paths.",
  drift: "Review the registered material and restore its pinned version before retrying.",
  model: "Select a unique registered tutor ID and its exact pinned version.",
  case: "Select one registered card or the entire lock in order with exact versions and hashes.",
  scoring: "Use premium.default with the registered rules, judge configuration and prompt pins.",
  budget: "Use nano-USD precision, positive USD, reserve <= USD <= hard cap <= 9007199.",
  size: "Use positive integer repeats and at most 100000 positions.",
  replay: "Check the evaluation config, independent panel, prompt files and replay tracks.",
};
export class SpecError extends Error {
  constructor(readonly code: keyof typeof fixes, readonly path: string) { super(code); }
  check() { return { status: "block", code: this.code, path: this.path, suggestion: fixes[this.code] }; }
}

const pin: Reader<string> = (v, f) => typeof v === "string" && /^sha256:[a-f0-9]{64}$/u.test(v) ? v : invalid(f);
const money: Reader<number> = (v, f) => {
  const n = amount(v, f);
  return n <= 9007199 && dollars(n) === n ? n : invalid(f);
};
function items<T>(read: Reader<T>): Reader<T[]> {
  return (v, f) => {
    const rows = list(read)(v, f);
    return rows.length ? rows : invalid(f);
  };
}
export const specCapabilities = {
  protocol: "premium.offline-replay", languages: ["en", "zh-CN"], maxPositions: 100000,
  criteria: "premium.default",
} as const;

const reader = shape({
  schema: choices("tutorbench.evaluation-spec"), schemaVersion: choices("0.1"),
  protocol: choices(specCapabilities.protocol), batchId: id, question: str,
  materials: shape({ profile: id, configSha256: pin, tapeSha256: pin, lockSha256: pin,
    judgePrompts: (v, f) => v === "fixture" ? v : pin(v, f) }),
  cases: items(shape({ id, version: id, contentHash: pin })),
  languages: (v, f) => unique(items(choices(...specCapabilities.languages))(v, f), f),
  repeats: positive, subjects: items(shape({ id, version: str })),
  scoring: shape({ criteria: choices(specCapabilities.criteria), judgeConfig: id, rulesVersion: id }),
  budget: shape({ usd: money, reserveUsd: money, hardCapUsd: money }),
});

// JSON.parse 已验证语法，但会覆盖重名键。只扫描字符串与对象边界，按解码后的键判重。
export function rejectDuplicates(source: string) {
  const stack: Set<string>[] = [];
  for (const match of source.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}]/gu)) {
    if (match[0] === "{") stack.push(new Set());
    else if (match[0] === "}") stack.pop();
    else if (match[1]) {
      const key: string = JSON.parse(match[0].slice(0, -match[1].length));
      const keys = stack.at(-1)!;
      if (keys.has(key)) throw new SpecError("json", "");
      keys.add(key);
      if (stack.length === 1 && /^(execution|authorize|authorization|planId|canRun|confirmation|workbench-confirmation)$/iu.test(key))
        throw new SpecError("authorization", "/" + key);
    }
  }
}

export function readSpec(source: string) {
  if (Buffer.byteLength(source) > 256 * 1024 || Buffer.from(source).toString() !== source)
    throw new SpecError("json", "");
  let value: unknown;
  try { value = JSON.parse(source); } catch { throw new SpecError("json", ""); }
  rejectDuplicates(source);
  try {
    const spec = reader(value, "");
    if (sensitive(source) || sensitive(JSON.stringify(spec))) throw new SpecError("sensitive", "");
    if ([...spec.question].length > 500) invalid(".question");
    const b = spec.budget;
    if (b.usd <= 0) invalid(".budget.usd");
    if (b.reserveUsd > b.usd) invalid(".budget.reserveUsd");
    if (b.hardCapUsd < b.usd) invalid(".budget.hardCapUsd");
    if (spec.cases.length * spec.languages.length * spec.subjects.length * spec.repeats > specCapabilities.maxPositions)
      invalid(".repeats");
    return spec;
  } catch (error) {
    if (!(error instanceof InvalidField)) throw error;
    const path = error.field.replace(/\[(\d+)\]/gu, "/$1").replaceAll(".", "/");
    if (path.endsWith("/unexpected_field")) throw new SpecError("unsupported", path.slice(0, -"/unexpected_field".length));
    const category = path.split("/")[1];
    const code = category === "schema" || category === "schemaVersion" ? "version" :
      category === "protocol" ? "unsupported" : category === "repeats" ? "size" :
      category === "scoring" || category === "budget" ? category : "field";
    throw new SpecError(code, path);
  }
}
