import { hash } from "./cards.js";
import type { Call, Reply, Request } from "./provider.js";

// 只在一次调用内绑定请求和原始回放结果。进度监听可透明转交，不信任包装器声明的模式。
const receipts = new WeakMap<Request, { track: string; requestHash: string; reply: Reply; replyHash: string }>();
const tracks = new WeakMap<Call, string>();

export function markReplay(request: Request, reply: Reply, track: string) {
  receipts.set(request, { track, requestHash: hash(JSON.stringify(request)), reply, replyHash: hash(JSON.stringify(reply)) });
}

export function observeReplay(call: Call, request: Request, reply: Reply) {
  const proof = receipts.get(request);
  if (!proof || proof.reply !== reply || call.requestHash !== proof.requestHash) return;
  // 外层适配器可能修改响应。无法核对时仅放弃证明，不改变调用结果。
  try {
    if (proof.replyHash === hash(JSON.stringify(reply))) tracks.set(call, proof.track);
  } catch { return; }
}

export function replayIdentity(calls: readonly Call[]) {
  const identities = new Set(calls.map(call => tracks.get(call)));
  return identities.size === 1 ? [...identities][0] ?? null : null;
}
