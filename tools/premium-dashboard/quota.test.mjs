// Tests for the quota view's arithmetic. Every amount, provider reading and batch here is synthetic.
import assert from "node:assert/strict";
import test from "node:test";

await import("./quota.js");
await import("./sample/quota-sample.js");
const Q = globalThis.PremiumQuota;
const SAMPLE = globalThis.PREMIUM_QUOTA_SAMPLE;

const T = s => Q.parseTime(s);
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);
const ledger = lines => Q.parseLedger(["at,provider,kind,amount,currency,expires,note", ...lines].join("\n"), "ledger.csv");
const receipt = (at, provider, usd, extra = {}) => ({ at: T(at), provider, role: "tutor", batchId: "synthetic-b1", usd, estimated: false, ...extra });
const run = ({ rows = [], snaps = [], receipts = [], asOf = "2026-12-04T09:00:00Z" }) =>
  Q.quotaOf({ ledger: rows, snapshots: snaps.map(s => Q.parseSnapshot(s, "snap.json")), receipts, asOf: T(asOf) });
const prov = (q, id) => q.providers.find(p => p.id === id);

test("a time with no zone is Beijing time; zones, Z and spreadsheet slashes read; impossible dates do not", () => {
  assert.equal(T("2026-12-04 16:30"), Date.parse("2026-12-04T08:30:00Z"));
  assert.equal(T("2026/12/4 9:05"), Date.parse("2026-12-04T01:05:00Z"));
  assert.equal(T("2026-12-04T08:30:00Z"), Date.parse("2026-12-04T08:30:00Z"));
  assert.equal(T("2026-12-04 08:30+00:00"), Date.parse("2026-12-04T08:30:00Z"));
  assert.equal(T("2026-12-04 08:30 -0500"), Date.parse("2026-12-04T13:30:00Z"));
  assert.equal(T("2026-12-04"), Date.parse("2026-12-03T16:00:00Z"));
  for (const bad of ["2026-02-30 10:00", "2026-12-04 25:00", "yesterday", "", null]) assert.ok(Number.isNaN(T(bad)), String(bad));
});

test("ledger.csv reads as a person writes it: BOM, CRLF, quotes, comments, aliases; bad lines are named and skipped", () => {
  const text = "\uFEFFat,provider,kind,amount,currency,expires,note\r\n" +
    "# copied from the consoles\r\n" +
    "2026-12-01 10:00,google,balance,\"1,234.50\",usd,,\"a note, with a comma\"\r\n" +
    "2026-12-01 10:05,alibaba,充值,100,人民币,2027-12-01,\r\n" +
    "2026-12-01 10:06,智谱,余额,¥88.00,RMB,,\r\n" +
    "\r\n" +
    "2026-12-01 11:00,kimi,balance,10,CNY,,\r\n" +
    "not a time,deepseek,balance,10,CNY,,\r\n" +
    "2026-12-01 11:00,deepseek,topup,-5,CNY,,\r\n" +
    "2026-12-01 11:00,deepseek,refund,5,CNY,,\r\n" +
    "2026-12-01 11:00,deepseek,balance,5,JPY,,\r\n" +
    "2026-12-01 11:00,deepseek,balance,5,CNY,someday,\r\n";
  const { rows, warnings } = Q.parseLedger(text, "quota/ledger.csv");
  assert.deepEqual(rows.map(r => [r.provider, r.kind, r.amount, r.currency]), [["gemini", "balance", 1234.5, "USD"], ["qwen", "topup", 100, "CNY"], ["zhipu", "balance", 88, "CNY"]]);
  assert.equal(rows[0].note, "a note, with a comma");
  assert.equal(rows[1].expires, T("2027-12-01"));
  assert.deepEqual(warnings.map(w => w.code), ["quota_unknown_provider", "quota_bad_row", "quota_bad_row", "quota_bad_row", "quota_bad_row", "quota_bad_row"]);
  assert.match(warnings[0].detail, /quota\/ledger\.csv · 7: kimi/u);
  assert.match(warnings[1].detail, /· 8: at$/u);
});

test("a ledger without a required column is not read at all", () => {
  const r = Q.parseLedger("at,provider,amount\n2026-12-01 10:00,openai,5\n", "ledger.csv");
  assert.equal(r.rows.length, 0);
  assert.deepEqual(r.warnings.map(w => [w.code, w.detail]), [["quota_ledger_header", "ledger.csv: kind, currency"]]);
});

