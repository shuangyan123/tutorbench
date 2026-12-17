// MOCK, not Core (OBS-002 B5-B). A stand-in for the spec check and spec compile that Codex will build into Core and
// the helper (SPEC-IMPORT-INTERFACES.zh-CN.md, S1 and S2), so the import view can be designed and tried before that
// contract exists. It runs in Node, beside the helper, never in the browser: the page checks nothing itself.
//
// Every answer it gives says so (mock: true, ids starting "mock-"), and the page stamps each one "mock". Its rules
// are a sketch of what a check could look at, written for the synthetic examples in this folder; they are not a
// method, not Core's rules and not a promise of what Core will check. Compiling writes a premium config through the
// helper's own POST /api/write-config (so Core's config validator still decides) and reads card versions with Core's
// own materials reader (dist/src/premium/materials.js); the plan after that is Core's real plan.
//
// mark: false gives the same answers without the mock stamp. Only the browser tests use it, to follow the import into
// the B4 confirmation as a real compile would (a compile marked mock never reaches a confirmation).
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { existsSync, lstatSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

export const SPEC_SCHEMA = "tutorbench.evaluation-spec";
export const SPEC_VERSION = "0.1-proposal";
const MAX_TEXT = 256 * 1024;
const LANGS = ["en", "zh-CN"];
const KNOWN_TOP = new Set(["schema", "schemaVersion", "title", "drafter", "question", "claims", "models", "cases", "scoring", "budget", "execution"]);
// Fields a spec may carry but that never act: a spec gives no permission to run and no evidence eligibility.
const AUTH_KEYS = /^(authori[sz]e|authori[sz]ation|approve|approved|execute|autorun|autoRun|runNow)$/u;
const ELIG_KEYS = /^(eligibility|evidence|qualification|qualified|researchEvidence|evidenceGrade)$/u;
// Claims about what a learner gains, which a simulated-dialogue protocol does not observe.
const CONSTRUCT = /learning outcome|learn(s|ed)? (better|more)|test scores?|grades? improve|学习效果|学会|成绩|提分|掌握程度/iu;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/u;

const sha = text => "sha256:" + createHash("sha256").update(text, "utf8").digest("hex");
const ptr = parts => parts.map(p => "/" + String(p).replace(/~/gu, "~0").replace(/\//gu, "~1")).join("");
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const inside = (root, p) => {
  if (typeof p !== "string" || !p || isAbsolute(p) || p.includes("\0")) return null;
  const full = resolve(root, p), rel = relative(root, full);
  return rel && !rel.startsWith("..") && !isAbsolute(rel) && !rel.split(sep).includes("..") ? full : null;
};

async function coreMaterials(root) {
  const p = join(root, "dist", "src", "premium", "materials.js");
  return existsSync(p) ? import(pathToFileURL(p).href) : null;
}

// Where a JSON text stops being JSON, as a line and column (1-based): a small scan, since V8's message does not always
// say. Only for the parse finding's place; JSON.parse decides whether it parses.
function parseSpot(text) {
  let i = 0;
  const ws = () => { while (i < text.length && " \t\n\r".includes(text[i])) i++; };
  const fail = () => { throw i; };
  const lit = w => { if (text.startsWith(w, i)) i += w.length; else fail(); };
  const str = () => {
    i++;
    while (i < text.length && text[i] !== '"') { if (text[i] === "\\") i++; else if (text[i] < " ") fail(); i++; }
    if (text[i] !== '"') fail();
    i++;
  };
  const num = () => { const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/u.exec(text.slice(i)); if (!m) fail(); i += m[0].length; };
  const val = () => {
    ws();
    const ch = text[i];
    if (ch === "{") {
      i++; ws();
      if (text[i] === "}") { i++; return; }
      for (;;) { ws(); if (text[i] !== '"') fail(); str(); ws(); if (text[i] !== ":") fail(); i++; val(); ws(); if (text[i] === ",") { i++; continue; } if (text[i] === "}") { i++; return; } fail(); }
    }
    if (ch === "[") {
      i++; ws();
      if (text[i] === "]") { i++; return; }
      for (;;) { val(); ws(); if (text[i] === ",") { i++; continue; } if (text[i] === "]") { i++; return; } fail(); }
    }
    if (ch === '"') return str();
    if (ch === "t") return lit("true");
    if (ch === "f") return lit("false");
    if (ch === "n") return lit("null");
    return num();
  };
  let at = text.length;
  try { val(); ws(); if (i < text.length) fail(); } catch (e) { at = typeof e === "number" ? e : i; }
  const before = text.slice(0, at).split("\n");
  return { line: before.length, column: before[before.length - 1].length + 1 };
}

/** The mock check of one spec text. Deterministic: the same text over the same checkout gives the same findings. */
export async function checkSpec(text, { root }) {
  const findings = [];
  const add = (severity, code, path, params) => findings.push({ severity, code, path, ...(params ? { params } : {}) });
  const specSha256 = sha(text);
  let spec;
  try { spec = JSON.parse(text); } catch {
    findings.push({ severity: "block", code: "spec.parse", path: "", ...parseSpot(text) });
    return { specSha256, schema: null, schemaVersion: null, status: "block", findings, compilable: false };
  }
  if (!isObj(spec)) {
    add("block", "spec.not_object", "");
    return { specSha256, schema: null, schemaVersion: null, status: "block", findings, compilable: false };
  }
  const core = await coreMaterials(root);
  const sectionBad = new Set();
  const bad = (code, parts, params) => { add("block", code, ptr(parts), params); sectionBad.add(parts[0]); };
  const warn = (code, parts, params) => { add("warn", code, ptr(parts), params); sectionBad.add(parts[0]); };

  if (spec.schema !== SPEC_SCHEMA) bad("spec.schema", ["schema"], { want: SPEC_SCHEMA });
  else if (spec.schemaVersion !== SPEC_VERSION) bad("spec.schema_version", ["schemaVersion"], { want: SPEC_VERSION });
  for (const k of Object.keys(spec)) if (!KNOWN_TOP.has(k) && !AUTH_KEYS.test(k) && !ELIG_KEYS.test(k)) warn("spec.unknown_field", [k]);
  // Authorization and eligibility fields, wherever they sit, are said and ignored.
  const walk = (v, parts) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...parts, i]));
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) {
      if (AUTH_KEYS.test(k)) warn("spec.ignored_authorization", [...parts, k]);
      else if (ELIG_KEYS.test(k)) warn("spec.ignored_eligibility", [...parts, k]);
      else walk(x, [...parts, k]);
    }
  };
  walk(spec, []);

  // The question and what it may conclude.
  if (typeof spec.question !== "string" || !spec.question.trim()) bad("spec.required", ["question"]);
  if (spec.claims !== undefined) {
    if (!Array.isArray(spec.claims)) bad("spec.type_list", ["claims"]);
    else spec.claims.forEach((c, i) => { if (typeof c === "string" && CONSTRUCT.test(c)) warn("spec.claim_construct", ["claims", i]); });
  }

  // Models: tutors with pinned versions, a student apart from them, three judges from three developers.
  const m = isObj(spec.models) ? spec.models : null;
  if (!m) bad("spec.required", ["models"]);
  const model = (x, parts) => {
    if (!isObj(x)) { bad("spec.required", parts); return null; }
    for (const k of ["id", "developer", "provider", "model"]) if (typeof x[k] !== "string" || !x[k]) bad("spec.required", [...parts, k]);
    if (typeof x.version !== "string" || !x.version || /^(latest|default|auto)$/iu.test(x.version)) bad("spec.version_unpinned", [...parts, "version"], { id: x.id || "?" });
    return x;
  };
  const tutors = m && Array.isArray(m.tutors) ? m.tutors.map((x, i) => model(x, ["models", "tutors", i])) : [];
  if (m && (!Array.isArray(m.tutors) || !m.tutors.length)) bad("spec.required", ["models", "tutors"]);
  const student = m ? model(m.student, ["models", "student"]) : null;
  const judges = m && Array.isArray(m.judges) ? m.judges.map((x, i) => model(x, ["models", "judges", i])) : [];
  if (m && !Array.isArray(m.judges)) bad("spec.required", ["models", "judges"]);
  if (m && m.alternates !== undefined && !Array.isArray(m.alternates)) bad("spec.type_list", ["models", "alternates"]);
  if (m && Array.isArray(m.alternates)) m.alternates.forEach((x, i) => model(x, ["models", "alternates", i]));
  if (m && Array.isArray(m.judges)) {
    const devs = new Set(judges.filter(Boolean).map(j => String(j.developer).toLowerCase()));
    if (judges.length !== 3 || devs.size !== 3) bad("spec.panel_independent", ["models", "judges"], { n: judges.length, d: devs.size });
  }
  if (student && tutors.some(x => x && x.id === student.id)) bad("spec.student_is_tutor", ["models", "student", "id"], { id: student.id });

  // Cases: a cards folder Core reads, one card or all of them, languages and repeats.
  const c = isObj(spec.cases) ? spec.cases : null;
  if (!c) bad("spec.required", ["cases"]);
  let inventory = null;
  if (c) {
    const dir = inside(root, c.folder);
    if (typeof c.folder !== "string" || !c.folder) bad("spec.required", ["cases", "folder"]);
    else if (!dir || !existsSync(dir) || !lstatSync(dir).isDirectory()) bad("spec.cards_folder", ["cases", "folder"], { v: c.folder });
    else if (!core) bad("spec.checker_missing", ["cases", "folder"]);
    else {
      try { inventory = core.cardInventory(dir); } catch { bad("spec.cards_folder", ["cases", "folder"], { v: c.folder }); }
    }
    if (c.ids !== undefined) {
      if (!Array.isArray(c.ids)) bad("spec.type_list", ["cases", "ids"]);
      else {
        if (inventory) c.ids.forEach((id, i) => { if (!inventory.some(x => x.id === id)) bad("spec.card_unknown", ["cases", "ids", i], { id: String(id) }); });
        if (inventory && c.ids.length > 1 && c.ids.length < inventory.length) bad("spec.cards_subset", ["cases", "ids"], { n: c.ids.length, all: inventory.length });
        if (new Set(c.ids).size !== c.ids.length) bad("spec.cards_repeat", ["cases", "ids"]);
      }
    }
    if (!Array.isArray(c.languages) || !c.languages.length) bad("spec.required", ["cases", "languages"]);
    else c.languages.forEach((l, i) => { if (!LANGS.includes(l)) bad("spec.language", ["cases", "languages", i], { v: String(l) }); });
    if (!Number.isSafeInteger(c.repeats) || c.repeats < 1 || c.repeats > 100) bad("spec.repeats", ["cases", "repeats"]);
  }

  // Scoring: the panel's contract and the rubric material.
  const s = isObj(spec.scoring) ? spec.scoring : null;
  if (!s) bad("spec.required", ["scoring"]);
  else {
    if (typeof s.contract !== "string" || !ID.test(s.contract)) bad("spec.required", ["scoring", "contract"]);
    if (s.rubric !== "fixture") {
      const p = inside(root, s.rubric);
      if (!p || !existsSync(p) || !lstatSync(p).isFile()) bad("spec.rubric", ["scoring", "rubric"], { v: String(s.rubric ?? "") });
    }
  }

  // Budget: amounts, a hard cap not under the budget, a price table.
  const b = isObj(spec.budget) ? spec.budget : null;
  if (!b) bad("spec.required", ["budget"]);
  else {
    const amount = (k, need) => {
      if (b[k] === undefined && !need) return;
      if (typeof b[k] !== "number" || !Number.isFinite(b[k]) || b[k] < 0) bad("spec.amount", ["budget", k]);
    };
    amount("usd", true); amount("reserveUsd", false); amount("hardCapUsd", false);
    if (typeof b.hardCapUsd === "number" && typeof b.usd === "number" && b.hardCapUsd < b.usd) bad("spec.hard_cap_below", ["budget", "hardCapUsd"], { cap: b.hardCapUsd, usd: b.usd });
    const p = b.prices;
    if (!isObj(p) || typeof p.version !== "string" || typeof p.inputUsdPerMillion !== "number" || typeof p.outputUsdPerMillion !== "number") bad("spec.prices", ["budget", "prices"]);
  }

  // Execution: offline replay only, from a tape in the checkout, into an output folder in it.
  const x = isObj(spec.execution) ? spec.execution : null;
  if (!x) bad("spec.required", ["execution"]);
  else {
    if (x.mode !== "offline_replay") bad("spec.mode", ["execution", "mode"], { v: String(x.mode ?? "") });
    const tape = inside(root, x.tape);
    if (!tape || !existsSync(tape) || !lstatSync(tape).isFile()) bad("spec.tape", ["execution", "tape"], { v: String(x.tape ?? "") });
    if (x.out !== undefined && !inside(root, x.out)) bad("spec.out", ["execution", "out"], { v: String(x.out) });
    if (x.batchId !== undefined && (typeof x.batchId !== "string" || !ID.test(x.batchId) || /\.$/u.test(x.batchId))) bad("spec.batch_id", ["execution", "batchId"]);
  }

  for (const k of ["question", "models", "cases", "scoring", "budget", "execution"]) if (!sectionBad.has(k) && spec[k] !== undefined) add("pass", "spec.ok_" + k, ptr([k]));
  const order = { block: 0, warn: 1, pass: 2 };
  findings.sort((a, z) => order[a.severity] - order[z.severity]);
  const status = findings.some(f => f.severity === "block") ? "block" : findings.some(f => f.severity === "warn") ? "warn" : "pass";
  return { specSha256, schema: spec.schema ?? null, schemaVersion: spec.schemaVersion ?? null, status, findings, compilable: status !== "block", spec, inventory };
}

