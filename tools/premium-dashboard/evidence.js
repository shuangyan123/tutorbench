// Evidence packs to share (OBS-002 B6-B, Phase A proposal P-7): the pure part behind app/20-evidence.js.
//
// The full review pack (app/06-checks.js, exportPack; schema tutorbench.observatory-review-pack) holds a batch's own
// files byte for byte, every conversation, the tutor prompts and the raw outputs. It is for review on this computer and
// nothing here changes it or cuts it down. The packs here are for sharing beyond this computer, in three tiers, each
// holding the one before it:
//   summary   the conclusion as the dossier reads it, the evidence eligibility as stated, the whole denominator and the
//             limits; no conversation text
//   analysis  + the diagnostic matrix (tutor × card × language), one row per record without its text, and reliability
//   case      + the conversations a person picked by hand, each with its eligibility, the batch's denominator and how
//             far its attribution is verified
// A pack is made from facts the page has already read (app/20-evidence.js gathers them), copies only the fields named
// below, and is scanned before it may be saved: one hit (a key or token, a private path, personal data, a sensitive
// field) and it is not saved. A case pack also needs at least one picked conversation and the person's confirmation
// that the conversations may leave this computer. Nothing here reads files, goes on the network, scores or rescores.
(function (root) {
  "use strict";
  const SCHEMA = "tutorbench.observatory-evidence-pack", SCHEMA_VERSION = 1, RULES_VERSION = 1;
  const TIERS = ["summary", "analysis", "case"];
  const holds = (tier, part) => TIERS.indexOf(tier) >= TIERS.indexOf(part);

  // ---------- the privacy scan ----------
  // Each rule names one kind of thing a shared pack must never carry. A rule with lead has a first group that only
  // marks where a match may start (no look-behind: older Safari lacks it). A masked rule reads the text with long hex
  // runs (hashes, run ids) blanked out, so a hash never reads as a phone or an id number; the others read it as it is.
  const RULES = [
    { kind: "secret", id: "provider-key", re: /\bsk-[A-Za-z0-9_-]{20,}/gu },
    { kind: "secret", id: "google-key", re: /\bAIza[0-9A-Za-z_-]{30,}/gu },
    { kind: "secret", id: "github-token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})/gu },
    { kind: "secret", id: "slack-token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/gu },
    { kind: "secret", id: "aws-key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/gu },
    { kind: "secret", id: "private-key", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/gu },
    { kind: "secret", id: "bearer", re: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/giu },
    { kind: "secret", id: "jwt", re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/gu },
    { kind: "secret", id: "assignment", lead: true,
      re: /(^|[^A-Za-z0-9])((?:api[_-]?key|x-api-key|secret|token|password|passwd|pwd|authorization)["']?\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{8,})/giu },
    { kind: "private-path", id: "windows-drive", lead: true, re: /(^|[^A-Za-z0-9])([A-Za-z]:\\[^\s"'<>|]*|[A-Za-z]:\/[^\s"'<>|]+)/gu },
    { kind: "private-path", id: "unc", re: /\\\\[A-Za-z0-9._$-]+\\[^\s"'<>|]+/gu },
    { kind: "private-path", id: "home", lead: true,
      re: /(^|[^A-Za-z0-9._~-])(\/(?:home|Users|root|mnt|media|Volumes|private|var\/folders|tmp)\/[^\s"'<>|]*)/gu },
    { kind: "private-path", id: "tilde", lead: true, re: /(^|[\s"'(=:])(~[\\/][^\s"'<>|]+)/gu },
    { kind: "private-path", id: "file-url", re: /\bfile:\/\/[^\s"'<>]+/giu },
    { kind: "personal", id: "email", re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/gu },
    { kind: "personal", id: "phone-cn", lead: true, masked: true, re: /(^|[^\d.])((?:\+?86[ -]?)?1[3-9]\d{9})(?!\d)/gu },
    { kind: "personal", id: "phone", lead: true, masked: true, re: /(^|[^\d+])(\+\d{1,3}[ -]?\(?\d{1,4}\)?[ -]\d{3,4}[ -]?\d{3,4})(?!\d)/gu },
    { kind: "personal", id: "id-cn", lead: true, masked: true, re: /(^|\D)(\d{17}[\dXx])(?![\dXx])/gu, check: idChecksum },
  ];
  // A JSON key that names a secret or a person's details, with a value, is a hit whatever the value looks like.
  const FIELD = /^(?:api[_-]?key|apikey|x-api-key|secret|client[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|token|password|passwd|authorization|cookie|private[_-]?key|e[_-]?mail|phone|phone[_-]?number|mobile|telephone|tel|address|home[_-]?address|student[_-]?name|real[_-]?name|full[_-]?name|legal[_-]?name|id[_-]?card|id[_-]?number|national[_-]?id|ssn|passport|wechat|qq|birthday|date[_-]?of[_-]?birth|dob)$/iu;
  // The check digit of an 18-digit mainland resident id (GB 11643), so an ordinary long number is not taken for one.
  function idChecksum(s) {
    const w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
    let sum = 0;
    for (let i = 0; i < 17; i++) sum += Number(s[i]) * w[i];
    return "10X98765432"[sum % 11] === s[17].toUpperCase();
  }
  const maskIds = s => s.replace(/[0-9A-Fa-f]{24,}/gu, m => "#".repeat(m.length));
  // Every hit in one string, as { kind, rule, at, len }; where two overlap, the earlier and longer one stays.
  function scanString(value) {
    const text = String(value), masked = maskIds(text), found = [];
    for (const r of RULES) {
      const src = r.masked ? masked : text;
      r.re.lastIndex = 0;
      for (let m = r.re.exec(src); m; m = r.re.exec(src)) {
        if (!m[0]) { r.re.lastIndex++; continue; }
        const lead = r.lead ? m[1].length : 0, hit = m[0].slice(lead);
        if (!hit || (r.check && !r.check(hit))) continue;
        found.push({ kind: r.kind, rule: r.id, at: m.index + lead, len: hit.length });
      }
    }
    found.sort((a, b) => a.at - b.at || b.len - a.len);
    const out = [];
    for (const h of found) if (!out.some(k => h.at < k.at + k.len && k.at < h.at + h.len)) out.push(h);
    return out;
  }
  // What a hit shows: its first characters and its length, never the whole of it, so the page that reports a leak
  // does not repeat it.
  const veil = (kind, s) => s.slice(0, kind === "secret" ? 3 : 4) + "…(" + s.length + ")";
  const pointer = (base, k) => base + "/" + String(k).replace(/~/gu, "~0").replace(/\//gu, "~1");
  // Every hit in a set of files: a JSON file key by key and value by value (where = its JSON pointer), any other file
  // line by line (where = "line n"), and every file's name.
  function scanFiles(files) {
    const hits = [];
    const add = (path, where, text) => { for (const h of scanString(text)) hits.push({ path, where, kind: h.kind, rule: h.rule, excerpt: veil(h.kind, String(text).slice(h.at, h.at + h.len)) }); };
    const walk = (path, value, at) => {
      if (typeof value === "string") { add(path, at || "/", value); return; }
      if (!value || typeof value !== "object") return;
      for (const [k, v] of Object.entries(value)) {
        const where = pointer(at, k);
        if (!Array.isArray(value)) {
          add(path, where + " (key)", k);
          const filled = v != null && v !== "" && !(typeof v === "string" && !v.trim()) && !(typeof v === "object" && !Object.keys(v).length);
          if (FIELD.test(k) && filled) hits.push({ path, where, kind: "field", rule: "sensitive-field", excerpt: veil("field", k) });
        }
        walk(path, v, where);
      }
    };
    for (const f of files) {
      add(f.path, "name", f.path);
      if (f.json !== undefined) walk(f.path, f.json, "");
      else String(f.data != null ? f.data : f.text).split(/\r?\n/u).forEach((line, i) => add(f.path, "line " + (i + 1), line));
    }
    return hits;
  }

  // ---------- what each tier holds ----------
  const pick = (o, keys) => (o && typeof o === "object" ? Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]])) : null);
  const both = x => (x ? { en: x.en, zh: x.zh } : null);
  const CELL_COLUMNS = ["tutor", "card", "card_version", "language", "records", "scored", "good", "flawed", "fail", "needs_review", "unscorable", "other_version", "superseded", "calibration"];
  const RECORD_COLUMNS = ["run_id", "tutor", "tutor_model", "card", "card_version", "language", "repeat", "state", "verdict", "reasons", "judge_config", "created_at", "restart_of", "superseded_by"];
  const CASE_COLUMNS = ["file", "run_id", "tutor", "card", "language", "repeat", "state", "verdict", "attribution", "picked_at"];
  // What no shared pack holds, whatever its tier (the full review pack, which stays on this computer, has them).
  const EXCLUDED = ["the opened folder's name and every file path", "original files (records, batch file, reports, reviews, gates, index lines)",
    "tutor system prompts and any prompt text (hashes only)", "raw model outputs, model events and calls", "discarded attempts (counted only)",
    "reader notes kept in the browser", "reviewer names", "conversation text, except the conversations picked by hand for a case pack"];
  const RULES_TEXT = [
    "This pack is for sharing beyond the computer it was made on. It holds only what its tier lists. The full review pack (tutorbench.observatory-review-pack) is a different thing for review on that computer; it is never cut down to make this one.",
    "The tiers nest: a summary holds the conclusion, eligibility, denominator and limits; an analysis adds the diagnostic matrix, a record index without text and reliability; a case pack adds conversations picked by hand.",
    "Evidence eligibility is copied as the dossier states it. Nothing here makes a record more eligible than its protocol says.",
    "The denominator is whole: every record of the batch is counted in exactly one state. needs_review, unscorable, another judge configuration, superseded and calibration records are never counted as scored.",
    "Rates are the dossier's own (good + flawed) / scored under one judge configuration; no number here is added across evaluation systems or batches.",
    "Cases were picked by hand. They are not a sample, and no rate may be computed from them.",
    "Execution attribution is unverified unless the page held a helper receipt naming the record; a receipt is a copy read at the time given, not a ledger check made when this pack was built.",
    "Every file was scanned for keys, private paths, personal data and sensitive fields before saving (privacy rules v" + RULES_VERSION + "); a pack with any hit is not saved.",
    "Nothing was uploaded; the page built this pack in the browser.",
  ];

  function summaryOf(F) {
    return {
      tier: "summary", batchId: F.batchId,
      dossier: {
        purpose: pick(F.dossier.purpose, ["kind", "cls", "from", "text"]), source: pick(F.dossier.source, ["data", "mode", "modeFrom"]),
        status: pick(F.dossier.status, ["value", "stopped", "from"]), eligibility: pick(F.dossier.eligibility, ["value", "rule"]),
        words: Object.fromEntries(["purpose", "source", "status", "eligibility"].map(k => [k, both(F.dossier.words[k])])),
      },
      judgeConfig: { counted: F.judges.counted, inBatch: F.judges.inBatch.slice() },
      denominator: pick(F.denominator, ["records", "scored", "needsReview", "error", "studentInvalid", "otherVersion", "superseded", "calibration", "planned"]),
      reach: pick(F.reach, ["tutors", "cards", "languages", "repeats"]),
      conclusion: { read: F.conclusion.read, tutors: F.conclusion.tutors.map(x => pick(x, ["tutor", "models", "scored", "good", "flawed", "fail", "needsReview", "passRate", "passRange"])) },
      findings: { reasons: F.findings.reasons.map(x => pick(x, ["reason", "runs"])), splitPanels: F.findings.splitPanels },
      layers: F.layers ? {
        class: F.layers.class, machine: pick(F.layers.machine, ["verdict", "reportVerdict", "checkerVersion", "checkerRevision", "runsPassing", "runs", "groupsPassing", "groups"]),
        review: pick(F.layers.review, ["required", "status", "complete", "counts", "elsewhere"]),
        final: { refused: F.layers.final.refused, outputs: F.layers.final.outputs.map(o => pick(o, ["kind", "scope", "verdict", "reviewStatus", "elsewhere"])) },
      } : null,
      warnings: { own: F.warnings.own.map(x => pick(x, ["code", "n"])), shared: F.warnings.shared.map(x => pick(x, ["code", "n"])), unassigned: F.warnings.unassigned },
      limits: F.limits.map(x => pick(x, ["level", "key", "en", "zh"])),
    };
  }
  function analysisOf(F) {
    const R = F.reliability;
    return {
      tier: "analysis", batchId: F.batchId, judgeConfig: F.judges.counted,
      matrix: { file: "cells.csv", rows: F.cells.length, columns: CELL_COLUMNS }, recordIndex: { file: "records.csv", rows: F.records.length, columns: RECORD_COLUMNS },
      reasonsByTutor: F.reasonsByTutor.map(x => pick(x, ["tutor", "reason", "runs"])),
      reliability: {
        agreement: { runs: R.agreement.runs, judges: R.agreement.judges.slice(), pairs: R.agreement.pairs.map(p => pick(p, ["a", "b", "runs", "items"])) },
        split: pick(R.split, ["runsWith", "total"]), judgeErrors: R.judgeErrors,
        calibration: pick(R.calibration, ["state", "notDependency"]), probeSet: R.probeSet,
        review: pick(R.review, ["state", "status"]), gates: R.gates.map(g => pick(g, ["kind", "scope", "verdict", "elsewhere"])),
        coverage: pick(R.coverage, ["records", "planned", "scored", "unscorable", "superseded"]),
        notRun: R.notRun.slice(),
      },
    };
  }
  function caseOf(F, c, i) {
    return {
      tier: "case", batchId: F.batchId, runId: c.runId,
      selection: { by: "hand", position: i + 1, of: F.cases.length, pickedAt: c.pickedAt || null },
      eligibility: { ...pick(F.dossier.eligibility, ["value", "rule"]), ...both(F.dossier.words.eligibility) },
      denominator: { batchRecords: F.denominator.records, scored: F.denominator.scored, judgeConfig: F.judges.counted,
        en: "Picked by hand: case " + (i + 1) + " of " + F.cases.length + " picked from the batch's " + F.denominator.records + " records (" + F.denominator.scored + " scored under " + (F.judges.counted || "no judge configuration") + "). Not a sample: no rate may be computed from the cases.",
        zh: "手选：第 " + (i + 1) + " 段，共选 " + F.cases.length + " 段，选自这一批次的 " + F.denominator.records + " 段记录（按 " + (F.judges.counted || "无评审配置") + " 已计分 " + F.denominator.scored + " 段）。不是样本，不能拿案例算比例。" },
      attribution: pick(c.attribution, ["batch", "ledger", "execution", "en", "zh"]),
      record: {
        state: c.state, verdict: c.verdict, reasons: c.reasons.slice(), judgeConfig: c.judgeConfig, judges: c.judges.map(j => pick(j, ["judgeId", "verdict"])),
        tutor: pick(c.tutor, ["label", "model", "promptHash"]), student: pick(c.student, ["model", "promptHash"]),
        card: pick(c.card, ["id", "version", "lang", "contentHash"]), repeat: pick(c.repeat, ["index", "of"]), end: pick(c.end, ["reason", "tutorTurns"]),
        attempts: pick(c.attempts, ["kept", "discarded"]), createdAt: c.createdAt,
        transcript: c.transcript.map(m => pick(m, ["i", "role", "turn", "scripted", "text"])),
      },
    };
  }
  const safeName = s => String(s).replace(/[^A-Za-z0-9._-]/gu, "_").slice(0, 120) || "_";
  const caseFile = (c, i) => "cases/" + String(i + 1).padStart(2, "0") + "-" + safeName(c.runId).slice(0, 16) + ".json";

  // README.txt: what the pack is and holds, in English and Chinese, line by line.
  function readme(F, tier) {
    const d = F.denominator, words = F.dossier.words.eligibility || { en: F.dossier.eligibility.value, zh: F.dossier.eligibility.value };
    const tierWord = { summary: "summary / 摘要", analysis: "analysis / 分析", case: "case / 案例" }[tier];
    const lines = [
      "TutorBench Observatory · evidence pack / 证据包 · " + tierWord,
      "Batch / 批次: " + F.batchId,
      "Built / 生成: " + F.exportedAt,
      "Source / 来源: " + (F.source === "synthetic-sample" ? "synthetic sample bundled with the page, no model's real result / 页面自带的合成示例，不是任何模型的真实结果"
        : "files opened in the Observatory; the folder's name is not exported / 观测台打开的文件；文件夹名不导出"),
      "Eligibility / 证据资格: " + words.en + " / " + words.zh,
      "For sharing beyond this computer. Built in the browser; nothing was uploaded. / 用于外发。在浏览器里生成，没有上传。",
      "",
      "Read first / 先读: manifest.json (tier, files, privacy scan, rules / 等级、文件、隐私扫描、规则)",
      "",
      "Inside / 包里有",
      "- summary.json: conclusion as the dossier reads it, eligibility, denominator, limits / 档案的结论、证据资格、分母、限制",
    ];
    if (holds(tier, "analysis")) lines.push(
      "- analysis.json: reliability and rule reasons by tutor / 可靠性、各导师的规则原因",
      "- cells.csv: tutor × card × language counts, " + F.cells.length + " rows / 导师 × 卡片 × 语言的计数",
      "- records.csv: one row per record, no conversation text, " + F.records.length + " rows / 每段记录一行，不含对话");
    if (tier === "case") lines.push(
      "- cases/: conversations picked by hand (" + F.cases.length + "), each with eligibility, denominator and attribution / 手选的对话（" + F.cases.length + " 段），各带证据资格、分母和归属",
      "- cases.csv: one row per picked conversation / 每段选中的对话一行");
    lines.push("- SHA256SUMS.txt: SHA-256 of every other file / 其余文件的 SHA-256", "",
      "Denominator / 分母 (judge configuration / 评审配置 " + (F.judges.counted || "—") + ")",
      "- records / 记录 " + d.records + " · scored / 已计分 " + d.scored + " · needs review / 待复核 " + d.needsReview
        + " · unscorable / 无法计分 " + (d.error + d.studentInvalid) + " · other judge configuration / 其他评审配置 " + d.otherVersion
        + " · superseded / 被替代 " + d.superseded + " · calibration / 校准 " + d.calibration,
      "- planned / 计划: " + (d.planned == null ? "not stated / 未写明" : d.planned));
    if (tier === "case") lines.push("", "Cases / 案例",
      "- Picked by hand, not a sample: never compute a rate from them. / 手选，不是样本：不能拿来算比例。",
      "- Attribution: the batch is the one the record file names; the page does not read the ledger, and an execution is \"unverified\" unless the page held a helper receipt naming the record. / 归属：批次是记录文件写的那个；页面不读账本；除非页面持有点名这段记录的助手回执，执行归属一律「未核实」。");
    lines.push("", "Not included / 没有放进来", ...EXCLUDED.map(x => "- " + x),
      "  The full review pack holds the original files; it is for review on the computer it was made on, not for sharing. / 完整复核包里有原始文件，只用于本机复核，不用于外发。",
      "", "Limits / 限制", ...F.limits.map(x => "- " + x.en + " / " + x.zh),
      "- A SHA-256 sum shows a file has not changed since this export. It is not a signature. / 哈希只说明导出后没变，不是签名。", "");
    return lines.join("\n");
  }

  function tierFiles(F, tier) {
    const out = [{ path: "README.txt", role: "readme", text: readme(F, tier) }, { path: "summary.json", role: "summary", json: summaryOf(F) }];
    if (holds(tier, "analysis")) out.push({ path: "analysis.json", role: "analysis", json: analysisOf(F) },
      { path: "cells.csv", role: "matrix", csv: { columns: CELL_COLUMNS, rows: F.cells } }, { path: "records.csv", role: "record-index", csv: { columns: RECORD_COLUMNS, rows: F.records } });
    if (tier === "case") {
      F.cases.forEach((c, i) => out.push({ path: caseFile(c, i), role: "case", runId: c.runId, json: caseOf(F, c, i) }));
      out.push({ path: "cases.csv", role: "case-index", csv: { columns: CASE_COLUMNS, rows: F.cases.map((c, i) => ({ file: caseFile(c, i), run_id: c.runId, tutor: c.tutor.label,
        card: c.card.id + "@" + c.card.version, language: c.card.lang, repeat: c.repeat.index, state: c.state, verdict: c.verdict, attribution: c.attribution.execution.status, picked_at: c.pickedAt })) } });
    }
    return out;
  }
  function serialize(f) {
    if (f.json !== undefined) return JSON.stringify(f.json, null, 2) + "\n";
    if (f.csv) return root.PremiumReviewPack.csv(f.csv.columns, f.csv.rows);
    return f.text;
  }

  // The pack: its files, what the scan found, what keeps it from being saved, and the zip, built once so the bytes the
  // person previews are the bytes saved. blockers: "privacy" (a hit), "no-cases", "permission" (a case pack the person
  // has not confirmed may leave this computer).
  function pack(F, tier) {
    const P = root.PremiumReviewPack;
    if (!TIERS.includes(tier)) throw new Error("unknown tier " + tier);
    const sha = f => P.sha256(P.bytesOf(f.data));
    const content = tierFiles(F, tier).map(f => ({ ...f, data: serialize(f) }));
    const contentHits = scanFiles(content);
    const manifest = {
      schema: SCHEMA, schemaVersion: SCHEMA_VERSION, tier, tiers: TIERS.slice(0, TIERS.indexOf(tier) + 1), exportedAt: F.exportedAt, batchId: F.batchId,
      source: { kind: F.source, folderName: "not exported", originalBytes: false },
      eligibility: { ...pick(F.dossier.eligibility, ["value", "rule"]), ...both(F.dossier.words.eligibility) },
      judgeConfig: F.judges.counted,
      privacy: { rulesVersion: RULES_VERSION, rules: [...RULES.map(r => ({ kind: r.kind, rule: r.id })), { kind: "field", rule: "sensitive-field" }], filesScanned: content.length + 2, hits: contentHits.length, excludedByDesign: EXCLUDED },
      ...(tier === "case" ? { cases: { picked: F.cases.length, selection: "by hand", permission: F.permission ? "confirmed in the page before saving" : "not given", pickedNotLoaded: F.casesMissing } } : {}),
      files: content.map(f => ({ path: f.path, role: f.role, bytes: P.bytesOf(f.data).length, sha256: sha(f), ...(f.runId ? { runId: f.runId } : {}),
        ...(f.csv ? { rows: f.csv.rows.length, columns: f.csv.columns } : {}) })),
      rules: RULES_TEXT,
    };
    const mf = { path: "manifest.json", role: "manifest", json: manifest };
    mf.data = serialize(mf);
    const sums = { path: "SHA256SUMS.txt", role: "sums", text: [...content, mf].map(f => sha(f) + "  " + f.path).join("\n") + "\n" };
    sums.data = sums.text;
    const hits = contentHits.concat(scanFiles([mf, sums]));
    const blockers = [hits.length ? "privacy" : null, tier === "case" && !F.cases.length ? "no-cases" : null, tier === "case" && !F.permission ? "permission" : null].filter(Boolean);
    const all = [...content, mf, sums], folder = "evidence-" + tier + "-" + safeName(F.batchId) + "/";
    const zip = P.zip(all.map(f => ({ path: folder + f.path, data: f.data })), F.exportedAt);
    return { tier, name: "evidence-" + tier + "-" + safeName(F.batchId) + ".zip", folder, hits, blockers, ready: !blockers.length,
      files: all.map(f => ({ path: f.path, role: f.role, data: f.data, bytes: P.bytesOf(f.data).length, sha256: sha(f), ...(f.runId ? { runId: f.runId } : {}) })),
      zip, bytes: zip.length, sha256: P.sha256(zip) };
  }

  root.ObservatoryEvidence = { SCHEMA, SCHEMA_VERSION, RULES_VERSION, TIERS, RULES, FIELD, CELL_COLUMNS, RECORD_COLUMNS, CASE_COLUMNS, EXCLUDED,
    scanString, scanFiles, idChecksum, tierFiles, pack };
})(globalThis);