test("a snapshot gives balances, official days and the reasons a provider could not be read", () => {
  const s = Q.parseSnapshot({ schema: "quota-snapshot/1", fetchedAt: "2026-12-04T08:30:00Z", providers: [
    { provider: "deepseek", kind: "balance", ok: true, currency: "CNY", total: "110.00", granted: "10.00", toppedUp: "100.00" },
    { provider: "openai", kind: "cost", ok: true, currency: "USD", days: [{ date: "2026-12-03", amount: "1.23" }, { date: "bad", amount: "1" }] },
    { provider: "anthropic", kind: "cost", ok: false, error: "no_admin_key" },
    { provider: "openrouter", kind: "balance", ok: true, currency: "USD", total: "1.00" },
    { provider: "qwen", kind: "balance", ok: true, currency: "CNY", total: "lots" },
  ] }, "snap.json");
  assert.deepEqual(s.readings.map(r => [r.provider, r.amount, r.granted, r.toppedUp]), [["deepseek", 110, 10, 100]]);
  assert.deepEqual(s.costs.map(c => [c.provider, c.days]), [["openai", [{ date: "2026-12-03", amount: 1.23 }]]]);
  assert.deepEqual(s.errors.map(e => [e.provider, e.error]), [["anthropic", "no_admin_key"]]);
  assert.deepEqual(s.warnings.map(w => w.code), ["quota_unknown_provider", "quota_bad_snapshot"]);
  assert.equal(Q.isQuotaSnapshot({ schema: "quota-snapshot/1", providers: [] }), true);
  assert.equal(Q.isQuotaSnapshot({ schema: "tutorbench.premium-batch" }), false);
});

test("receipts take each call's provider from its role: tutor, student, or the judge's panel, rescorings included", () => {
  const rec = {
    runId: "r1", batchId: "synthetic-b1", createdAt: "2026-12-01T02:00:00Z",
    tutor: { provider: "openai" }, student: { provider: "deepseek" },
    calls: [
      { role: "tutor", model: "t", usd: 0.5 }, { role: "student", model: "s", usd: 0.1, calledAt: "2026-12-01T03:00:00Z" },
      { role: "judge", model: "j1", usd: 0.2 }, { role: "judge", model: "zz", usd: 0.05 },
      { role: "tutor", model: "t", usd: 0, error: "not_dispatched" }, { role: "tutor", model: "t" },
    ],
    scorings: [
      { judgeConfig: { judges: [{ id: "j1", provider: "alibaba" }] } },
      { judgeConfig: { judges: [{ id: "j9", provider: "mistral" }] }, calls: [{ role: "judge", model: "j9", usd: 0.3, costEstimated: true }] },
    ],
  };
  const r = Q.quotaReceipts([rec]);
  assert.deepEqual(r.map(x => [x.provider, x.role, x.usd, x.estimated]), [["openai", "tutor", 0.5, false], ["deepseek", "student", 0.1, false],
    ["alibaba", "judge", 0.2, false], [null, "judge", 0.05, false], ["mistral", "judge", 0.3, true]]);
  assert.equal(r[0].at, Date.parse("2026-12-01T02:00:00Z"));
  assert.equal(r[1].at, Date.parse("2026-12-01T03:00:00Z"));
});

test("the balance now is the last reading plus top-ups minus spend since; 100% is the balance after the last top-up", () => {
  const { rows } = ledger(["2026-12-01 10:00,openai,balance,5.00,USD,,", "2026-12-01 10:05,openai,topup,45.00,USD,,"]);
  const q = run({ rows, receipts: [receipt("2026-12-01T01:00:00Z", "openai", 9), receipt("2026-12-02T01:00:00Z", "openai", 10), receipt("2026-12-03T01:00:00Z", "openai", 2.5)] });
  const p = prov(q, "openai");
  assert.equal(p.baseUsd, 50);
  close(p.estUsd, 37.5);
  close(p.pct, 0.75);
  assert.equal(p.baseKind, "topup");
  assert.equal(p.state, "ok");
  // The receipt before the first reading is already inside that reading, so it does not come off again.
  assert.equal(p.spentSinceUsd, 12.5);
  assert.deepEqual(p.rises.map(x => [x.from, x.to]), [[5, 50]]);
});