const slug = s => String(s || "spec").toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-+|-+$/gu, "").slice(0, 60) || "spec";
const modelOf = x => ({ id: x.id, developer: x.developer, provider: x.provider, requestedModel: x.model, pinnedVersion: x.version, ...(x.label ? { label: x.label } : {}) });

/** The premium config and Core plan options a checked spec compiles to (mock mapping, labelled in the config's purpose). */
export function compileSpec(check, { mark }) {
  const spec = check.spec, c = spec.cases, s = spec.scoring, b = spec.budget, x = spec.execution, m = spec.models;
  const short = check.specSha256.slice(7, 15);
  const config = {
    ...(s.rubric === "fixture" ? { syntheticJudgeRubric: "fixture" } : {}),
    batchId: x.batchId || ("spec-" + slug(spec.title) + "-" + short).slice(0, 100),
    purpose: "Imported spec " + short + (mark ? " (MOCK compile, not Core)" : "") + ": " + String(spec.title || spec.question).slice(0, 160),
    languages: [...c.languages], repeats: c.repeats, budgetUsd: b.usd, reserveUsd: b.reserveUsd ?? 0,
    ...(b.hardCapUsd !== undefined ? { hardCapUsd: b.hardCapUsd } : {}),
    prices: { version: b.prices.version, inputUsdPerMillion: b.prices.inputUsdPerMillion, outputUsdPerMillion: b.prices.outputUsdPerMillion },
    tutors: m.tutors.map(modelOf), student: modelOf(m.student), judges: m.judges.map(modelOf), alternates: (m.alternates || []).map(modelOf),
    judgeConfigVersion: s.contract,
  };
  const ids = Array.isArray(c.ids) && c.ids.length === 1 ? c.ids[0] : "";
  const options = configPath => [["config", configPath], ["cards", c.folder], ["tape", x.tape], ["judge-prompts", s.rubric === "fixture" ? "" : s.rubric], ["card-id", ids], ["out", x.out || "runs/spec"]];
  const cards = (check.inventory || []).filter(k => !ids || k.id === ids).map(k => ({ id: k.id, version: k.version, contentHash: k.contentHash }));
  return { config, options, cards };
}

