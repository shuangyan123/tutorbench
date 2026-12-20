// The evaluation protocols' registry (OBS-002 B9-B, protocols.js) and the words its view uses (app/23-protocols.js).
// Each protocol keeps its own unit, denominators, run states and eligibility; only a protocol on a formal contract can
// be planned or started from the page; the registry agrees with the dossier's units; every word exists in both languages.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "./protocols.js";
import "./dossier.js";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PR = globalThis.ObservatoryProtocols;
const DOS = globalThis.ObservatoryDossier;

test("two protocols, each its own system, unit and contract; only a formal contract can be run from the page", () => {
  assert.deepEqual(PR.IDS, ["premium", "tutoreval"]);
  assert.deepEqual(PR.PROTOCOLS.map(p => [p.id, p.system, p.unit, p.contract]), [["premium", "premium", "conversation", "formal"], ["tutoreval", "tutor-eval", "case-run", "awaited"]]);
  assert.equal(new Set(PR.PROTOCOLS.map(p => p.system)).size, PR.PROTOCOLS.length, "no two protocols share a system");
  assert.equal(PR.runnable("premium"), true);
  assert.equal(PR.runnable("tutoreval"), false, "TutorEval waits for B9-A");
  assert.equal(PR.runnable("nope"), false);
  assert.equal(PR.byId("nope"), null);
  assert.equal(PR.ofSystem("tutor-eval").id, "tutoreval");
  assert.equal(PR.ofSystem("tutor-health"), null, "read, never started here");
  assert.equal(PR.ofSystem("p1-audit"), null);
  assert.deepEqual(PR.byId("tutoreval").contractRef, ["B9-A"]);
});

test("the registry's units are the dossier's, and nothing is shared between the protocols' counts", () => {
  for (const p of PR.PROTOCOLS) assert.equal(p.unit, DOS.UNITS[p.system], p.id + ": the dossier counts the same unit");
  const [a, b] = PR.PROTOCOLS;
  for (const k of ["denominators", "itemStates", "scores"]) assert.ok(a[k].length && b[k].length, k + " listed for each");
  assert.deepEqual(a.denominators.filter(x => b.denominators.includes(x)), [], "no denominator stands for both protocols (never one denominator)");
  assert.deepEqual(a.scores.filter(x => b.scores.includes(x)), [], "no score stands for both protocols");
  assert.deepEqual(PR.byId("tutoreval").runStates, [], "no run state without a progress contract");
  assert.deepEqual(PR.byId("tutoreval").gates, ["PASS", "FAIL", "UNRESOLVED"]);
  assert.equal(PR.byId("tutoreval").eligibility, "none", "no eligibility rule is made up");
  assert.deepEqual(PR.byId("premium").ways, ["quick", "full", "import"]);
});

test("every source the registry names is in the repository", () => {
  for (const p of PR.PROTOCOLS) for (const s of p.sources) assert.ok(existsSync(join(repo, s)), p.id + ": " + s);
});

test("every word the protocol view uses exists in both languages, and the two languages hold the same protocol words", () => {
  const words = readFileSync(join(here, "app/01-words.js"), "utf8");
  const T = new Function(words.replace(/^"use strict";/mu, "") + "\nreturn T;")();
  const src = readFileSync(join(here, "app/23-protocols.js"), "utf8");
  const keys = new Set([...src.matchAll(/\bt\("([A-Za-z]\w*)"/gu)].map(m => m[1]).filter(k => !k.endsWith("_")));
  // Keys built from a value: each protocol's name, line and table cells; the prototype's plates and lists.
  const rows = ["unit", "den", "score", "items", "run", "elig", "exec"];
  for (const p of PR.PROTOCOLS) {
    for (const k of ["prName_", "prLine_"]) keys.add(k + p.id);
    for (const r of rows) keys.add("prCell_" + p.id + "_" + r);
  }
  for (const r of [...rows, "contract"]) keys.add("prRow_" + r);
  for (let n = 1; n <= 5; n++) { keys.add("tpKind_" + n); keys.add("tpTitle_" + n); }
  for (const n of [2, 3, 4, 5]) keys.add("tpLead_" + n);
  for (const v of ["all_available", "explicit_cases", "available_limit", "explicit_cases_limit"]) keys.add("tpSelect_" + v);
  for (const v of ["en", "zh-CN"]) keys.add("tpLocale_" + v);
  for (const k of ["corpus", "selection", "size", "scoring", "judge", "out", "can"]) keys.add("tpPlan_" + k);
  for (const k of ["tutor", "judge", "money"]) keys.add("tpCalls_" + k);
  for (const k of ["plan", "corpus", "selection", "scoring", "judge", "out", "authorization", "qualification"]) keys.add("tpCheck_" + k);
  for (const k of ["progress", "stop", "resume", "attribution", "result"]) keys.add("tpRun_" + k);
  for (const k of ["tpColItem", "tpColCheck", "tpColShown"]) keys.add(k);
  for (const lang of ["zh", "en"]) assert.deepEqual([...keys].filter(k => !(k in T[lang])), [], lang + ": every word");
  const own = lang => Object.keys(T[lang]).filter(k => /^(pr|tp)[A-Z]/u.test(k)).sort();
  assert.deepEqual(own("zh"), own("en"), "the same protocol words in both languages");
  // No word of the prototype says a state was checked or verified (it never is).
  const proto = lang => own(lang).filter(k => k.startsWith("tp")).map(k => T[lang][k]).join("\n");
  assert.doesNotMatch(proto("en"), /\bverified\b|\bchecked by Core\b|✓/u);
  assert.doesNotMatch(proto("zh"), /已核验|核验通过|已通过检查|✓/u);
});