test("with no top-up the first reading is 100%; a provider with no reading has no balance, only spend", () => {
  const { rows } = ledger(["2026-12-01 10:00,zhipu,balance,200.00,CNY,,"]);
  const q = run({ rows, receipts: [receipt("2026-12-02T01:00:00Z", "zhipu", 3), receipt("2026-12-02T01:00:00Z", "minimax", 1.25)] });
  const z = prov(q, "zhipu"), m = prov(q, "minimax");
  const base = 200 * Q.DEFAULT_FX.usdPerEur / Q.DEFAULT_FX.cnyPerEur;
  close(z.baseUsd, base);
  close(z.estUsd, base - 3);
  close(z.estNative, 200 - 3 * Q.DEFAULT_FX.cnyPerEur / Q.DEFAULT_FX.usdPerEur, 1e-4);
  assert.equal(z.baseKind, "reading");
  assert.equal(m.state, "none");
  assert.equal(m.estUsd, null);
  assert.equal(m.spentSinceUsd, 1.25);
  assert.ok(m.flags.includes("no_reading"));
  assert.deepEqual(q.total.missing.includes("minimax"), true);
});

test("each new reading is set against the estimate: match, under, over, and a jump big enough to be a top-up restarts 100%", () => {
  const { rows } = ledger([
    "2026-11-20 08:00,mistral,balance,100.00,USD,,",
    "2026-11-22 08:00,mistral,balance,88.00,USD,,", // estimate 90: gap −2 = 2% → match
    "2026-11-24 08:00,mistral,balance,80.00,USD,,", // estimate 88: gap −8 → under
    "2026-11-26 08:00,mistral,balance,87.00,USD,,", // estimate 80: gap +7 → over, not a top-up
    "2026-11-28 08:00,mistral,balance,150.00,USD,,", // estimate 87: gap +63 → refill
  ]);
  const q = run({ rows, receipts: [receipt("2026-11-21T00:00:00Z", "mistral", 10), receipt("2026-11-29T00:00:00Z", "mistral", 15)] });
  const p = prov(q, "mistral");
  assert.deepEqual(p.checks.map(c => c.verdict), ["start", "match", "under", "over", "refill"]);
  assert.deepEqual(p.checks.map(c => c.flagged), [false, false, true, true, true]);
  assert.deepEqual(p.checks.slice(1).map(c => c.diffUsd), [-2, -8, 7, 63]);
  assert.equal(p.baseUsd, 150);
  assert.equal(p.baseKind, "refill");
  assert.equal(p.estUsd, 135);
  assert.equal(p.gapsUsd, 0, "gaps before the new 100% point are not part of what was spent since it");
  assert.ok(p.rises.some(r => r.inferred && r.from === 87 && r.to === 150));
});

test("a first reading after a top-up shows what was used before anything was recorded", () => {
  const { rows } = ledger(["2025-12-10 11:00,gemini,topup,40.00,USD,2026-12-10,", "2026-11-25 21:00,gemini,balance,27.60,USD,,"]);
  const q = run({ rows });
  const p = prov(q, "gemini");
  const c = p.checks[0];
  assert.equal(c.verdict, "start_after_topup");
  assert.equal(c.flagged, false);
  close(c.diffUsd, -12.4);
  assert.equal(p.baseUsd, 40);
  close(p.pct, 0.69);
  close(p.gapsUsd, -12.4);
});

test("official daily cost above the receipts is spend outside the evaluation; days not over when fetched do not count", () => {
  const { rows } = ledger(["2026-12-01 08:00,openai,balance,50.00,USD,,"]);
  const snap = { schema: "quota-snapshot/1", fetchedAt: "2026-12-03T12:00:00Z", providers: [
    { provider: "openai", kind: "cost", ok: true, currency: "USD", days: [
      { date: "2026-12-01", amount: "4.00" }, { date: "2026-12-02", amount: "1.00" }, { date: "2026-12-03", amount: "9.00" } ] } ] };
  const q = run({ rows, snaps: [snap], receipts: [receipt("2026-12-01T03:00:00Z", "openai", 3), receipt("2026-12-02T03:00:00Z", "openai", 2)] });
  const p = prov(q, "openai");
  // 12-01: official 4 vs receipts 3 → 1 outside. 12-02: official 1 below receipts 2 → the receipts stand. 12-03 was not over.
  assert.equal(q.spend.outside.openai, 1);
  close(p.estUsd, 50 - 3 - 2 - 1);
  assert.equal(p.costSource, "official");
  assert.equal(q.spend.byRole.outside, 1);
});

test("a later snapshot replaces an earlier one's figure for the same day", () => {
  const { rows } = ledger(["2026-12-01 08:00,anthropic,balance,20.00,USD,,"]);
  const day = (at, amount) => ({ schema: "quota-snapshot/1", fetchedAt: at, providers: [{ provider: "anthropic", kind: "cost", ok: true, currency: "USD", days: [{ date: "2026-12-02", amount }] }] });
  const q = run({ rows, snaps: [day("2026-12-03T00:30:00Z", "1.00"), day("2026-12-04T00:30:00Z", "2.50")] });
  close(prov(q, "anthropic").estUsd, 17.5);
});

