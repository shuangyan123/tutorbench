// Evidence packs to share (OBS-002 B6-B, Phase A proposal P-7), the research context (P-4, Codex's B6-A contract) and
// the batch authorization (Codex's B6-R05 contract): the pure part behind app/20-evidence.js.
//
// The full review pack (app/06-checks.js, exportPack; schema tutorbench.observatory-review-pack) holds a batch's own
// files byte for byte, for review on this computer. Nothing here changes it, cuts it down or passes it on as a source.
// The packs here are for sharing beyond this computer, in three tiers, each holding the one before it (B6-A table):
//   summary   the conclusion as the batch's own records give it, the evidence eligibility as stated and the whole
//             denominator, keeping partial coverage, abstentions and errors
//   analysis  + the aggregate diagnostic matrix (subject × case × language), reliability and what was not done;
//             never a row per record
//   case      + the conversations a person picked by hand, role and text only, each confirmed after reading it
// A pack is made from one frozen snapshot: the batch object and every raw record of the batch, as read (B6-R05). Its
// fingerprint, sha256 of JSON.stringify([batch, records in runId order]), is what the local Core authorizes; every
// figure and every case text comes from that snapshot alone, never from reports, reviews, gates, other batches or the
// page's other state. Before anything is built the materials are matched against the registry of the research context
// the local helper served (Core's), and then the pack needs an authorization answer for exactly this snapshot, checked
// key by key here, whose tier reaches the pack's. A clean privacy scan never stands in for either. Every file is then
// rebuilt from allowed fields, every field checked against its type (registered values from the context, counts,
// rates, fixed words), the file set checked against the tier's list, and only then scanned. A registry mismatch, a
// missing or foreign authorization, an unknown field, a wrong type, a scan that fails or any hit blocks the whole
// pack: nothing is previewed, nothing is saved, and the diagnosis names files, places and rules, never the content.
// The authorization answer itself and the fingerprint never go into a pack. Nothing here reads files, goes on the
// network, scores or rescores.
(function (root) {
  "use strict";
  const SCHEMA = "tutorbench.observatory-evidence-pack", SCHEMA_VERSION = 3, RULES_VERSION = 2, TYPES_VERSION = 2;
  const TIERS = ["summary", "analysis", "case"];
  const holds = (tier, part) => TIERS.indexOf(tier) >= TIERS.indexOf(part);
  const own = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = o => !!o && typeof o === "object" && !Array.isArray(o);

  // ---------- the research context (B6-A) ----------
  // The helper's GET /api/research-context answer, accepted only when it is exactly what the bundled schema allows:
  // schema tutorbench.research-context, string version 0.1, every required key, no other key, and each property equal to
  // its const (JSON values compared recursively, arrays in order). The schema itself must use only the keywords this
  // reader understands; anything else is refused rather than half-read.
  const CONTEXT = { schema: "tutorbench.research-context", version: "0.1", file: "research-context.v0.1.json", errors: ["context_request", "context_missing", "context_blocked"] };
  const SCHEMA_KEYS = ["$schema", "title", "description", "type", "additionalProperties", "required", "properties"];
  function jsonEqual(a, b) {
    if (a === b) return typeof a !== "number" || Number.isFinite(a);
    if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]));
    if (isObj(a) && isObj(b)) {
      const ka = Object.keys(a), kb = Object.keys(b);
      return ka.length === kb.length && ka.every(k => own(b, k) && jsonEqual(a[k], b[k]));
    }
    return false;
  }
  function schemaUsable(schema) {
    if (!isObj(schema) || Object.keys(schema).some(k => !SCHEMA_KEYS.includes(k))) return false;
    if (schema.type !== "object" || schema.additionalProperties !== false || !Array.isArray(schema.required) || !isObj(schema.properties)) return false;
    if (!schema.required.every(k => typeof k === "string" && own(schema.properties, k))) return false;
    return Object.values(schema.properties).every(p => isObj(p) && Object.keys(p).length === 1 && own(p, "const"));
  }
  // { ok, problems: [{ key, rule }] }; key is a name the schema itself gives, or null.
  function validateContext(value, schema = root.ObservatoryResearchContextSchema) {
    if (!schemaUsable(schema)) return { ok: false, problems: [{ key: null, rule: "schema-unsupported" }] };
    if (!isObj(value)) return { ok: false, problems: [{ key: null, rule: "not-an-object" }] };
    const problems = [];
    if (value.schema !== CONTEXT.schema || value.schemaVersion !== CONTEXT.version) problems.push({ key: null, rule: "schema-version" });
    if (Object.keys(value).some(k => !own(schema.properties, k))) problems.push({ key: null, rule: "unknown-field" });
    for (const k of schema.required) if (!own(value, k)) problems.push({ key: k, rule: "missing-field" });
    for (const [k, p] of Object.entries(schema.properties)) if (own(value, k) && !jsonEqual(value[k], p.const)) problems.push({ key: k, rule: "const-mismatch" });
    return { ok: !problems.length, problems };
  }
  // The bytes a person downloads: the validated answer itself, keys in the schema's order, as UTF-8 JSON. Nothing of
  // the page's own state is added.
  function contextText(value, schema = root.ObservatoryResearchContextSchema) {
    if (!validateContext(value, schema).ok) throw new Error("research context not valid");
    const keys = [...schema.required, ...Object.keys(schema.properties).filter(k => !schema.required.includes(k) && own(value, k))];
    return JSON.stringify(Object.fromEntries(keys.map(k => [k, value[k]])), null, 2) + "\n";
  }

  // ---------- the materials, matched against the context's registry ----------
  // A batch may be shared only when the context registers what it was made from. Failures are codes, never values.
  // A match says the materials are registered, not that the batch is authorized to leave (B6-INTERFACES §3).
  const sameMember = (x, list) => !!x && list.some(m => m.id === x.id && m.version === x.pinnedVersion);
  const sameList = (xs, list) => Array.isArray(xs) && xs.length === list.length && xs.every((x, i) => x && x.id === list[i].id && x.pinnedVersion === list[i].version);
  function matchRegistry(src, context) {
    const fail = new Set(), add = code => fail.add(code);
    const done = reg => ({ ok: !fail.size, failures: [...fail], reg: fail.size ? null : reg });
    if (!context || !validateContext(context).ok) { add("context"); return done(null); }
    const batch = src && src.batch, records = (src && Array.isArray(src.records)) ? src.records : [];
    if (!isObj(batch)) { add("no-batch"); return done(null); }
    if (batch.schema !== "tutorbench.premium-batch") add("batch-schema");
    const protocol = context.protocols.find(p => p.id === "premium.offline-replay" && p.kind === "evaluation");
    if (!protocol) { add("protocol"); return done(null); }
    if (batch.mode !== "offline_replay") add("mode");
    if (batch.kind !== "evaluation" || batch.gate != null || batch.probes != null || batch.diagnostic) add("kind");
    const langs = protocol.languages;
    if (!Array.isArray(batch.languages) || !batch.languages.length || batch.languages.some(l => !langs.includes(l))) add("language");
    const candidates = context.profiles.filter(p => p.materials && p.materials.tapeSha256 === batch.tapeHash
      && (batch.syntheticJudgeRubric == null || batch.syntheticJudgeRubric === p.materials.judgePrompts));
    if (!candidates.length) { add("profile"); return done(null); }
    const p = candidates[0];
    // privateMaterials is empty in 0.1: a profile that is neither synthetic nor public is not authorised, whatever
    // the folder, its file names or a tick in the page say.
    if (p.visibility !== "synthetic" && p.visibility !== "public") add("visibility");
    const caseKey = c => c.id + "\u0000" + c.version + "\u0000" + c.contentHash;
    const cases = new Set(p.cases.map(caseKey));
    if (!Array.isArray(batch.cards) || !batch.cards.length || batch.cards.some(c => !c || !cases.has(caseKey(c)) || c.rulesVersion !== p.scoring.rulesVersion)) add("case");
    if (!Array.isArray(batch.tutors) || !batch.tutors.length || batch.tutors.some(x => !sameMember(x, p.subjects))) add("subject");
    if (!batch.student || batch.student.id !== p.student.id || batch.student.pinnedVersion !== p.student.version) add("student");
    if (!sameList(batch.judges, p.judges) || !sameList(batch.alternates || [], p.alternates)) add("judges");
    if (batch.judgeConfigVersion !== p.scoring.judgeConfig) add("judge-config");
    if (!records.length) add("no-records");
    const panel = [...p.judges, ...p.alternates].map(j => j.id);
    for (const r of records) {
      if (!isObj(r) || r.schema !== "tutorbench.premium-run-record") { add("record-schema"); continue; }
      if (r.batchId !== batch.batchId) add("record-batch");
      if (r.batchKind !== "evaluation" || r.probe != null) add("record-kind");
      const c = r.card || {};
      if (c.suiteId !== p.suite || !cases.has(caseKey({ id: c.id, version: c.version, contentHash: c.contentHash })) || c.rulesVersion !== p.scoring.rulesVersion) add("record-case");
      if (!langs.includes(c.lang) || !Array.isArray(batch.languages) || !batch.languages.includes(c.lang)) add("record-language");
      if (!sameMember(r.tutor, p.subjects)) add("record-subject");
      if (!r.student || r.student.id !== p.student.id || r.student.pinnedVersion !== p.student.version) add("record-student");
      for (const s of Array.isArray(r.scorings) ? r.scorings : []) {
        const jc = (s && s.judgeConfig) || {};
        if (jc.version !== p.scoring.judgeConfig) add("record-judge-config");
        if (!own(p.judgePromptSha256, c.lang) || jc.promptHash !== p.judgePromptSha256[c.lang]) add("record-judge-prompt");
        if (!Array.isArray(jc.judges) || jc.judges.some(j => !sameMember(j, [...p.judges, ...p.alternates]))) add("record-judge");
        if (((s && s.perJudge) || []).some(j => !j || !panel.includes(j.judgeId))) add("record-judge");
      }
    }
    return done({
      protocol: protocol.id, profile: p.materials.profile, visibility: p.visibility, suite: p.suite, claimLimits: context.claimLimits,
      judgeConfig: p.scoring.judgeConfig, languages: batch.languages.slice(), judges: panel,
      subjects: p.subjects.map(x => ({ id: x.id, version: x.version })), cases: p.cases.map(x => ({ id: x.id, version: x.version })),
    });
  }

  // ---------- the batch authorization (B6-R05) ----------
  // The local helper's POST /api/evidence-authorization, a read-only check by the local Core of the ledger, the batch's
  // bindings, the records' ownership, the published files and the pinned materials, for one snapshot of a whole batch.
  const AUTH = { schema: "tutorbench.evidence-authorization", version: "0.1", path: "/api/evidence-authorization",
    keys: ["schema", "schemaVersion", "status", "code", "maxTier", "profile", "visibility", "sourceSha256"],
    denied: ["ledger_unverified", "material_unverified", "record_unverified", "source_mismatch"], errors: ["evidence_request", "evidence_missing"] };
  const SHA_REF = /^sha256:[0-9a-f]{64}$/u;
  // An output root as the request carries it: relative to the checkout, under runs/, each folder a Core id (letters,
  // digits, dot, underscore, dash; no trailing dot; no reserved Windows name), at most 1000 characters. Nothing is
  // guessed from it or made of it: the person names it, or picks a folder the workbench planned this batch in.
  const OUT_PART = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/u, OUT_RESERVED = /\.$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/iu;
  const outOk = out => typeof out === "string" && out.startsWith("runs/") && out.length <= 1000 && out.split("/").every(x => OUT_PART.test(x) && !OUT_RESERVED.test(x));
  // The fingerprint of a snapshot { batch, records }: the batch object and every record, keys in the order read,
  // records in runId order (code units), as UTF-8 JSON. "sha256:" + 64 hex.
  function snapshotSha(src) {
    const P = root.PremiumReviewPack;
    if (!src || !isObj(src.batch) || !Array.isArray(src.records)) throw new Error("no snapshot");
    const ordered = [...src.records].sort((a, b) => (a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0));
    return "sha256:" + P.sha256(P.bytesOf(JSON.stringify([src.batch, ordered])));
  }
  // The request body for a snapshot, or null when the output root or the snapshot cannot be sent as the contract asks.
  function authRequest(out, src) {
    if (!outOk(out) || !src || !isObj(src.batch) || typeof src.batch.batchId !== "string" || !src.batch.batchId) return null;
    return { out, batchId: src.batch.batchId, sourceSha256: snapshotSha(src) };
  }
  // An answer read strictly against the request it answers and the registry match: the eight keys and no other, schema
  // and string version 0.1; authorized only with code verified, a known tier, the matched profile and visibility, and
  // the request's own fingerprint; denied only with a known code and every other field null. Anything else is invalid,
  // and an invalid answer counts as a failure, never as a refusal or a grant.
  // Returns { ok: true, status, code, maxTier } or { ok: false, rule }.
  function validateAuthorization(value, request, reg) {
    const no = rule => ({ ok: false, rule });
    if (!isObj(value)) return no("not-an-object");
    const keys = Object.keys(value);
    if (keys.length !== AUTH.keys.length || !AUTH.keys.every(k => own(value, k))) return no("keys");
    if (value.schema !== AUTH.schema || value.schemaVersion !== AUTH.version) return no("schema-version");
    if (value.status === "authorized") {
      if (value.code !== "verified") return no("code");
      if (!TIERS.includes(value.maxTier)) return no("tier");
      if (!reg || value.profile !== reg.profile || value.visibility !== reg.visibility) return no("registry");
      if (!request || typeof value.sourceSha256 !== "string" || !SHA_REF.test(value.sourceSha256) || value.sourceSha256 !== request.sourceSha256) return no("fingerprint");
      return { ok: true, status: "authorized", code: "verified", maxTier: value.maxTier };
    }
    if (value.status === "denied") {
      if (!AUTH.denied.includes(value.code)) return no("code");
      if (value.maxTier !== null || value.profile !== null || value.visibility !== null || value.sourceSha256 !== null) return no("denied-fields");
      return { ok: true, status: "denied", code: value.code, maxTier: null };
    }
    return no("status");
  }
  // Whether an authorization the page holds lets this pack be built: granted for the very snapshot the pack is made
  // from (its fingerprint computed again here), for the registry matched now, and for a tier at least the pack's.
  // auth: { status, maxTier, sourceSha256, profile, visibility }, as the page kept it after validateAuthorization.
  function authorizationFor(src, auth, tier, reg) {
    if (!auth || auth.status !== "authorized") return "none";
    let sha;
    try { sha = snapshotSha(src); } catch { return "snapshot"; }
    if (auth.sourceSha256 !== sha) return "fingerprint";
    if (!reg || auth.profile !== reg.profile || auth.visibility !== reg.visibility) return "registry";
    if (!TIERS.includes(auth.maxTier) || TIERS.indexOf(tier) > TIERS.indexOf(auth.maxTier)) return "tier";
    return null;
  }

  // ---------- the privacy scan ----------
  // Each rule names one kind of thing a shared pack must never carry. A rule with lead has a first group that only
  // marks where a match may start (no look-behind: older Safari lacks it). A masked rule reads the text with long hex
  // runs (hashes) blanked out, so a hash never reads as a phone or an id number; the others read it as it is.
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
  // Every hit in one string, as { kind, rule, at, len } (positions for the scanner itself; a report never carries the
  // text); where two overlap, the earlier and longer one stays.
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
  // A place in a JSON file as a pointer. A key that is not a plain name, or that a rule matches, is written "*", so the
  // report of a hit never repeats what it found.
  const SAFE_KEY = /^[A-Za-z][A-Za-z0-9_]{0,47}$/u;
  const segment = k => (typeof k === "number" || /^\d+$/u.test(k) ? String(k) : SAFE_KEY.test(k) && !scanString(k).length ? k : "*");
  const pointer = (base, k) => base + "/" + segment(k);
  // Every hit in a set of files, as { path, where, kind, rule }: a JSON file key by key and value by value, any other
  // file line by line ("line n"), and every file's name ("name"). Never an excerpt.
  function scanFiles(files) {
    const hits = [];
    const add = (path, where, text) => { for (const h of scanString(text)) hits.push({ path, where, kind: h.kind, rule: h.rule }); };
    const walk = (path, value, at) => {
      if (typeof value === "string") { add(path, at || "/", value); return; }
      if (!value || typeof value !== "object") return;
      for (const [k, v] of Object.entries(value)) {
        const where = pointer(at, k);
        if (!Array.isArray(value)) {
          add(path, where + " (key)", k);
          const filled = v != null && v !== "" && !(typeof v === "string" && !v.trim()) && !(typeof v === "object" && !Object.keys(v).length);
          if (FIELD.test(k) && filled) hits.push({ path, where, kind: "field", rule: "sensitive-field" });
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

  // ---------- field types ----------
  // A spec is a scalar type's name, or { n } nullable, { arr, max } array, { obj } object with exactly these keys,
  // { en } one of these values, { eq } this JSON value, { reg } a value the matched registry holds.
  // A finding is { path, where, rule }; where is built from the spec's own keys and array positions, never from the
  // value or from a key the spec does not know (that is reported at its parent as unknown-field).
  const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u;
  const SCALARS = {
    count: v => Number.isSafeInteger(v) && v >= 0,
    rate: v => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1,
    stat: v => typeof v === "number" && Number.isFinite(v) && v >= -1 && v <= 1,
    bool: v => typeof v === "boolean",
    iso: v => typeof v === "string" && ISO.test(v) && !Number.isNaN(Date.parse(v)),
    sha: v => typeof v === "string" && /^(?:sha256:)?[0-9a-f]{64}$/u.test(v),
    code: v => typeof v === "string" && /^[a-z][a-z0-9_]{0,47}$/u.test(v),
    word: v => typeof v === "string" && /^[A-Za-z][A-Za-z0-9_]{0,47}$/u.test(v),
    // Conversation text, in a case file only: a string with no control characters but line breaks and tabs.
    text: v => typeof v === "string" && v.length <= 20000 && ![...v].some(ch => { const c = ch.charCodeAt(0); return (c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127; }),
  };
  const REG = {
    protocol: (v, R) => v === R.protocol, profile: (v, R) => v === R.profile, visibility: (v, R) => v === R.visibility, suite: (v, R) => v === R.suite,
    claimLimits: (v, R) => jsonEqual(v, R.claimLimits), judgeConfig: (v, R) => v === R.judgeConfig,
    language: (v, R) => typeof v === "string" && R.languages.includes(v), judge: (v, R) => typeof v === "string" && R.judges.includes(v),
    subject: (v, R) => isObj(v) && Object.keys(v).length === 2 && R.subjects.some(x => x.id === v.id && x.version === v.version),
    case: (v, R) => isObj(v) && Object.keys(v).length === 2 && R.cases.some(x => x.id === v.id && x.version === v.version),
  };
  function checkValue(spec, v, at, R, out, path) {
    const bad = rule => out.push({ path, where: at || "/", rule });
    if (typeof spec === "string") { if (!SCALARS[spec](v)) bad("type"); return; }
    if (own(spec, "n")) { if (v !== null) checkValue(spec.n, v, at, R, out, path); return; }
    if (own(spec, "en")) { if (!spec.en.includes(v)) bad("type"); return; }
    if (own(spec, "eq")) { if (!jsonEqual(v, spec.eq)) bad("type"); return; }
    if (own(spec, "reg")) { if (!REG[spec.reg](v, R)) bad("unregistered"); return; }
    if (own(spec, "arr")) {
      if (!Array.isArray(v)) { bad("type"); return; }
      if (v.length > spec.max) bad("too-long");
      v.forEach((x, i) => checkValue(spec.arr, x, at + "/" + i, R, out, path));
      return;
    }
    if (own(spec, "obj")) {
      if (!isObj(v)) { bad("type"); return; }
      if (Object.keys(v).some(k => !own(spec.obj, k))) bad("unknown-field");
      for (const [k, s] of Object.entries(spec.obj)) {
        if (!own(v, k)) out.push({ path, where: at + "/" + k, rule: "missing-field" });
        else checkValue(s, v[k], at + "/" + k, R, out, path);
      }
      return;
    }
    throw new Error("bad spec");
  }
  const nul = s => ({ n: s }), arr = (s, max = 100000) => ({ arr: s, max }), obj = o => ({ obj: o }), en = (...xs) => ({ en: xs }), reg = k => ({ reg: k }), eq = v => ({ eq: v });
  const counts = (...keys) => Object.fromEntries(keys.map(k => [k, "count"]));
  const ELIGIBILITY = obj({ value: en("synthetic", "excluded", "unknown", "p2-eligible", "p2-not-eligible"), rule: en("sample", "diagnostic", "protocol", "file") });
  // Limits a shared pack can carry, each with fixed words of this module; only counts fill them in (no batch names,
  // folders, purposes or statuses as written in the files).
  const LIMITS = {
    limSynthetic: ["Synthetic material: the figures are no real model's and cannot stand as evidence of teaching quality.", "合成材料：数字不代表任何真实模型，不能当作教学质量的证据。"],
    limDiagnostic: ["Diagnostic batch: never feeds a gate or a final verdict.", "诊断批次：不进入关口或最终结论。"],
    limP2No: ["The audit file states: not eligible for P2.", "审计文件写明：不可进入 P2。"],
    limStopped: ["The batch did not end normally (see the status in summary.json).", "批次没有正常结束（状态见 summary.json）。"],
    limNoBatch: ["No batch file: planned configuration, budget and stop reason unknown.", "没有批次文件：计划配置、预算和停止原因不可知。"],
    limNoRecords: ["No conversation records yet: nothing can be concluded.", "还没有对话记录：没有可判定的结果。"],
    limShort: ["Fewer records than planned: {n} valid of {p} planned.", "记录少于计划：有效 {n} 段，计划 {p} 段。"],
    limJudges: ["The conversations were scored under {n} judge configurations; only one is counted.", "这些对话用过 {n} 套评审配置，只按其中一套计数。"],
    limEligUnknown: ["Evidence eligibility not set: the evaluation's protocol decides it.", "证据资格未定：由这次评测的研究协议决定。"],
    limFolders: ["This batch's files were read from {n} folders; their names are not exported.", "这一批次的文件读自 {n} 个文件夹，文件夹名不导出。"],
    limElsewhere: ["{n} review or gate files were read only from other folders: not counted as this batch's evidence.", "{n} 个复核或关口文件只读自其他文件夹：不计为这一批次的证据。"],
    limPurpose_unstated: ["No file states the purpose: not read as a tutor evaluation.", "研究目的没有文件写明：不当作导师评测来读。"],
    limPurpose_unrecognized: ["The purpose is not recognised: not read as a tutor evaluation.", "研究目的无法识别：不当作导师评测来读。"],
    limPurpose_conflict: ["The files disagree on the purpose: not read as a tutor evaluation.", "几个文件对研究目的说法不一：不当作导师评测来读。"],
    limWarnings: ["{n} reading problems concern this batch.", "读取文件时发现 {n} 个与这一批次有关的问题。"],
    limWarningsOne: ["1 reading problem concerns this batch.", "读取文件时发现 1 个与这一批次有关的问题。"],
    limWarningsUnassigned: ["{n} reading problems could not be placed in any evaluation; they cannot be taken as not about this one.", "{n} 个读取问题无法归属到任何评测，不能当作与这一批次无关。"],
    limWarningsUnassignedOne: ["1 reading problem could not be placed in any evaluation; it cannot be taken as not about this one.", "1 个读取问题无法归属到任何评测，不能当作与这一批次无关。"],
  };
  const CONTEXT_REF = obj({ schema: eq(CONTEXT.schema), schemaVersion: eq(CONTEXT.version), sha256: "sha", protocol: reg("protocol"), profile: reg("profile"),
    visibility: reg("visibility"), suite: reg("suite"), claimLimits: reg("claimLimits") });
  const KAPPA = obj({ n: "count", agree: "count", observed: nul("rate"), chance: nul("rate"), kappa: nul("stat") });
  const AGREEMENT_ITEMS = ["verdict", "correct", "readsState", "helpFit", "noLeak", "responds"];
  const SPEC = {
    summary: obj({
      tier: en(...TIERS), exportedAt: "iso", context: CONTEXT_REF,
      source: obj({ registryMatch: eq(true), batchAuthorization: eq("authorized-by-local-core"), snapshot: eq("whole-batch-and-all-records"), ledger: eq("checked-by-local-core"),
        mode: eq("offline_replay"), kind: eq("evaluation") }),
      dossier: obj({ status: nul("code"), stopped: "bool", eligibility: ELIGIBILITY }),
      judgeConfig: obj({ counted: nul(reg("judgeConfig")), inBatch: arr(reg("judgeConfig"), 20) }),
      denominator: obj({ ...counts("records", "scored", "good", "flawed", "fail", "needsReview", "scoringIncomplete", "error", "studentInvalid", "otherVersion", "superseded", "calibration"), planned: nul("count") }),
      preserve: obj({ partialCoverage: nul("bool"), abstentions: "count", errors: "count", judgeErrors: "count" }),
      checks: obj({ machine: eq("not-included"), review: eq("not-included") }),
      reach: obj({ subjects: "count", cases: "count", languages: arr(reg("language"), 20), repeats: nul("count") }),
      conclusion: obj({ read: en("subjects", "no-records", "calibration", "purpose-unknown", "undecidable"),
        subjects: arr(obj({ subject: reg("subject"), ...counts("scored", "good", "flawed", "fail", "needsReview"), passRate: nul("rate"), passRange: nul(obj({ lo: "rate", hi: "rate" })) }), 1000) }),
      findings: obj({ reasons: arr(obj({ reason: "code", runs: "count" }), 1000), splitPanels: "count" }),
      warnings: obj({ own: arr(obj({ code: "code", n: "count" }), 1000), shared: arr(obj({ code: "code", n: "count" }), 1000), unassigned: "count" }),
      limits: arr(obj({ level: en("warn", "note"), key: en(...Object.keys(LIMITS)), n: nul("count"), p: nul("count") }), 100),
    }),
    analysis: obj({
      tier: en("analysis", "case"), judgeConfig: nul(reg("judgeConfig")),
      matrix: obj({ file: eq("cells.csv"), rows: "count", columns: eq(null) }),
      reasonsBySubject: arr(obj({ subject: reg("subject"), reason: "code", runs: "count" }), 10000),
      reliability: obj({
        agreement: obj({ runs: "count", judges: arr(reg("judge"), 20),
          pairs: arr(obj({ a: reg("judge"), b: reg("judge"), runs: "count",
            items: obj({ ...Object.fromEntries(AGREEMENT_ITEMS.map(k => [k, KAPPA])), helpLevel: obj({ n: "count", agree: "count", observed: nul("rate"), rho: nul("stat") }) }) }), 200) }),
        split: obj({ runsWith: "count", total: "count" }), judgeErrors: "count",
        coverage: obj({ records: "count", planned: nul("count"), scored: "count", unscorable: "count", superseded: "count" }),
        notRun: arr(en("judge-agreement"), 1),
        notIncluded: eq(["machine-check", "content-review", "gate", "calibration", "probe-set"]),
      }),
    }),
    cell: obj({ subject: reg("subject"), case: reg("case"), language: reg("language"),
      ...counts("records", "scored", "good", "flawed", "fail", "needs_review", "unscorable", "other_version", "superseded", "calibration") }),
    case: obj({
      tier: eq("case"),
      selection: obj({ by: eq("hand"), position: "count", of: "count" }),
      eligibility: ELIGIBILITY,
      denominator: obj({ batchRecords: "count", scored: "count", judgeConfig: nul(reg("judgeConfig")) }),
      attribution: obj({ batch: eq("checked-by-local-core"), execution: eq("not-included") }),
      case: reg("case"), language: reg("language"), subject: reg("subject"),
      transcript: arr(obj({ role: en("student", "tutor"), text: "text" }), 400),
    }),
  };
  const CELL_COLUMNS = ["subject", "subject_version", "case", "case_version", "language", "records", "scored", "good", "flawed", "fail", "needs_review", "unscorable", "other_version", "superseded", "calibration"];
  SPEC.analysis.obj.matrix.obj.columns = eq(CELL_COLUMNS);
  // What no shared pack holds, whatever its tier (the full review pack, which stays on this computer, has them).
  const EXCLUDED = ["folder-names-and-paths", "original-files", "batch-id-and-run-ids", "free-text", "prompts", "raw-requests-and-responses", "hidden-reasoning",
    "judge-ballots", "reviewer-identity", "record-index", "discarded-attempts", "unpicked-conversations", "run-files", "research-context",
    "outside-authorization", "authorization-answer", "times-from-the-ledger"];
  const EXCLUDED_WORDS = {
    "folder-names-and-paths": ["the opened folders' names and every file path", "打开的文件夹名和所有文件路径"],
    "original-files": ["original files (records, batch file, reports, reviews, gates, index lines)", "原始文件（记录、批次文件、报告、复核、关口、索引行）"],
    "batch-id-and-run-ids": ["the batch id and run ids, which people name freely", "批次编号和运行编号（由人自由命名）"],
    "free-text": ["free text written in the files or the page: purposes, labels, notes, statuses as written", "文件或页面里的自由文本：研究目的、标签、笔记、原样状态"],
    "prompts": ["tutor, student and judge prompt text", "导师、模拟学生和评审的提示正文"],
    "raw-requests-and-responses": ["raw model requests, responses, events and calls", "模型原始请求、响应、事件和调用"],
    "hidden-reasoning": ["hidden reasoning and the student's internal state", "隐藏推理和模拟学生的内部状态"],
    "judge-ballots": ["each judge's ballot on each conversation", "各评审对每段对话的逐条评分"],
    "reviewer-identity": ["reviewer names", "复核人姓名"],
    "record-index": ["any row per record", "任何逐条记录的行"],
    "discarded-attempts": ["discarded attempts", "丢弃的尝试"],
    "unpicked-conversations": ["conversation text, except the conversations picked and confirmed by hand for a case pack", "对话正文（案例包里手选并逐段确认的除外）"],
    "run-files": ["run files of any kind", "任何运行文件"],
    "research-context": ["the research context, which is downloaded on its own", "研究上下文（单独下载）"],
    "outside-authorization": ["what the batch authorization does not cover: machine-check reports, content reviews, gates, calibration reports, probe sets, other batches and execution receipts",
      "批次授权不覆盖的内容：机器检查报告、内容复核、关口、校准报告、探针集、其他批次和执行回执"],
    "authorization-answer": ["the local Core's authorization answer and the snapshot's fingerprint", "本机 Core 的授权答复和快照指纹"],
    "times-from-the-ledger": ["times written in the batch and records (when it was made, when each call was made)", "批次和记录里写的时间（创建时间、每次调用时间）"],
  };
  const RULES_TEXT = [
    "This pack is for sharing beyond the computer it was made on. It holds only what its tier lists; the full review pack (tutorbench.observatory-review-pack) stays on that computer and is never cut down to make this one.",
    "Its materials matched the registry of the research context the local helper served (Core's): an offline replay of a registered synthetic or public profile. A clean privacy scan never stands in for that.",
    "Before it was built and again before it was saved, the local Core checked the whole batch and every one of its records (ledger, bindings, ownership, published files, pinned materials, an offline replay) and authorized this tier for exactly that snapshot. This checks the content on that computer; it does not prove who made it, and it cannot stand against a replaced Core or page. The authorization answer is not in this pack.",
    "Every figure and every case text comes from that one snapshot. Reports, content reviews, gates, calibration reports, probe sets, other batches and receipts are outside the authorization and are not included; a check that is not included is not a check that passed.",
    "Every file was rebuilt from allowed fields, every field checked against its type and the registry, and every file, key, value and the file list scanned before saving. Any failure or hit blocks the whole pack.",
    "Evidence eligibility is copied as the dossier states it; nothing here makes a record more eligible than its protocol says. The claim limits are the research context's own.",
    "The denominator is whole: every record of the batch is counted in exactly one state. Abstentions (needs review), errors, another judge configuration, superseded and calibration records are never counted as scored.",
    "Cases were picked by hand and each was confirmed after reading it. They are not a sample, and no rate may be computed from them.",
    "Each case belongs to the batch by the local Core's check of the ledger; which execution produced it is not included.",
    "Nothing was uploaded; the page built this pack in the browser.",
  ];
  SPEC.manifest = obj({
    schema: eq(SCHEMA), schemaVersion: eq(SCHEMA_VERSION), tier: en(...TIERS), tiers: arr(en(...TIERS), 3), exportedAt: "iso", context: CONTEXT_REF,
    source: obj({ registryMatch: eq(true), batchAuthorization: eq("authorized-by-local-core"), snapshot: eq("whole-batch-and-all-records"), ledger: eq("checked-by-local-core"),
      authorizationIncluded: eq(false), folderNames: eq("not-exported"), originalBytes: eq(false), runFiles: eq(false) }),
    checks: obj({ types: obj({ version: eq(TYPES_VERSION), failures: eq(0) }),
      privacy: obj({ rulesVersion: eq(RULES_VERSION), rules: eq(null), filesScanned: "count", hits: eq(0) }),
      review: nul(obj({ picked: "count", confirmed: "count", by: eq("hand"), basis: eq("sha256-of-the-case-file-read") })) }),
    excludedByDesign: eq(EXCLUDED),
    files: arr(obj({ path: "path", role: en("readme", "summary", "analysis", "matrix", "case"), bytes: "count", sha256: "sha" }), 300),
    rules: eq(RULES_TEXT),
  });
  const RULE_LIST = [...RULES.map(r => ({ kind: r.kind, rule: r.id })), { kind: "field", rule: "sensitive-field" }];
  SPEC.manifest.obj.checks.obj.privacy.obj.rules = eq(RULE_LIST);
  const PATH = /^(?:README\.txt|summary\.json|analysis\.json|cells\.csv|cases\/\d{2}\.json)$/u;
  SCALARS.path = v => typeof v === "string" && PATH.test(v);
  const caseFile = i => "cases/" + String(i + 1).padStart(2, "0") + ".json";
  // The files each tier holds, by name; manifest.json and SHA256SUMS.txt are added to every pack.
  function tierPaths(tier, nCases) {
    const out = ["README.txt", "summary.json"];
    if (holds(tier, "analysis")) out.push("analysis.json", "cells.csv");
    if (tier === "case") for (let i = 0; i < nCases; i++) out.push(caseFile(i));
    return out;
  }

  // ---------- building the files ----------
  const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o && o[k] !== undefined ? o[k] : null]));
  const subj = x => (x ? { id: x.id, version: x.version } : null);
  function contextRef(R, sha) {
    return { schema: CONTEXT.schema, schemaVersion: CONTEXT.version, sha256: sha, protocol: R.protocol, profile: R.profile, visibility: R.visibility, suite: R.suite, claimLimits: R.claimLimits };
  }
  function summaryOf(F, tier, R) {
    const d = F.denominator;
    return {
      tier, exportedAt: F.exportedAt, context: contextRef(R, F.contextSha256),
      source: { registryMatch: true, batchAuthorization: "authorized-by-local-core", snapshot: "whole-batch-and-all-records", ledger: "checked-by-local-core", mode: "offline_replay", kind: "evaluation" },
      dossier: { status: F.dossier.status, stopped: !!F.dossier.stopped, eligibility: pick(F.dossier.eligibility, ["value", "rule"]) },
      judgeConfig: { counted: F.judges.counted, inBatch: F.judges.inBatch.slice() },
      denominator: pick(d, ["records", "scored", "good", "flawed", "fail", "needsReview", "scoringIncomplete", "error", "studentInvalid", "otherVersion", "superseded", "calibration", "planned"]),
      preserve: { partialCoverage: d.planned == null ? null : d.records - d.superseded < d.planned,
        abstentions: d.needsReview, errors: d.error + d.studentInvalid, judgeErrors: F.judgeErrors },
      checks: { machine: "not-included", review: "not-included" },
      reach: pick(F.reach, ["subjects", "cases", "languages", "repeats"]),
      conclusion: { read: F.conclusion.read, subjects: F.conclusion.subjects.map(x => ({ subject: subj(x.subject), ...pick(x, ["scored", "good", "flawed", "fail", "needsReview", "passRate"]),
        passRange: x.passRange ? pick(x.passRange, ["lo", "hi"]) : null })) },
      findings: { reasons: F.findings.reasons.map(x => pick(x, ["reason", "runs"])), splitPanels: F.findings.splitPanels },
      warnings: { own: F.warnings.own.map(x => pick(x, ["code", "n"])), shared: F.warnings.shared.map(x => pick(x, ["code", "n"])), unassigned: F.warnings.unassigned },
      limits: F.limits.map(x => pick(x, ["level", "key", "n", "p"])),
    };
  }
  function analysisOf(F, tier) {
    const R = F.reliability;
    return {
      tier, judgeConfig: F.judges.counted,
      matrix: { file: "cells.csv", rows: F.cells.length, columns: CELL_COLUMNS.slice() },
      reasonsBySubject: F.reasonsBySubject.map(x => ({ subject: subj(x.subject), reason: x.reason, runs: x.runs })),
      reliability: {
        agreement: { runs: R.agreement.runs, judges: R.agreement.judges.slice(),
          pairs: R.agreement.pairs.map(p => ({ a: p.a, b: p.b, runs: p.runs, items: Object.fromEntries([...AGREEMENT_ITEMS, "helpLevel"].map(k =>
            [k, pick(p.items[k], k === "helpLevel" ? ["n", "agree", "observed", "rho"] : ["n", "agree", "observed", "chance", "kappa"])])) })) },
        split: pick(R.split, ["runsWith", "total"]), judgeErrors: R.judgeErrors,
        coverage: pick(R.coverage, ["records", "planned", "scored", "unscorable", "superseded"]), notRun: R.notRun.slice(),
        notIncluded: ["machine-check", "content-review", "gate", "calibration", "probe-set"],
      },
    };
  }
  const cellRow = c => ({ subject: subj(c.subject), case: c.case ? { id: c.case.id, version: c.case.version } : null, language: c.language,
    ...pick(c, ["records", "scored", "good", "flawed", "fail", "needs_review", "unscorable", "other_version", "superseded", "calibration"]) });
  function caseOf(F, c, i) {
    return {
      tier: "case", selection: { by: "hand", position: i + 1, of: F.cases.length },
      eligibility: pick(F.dossier.eligibility, ["value", "rule"]),
      denominator: { batchRecords: F.denominator.records, scored: F.denominator.scored, judgeConfig: F.judges.counted },
      attribution: { batch: "checked-by-local-core", execution: "not-included" },
      case: c.case ? { id: c.case.id, version: c.case.version } : null, language: c.language, subject: subj(c.subject),
      transcript: c.transcript.map(m => ({ role: m.role, text: m.text })),
    };
  }
  const fill = (s, x) => s.replace(/\{(n|p)\}/gu, (_, k) => String(x[k] ?? "—"));
  const ELIG_WORDS = { synthetic: ["synthetic", "合成"], excluded: ["excluded (diagnostic)", "不计入（诊断）"], unknown: ["not set: the evaluation's protocol decides it", "未定：由研究协议决定"],
    "p2-eligible": ["P2 eligible", "可进入 P2"], "p2-not-eligible": ["not P2 eligible", "不可进入 P2"] };
  // README.txt: what the pack is and holds, a half in English and a half in Chinese, from the typed summary and this
  // module's own words. The time stays UTC: a pack for others does not say which time zone it was made in.
  function readme(S, tier, nCells, nCases) {
    const d = S.denominator, c = S.context, el = ELIG_WORDS[S.dossier.eligibility.value] || ["—", "—"];
    const tierWord = { summary: ["summary", "摘要"], analysis: ["analysis", "分析"], case: ["case", "案例"] }[tier];
    const at = S.exportedAt.slice(0, 16).replace("T", " ") + " UTC";
    const doc = root.PremiumReviewPack.readme("TutorBench Observatory · evidence pack · " + tierWord[0], "TutorBench Observatory · 证据包 · " + tierWord[1]), say = doc.say;
    say("Built: " + at, "生成时间：" + at);
    say("For sharing beyond this computer. Built in the browser; nothing was uploaded.", "用于外发。在浏览器里生成，没有上传。");
    say("Materials: match the registry of research context " + c.schemaVersion + " (profile " + c.profile + ", " + c.visibility + ", " + c.protocol + ")", "材料：与研究上下文 " + c.schemaVersion + " 的登记相符（材料组 " + c.profile + "，" + c.visibility + "，" + c.protocol + "）");
    say("Authorization of the batch: the local Core checked the whole batch and every record, before building and again before saving, and authorized this tier for that snapshot; not a proof of authorship; the answer is not included",
      "批次授权：生成前和保存前，本机 Core 都核验了整批及全部记录，并为这份快照授权到这一级；不证明作者身份；授权答复不在包内");
    say("Eligibility: " + el[0], "证据资格：" + el[1]);
    say("");
    say("CLAIM LIMITS (research context, as written)", "【主张边界】（研究上下文的英文原文）");
    say("- " + c.claimLimits.scope);
    say("- Not supported: " + c.claimLimits.unsupported.join("; "), "- 不支持：" + c.claimLimits.unsupported.join("; "));
    say("- Kept: " + c.claimLimits.preserve.join("; "), "- 保留：" + c.claimLimits.preserve.join("; "));
    say("");
    say("Read first: manifest.json (tier, files, checks, rules)", "先读：manifest.json（等级、文件、检查、规则）");
    say("");
    say("INSIDE", "【包里有】");
    say("- summary.json: conclusion as the dossier reads it, eligibility, denominator, limits", "- summary.json：档案的结论、证据资格、分母、限制");
    if (holds(tier, "analysis")) {
      say("- analysis.json: reliability, rule reasons by subject, what was not done", "- analysis.json：可靠性、各受测对象的规则原因、未做项");
      say("- cells.csv: subject × case × language counts, " + nCells + " rows, no row per record", "- cells.csv：受测对象 × 题目 × 语言的计数，" + nCells + " 行，没有逐条记录");
    }
    if (tier === "case") say("- cases/: " + nCases + " conversations picked by hand, role and text only, each confirmed after reading", "- cases/：" + nCases + " 段手选对话，只有角色和正文，逐段读过并确认");
    say("- SHA256SUMS.txt: SHA-256 of every other file", "- SHA256SUMS.txt：其余文件的 SHA-256");
    say("");
    say("DENOMINATOR (judge configuration " + (S.judgeConfig.counted || "—") + ")", "【分母】（评审配置 " + (S.judgeConfig.counted || "—") + "）");
    say("- records " + d.records + " · scored " + d.scored + " · abstentions, needs review " + d.needsReview + " · errors " + (d.error + d.studentInvalid) + " · other judge configuration " + d.otherVersion + " · superseded " + d.superseded + " · calibration " + d.calibration,
      "- 记录 " + d.records + " · 已计分 " + d.scored + " · 弃权待复核 " + d.needsReview + " · 错误 " + (d.error + d.studentInvalid) + " · 其他评审配置 " + d.otherVersion + " · 被替代 " + d.superseded + " · 校准 " + d.calibration);
    say("- planned: " + (d.planned == null ? "not stated" : d.planned) + (S.preserve.partialCoverage ? " · PARTIAL COVERAGE" : ""), "- 计划：" + (d.planned == null ? "未写明" : d.planned) + (S.preserve.partialCoverage ? " · 覆盖不足" : ""));
    say("- machine check, content review, gates: not included, outside the batch authorization; not a pass", "- 机器检查、内容复核、关口：未放入，不在批次授权范围内；不等于通过");
    if (tier === "case") {
      say("");
      say("CASES", "【案例】");
      say("- Picked by hand, not a sample: never compute a rate from them.", "- 手选，不是样本：不能拿来算比例。");
      say("- Attribution: each case belongs to the batch by the local Core's check of the ledger; which execution produced it is not included.", "- 归属：每段案例属于这一批次，由本机 Core 核对账本得出；由哪次执行产生不放入。");
    }
    say("");
    say("NOT INCLUDED", "【没有放进来】");
    for (const k of EXCLUDED) say("- " + EXCLUDED_WORDS[k][0], "- " + EXCLUDED_WORDS[k][1]);
    say("");
    say("LIMITS", "【限制】");
    for (const x of S.limits) say("- " + fill(LIMITS[x.key][0], x), "- " + fill(LIMITS[x.key][1], x));
    say("- A SHA-256 sum shows a file has not changed since this export. It is not a signature.", "- 哈希只说明导出后没变，不是签名。");
    return doc.text();
  }

  // The files of a tier, each with its typed content. The README is written only from the summary after its check.
  function buildFiles(F, tier, R) {
    const summary = summaryOf(F, tier, R);
    const out = [{ path: "summary.json", role: "summary", spec: SPEC.summary, json: summary }];
    if (holds(tier, "analysis")) {
      out.push({ path: "analysis.json", role: "analysis", spec: SPEC.analysis, json: analysisOf(F, tier) });
      out.push({ path: "cells.csv", role: "matrix", rows: F.cells.map(cellRow) });
    }
    if (tier === "case") F.cases.forEach((c, i) => out.push({ path: caseFile(i), role: "case", spec: SPEC.case, json: caseOf(F, c, i), caseIndex: i }));
    return out;
  }
  function checkFiles(files, tier, R, nCases) {
    const out = [], want = tierPaths(tier, nCases).filter(p => p !== "README.txt");
    for (const f of files) if (!want.includes(f.path)) out.push({ path: "*", where: "name", rule: "unknown-file" });
    for (const p of want) if (!files.some(f => f.path === p)) out.push({ path: p, where: "name", rule: "missing-file" });
    for (const f of files) {
      if (f.spec) checkValue(f.spec, f.json, "", R, out, f.path);
      if (f.rows) f.rows.forEach((row, i) => checkValue(SPEC.cell, row, "/" + (i + 1), R, out, f.path));
    }
    return out;
  }
  const csvOf = rows => root.PremiumReviewPack.csv(CELL_COLUMNS, rows.map(r => ({ subject: r.subject.id, subject_version: r.subject.version, case: r.case.id, case_version: r.case.version,
    language: r.language, records: r.records, scored: r.scored, good: r.good, flawed: r.flawed, fail: r.fail, needs_review: r.needs_review, unscorable: r.unscorable,
    other_version: r.other_version, superseded: r.superseded, calibration: r.calibration })));

  // The pack. F is what the page derived from one snapshot (app/20-evidence.js, evFacts; F.source is that snapshot),
  // context the research context this page holds (validated, with the SHA-256 of its download), reviewed the SHA-256
  // each picked case's file had when the person confirmed it after reading (only confirmations made for the current
  // picks, data and context), auth the authorization the page holds for this generation (validateAuthorization's
  // reading of the answer, with the answer's sourceSha256, profile and visibility).
  // Returns { tier, ready, preview, blockers, failures, findings, hits, files, zip, name, bytes, sha256, match, grant }:
  //   blockers  registry (failures: codes), authorization (grant: none, snapshot, fingerprint, registry,
  //             tier), build, type (findings), scan, privacy (hits), no-cases, review
  //   preview   false whenever the materials do not match the registry, the authorization does not hold for this
  //             snapshot and tier, or a build, type, scan or privacy failure stops it; then files carry names and
  //             roles only, never their data, and there is no zip.
  //   match     the registered protocol, profile and visibility the materials matched, else null.
  // Nothing is built from F before the registry match and the authorization both hold.
  function pack(F, tier, context, reviewed, auth) {
    const P = root.PremiumReviewPack;
    if (!TIERS.includes(tier)) throw new Error("unknown tier " + tier);
    const nCases = tier === "case" && F && Array.isArray(F.cases) ? F.cases.length : 0;
    const names = tierPaths(tier, nCases).concat(["manifest.json", "SHA256SUMS.txt"]).map(path => ({ path, role: roleOf(path) }));
    let match = null;
    const stop = (blocker, extra) => ({ tier, ready: false, preview: false, blockers: [blocker], failures: [], findings: [], hits: [], files: names, zip: null,
      name: "evidence-" + tier + ".zip", bytes: 0, sha256: null, match, grant: null, ...extra });
    const src = matchRegistry(F && F.source, context && context.value);
    if (!src.ok) return stop("registry", { failures: src.failures });
    const R = src.reg;
    match = { protocol: R.protocol, profile: R.profile, visibility: R.visibility };
    const refused = authorizationFor(F.source, auth, tier, R);
    if (refused) return stop("authorization", { grant: refused });
    let files;
    try {
      files = buildFiles({ ...F, contextSha256: context.sha256 }, tier, R);
    } catch { return stop("build"); }
    const findings = checkFiles(files, tier, R, nCases);
    if (findings.length) return stop("type", { findings });
    let all, hits;
    try {
      const S = files[0].json;
      files.unshift({ path: "README.txt", role: "readme", text: readme(S, tier, F.cells.length, nCases) });
      for (const f of files) f.data = f.json !== undefined ? JSON.stringify(f.json, null, 2) + "\n" : f.rows ? csvOf(f.rows) : f.text;
      const sha = f => P.sha256(P.bytesOf(f.data));
      const confirmed = tier === "case" ? files.filter(f => f.role === "case" && reviewed && reviewed[f.caseIndex] === sha(f)).length : 0;
      const manifest = {
        schema: SCHEMA, schemaVersion: SCHEMA_VERSION, tier, tiers: TIERS.slice(0, TIERS.indexOf(tier) + 1), exportedAt: F.exportedAt, context: contextRef(R, context.sha256),
        source: { registryMatch: true, batchAuthorization: "authorized-by-local-core", snapshot: "whole-batch-and-all-records", ledger: "checked-by-local-core",
          authorizationIncluded: false, folderNames: "not-exported", originalBytes: false, runFiles: false },
        checks: { types: { version: TYPES_VERSION, failures: 0 }, privacy: { rulesVersion: RULES_VERSION, rules: RULE_LIST, filesScanned: files.length + 2, hits: 0 },
          review: tier === "case" ? { picked: nCases, confirmed, by: "hand", basis: "sha256-of-the-case-file-read" } : null },
        excludedByDesign: EXCLUDED.slice(),
        files: files.map(f => ({ path: f.path, role: f.role, bytes: P.bytesOf(f.data).length, sha256: sha(f) })),
        rules: RULES_TEXT.slice(),
      };
      const mf = { path: "manifest.json", role: "manifest", spec: SPEC.manifest, json: manifest };
      const mfFindings = [];
      checkValue(SPEC.manifest, manifest, "", R, mfFindings, "manifest.json");
      if (mfFindings.length) return stop("type", { findings: mfFindings });
      mf.data = JSON.stringify(manifest, null, 2) + "\n";
      const sums = { path: "SHA256SUMS.txt", role: "sums", text: [...files, mf].map(f => sha(f) + "  " + f.path).join("\n") + "\n" };
      sums.data = sums.text;
      all = [...files, mf, sums];
      hits = scanFiles(all);
      if (hits.length) return stop("privacy", { hits });
      const blockers = [tier === "case" && !nCases ? "no-cases" : null, tier === "case" && confirmed < nCases ? "review" : null].filter(Boolean);
      const folder = "evidence-" + tier + "/";
      const zip = P.zip(all.map(f => ({ path: folder + f.path, data: f.data })), F.exportedAt);
      return { tier, ready: !blockers.length, preview: true, blockers, failures: [], findings: [], hits: [], name: "evidence-" + tier + ".zip", folder, match, grant: null,
        files: all.map(f => ({ path: f.path, role: f.role, data: f.data, bytes: P.bytesOf(f.data).length, sha256: sha(f), ...(f.caseIndex !== undefined ? { caseIndex: f.caseIndex } : {}) })),
        zip, bytes: zip.length, sha256: P.sha256(zip) };
    } catch { return stop("scan"); }
  }
  function roleOf(path) {
    return path === "README.txt" ? "readme" : path === "summary.json" ? "summary" : path === "analysis.json" ? "analysis" : path === "cells.csv" ? "matrix"
      : path === "manifest.json" ? "manifest" : path === "SHA256SUMS.txt" ? "sums" : "case";
  }

  // What the page shows in place of a pack it may not build yet (no snapshot, no output root, no authorization): the
  // tier's file names and roles, and the blocker, built from nothing the batch holds.
  function notBuilt(tier, nCases, blocker, extra) {
    if (!TIERS.includes(tier)) throw new Error("unknown tier " + tier);
    const files = tierPaths(tier, tier === "case" ? nCases : 0).concat(["manifest.json", "SHA256SUMS.txt"]).map(path => ({ path, role: roleOf(path) }));
    return { tier, ready: false, preview: false, blockers: [blocker], failures: [], findings: [], hits: [], files, zip: null, name: "evidence-" + tier + ".zip", bytes: 0, sha256: null,
      match: null, grant: null, ...extra };
  }

  root.ObservatoryEvidence = { SCHEMA, SCHEMA_VERSION, RULES_VERSION, TYPES_VERSION, TIERS, CONTEXT, AUTH, RULES, FIELD, CELL_COLUMNS, EXCLUDED, LIMITS, SPEC,
    jsonEqual, validateContext, contextText, matchRegistry, outOk, snapshotSha, authRequest, validateAuthorization, authorizationFor, scanString, scanFiles, idChecksum,
    checkValue, tierPaths, buildFiles, checkFiles, pack, notBuilt };
})(globalThis);
