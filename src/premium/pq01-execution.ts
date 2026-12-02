import type { Model, Prices } from "./provider.js";
import { invalid } from "./schema.js";
import lock from "./pq01.lock.json" with { type: "json" };

export const executionConfigVersion = lock.executionConfigVersion;

export function lockedModel(model: Model) {
  return lock.models.find(m => m.id === model.id && m.developer === model.developer &&
    m.provider === model.provider && m.requestedModel === model.requestedModel && m.pinnedVersion === model.pinnedVersion);
}

export function pilotPriceTable(): Prices {
  return {
    version: executionConfigVersion,
    models: lock.models.map(m => ({
      model: m.id,
      cacheWriteUsdPerMillion: m.cacheWriteUsdPerMillion,
      cacheHitInputUsdPerMillion: m.read,
      inputUsdPerMillion: m.input,
      outputUsdPerMillion: m.output,
      date: m.id === "learner" || m.id === "mistral" ? "2026-11-30" : lock.asOf,
      source: m.source,
      native: m.nativeTariff ? { ...m.nativeTariff, currency: "CNY" as const, fx: { ...lock.cnyConversion } } : undefined,
    })),
    cacheHitInputUsdPerMillion: undefined,
    inputUsdPerMillion: undefined,
    outputUsdPerMillion: undefined,
  };
}

export function validatePilotPrices(prices: Prices) {
  const expected = pilotPriceTable();
  if (prices.version !== expected.version || prices.models?.length !== lock.models.length ||
      prices.cacheHitInputUsdPerMillion !== undefined || prices.inputUsdPerMillion !== undefined ||
      prices.outputUsdPerMillion !== undefined) invalid("pilot.prices");
  for (const target of expected.models!) {
    const found = prices.models.filter(p => p.model === target.model);
    // 按运行时字段顺序比较完整费率，拒绝遗漏或改写。
    if (found.length !== 1 || JSON.stringify(found[0]) !== JSON.stringify(target)) invalid("pilot.prices");
  }
}