test("warn under 20%, red under 10%, stale after 7 days, prepaid credit flagged 30 days ahead with what is left of it", () => {
  const { rows } = ledger([
    "2026-12-03 10:00,deepseek,balance,100.00,USD,,", "2026-11-20 10:00,openai,balance,100.00,USD,,",
    "2026-12-03 10:00,anthropic,balance,100.00,USD,,", "2025-12-20 10:00,gemini,topup,40.00,USD,2026-12-20,",
    "2026-12-03 10:00,gemini,balance,30.00,USD,,",
  ]);
  const q = run({ rows, receipts: [receipt("2026-12-03T06:00:00Z", "deepseek", 85), receipt("2026-12-03T06:00:00Z", "anthropic", 91)] });
  assert.equal(prov(q, "deepseek").state, "warn");
  assert.equal(prov(q, "anthropic").state, "red");
  assert.ok(prov(q, "openai").flags.includes("stale"));
  assert.ok(!prov(q, "deepseek").flags.includes("stale"));
  const g = prov(q, "gemini");
  assert.deepEqual(g.expiring.map(x => [x.daysLeft, x.leftUsd, x.expired]), [[16, 30, false]]);
  assert.deepEqual(q.alerts.map(a => [a.kind, a.provider]), [["red", "anthropic"], ["warn", "deepseek"], ["expiring", "gemini"], ["stale", "openai"]]);
});

test("currencies convert at the runner's ECB rate; spend at providers outside the eight is kept apart", () => {
  assert.equal(Q.toUsd(10, "USD", Q.DEFAULT_FX), 10);
  close(Q.toUsd(72.691, "CNY", Q.DEFAULT_FX), 10.907);
  close(Q.toUsd(10, "EUR", Q.DEFAULT_FX), 10.907);
  assert.equal(Q.toUsd(10, "JPY", Q.DEFAULT_FX), null);
  const q = run({ receipts: [receipt("2026-12-02T00:00:00Z", "synthetic-host", 0.4), receipt("2026-12-02T00:00:00Z", "synthetic-host", 0.1)] });
  assert.deepEqual(q.spend.others, [{ provider: "synthetic-host", usd: 0.5 }]);
  assert.equal(q.hasData, false);
});

test("in the sample, every provider's 100% minus now is exactly what the batches, outside spend and reading gaps explain", () => {
  const L = Q.parseLedger(SAMPLE.ledger.text, SAMPLE.ledger.path);
  assert.deepEqual(L.warnings, []);
  const snaps = SAMPLE.snapshots.map(s => Q.parseSnapshot(s.value, s.path));
  assert.ok(snaps.every(s => s.warnings.length === 0));
  const q = Q.quotaOf({ ledger: L.rows, snapshots: snaps, receipts: SAMPLE.receipts, asOf: Date.parse(SAMPLE.asOf) });
  for (const p of q.providers.filter(x => x.baseUsd != null)) {
    const batches = q.spend.batches.reduce((a, b) => a + (b.cells[p.id] ? b.cells[p.id].usd : 0), 0);
    close(p.baseUsd - p.estUsd, batches + q.spend.outside[p.id] - q.spend.gaps[p.id], 1e-5);
  }
  // The sample shows every state the page draws.
  assert.deepEqual(q.providers.map(p => [p.id, p.state]).sort(), [["anthropic", "red"], ["deepseek", "warn"], ["gemini", "ok"], ["minimax", "none"], ["mistral", "ok"], ["openai", "ok"], ["qwen", "ok"], ["zhipu", "ok"]]);
  assert.deepEqual([...new Set(q.checks.map(c => c.verdict))].sort(), ["match", "refill", "start", "start_after_topup", "under"]);
  assert.deepEqual(q.alerts.map(a => a.kind), ["red", "warn", "expiring", "stale"]);
});

test("the quota sample is synthetic and holds amounts only", () => {
  assert.match(SAMPLE.note, /Synthetic/u);
  assert.ok(SAMPLE.receipts.every(r => /^synthetic-/u.test(r.batchId)));
  const text = JSON.stringify(SAMPLE);
  assert.doesNotMatch(text, /sk-|api[_-]?key|secret|token|bearer|org-|proj_/iu);
  for (const s of SAMPLE.snapshots) for (const p of s.value.providers) {
    assert.deepEqual(Object.keys(p).filter(k => !["provider", "kind", "ok", "currency", "total", "granted", "toppedUp", "days", "error"].includes(k)), []);
  }
});
