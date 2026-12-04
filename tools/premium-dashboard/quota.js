// API quota: how much each provider probably has left, worked out on this page from what is on the person's machine.
// Three sources meet here: balances read from a console by hand or by the fetch script (readings), top-ups, and what the
// runner's calls cost (receipts), plus a provider's official daily cost where it gives one. The balance now is the last
// reading, plus top-ups since, minus spend since. When a new reading comes in, the gap between it and the estimate is
// shown (reconciliation). Nothing here goes on the network, and no key is ever read: runs/quota/ holds amounts only.
(function (root) {
  "use strict";

  // The eight providers the evaluation pays, named in English in both languages, by the name people use (Zhipu's models
  // are GLM, as Google's are Gemini and Alibaba's Qwen). currency is what each console shows; aliases are the runner's
  // provider names and other spellings a person might type into ledger.csv, Chinese included.
  const PROVIDERS = [
    { id: "deepseek", name: "DeepSeek", currency: "CNY", aliases: [] },
    { id: "openai", name: "OpenAI", currency: "USD", aliases: [] },
    { id: "gemini", name: "Gemini", currency: "USD", aliases: ["google", "google-ai", "googleai", "aistudio"] },
    { id: "anthropic", name: "Anthropic", currency: "USD", aliases: ["claude"] },
    { id: "zhipu", name: "GLM", currency: "CNY", aliases: ["zhipu", "glm", "bigmodel", "zhipu-ai", "zhipuai", "z.ai", "zai", "智谱"] },
    { id: "qwen", name: "Qwen", currency: "CNY", aliases: ["alibaba", "dashscope", "aliyun", "qianwen", "bailian", "千问", "通义"] },
    { id: "mistral", name: "Mistral", currency: "USD", aliases: ["mistral-ai", "mistralai"] },
    { id: "minimax", name: "MiniMax", currency: "CNY", aliases: ["minimaxi"] },
  ];
  const BY_NAME = new Map();
  for (const p of PROVIDERS) for (const n of [p.id, p.name, ...p.aliases]) BY_NAME.set(n.toLowerCase(), p.id);
  const providerId = name => (name == null ? null : BY_NAME.get(String(name).trim().toLowerCase()) ?? null);
  const providerOf = id => PROVIDERS.find(p => p.id === id) || null;

  // The runner's ECB reference rate (pq01 lock, cnyConversion). Every amount is shown in dollars at this rate.
  const DEFAULT_FX = { cnyPerEur: 7.2691, usdPerEur: 1.0907, date: "2026-12-01", source: "ECB" };
  const CURRENCY_ALIASES = { usd: "USD", "$": "USD", "美元": "USD", cny: "CNY", rmb: "CNY", "¥": "CNY", "￥": "CNY", "人民币": "CNY", "元": "CNY", eur: "EUR", "€": "EUR", "欧元": "EUR" };
  const currencyOf = c => (c == null ? null : CURRENCY_ALIASES[String(c).trim().toLowerCase()] ?? null);
  const rateOf = (cur, fx) => (cur === "USD" ? 1 : cur === "CNY" ? fx.usdPerEur / fx.cnyPerEur : cur === "EUR" ? fx.usdPerEur : null);
  const toUsd = (amount, cur, fx) => { const r = rateOf(cur, fx); return r == null || !Number.isFinite(amount) ? null : amount * r; };
  const fromUsd = (usd, cur, fx) => { const r = rateOf(cur, fx); return r == null || usd == null ? null : usd / r; };
  const round = x => (x == null ? null : Math.round(x * 1e6) / 1e6);

  // Defaults the plan settled on (2026-12-04): warn under 20%, red under 10%, a reading older than 7 days is stale, a
  // reconciliation gap over 5% of the 100% amount is marked, and prepaid credit is mentioned 30 days before it expires.
  const LIMITS = { warn: 0.2, red: 0.1, staleDays: 7, gap: 0.05, refill: 0.2, refillMinUsd: 1, expiringDays: 30 };
  const DAY = 86400000;

  // ---------- reading the files ----------
  // A time as a person writes it. With no zone it is Beijing time (+08:00); a spreadsheet's 2026/12/4 9:05 also reads.
  function parseTime(s) {
    if (s == null) return NaN;
    const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/iu.exec(String(s).trim());
    if (!m) return NaN;
    const [, y, mo, d, h = "0", mi = "0", se = "0", zone] = m;
    let offset = 8 * 60;
    if (zone) offset = /z/iu.test(zone) ? 0 : (zone[0] === "-" ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2)));
    const t = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se) - offset * 60000;
    const check = new Date(Date.UTC(+y, +mo - 1, +d));
    return check.getUTCMonth() === +mo - 1 && check.getUTCDate() === +d && +h < 24 && +mi < 60 && +se < 60 ? t : NaN;
  }
  // Snapshot amounts are strings, so no float creeps in on the way; numbers are accepted too.
  function amountOf(x) {
    if (typeof x === "number") return Number.isFinite(x) ? x : NaN;
    if (typeof x !== "string") return NaN;
    const s = x.trim().replace(/^[$¥￥€]\s*/u, "").replace(/,/gu, "");
    return /^-?\d+(?:\.\d+)?$/u.test(s) ? Number(s) : NaN;
  }
  // RFC 4180 CSV, as Excel and Notepad write it: quoted fields, doubled quotes, CRLF, a leading BOM.
  function parseCsv(text) {
    const rows = [];
    let row = [], field = "", q = false, line = 1, rowLine = 1;
    const s = String(text).replace(/^\uFEFF/u, "");
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else { if (c === "\n") line++; field += c; }
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && s[i + 1] === "\n") i++;
        row.push(field); rows.push({ line: rowLine, cells: row }); row = []; field = ""; line++; rowLine = line;
      } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push({ line: rowLine, cells: row }); }
    return rows;
  }
  const KINDS = { balance: "balance", "余额": "balance", reading: "balance", topup: "topup", "top-up": "topup", "充值": "topup" };
  const LEDGER_COLUMNS = ["at", "provider", "kind", "amount", "currency", "expires", "note"];
  // ledger.csv: one reading or top-up per line. A line that cannot be read is skipped and named, never guessed at.
  function parseLedger(text, path) {
    const name = path || "ledger.csv", rows = [], warnings = [];
    const lines = parseCsv(text).filter(r => r.cells.some(c => c.trim() !== "") && !/^\s*#/u.test(r.cells[0]));
    if (!lines.length) return { rows, warnings };
    const head = lines[0].cells.map(c => c.trim().toLowerCase());
    const col = Object.fromEntries(LEDGER_COLUMNS.map(k => [k, head.indexOf(k)]));
    const missing = ["at", "provider", "kind", "amount", "currency"].filter(k => col[k] < 0);
    if (missing.length) { warnings.push({ code: "quota_ledger_header", detail: name + ": " + missing.join(", ") }); return { rows, warnings }; }
    for (const { line, cells } of lines.slice(1)) {
      const get = k => (col[k] >= 0 && cells[col[k]] != null ? cells[col[k]].trim() : "");
      const at = parseTime(get("at")), provider = providerId(get("provider")), kind = KINDS[get("kind").toLowerCase()];
      const amount = amountOf(get("amount")), currency = currencyOf(get("currency"));
      const expiresText = get("expires"), expires = expiresText ? parseTime(expiresText) : null;
      const bad = [Number.isNaN(at) ? "at" : null, !provider ? "provider" : null, !kind ? "kind" : null,
        Number.isNaN(amount) || (kind === "topup" && amount <= 0) ? "amount" : null, !currency ? "currency" : null,
        Number.isNaN(expires) ? "expires" : null].filter(Boolean);
      if (bad.length) { warnings.push({ code: !provider && get("provider") ? "quota_unknown_provider" : "quota_bad_row", detail: name + " · " + line + ": " + (bad.includes("provider") && get("provider") ? get("provider") : bad.join(", ")) }); continue; }
      rows.push({ at, provider, kind, amount, currency, expires, note: get("note") || null, source: "ledger", where: name + " · " + line });
    }
    return { rows, warnings };
  }
  const isQuotaSnapshot = v => !!v && typeof v === "object" && v.schema === "quota-snapshot/1" && Array.isArray(v.providers);
  // A snapshot the fetch script wrote: balances, official daily costs, and the providers it could not read and why.
  function parseSnapshot(v, path) {
    const name = path || "snapshot", readings = [], costs = [], errors = [], warnings = [];
    const at = parseTime(v.fetchedAt);
    if (Number.isNaN(at)) { warnings.push({ code: "quota_bad_snapshot", detail: name + ": fetchedAt" }); return { readings, costs, errors, warnings, at: null }; }
    for (const p of v.providers) {
      const id = providerId(p && p.provider);
      if (!id) { warnings.push({ code: "quota_unknown_provider", detail: name + ": " + String(p && p.provider) }); continue; }
      if (p.ok === false) { errors.push({ provider: id, at, kind: p.kind || null, error: typeof p.error === "string" ? p.error : "unknown" }); continue; }
      const currency = currencyOf(p.currency);
      if (p.kind === "balance") {
        const amount = amountOf(p.total);
        if (Number.isNaN(amount) || !currency) { warnings.push({ code: "quota_bad_snapshot", detail: name + ": " + id }); continue; }
        const part = x => (x == null ? null : Number.isNaN(amountOf(x)) ? null : amountOf(x));
        readings.push({ at, provider: id, kind: "balance", amount, currency, granted: part(p.granted), toppedUp: part(p.toppedUp), source: "snapshot", where: name });
      } else if (p.kind === "cost") {
        const days = (Array.isArray(p.days) ? p.days : []).map(d => ({ date: d && d.date, amount: amountOf(d && d.amount) }))
          .filter(d => /^\d{4}-\d{2}-\d{2}$/u.test(String(d.date)) && !Number.isNaN(d.amount));
        if (!currency) { warnings.push({ code: "quota_bad_snapshot", detail: name + ": " + id }); continue; }
        costs.push({ provider: id, at, currency, days });
      }
    }
    return { readings, costs, errors, warnings, at };
  }

  // ---------- receipts: what the runner's calls cost ----------
  // Every priced call in the records, with the provider that billed it: the tutor's and the student's providers come
  // from the record, a judge's from the panel of the scoring it belongs to. Superseded runs count too: they were paid for.
  function quotaReceipts(records) {
    const out = [];
    for (const r of records || []) {
      if (!r || typeof r !== "object") continue;
      const scorings = Array.isArray(r.scorings) ? r.scorings : [];
      const judgeProvider = (id, scoring) => {
        const panels = [scoring, ...scorings].filter(Boolean).map(s => (s.judgeConfig && Array.isArray(s.judgeConfig.judges) ? s.judgeConfig.judges : []));
        for (const judges of panels) { const j = judges.find(x => x && x.id === id); if (j) return j.provider || null; }
        return null;
      };
      const take = (calls, scoring) => {
        for (const c of Array.isArray(calls) ? calls : []) {
          if (!c || typeof c.usd !== "number" || !Number.isFinite(c.usd) || c.usd <= 0) continue;
          const provider = c.role === "tutor" ? r.tutor && r.tutor.provider : c.role === "student" ? r.student && r.student.provider : c.role === "judge" ? judgeProvider(c.model, scoring) : null;
          const at = parseTime(c.calledAt || r.createdAt);
          out.push({ at: Number.isNaN(at) ? null : at, provider: provider || null, role: c.role || null, batchId: r.batchId || null, usd: c.usd, estimated: c.costEstimated === true });
        }
      };
      take(r.calls, scorings[0]);
      scorings.slice(1).forEach(s => take(s && s.calls, s));
    }
    return out;
  }

  // ---------- the balance now ----------
  const utcDay = date => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
  // input: { ledger: rows from parseLedger, snapshots: parsed snapshots, receipts, asOf (ms), fx, limits }
  function quotaOf(input) {
    const fx = Object.assign({}, DEFAULT_FX, input.fx || {});
    const L = Object.assign({}, LIMITS, input.limits || {});
    const asOf = input.asOf;
    const snaps = (input.snapshots || []).filter(s => s && s.at != null).sort((a, b) => a.at - b.at);
    const usdOf = (amount, cur) => toUsd(amount, cur, fx);

    // Receipts by provider; a provider that is not one of the eight is listed apart, never folded into one of them.
    const receipts = new Map(PROVIDERS.map(p => [p.id, []]));
    const others = new Map();
    let undated = 0;
    for (const r of input.receipts || []) {
      if (r.at == null || r.at > asOf) { if (r.at == null) undated++; continue; }
      const id = providerId(r.provider);
      if (id) receipts.get(id).push({ ...r, provider: id });
      else { const k = String(r.provider || "?"); others.set(k, (others.get(k) || 0) + r.usd); }
    }
    // Official daily costs: a later snapshot replaces an earlier one's figure for the same day. Only days that had ended
    // when the snapshot was taken count. Where the official figure is above the receipts of that day, the difference is
    // spend outside the evaluation, booked at the end of that day.
    // The fetch script's latest word on each provider: what it read, or why it could not.
    const official = new Map(), feeds = new Map();
    for (const s of snaps) {
      for (const c of s.costs) {
        if (!official.has(c.provider)) official.set(c.provider, new Map());
        for (const d of c.days) if (utcDay(d.date) + DAY <= c.at) official.get(c.provider).set(d.date, usdOf(d.amount, c.currency));
        feeds.set(c.provider, { at: c.at, ok: true, kind: "cost" });
      }
      for (const r of s.readings) feeds.set(r.provider, { at: r.at, ok: true, kind: "balance" });
      for (const e of s.errors) feeds.set(e.provider, { at: e.at, ok: false, kind: e.kind, error: e.error });
    }
    for (const [id, days] of official) {
      const list = receipts.get(id);
      for (const [date, usd] of days) {
        const start = utcDay(date), end = start + DAY;
        if (end - 1 > asOf || usd == null) continue;
        const seen = list.filter(r => r.at >= start && r.at < end && r.role !== "outside").reduce((a, r) => a + r.usd, 0);
        if (usd - seen > 0.005) list.push({ at: end - 1, provider: id, role: "outside", batchId: null, usd: usd - seen, estimated: false, date });
      }
    }
    for (const list of receipts.values()) list.sort((a, b) => a.at - b.at);

    const ledger = input.ledger || [];
    const snapReadings = snaps.flatMap(s => s.readings);
    const providers = PROVIDERS.map(p => {
      const events = [...ledger.filter(r => r.provider === p.id), ...snapReadings.filter(r => r.provider === p.id)]
        .map((e, i) => ({ ...e, usd: usdOf(e.amount, e.currency), i })).sort((a, b) => a.at - b.at || a.i - b.i);
      const list = receipts.get(p.id);
      const nativeCurrency = (events.length ? events[events.length - 1].currency : null) || p.currency;
      let est = null, base = null, baseAt = null, baseKind = null, lastReading = null, lastAnchor = null;
      const line = [], checks = [], topups = [], dots = [], rises = [];
      let k = 0;
      // Receipts up to and including time t come off the estimate in hourly steps, so the water line steps down.
      const spendTo = t => {
        while (k < list.length && list[k].at <= t) {
          const hour = Math.floor(list[k].at / 3600000), at = list[k].at;
          let sum = 0;
          while (k < list.length && list[k].at <= t && Math.floor(list[k].at / 3600000) === hour) { sum += list[k].usd; k++; }
          if (est != null) { line.push({ t: at, v: est }); est -= sum; line.push({ t: at, v: est }); }
        }
      };
      for (const e of events) {
        spendTo(e.at);
        if (e.kind === "topup") {
          const before = est ?? 0;
          if (est == null) line.push({ t: e.at, v: 0 });
          else line.push({ t: e.at, v: est });
          est = before + e.usd; base = est; baseAt = e.at; baseKind = "topup"; lastAnchor = e.at;
          line.push({ t: e.at, v: est });
          topups.push({ t: e.at, from: before, to: est, amount: e.amount, currency: e.currency, usd: e.usd, expires: e.expires ?? null, note: e.note || null });
          rises.push({ t: e.at, from: before, to: est, inferred: false });
        } else {
          const first = lastReading == null;
          const expected = est, baseThen = base;
          const diff = expected == null ? null : e.usd - expected;
          let verdict;
          if (expected == null) verdict = "start";
          else if (first) verdict = "start_after_topup";
          else if (diff > Math.max(L.refill * baseThen, L.refillMinUsd)) verdict = "refill";
          else if (Math.abs(diff) <= L.gap * baseThen) verdict = "match";
          else verdict = diff < 0 ? "under" : "over";
          checks.push({ at: e.at, provider: p.id, source: e.source, where: e.where, amount: e.amount, currency: e.currency, readingUsd: e.usd,
            expectedUsd: expected, diffUsd: diff == null ? null : round(diff), gapShare: diff == null || !baseThen ? null : diff / baseThen, verdict,
            flagged: verdict === "under" || verdict === "over" || verdict === "refill", note: e.note || null });
          if (expected != null) line.push({ t: e.at, v: expected });
          est = e.usd;
          if (expected == null || verdict === "refill") { base = e.usd; baseAt = e.at; baseKind = verdict === "refill" ? "refill" : "reading"; }
          if (verdict === "refill") rises.push({ t: e.at, from: expected, to: e.usd, inferred: true });
          line.push({ t: e.at, v: est });
          dots.push({ t: e.at, v: est, source: e.source });
          lastReading = { at: e.at, amount: e.amount, currency: e.currency, usd: e.usd, source: e.source, granted: e.granted ?? null, toppedUp: e.toppedUp ?? null };
          lastAnchor = e.at;
        }
      }
      spendTo(asOf);
      if (est != null) line.push({ t: asOf, v: est });

      // Since the 100% point: what the runner's calls spent by batch and role, what the official bill adds, and the
      // gaps readings found. base − now = receipts + outside − gaps, exactly.
      const since = list.filter(r => baseAt == null || r.at > baseAt);
      const gaps = checks.filter(c => c.diffUsd != null && c.verdict !== "refill" && (baseAt == null || c.at > baseAt));
      const pct = base != null && base > 0 ? est / base : null;
      const state = est == null ? "none" : est <= 0 || pct < L.red ? "red" : pct < L.warn ? "warn" : "ok";
      const ageDays = lastAnchor == null ? null : (asOf - lastAnchor) / DAY;
      const expiring = topups.filter(x => x.expires != null && x.expires > asOf - 7 * DAY && x.expires <= asOf + L.expiringDays * DAY)
        // What may lapse is at most what is left now, never the whole top-up.
        .map(x => ({ ...x, daysLeft: Math.ceil((x.expires - asOf) / DAY), expired: x.expires <= asOf, leftUsd: round(Math.max(0, Math.min(x.usd, est ?? 0))) }));
      const feed = feeds.get(p.id) || null;
      const flags = [state === "red" ? "red" : state === "warn" ? "warn" : null, ageDays != null && ageDays > L.staleDays ? "stale" : null,
        expiring.length ? "expiring" : null, feed && !feed.ok ? "fetch_error" : null, state === "none" ? "no_reading" : null].filter(Boolean);
      return {
        id: p.id, name: p.name, currency: nativeCurrency,
        estUsd: est == null ? null : round(est), baseUsd: base == null ? null : round(base), pct, state, baseAt, baseKind,
        estNative: est == null ? null : round(fromUsd(est, nativeCurrency, fx)), baseNative: base == null ? null : round(fromUsd(base, nativeCurrency, fx)),
        lastReading, lastAnchor, ageDays, readingSource: lastReading ? lastReading.source : null,
        costSource: official.has(p.id) ? "official" : "receipts", feed,
        spentSinceUsd: round(since.reduce((a, r) => a + r.usd, 0)), receiptsSince: since, gapsUsd: round(gaps.reduce((a, c) => a + c.diffUsd, 0)),
        estimatedCalls: since.filter(r => r.estimated).length,
        line, dots, topups, rises, checks, expiring, flags,
      };
    });

    const counted = providers.filter(p => p.baseUsd != null && p.baseUsd > 0);
    const total = counted.length ? {
      estUsd: round(counted.reduce((a, p) => a + p.estUsd, 0)), baseUsd: round(counted.reduce((a, p) => a + p.baseUsd, 0)),
      counted: counted.length, missing: providers.filter(p => !counted.includes(p)).map(p => p.id), line: sumLines(counted.map(p => p.line)),
    } : { estUsd: null, baseUsd: null, counted: 0, missing: providers.map(p => p.id), line: [] };
    total.pct = total.baseUsd ? total.estUsd / total.baseUsd : null;
    total.state = total.pct == null ? "none" : total.pct < L.red ? "red" : total.pct < L.warn ? "warn" : "ok";

    // Where it went: one row per batch, one column per provider, each provider counted from its own 100% point.
    const cols = providers.filter(p => p.receiptsSince.length || p.gapsUsd).map(p => p.id);
    const batches = new Map();
    for (const p of providers) for (const r of p.receiptsSince) {
      if (r.role === "outside") continue;
      const key = r.batchId || "";
      if (!batches.has(key)) batches.set(key, { batchId: r.batchId, first: r.at, last: r.at, cells: {}, usd: 0, estimated: 0 });
      const b = batches.get(key);
      b.first = Math.min(b.first, r.at); b.last = Math.max(b.last, r.at); b.usd += r.usd; if (r.estimated) b.estimated++;
      const cell = b.cells[p.id] || (b.cells[p.id] = { usd: 0, roles: {}, estimated: 0 });
      cell.usd += r.usd; cell.roles[r.role || "other"] = (cell.roles[r.role || "other"] || 0) + r.usd; if (r.estimated) cell.estimated++;
    }
    const byRole = { tutor: 0, student: 0, judge: 0, other: 0, outside: 0 };
    for (const p of providers) for (const r of p.receiptsSince) byRole[r.role === "outside" ? "outside" : byRole[r.role] != null ? r.role : "other"] += r.usd;
    const outside = Object.fromEntries(providers.map(p => [p.id, round(p.receiptsSince.filter(r => r.role === "outside").reduce((a, r) => a + r.usd, 0))]));
    const gapsBy = Object.fromEntries(providers.map(p => [p.id, p.gapsUsd]));
    const spend = {
      columns: cols, batches: [...batches.values()].sort((a, b) => b.first - a.first || String(a.batchId).localeCompare(String(b.batchId))),
      outside, gaps: gapsBy, byRole: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, round(v)])),
      gapsTotal: round(providers.reduce((a, p) => a + (p.gapsUsd || 0), 0)),
      others: [...others].map(([provider, usd]) => ({ provider, usd: round(usd) })), undated,
    };

    const checks = providers.flatMap(p => p.checks).sort((a, b) => b.at - a.at);
    // The reminders the page puts at the top, most pressing first.
    const alerts = [
      ...providers.filter(p => p.state === "red").sort((a, b) => (a.pct ?? -1) - (b.pct ?? -1)).map(p => ({ kind: "red", provider: p.id, pct: p.pct, estUsd: p.estUsd })),
      ...providers.filter(p => p.state === "warn").sort((a, b) => a.pct - b.pct).map(p => ({ kind: "warn", provider: p.id, pct: p.pct, estUsd: p.estUsd })),
      ...providers.flatMap(p => p.expiring.map(x => ({ kind: x.expired ? "expired" : "expiring", provider: p.id, expires: x.expires, daysLeft: x.daysLeft, usd: x.leftUsd }))),
      ...providers.filter(p => p.flags.includes("stale")).map(p => ({ kind: "stale", provider: p.id, days: Math.floor(p.ageDays) })),
    ];
    return { asOf, fx, limits: L, providers, total, spend, checks, alerts, hasData: providers.some(p => p.state !== "none") || ledger.length > 0 || snaps.length > 0 };
  }
  // The sum of several step lines: at every time any of them moves, the total just before and just after.
  function sumLines(lines) {
    const times = [...new Set(lines.flatMap(l => l.map(x => x.t)))].sort((a, b) => a - b);
    // Before a line starts, it counts at the level it starts from, so a provider's first reading is not a jump in the total.
    const at = (l, t, strict) => {
      if (!l.length) return 0;
      let v = null;
      for (const x of l) { if (strict ? x.t < t : x.t <= t) v = x.v; else break; }
      if (v == null) { for (const x of l) { if (x.t === l[0].t) v = x.v; else break; } }
      return v;
    };
    const out = [];
    for (const t of times) {
      const before = lines.reduce((a, l) => a + at(l, t, true), 0), after = lines.reduce((a, l) => a + at(l, t, false), 0);
      if (!out.length || out[out.length - 1].v !== before) out.push({ t, v: before });
      out.push({ t, v: after });
    }
    return out;
  }

  // A ledger to start from: the header and one line per provider, amounts left for the person to fill in.
  const LEDGER_TEMPLATE = "at,provider,kind,amount,currency,expires,note\n";

  root.PremiumQuota = { PROVIDERS, providerId, providerOf, DEFAULT_FX, LIMITS, parseTime, amountOf, parseCsv, parseLedger, isQuotaSnapshot, parseSnapshot,
    quotaReceipts, quotaOf, sumLines, toUsd, fromUsd, currencyOf, LEDGER_COLUMNS, LEDGER_TEMPLATE };
})(globalThis);
