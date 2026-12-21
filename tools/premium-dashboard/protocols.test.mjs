// The evaluation protocols' registry (OBS-002 B9-B on B9-A, protocols.js) and the words its view uses (app/23-protocols.js).
// Each protocol keeps its own unit, denominators, run states and eligibility; only a protocol on a formal contract can
// be planned or started from the page; the registry agrees with the dossier's units; every word exists in both
// languages; no TutorEval word speaks of resuming a run, or of a score of 0 for an unscored task.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "./protocols.js";
import "./dossier.js";
import "./tutoreval.js";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PR = globalThis.ObservatoryProtocols;
const DOS = globalThis.ObservatoryDossier;

test("two protocols, each its own system, unit and contract; only a formal contract can be run from the page", () => {
  assert.deepEqual(PR.IDS, ["premium", "tutoreval"]);
  assert.deepEqual(PR.PROTOCOLS.map(p => [p.id, p.system, p.unit, p.contract]), [["premium", "premium", "conversation", "formal"], ["tutoreval", "tutor-eval", "case-run", "formal"]]);
  assert.equal(new Set(PR.PROTOCOLS.map(p => p.system)).size, PR.PROTOCOLS.length, "no two protocols share a system");
  assert.equal(PR.runnable("premium"), true);
  assert.equal(PR.runnable("tutoreval"), true, "TutorEval runs on B9-A");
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
  assert.deepEqual(PR.byId("tutoreval").runStates, ["running", "stopping", "stopped", "completed", "failed"], "B9-A's progress states, as the contract names them");
  assert.deepEqual(PR.byId("tutoreval").runStates, globalThis.ObservatoryTutorEval.STATES, "the same states the page reads");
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
  // Keys built from a value: each protocol's name, line, state and table cells; TutorEval's plates, ways, states,
  // checks, gates and reasons.
  const rows = ["unit", "den", "score", "items", "run", "elig", "exec"];
  for (const p of PR.PROTOCOLS) {
    for (const k of ["prName_", "prLine_", "prFormal_"]) keys.add(k + p.id);
    for (const r of rows) keys.add("prCell_" + p.id + "_" + r);
  }
  for (const r of [...rows, "contract"]) keys.add("prRow_" + r);
  const TE = globalThis.ObservatoryTutorEval;
  for (let n = 1; n <= 5; n++) keys.add("teKind_" + n);
  for (const w of TE.WAYS) keys.add("teWay_" + w);
  for (const m of Object.values(TE.MODE_OF)) keys.add("teMode_" + m);
  const states = ["starting", ...TE.STATES, "unknown", "refused", "lost", "gone", "integrity", "abnormal"];
  for (const k of states) for (const pre of ["teState_", "teStateWord_", "teLine_"]) keys.add(pre + k);
  for (const k of ["checking", "ok", "bad", "nocrypto"]) { keys.add("teHash_" + k); keys.add("teHashShort_" + k); }
  for (const k of ["nohelper", "noplan", "used", "changed", "hash_checking", "hash_bad", "hash_nocrypto", "running", "premium"]) keys.add("teGate_" + k);
  for (const k of ["file", "way", "caseIds", "caseIdsTwice", "limit", "attempt"]) keys.add("teNeed_" + k);
  for (const k of ["files", "bytes", "plan", "ledger", "content", "helper"]) keys.add("teCheck_" + k);
  for (const k of ["ok", "bad", "wait", "skip"]) keys.add("teCheckState_" + k);
  for (const k of [...TE.ERROR_CODES, "timeout", "helper_unreachable", "aborted", "abnormal", "other"]) keys.add("teErr_" + k);
  for (const k of ["wbGate_te_busy", "wbGateShort_te_busy"]) keys.add(k);
  for (const lang of ["zh", "en"]) assert.deepEqual([...keys].filter(k => !(k in T[lang])), [], lang + ": every word");
  const own = lang => Object.keys(T[lang]).filter(k => /^(pr|te)[A-Z]/u.test(k)).sort();
  assert.deepEqual(own("zh"), own("en"), "the same protocol words in both languages");
  // No TutorEval word speaks of resuming a run (it is run again from zero), and none says a missing score is 0.
  const te = lang => own(lang).filter(k => k.startsWith("te")).map(k => T[lang][k]).join("\n");
  assert.doesNotMatch(te("en"), /\bresum|\bcontinu(e|ing) the run/iu);
  assert.doesNotMatch(te("zh"), /续跑|继续运行|续传/u);
  assert.doesNotMatch(te("en"), /\bscore(d)? (of |as )?0\b(?!,? never)/u);
  // Every prototype word is gone with the prototype.
  for (const lang of ["zh", "en"]) assert.deepEqual(Object.keys(T[lang]).filter(k => /^tp[A-Z]/u.test(k) || k === "prAwaited" || k === "prFormal"), [], lang);
});