/**
 * The two mock endpoints, keyed as the helper keys its own ("POST /api/spec/check"). writeConfig(config) writes a config
 * through the helper and resolves to its path. Checks are kept for this process only, as a helper session would.
 */
export function createSpecMock({ root, writeConfig, mark = true }) {
  const checks = new Map();
  let n = 0;
  const stamp = v => (mark ? { ...v, mock: true } : v);
  const id = kind => (mark ? "mock-" : "fixture-") + kind + "-" + (++n);
  return {
    async "POST /api/spec/check"(body) {
      if (!body || typeof body.text !== "string") return [400, { error: "spec_text" }];
      if (Buffer.byteLength(body.text, "utf8") > MAX_TEXT) return [413, { error: "spec_too_large" }];
      const r = await checkSpec(body.text, { root });
      const checkId = id("chk");
      checks.set(checkId, r);
      const out = { specSha256: r.specSha256, schema: r.schema, schemaVersion: r.schemaVersion, status: r.status, findings: r.findings, compilable: r.compilable };
      return stamp({ checkId, ...out, coreVerified: !mark });
    },
    async "POST /api/spec/compile"(body) {
      const r = body && checks.get(body.checkId);
      if (!r) return [404, { error: "spec_check_unknown" }];
      if (body.specSha256 !== r.specSha256) return [409, { error: "spec_changed" }];
      if (r.status === "block") return [409, { error: "spec_blocked" }];
      const core = await coreMaterials(root);
      if (!core) return [409, { error: "spec_checker_missing" }];
      const { config, options, cards } = compileSpec(r, { mark });
      try { core.validateConfig(config); } catch (e) { return [409, { error: "spec_compile_refused", detail: String(e.message).slice(0, 200) }]; }
      const w = await writeConfig(config);
      if (w.error) return [409, { error: w.error }];
      const text = JSON.stringify(config, null, 2) + "\n";
      return stamp({ compileId: id("cmp"), checkId: body.checkId, specSha256: r.specSha256, config: { path: w.path, configSha256: core.configHash(text) },
        plan: { target: "run", options: options(w.path) }, cards, eligibility: "unassessed" });
    },
  };
}
