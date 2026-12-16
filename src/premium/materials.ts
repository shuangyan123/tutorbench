import { hash, loadCards } from "./cards.js";
import { configSchema } from "./provider.js";
import { safeJson } from "./store.js";

// 只验证本地配置结构和敏感内容。跨材料兼容性仍由 plan 判定。
export function validateConfig(value: unknown) {
  configSchema(value, "config");
  safeJson(value);
}

export function configHash(text: string) {
  return hash(text.replace(/\r\n/g, "\n"));
}

export function cardInventory(dir: string) {
  const rows = loadCards(dir).map(({ card, contentHash, rulesVersion }) =>
    ({ id: card.id, version: card.version, contentHash, rulesVersion }));
  safeJson(rows);
  return rows;
}
