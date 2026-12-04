// Synthetic quota data for the Observatory's quota view. Every amount, batch and reading here is made up; none comes
// from a real account. The view's clock is fixed at asOf so the reminders (stale readings, expiring credit) always show.
(function (root) {
  "use strict";
  const asOf = "2026-12-04T09:00:00Z";

  // A hand-typed ledger, as a person would keep it in runs/quota/ledger.csv (Beijing time).
  const ledger = [
    "at,provider,kind,amount,currency,expires,note",
    "2025-12-10 11:00,gemini,topup,40.00,USD,2026-12-10,synthetic: prepaid credit expires after 12 months",
    "2026-11-20 10:00,deepseek,balance,12.30,CNY,,",
    "2026-11-20 10:05,deepseek,topup,100.00,CNY,,",
    "2026-11-22 15:00,qwen,balance,50.00,CNY,,",
    "2026-11-22 15:02,qwen,topup,150.00,CNY,,",
    "2026-11-24 09:30,openai,balance,3.20,USD,,",
    "2026-11-24 09:40,openai,topup,50.00,USD,,",
    "2026-11-24 20:00,mistral,balance,12.00,USD,,",
    "2026-11-25 21:00,gemini,balance,27.60,USD,,",
    "2026-11-27 18:20,zhipu,balance,200.00,CNY,,",
    "2026-11-28 11:00,anthropic,balance,0.00,USD,,synthetic: new organisation",
    "2026-11-28 11:05,anthropic,topup,25.00,USD,,",
    "2026-12-02 20:00,openai,balance,37.10,USD,,",
    "2026-12-03 06:10,mistral,balance,46.10,USD,,synthetic: copied after a top-up that was not written down",
    "",
  ].join("\n");

  // Two runs of the fetch script: DeepSeek and Qwen balances, OpenAI's official daily cost, Anthropic without an admin key.
  const days = (from, to, amounts) => {
    const out = [];
    for (let t = Date.parse(from + "T00:00:00Z"); t <= Date.parse(to + "T00:00:00Z"); t += 86400000) {
      const date = new Date(t).toISOString().slice(0, 10);
      out.push({ date, amount: (amounts[date] ?? 0).toFixed(2) });
    }
    return out;
  };
  const snapshots = [
    { path: "quota/snapshots/2026-11-29T01-00-00Z.json", value: { schema: "quota-snapshot/1", fetchedAt: "2026-11-29T01:00:00Z", providers: [
      { provider: "deepseek", kind: "balance", ok: true, currency: "CNY", total: "61.80", granted: "0.00", toppedUp: "61.80" },
      { provider: "qwen", kind: "balance", ok: true, currency: "CNY", total: "182.40" },
      { provider: "openai", kind: "cost", ok: true, currency: "USD", days: days("2026-11-24", "2026-11-28", {}) },
      { provider: "anthropic", kind: "cost", ok: false, error: "no_admin_key" },
    ] } },
    { path: "quota/snapshots/2026-12-04T01-30-00Z.json", value: { schema: "quota-snapshot/1", fetchedAt: "2026-12-04T01:30:00Z", providers: [
      { provider: "deepseek", kind: "balance", ok: true, currency: "CNY", total: "28.40", granted: "0.00", toppedUp: "28.40" },
      { provider: "qwen", kind: "balance", ok: true, currency: "CNY", total: "146.50" },
      { provider: "openai", kind: "cost", ok: true, currency: "USD", days: days("2026-11-24", "2026-12-03", { "2026-11-30": 6.1, "2026-12-01": 1.2, "2026-12-02": 8.25, "2026-12-03": 2.6 }) },
      { provider: "anthropic", kind: "cost", ok: false, error: "no_admin_key" },
    ] } },
  ];

  // What the runner's calls cost, as the page would read it from records: batch × provider × role, spread over a few hours.
  const batches = [
    { batchId: "synthetic-calib-g2", at: "2026-11-26T10:00:00Z", spend: [["deepseek", "student", 3.46]] },
    { batchId: "synthetic-calib-g3", at: "2026-11-28T03:00:00Z", spend: [["deepseek", "student", 4.25]] },
    { batchId: "synthetic-pilot-a", at: "2026-11-30T06:00:00Z", spend: [["openai", "tutor", 5.8], ["gemini", "tutor", 3.1], ["anthropic", "tutor", 7.4], ["zhipu", "tutor", 1.05],
      ["deepseek", "student", 2.02], ["qwen", "judge", 2.2], ["mistral", "judge", 1.6], ["minimax", "judge", 0.84]] },
    { batchId: "synthetic-pilot-b", at: "2026-12-02T07:00:00Z", spend: [["openai", "tutor", 8.3], ["gemini", "tutor", 4.6], ["anthropic", "tutor", 9.8], ["zhipu", "tutor", 1.65],
      ["deepseek", "student", 3.06], ["qwen", "judge", 3.1], ["mistral", "judge", 2.3], ["minimax", "judge", 1.21]] },
    { batchId: "synthetic-pilot-c", at: "2026-12-04T02:00:00Z", spend: [["openai", "tutor", 3.1], ["gemini", "tutor", 1.7], ["anthropic", "tutor", 5.6], ["zhipu", "tutor", 0.62],
      ["deepseek", "student", 1.19], ["qwen", "judge", 1.2], ["mistral", "judge", 0.88], ["minimax", "judge", 0.47]] },
  ];
  const receipts = [];
  for (const b of batches) {
    const start = Date.parse(b.at);
    for (const [provider, role, usd] of b.spend) {
      // Three slices an hour apart; the slices add up to the amount exactly.
      const parts = [0.45, 0.35];
      let left = Math.round(usd * 1e6);
      parts.forEach((share, i) => { const x = Math.round(usd * share * 1e6); left -= x; receipts.push({ at: start + i * 3600000, provider, role, batchId: b.batchId, usd: x / 1e6, estimated: false }); });
      receipts.push({ at: start + 2 * 3600000, provider, role, batchId: b.batchId, usd: left / 1e6, estimated: false });
    }
  }

  root.PREMIUM_QUOTA_SAMPLE = { note: "Synthetic quota data for the dashboard preview. Not from any real account.", asOf, ledger: { path: "quota/ledger.csv", text: ledger }, snapshots, receipts };
})(globalThis);
