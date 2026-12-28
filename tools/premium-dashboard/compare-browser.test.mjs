// Compare (OBS-002 B7-B, app/21-compare.js) on Codex's B7-A contract (M.compareControls), in a real browser: Chrome or
// Chromium over CDP, the transport of the other Observatory browser tests.
//
// - Order: what is compared (pickers, swap, both sides, the setups as recorded with the contract's marks) before the
//   contract's status and its three lists, the results with both denominators, and the case-by-case reader.
// - The status is the contract's alone: the synthetic sample's pair reads as unknown conditions (its tutor reasoning mode
//   was never recorded, and the page says so without filling anything in); the demonstration as single variable; the
//   five statuses and an unreadable answer each show as the contract gives them, a null difference never as zero.
// - The sides are the contract's (M.controlSides): every run once, one batch to a side, a run it cannot place on its own
//   and labelled so (unassigned, or several possible homes), a run it proves joined to its one home; whatever the
//   overview's filters say.
// - The runner's own synthetic records (native-controls.mjs): zero, single, multiple and unknown by batch id; where the
//   runs came from (recorded replay, unknown, older records); what ran apart from what was requested.
// - Results: the whole and the common scored denominators side by side, as the contract counts them; the unmatched
//   cases by the contract's status, each run a click from the drawer.
// - Two lanes: each side's run in a case picked on its own (never paired by position or repeat), lined up by message
//   number, with verdicts, reasons, failure evidence and judges; both picks in the address; the drawer from a lane; on a
//   narrow screen A comes whole, then B.
// - The synthetic single-variable demonstration, labelled synthetic, opened from the sample and on the website's copy.
// - Nothing asks the helper about a comparison, on a file page or the helper's own.
// - 1080p, 2K and 4K desktops and a phone, both languages: no sideways scroll, lanes side by side only when wide, the
//   messages kept to a reading measure on the widest screens.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global views, cardName, applyHash, catalogueNow, cmpSideList, document, Event, M, CX, PREMIUM_SAMPLE, getComputedStyle, load, loadSampleScripts, location, render, st, structuredClone, window, setTimeout */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { writeDemo } from "./demo-page.mjs";
import { NATIVE_BATCH, NATIVE_EXPECT, nativeControls } from "./native-controls.mjs";
import { createWorkbench } from "./workbench-server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));

async function withPage({ width = 1920, height = 1080, lang = "en", url = PAGE, origin = null } = {}, run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(width, height);
    const external = [], errors = [];
    const local = u => /^(file|data|blob):/u.test(u) || (origin && u.startsWith(origin));
    browser.waitFor(m => { if (m.method === "Network.requestWillBeSent" && !local(m.params.request.url)) external.push(m.params.request.url); return false; }, "requests", 600000).promise.catch(() => {});
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 600000).promise.catch(() => {});
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("premium-dashboard-lang", ${JSON.stringify(lang)}); } catch {}` });
    // Every call the page makes, in order (the helper's own ones included).
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      window.__calls = [];
      const real = window.fetch;
      window.fetch = (u, o) => { window.__calls.push(((o && o.method) || "GET") + " " + String(u).split("?")[0]); return real(u, o); };
    })()` });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await sleep(100);
    const h = {
      page,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      until: async (fn, label, args = [], tries = 100) => {
        for (let i = 0; i < tries; i++) { if (await page.call(fn, ...args)) return; await sleep(100); }
        assert.fail("waited for " + label);
      },
      calls: () => page.call(() => window.__calls.slice()),
      // The sample, as the sample (synthetic) or as if read from a runs folder.
      sample: async () => { await page.evaluate("document.getElementById('load-sample').click(); true"); await h.until(() => !!st.dataset, "the sample"); },
      asFolder: async () => {
        await page.call(() => loadSampleScripts().then(() => true));
        await page.call(() => { const s = PREMIUM_SAMPLE; load({ records: s.records, batches: s.batches, reports: s.reports || [] }, { kind: "folder", name: "runs", folders: 1 }); return true; });
      },
      compare: async () => { await page.call(() => { st.view = "compare"; render(); return true; }); await sleep(150); },
      // The sides the picker offers, found by what the records hold.
      key: (field, value, batches) => page.call((f, v, b) => {
        const g = cmpSideList().find(x => x.setup[f] === v && (b == null || x.batches.join() === b));
        return g ? g.key : null;
      }, field, value, batches ?? null),
      // The contract's answer for the pair on screen, computed here the way the page does.
      result: () => page.call(() => {
        const list = cmpSideList(), A = list.find(g => g.key === st.cmpA), B = list.find(g => g.key === st.cmpB);
        return M.compareControls(A.views, B.views, CX.evidenceOf(catalogueNow().entries));
      }),
      demo: async () => {
        await page.call(() => { document.querySelector("#compare .cmp-demo button").click(); return true; });
        await h.until(() => !!st.source && st.source.demo === "compare" && !!document.querySelector("#compare .cmp-core"), "the demonstration");
      },
      pick: (side, key) => page.call((s, k) => { const sel = document.getElementById("cmp-" + s); sel.value = k; sel.dispatchEvent(new Event("change")); return sel.value === k; }, side, key),
      // What the compare plate shows, top to bottom.
      shown: () => page.call(() => {
        const box = document.getElementById("compare"), q = s => box.querySelector(s), all = s => [...box.querySelectorAll(s)];
        const order = ["#cmp-a", ".cmp-slip", ".cmp-heads", ".cmp-sides", ".cmp-settings", ".cmp-core", ".cmp-dims", "table.cmp-den", ".cmp-cover", ".spread.cmp"].map(s => q(s));
        const pos = order.map(n => (n ? n.getBoundingClientRect().top + window.scrollY : null));
        const dims = cls => all(".cmp-dims .dim." + cls).map(n => n.getAttribute("data-dim"));
        return {
          steps: all(".cmp-step").map(n => n.querySelector(".plate-no").textContent + " " + n.querySelector("h3").textContent), pos,
          demo: q(".cmp-demo") ? { text: q(".cmp-demo").textContent, on: q(".cmp-demo").classList.contains("on") } : null,
          status: q(".cmp-core") && q(".cmp-core").getAttribute("data-status"), title: q(".core-title") && q(".core-title").textContent,
          why: q(".core-why") && q(".core-why").textContent, changes: dims("change"), unknown: dims("unknown"), conflicts: dims("conflict"),
          caveat: q(".cmp-caveat") && q(".cmp-caveat").textContent, elig: q(".cmp-elig") && q(".cmp-elig").textContent,
          // What both sides share stands once under the two, so a side's own words are its card's, else those.
          exec: all(".cmp-side").map(n => n.querySelector("dd.cmp-exec") || q(".cmp-both dd.cmp-exec")).map(n => [n.getAttribute("data-exec"), n.textContent]),
          groups: all(".cmp-side").map(n => [n.getAttribute("data-group"), (n.querySelector("dd.cmp-group") || q(".cmp-both dd.cmp-group") || {}).textContent ?? null]),
          both: all(".cmp-both dt").map(n => n.textContent), own: all(".cmp-side").map(n => [...n.querySelectorAll("dt")].map(x => x.textContent)),
          replay: q(".cmp-replay") && q(".cmp-replay").textContent,
          parts: Object.fromEntries(all(".cmp-settings .drow[data-part]").map(r => [r.getAttribute("data-part"), [...r.children].slice(1).map(c => c.textContent).concat(r.className.replace("drow", "").trim())])),
          options: all("#cmp-a option").map(o => o.textContent), names: all(".page-name").map(n => n.textContent),
          read: q(".cmp-read") && [q(".cmp-read").className, q(".cmp-read").textContent],
          marks: all(".cmp-settings .drow:not(.head)").map(r => [r.className.replace("drow", "").trim(), r.lastChild.textContent]),
          delta: q(".cmp-delta") && [q(".cmp-delta").className, q(".cmp-delta").textContent, q(".cmp-delta").getAttribute("data-null")],
          rates: all(".cmp-head .cmp-rate").map(n => n.textContent),
          den: all("table.cmp-den tbody tr").map(r => [...r.children].map(c => c.textContent)),
          counts: q(".cmp-counts") && q(".cmp-counts").textContent,
          others: all(".cmp-only").map(n => [n.getAttribute("data-status"), n.querySelectorAll("li").length]),
          rows: all(".spread.cmp .srow[data-cell-status]").map(n => [n.querySelector(".cell-pick").getAttribute("data-cell"), n.getAttribute("data-cell-status"), n.querySelector(".delta").textContent]),
          overall: q(".spread.cmp .srow.overall .delta") && q(".spread.cmp .srow.overall .delta").textContent,
          drops: !!q(".drop-bar"),
        };
      }),
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}
const noCompareCall = calls => calls.filter(c => /compare/iu.test(c));
const LABEL = { single: { en: "Single variable", zh: "单变量对照" }, zero: { en: "No variable changed", zh: "零变量" }, multiple: { en: "Multiple variables", zh: "多变量" },
  unknown: { en: "Unknown conditions", zh: "条件未知" }, incomparable: { en: "Incomparable", zh: "不可比" } };
const DESC = { en: /^Look at the two side by side; neither can be called better\./u, zh: /^只能并排看，不能说哪个更好。/u };
// The denominators as the plate shows them: [whole A, whole B, common A, common B] by row label.
const den = (s, label) => s.den.find(r => r[0] === label).slice(1);
const want4 = (r, key) => [r.a[key], r.b[key], r.matched.a[key], r.matched.b[key]].map(String);

test("the sample's pair: conditions first, the contract says unknown conditions, the tutor's reasoning mode stays unknown, no difference", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      const s = await h.shown(), r = await h.result();
      assert.deepEqual(s.steps.map(x => x.match(/\b[IV]+\b/u)[0]), ["I", "II", "III", "IV"]);
      assert.ok(s.pos.every(p => p != null), "every part is on screen");
      assert.deepEqual(s.pos, [...s.pos].sort((a, b) => a - b), "conditions, then the status, then the results");
      assert.equal(await h.call(() => st.cmpA === cmpSideList().find(g => g.batches.join() === "synthetic-prompt-08" && g.setup.tutor === "Atlas · coach (synthetic)").key), true);
      assert.ok(s.demo && !s.demo.on, "the sample says what it is and offers the demonstration");
      assert.match(s.demo.text, lang === "en" ? /older records leave out some conditions.*See a pair that can be compared/u : /旧记录，条件没写全.*先看一对比得出结果的/u);
      assert.equal(r.status, "unknown");
      assert.equal(s.status, "unknown");
      assert.equal(s.title, LABEL.unknown[lang]);
      assert.deepEqual([s.changes, s.unknown, s.conflicts], [r.changes, r.unknown, r.conflicts]);
      assert.ok(s.unknown.includes("tutorInference"));
      assert.match(s.caveat, lang === "en" ? /^The records do not say whether the tutor actually reasoned.*shown as unknown\. No default is filled in/u : /^导师当时有没有开推理，记录里没有写.*「未知」，不补默认值/u);
      // The sample's records predate record.comparison: their execution source says so, and no replay is claimed.
      assert.deepEqual(s.exec, [["unrecorded", lang === "en" ? "Not recorded (older records)" : "没有记下（旧记录）"], ["unrecorded", lang === "en" ? "Not recorded (older records)" : "没有记下（旧记录）"]]);
      assert.equal(s.replay, null);
      // The settings table marks what the contract says, never the page's own comparison.
      const marks = Object.fromEntries(s.marks);
      assert.ok(s.marks.some(([c, w]) => c === "is-change" && w === (lang === "en" ? "differs" : "确实不同")));
      assert.equal(s.marks.filter(([c]) => c === "is-unknown").length, 2, "both reasoning modes");
      assert.ok(marks["is-label"]);
      assert.match(s.read[0], /\bdesc\b/u);
      assert.match(s.read[1], DESC[lang]);
      assert.match(s.elig, lang === "en" ? /A Synthetic, not evidence · B Synthetic, not evidence.*no research eligibility and says nothing about cause/u : /A 合成，不作证据 · B 合成，不作证据.*不授予科研资格，也不说明谁导致了谁/u);
      // No difference anywhere, and never a zero in its place.
      assert.equal(s.delta[2], "unknown");
      assert.match(s.delta[1], lang === "en" ? /^So no difference is given \(not 0\)\.$/u : /^差值也就不给（不是 0）。$/u);
      // What the two sides share is said once, and never as if only one had it; the batch, which differs, stays with each.
      assert.deepEqual(s.own, lang === "en" ? [["Batch"], ["Batch"]] : [["批次"], ["批次"]]);
      assert.equal(s.both.length, 6, s.both.join());
      assert.equal(s.overall, "—");
      assert.ok(s.rows.every(x => x[2] === "—"));
      assert.equal(s.drops, false, "no 'B lower' filter without a difference");
      assert.ok(!/[+−±]\d/u.test(s.overall + s.rows.map(x => x[2]).join("")));
      assert.deepEqual(den(s, lang === "en" ? "Runs" : "对话"), want4(r, "total"));
      assert.deepEqual(noCompareCall(await h.calls()), []);
    });
  }
});

test("the demonstration: single variable by the contract, synthetic and said so, opened from the sample and left again", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      await h.demo();
      const s = await h.shown(), r = await h.result();
      assert.deepEqual([r.status, r.changes, r.unknown, r.conflicts, r.researchEligible, r.causal], ["single", ["tutorPrompt"], [], [], false, false]);
      assert.equal(s.status, "single");
      assert.equal(s.title, LABEL.single[lang]);
      assert.deepEqual([s.changes, s.unknown, s.conflicts], [["tutorPrompt"], [], []]);
      assert.equal(s.caveat, null, "every condition is stated, the reasoning mode included");
      assert.ok(s.demo.on);
      assert.match(s.demo.text, lang === "en" ? /synthetic data.*written by a script.*no model's real results and no research finding/u : /合成数据.*由脚本写成.*不是任何模型的真实结果，也不是科研结论/u);
      assert.match(await h.eval("document.querySelector('#source .st-src').textContent"), lang === "en" ? /^Synthetic comparison demo$/u : /^合成对照演示$/u, "the bar names the demonstration");
      assert.match(await h.eval("document.querySelector('#source .st-src').getAttribute('aria-label')"), lang === "en" ? /^Synthetic comparison demo · 22 conversations · 2 batches/u : /^合成对照演示 · 22 段对话 · 2 个批次/u);
      assert.match(s.read[0], /\bsingle\b/u);
      assert.match(s.read[1], lang === "en" ? /no causal effect and no formal research finding/u : /不是因果效应，也不是正式科研结论/u);
      assert.equal(s.delta[2], null);
      assert.match(s.delta[1], lang === "en" ? /^\+10points · B against Aone thing differs; no claim about cause$/u : /^\+10个百分点 · B 比 A只差一项条件，不说明因果$/u);
      assert.equal(s.overall, "+10");
      assert.deepEqual(s.rates, ["90%", "100%"]);
      assert.ok(s.drops);
      // One case only B ran: its row says so and has no difference.
      assert.deepEqual(s.rows.filter(x => x[1] !== "matched"), [["synthetic-loops@1.0.0/zh-CN", "only_b", "—"]]);
      assert.deepEqual(s.others, [["only_b", 1]]);
      assert.equal(s.counts, lang === "en" ? "Scored on both sides 5 · Only B ran it 1" : "两边都评了分 5 · 只有 B 跑过 1");
      // The contract's own label for each state stands behind the page's word.
      assert.deepEqual(await h.eval("[...document.querySelectorAll('.cmp-counts .cell-st')].map(n => n.getAttribute('data-tip') === CX.cellLabel(n.getAttribute('data-status'), st.lang))"), [true, true]);
      for (const [label, key] of lang === "en" ? [["Runs", "total"], ["Scored", "scored"], ["· Fail", "fail"], ["Error", "error"]] : [["对话", "total"], ["已评分", "scored"], ["· 不合格", "fail"], ["出错", "error"]]) {
        assert.deepEqual(den(s, label), want4(r, key), label);
      }
      assert.deepEqual(den(s, lang === "en" ? "Repeats (more runs of a case)" : "重复跑的（同一道题多出来的）"), [String(r.a.repeats), String(r.b.repeats), "—", "—"]);
      // Back to the full sample: the sample's own pair, unknown again.
      await h.call(() => { document.querySelector("#compare .cmp-demo button").click(); return true; });
      await h.until(() => !!st.source && st.source.kind === "sample" && !st.source.demo && !!document.querySelector("#compare .cmp-core"), "the sample again");
      assert.equal((await h.shown()).status, "unknown");
      assert.deepEqual(noCompareCall(await h.calls()), []);
    });
  }
});

test("each status as the contract gives it, and an answer the page cannot read shows nothing of it", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      // A real incomparable pair: a setup scored under another judge configuration than the one counted.
      const ka = await h.key("tutorModel", "atlas-2026-10"), kb = await h.call(() => cmpSideList().find(g => g.setup.judgeConfig === "synthetic-panel-v2").key);
      assert.ok(ka && kb);
      await h.pick("a", ka);
      await h.pick("b", kb);
      let s = await h.shown(), r = await h.result();
      assert.equal(r.status, "incomparable");
      assert.equal(s.status, "incomparable");
      assert.equal(s.title, LABEL.incomparable[lang]);
      assert.deepEqual(s.conflicts, r.conflicts);
      assert.ok(s.conflicts.includes("population"));
      assert.match(s.read[1], DESC[lang]);
      assert.equal(s.delta[2], "incomparable");
      assert.match(s.delta[1], lang === "en" ? /\(not 0\)/u : /（不是 0）/u);
      assert.ok(s.rows.every(x => x[2] === "—"));
      // Zero and multiple, as the contract would answer them for the demonstration's pair.
      await h.demo();
      const as = (patch) => h.call(p => {
        const real = M.compareControls;
        M.compareControls = (...args) => { const x = real(...args); Object.assign(x, p.top); if (p.delta !== undefined) x.matched.delta = p.delta; return x; };
        try { render(); } finally { M.compareControls = real; }
        return true;
      }, patch);
      await as({ top: { status: "zero", changes: [] } });
      s = await h.shown();
      assert.deepEqual([s.status, s.title, s.changes], ["zero", LABEL.zero[lang], []]);
      assert.match(s.read[1], DESC[lang]);
      assert.match(s.delta[1], lang === "en" ? /nothing differs, only variation/u : /条件全都一样，只是波动/u);
      await as({ top: { status: "multiple", changes: ["tutorModel", "tutorPrompt"] } });
      s = await h.shown();
      assert.deepEqual([s.status, s.title, s.changes], ["multiple", LABEL.multiple[lang], ["tutorModel", "tutorPrompt"]]);
      assert.match(s.read[1], DESC[lang]);
      assert.match(s.why, lang === "en" ? /^2 things differ: Tutor model, Tutor prompt/u : /^确实不同的有 2 项：导师模型、导师 prompt/u);
      assert.match(s.delta[1], lang === "en" ? /several things differ, so nobody can say which one did it/u : /差了不止一项，说不准是哪项带来的/u);
      // Unknown with the difference the contract withholds: no number, and not zero.
      await as({ top: { status: "unknown", unknown: ["tutorInference"] }, delta: null });
      s = await h.shown();
      assert.deepEqual([s.status, s.unknown, s.delta[2]], ["unknown", ["tutorInference"], "unknown"]);
      assert.ok(s.caveat);
      // A status its own lists contradict, or a difference beside an unknown: unreadable, and nothing of it shows.
      for (const bad of [{ top: { status: "single", changes: ["tutorModel", "tutorPrompt"] } }, { top: { status: "unknown", unknown: ["tutorInference"] } }, { top: { researchEligible: true } }]) {
        await as(bad);
        s = await h.shown();
        assert.equal(s.status, "invalid", JSON.stringify(bad));
        assert.equal(s.title, lang === "en" ? "Comparison result unreadable" : "对照结果无法读取");
        assert.deepEqual([s.rates, s.den, s.rows, s.steps.length], [[], [], [], 2]);
        assert.match(s.read[1], DESC[lang]);
      }
    });
  }
});

// R02: an answer whose numbers do not hold together (a pass rate off its counts, a 95% range that is not the counts'
// Wilson range, a common-case summary missing a field, a whole that is not the sum of its cases, a difference that is
// not B less A, a case's counts not in the whole) is unreadable, and none of its numbers reaches the screen: no rates,
// no difference, no denominators, no cases, no marks in the settings, and the side cards show the page's own count of
// the runs it holds, never the answer's.
test("an answer whose numbers do not hold together is unreadable, and none of its numbers is shown", async () => {
  const CASES = [
    { rule: "matched.b/rates", ops: [["set", ["matched", "b", "passRate"], 1.5]], never: [/150/u] },
    { rule: "a/range", ops: [["set", ["a", "passRange"], { lo: 0.95, hi: 0.99 }]], never: [/95%/u, /99%/u] },
    { rule: "matched.a/fields", ops: [["del", ["matched", "a", "needsReview"]]], never: [] },
    { rule: "cells-sum", ops: [["add", ["a", "total"], 1], ["add", ["a", "needsReview"], 1]], never: [/\b11, \d+ scored/u, /11 段，/u] },
    { rule: "delta-value", ops: [["set", ["matched", "delta"], 0.3]], never: [/\+30/u, /\+10/u] },
    { rule: "cells-sum", ops: [["add", ["cells:matched", "a", "total"], 1], ["add", ["cells:matched", "a", "scored"], 1], ["add", ["cells:matched", "a", "good"], 1], ["recount", ["cells:matched", "a"]]], never: [] },
    { rule: "cell-status", ops: [["set", ["cells:only_b", "status"], "matched"]], never: [] },
  ];
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      await h.demo();
      const sound = await h.shown();
      assert.equal(sound.status, "single");
      for (const c of CASES) {
        await h.call(ops => {
          const at = (r, path) => path.reduce((t, k) => (k.startsWith("cells:") ? t.cells.find(x => x.status === k.slice(6)) : t[k]), r);
          const recount = x => { const k = x.good + x.flawed; Object.assign(x, { passRate: k / x.scored, passRange: M.wilson(k, x.scored), goodRate: x.good / x.scored, failRate: x.fail / x.scored }); };
          const real = M.compareControls;
          M.compareControls = (...args) => {
            const r = real(...args);
            for (const [op, path, v] of ops) {
              const t = at(r, path.slice(0, -1)), k = path[path.length - 1];
              if (op === "set") t[k] = v; else if (op === "add") t[k] += v; else if (op === "del") delete t[k]; else recount(at(r, path));
            }
            return r;
          };
          try { st.cmpCell = null; render(); } finally { M.compareControls = real; }
          return true;
        }, c.ops);
        const s = await h.shown(), label = JSON.stringify(c.ops);
        assert.equal(s.status, "invalid", label);
        assert.equal(s.title, lang === "en" ? "Comparison result unreadable" : "对照结果无法读取", label);
        assert.ok(s.why.includes(c.rule), label + " " + s.why);
        assert.deepEqual([s.steps.length, s.rates, s.den, s.rows, s.delta, s.counts, s.others, s.overall, s.caveat, s.elig], [2, [], [], [], null, null, [], null, null, null], label);
        assert.match(s.read[1], DESC[lang]);
        assert.ok(s.marks.every(([cls]) => cls === "" || cls === "is-label"), label + " " + JSON.stringify(s.marks));
        assert.deepEqual([s.changes, s.unknown, s.conflicts], [[], [], []], label);
        // The side cards count the runs the page holds (10 and 12), not the answer's.
        const cards = await h.eval("[...document.querySelectorAll('#compare .cmp-side')].map(n => n.textContent)");
        assert.match(cards[0], lang === "en" ? /10, 10 scored/u : /10 段，10 段已评分/u, label);
        assert.match(cards[1], lang === "en" ? /12, 12 scored/u : /12 段，12 段已评分/u, label);
        const text = await h.eval("document.getElementById('compare').textContent");
        for (const re of c.never) assert.doesNotMatch(text, re, label);
      }
      // A sound answer draws again.
      await h.call(() => { render(); return true; });
      assert.equal((await h.shown()).status, "single");
    });
  }
});

test("sides keep every run: the contract's grouping, a run it cannot place on its own and labelled so, whatever the overview's filters", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      // Every evaluation run is in exactly one side the picker offers, one batch to a side.
      const census = await h.call(() => {
        const list = cmpSideList(), ids = list.flatMap(g => g.views.map(v => v.record.runId));
        const pool = st.dataset.runs.map(r => M.runView(r, st.f.version, st.dataset.latestCard, st.dataset.supersededBy)).filter(v => !M.NOT_EVALUATION.includes(v.state));
        return { sides: list.length, options: document.querySelectorAll("#cmp-a option").length, ids: ids.length, unique: new Set(ids).size, pool: pool.length,
          same: JSON.stringify([...ids].sort()) === JSON.stringify(pool.map(v => v.record.runId).sort()), oneBatch: list.every(g => g.batches.length === 1),
          alone: list.filter(g => CX.grouping(g) === "unassigned").length };
      });
      assert.equal(census.options, census.sides);
      assert.equal(census.ids, census.pool);
      assert.equal(census.unique, census.ids);
      assert.ok(census.same && census.oneBatch);
      assert.equal(census.alone, 3, "Dune's two errors and its invalid student stand alone");
      // A run the contract cannot place: its own side, its run id, "Unassigned", and its error counted as it is.
      const lone = await h.call(() => cmpSideList().find(g => CX.grouping(g) === "unassigned" && g.views[0].state === "error").key);
      const kb = await h.key("tutor", "Dune (synthetic)", "synthetic-student-07");
      await h.pick("a", lone);
      await h.pick("b", kb);
      const s = await h.shown(), r = await h.result();
      assert.equal(r.a.total, 1);
      assert.equal(r.a.error, 1);
      assert.deepEqual(den(s, lang === "en" ? "Error" : "出错"), want4(r, "error"));
      assert.deepEqual(den(s, lang === "en" ? "No scoring" : "没有评分"), [String(r.a.missingScoring), String(r.b.missingScoring), "—", "—"]);
      assert.deepEqual(s.groups[0], ["unassigned", lang === "en" ? "Setup not known" : "看不出属于哪一套"]);
      assert.deepEqual(s.groups[1], ["setup", null], "the usual case needs no word");
      const card = await h.eval("document.querySelector('.cmp-side.a').textContent"), runId = await h.call(k => cmpSideList().find(g => g.key === k).views[0].record.runId, lone);
      assert.ok(card.includes(runId), "the lone run's id is on its card");
      assert.match(card, lang === "en" ? /its record does not show which setup it belongs to, so it stands alone and joins no side/u : /从记录里看不出它属于哪一套，所以单独放着，不算进任何一边/u);
      const option = await h.eval("document.querySelector('#cmp-a').selectedOptions[0].textContent");
      assert.match(option, lang === "en" ? /^synthetic-smoke-04 · \d.* · run run-[0-9a-f]{12} · Setup not known$/u : /^synthetic-smoke-04 · \d.* · 运行 run-[0-9a-f]{12} · 看不出属于哪一套$/u);
      assert.equal(await h.eval("document.querySelector('#cmp-a').selectedOptions[0].parentNode.label"), "Dune", "the choice stands under its tutor");
      // The page never parses a side's key: an option names its batch and dates under its tutor, and no two read alike.
      assert.ok(s.options.every(o => /^synthetic-[a-z0-9-]+ · \d/u.test(o)), s.options.join("\n"));
      const alike = await h.call(() => { const all = [...document.querySelectorAll("#cmp-a option")].map(o => o.parentNode.label + "\n" + o.textContent); return all.length - new Set(all).size; });
      assert.equal(alike, 0, s.options.join("\n"));
      if (lang === "zh") return;
      // Read as a runs folder, the default pair is two setups, never a run the contract kept on its own.
      await h.call(() => { st.cmpA = st.cmpB = null; return true; });
      await h.asFolder();
      await h.compare();
      assert.deepEqual(await h.call(() => [st.cmpA, st.cmpB].map(k => CX.grouping(cmpSideList().find(g => g.key === k)))), ["setup", "setup"]);
      // The overview's filters narrow nothing here.
      const dune = await h.call(() => cmpSideList().filter(g => g.batches[0] === "synthetic-pilot-02" && g.setup.tutor === "Dune (synthetic)").sort((x, y) => y.views.length - x.views.length)[0].key);
      await h.pick("a", dune);
      const r2 = await h.result();
      assert.equal(r2.a.total, 12);
      await h.call(() => { st.f.lang = "en"; st.f.batch = "synthetic-pilot-02"; st.f.cards = "latest"; render(); return true; });
      await sleep(100);
      assert.deepEqual((await h.result()).a.total, 12);
      assert.deepEqual(den(await h.shown(), "Runs"), want4(r2, "total"));
      // The restart's superseded runs are left to their successors and counted on the side.
      const restart = await h.call(() => cmpSideList().find(g => g.batches.includes("synthetic-restart-06")).key);
      await h.pick("a", restart);
      assert.match(await h.eval("document.querySelector('.cmp-side.a').textContent"), /1 more was cut off and run again; only the new run counts/u);
      // The contract is never handed the run its successor replaced: no side the picker offers holds it.
      assert.equal(await h.call(() => cmpSideList().flatMap(g => g.views).filter(v => v.state === "superseded").length), 0);
      assert.equal(await h.call(() => cmpSideList().some(g => g.views.some(v => !!st.dataset.supersededBy[v.record.runId]))), false);
      const rr = await h.result();
      assert.equal(rr.a.superseded, 0);
      assert.ok(!rr.conflicts.includes("population") || rr.b.superseded + rr.b.otherVersion > 0);
    });
  }
});

// Joint check with the runner's own records (B7-A R01/R03, native-controls.mjs): five control batches the runner made
// offline from the repository's synthetic example, loaded as a runs folder. Each pair is picked by its batch id.
test("the runner's own records: each status by batch, where the runs came from, what ran apart from what was requested", async () => {
  const data = await nativeControls();
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.call(d => { load({ records: d.records, batches: d.batches, reports: [] }, { kind: "folder", name: "runs", folders: 1 }); return true; }, data);
      await h.until(() => !!st.dataset, "the runner's records");
      await h.compare();
      const keyOf = id => h.call(b => { const g = cmpSideList().find(x => x.batches[0] === b); return g ? g.key : null; }, NATIVE_BATCH(id));
      const ka = await keyOf("a");
      const REPLAY = lang === "en" ? "Recorded replay (no model was called)" : "录好的回放（没有调用模型）";
      const UNKNOWN = lang === "en" ? "The record does not say" : "记录没说清楚";
      const inferred = what => (lang === "en" ? "Actual: " + what.en + " · Asked for: not recorded" : "实际：" + what.zh + " · 当时要求：没有记下");
      const RAN = { en: "recorded replay", zh: "回放" }, NOT_KNOWN = { en: "unknown", zh: "未知" };
      for (const [id, want] of Object.entries(NATIVE_EXPECT)) {
        await h.pick("a", ka);
        await h.pick("b", await keyOf(id));
        const s = await h.shown(), r = await h.result();
        assert.equal(r.status, want.status, id);
        assert.equal(s.status, want.status, id);
        assert.equal(s.title, LABEL[want.status][lang]);
        assert.deepEqual([s.changes, s.unknown, s.conflicts], [r.changes, r.unknown, r.conflicts]);
        assert.deepEqual(s.groups.map(g => g[0]), ["setup", "setup"]);
        assert.equal(den(s, lang === "en" ? "Runs" : "对话")[0], "2");
        // Where the runs came from, as each record says.
        assert.deepEqual(s.exec[0], ["offline_replay", REPLAY]);
        assert.deepEqual(s.exec[1], id === "e" ? ["unknown", UNKNOWN] : ["offline_replay", REPLAY]);
        // The reasoning modes: what ran, apart from what was requested; never a requested setting shown as what ran.
        assert.equal(s.parts.tutorInference[0], inferred(RAN));
        assert.equal(s.parts.studentInference[0], inferred(RAN));
        assert.equal(s.parts.tutorInference[1], inferred(id === "e" ? NOT_KNOWN : RAN));
        assert.ok(!/disabled|none|关闭/u.test(s.parts.tutorInference.join(" ")), "a replay is not reasoning turned off");
        // A replay is said to be one, on the side(s) it is.
        assert.match(s.replay, lang === "en" ? (id === "e" ? /^A's conversations are recorded replays/u : /^Both sides' conversations are recorded replays/u)
          : (id === "e" ? /^A 这边的对话是录好的回放/u : /^两边的对话是录好的回放/u));
        assert.match(s.replay, lang === "en" ? /cannot be read as a real model's effect/u : /不能当成真实模型的效果/u);
        if (id === "e") {
          assert.deepEqual(s.unknown, ["replayTrack", "studentInference", "tutorInference"]);
          assert.match(s.parts.execution.at(-1), /is-unknown/u, "the execution row carries the contract's replayTrack unknown");
          assert.equal(s.delta[2], "unknown");
          assert.ok(s.caveat);
        } else {
          assert.equal(s.parts.execution.at(-1), "", "the contract marks nothing about where these ran");
          assert.match(s.delta[0], /tdelta/u);
          assert.match(s.delta[1], /^±0/u, "the same recorded track, the same result");
        }
        if (id === "c") assert.match(s.read[1], lang === "en" ? /Only one condition differs: Tutor prompt\./u : /只差一项条件：导师 prompt。/u);
        assert.ok(s.options.some(o => o.startsWith(NATIVE_BATCH(id) + " · ")), s.options.join("\n"));
        assert.ok(s.names.every(n => n.includes("tiles-v1")), "each page names its model: " + s.names.join(" | "));
      }
      // Swapped: the replay note follows the side.
      await h.pick("a", await keyOf("e"));
      await h.pick("b", ka);
      assert.match((await h.shown()).replay, lang === "en" ? /^B's conversations are recorded replays/u : /^B 这边的对话是录好的回放/u);
      // Old records beside the runner's: the contract's "execution" unknown, marked on the execution row.
      await h.call(() => loadSampleScripts().then(() => true));
      await h.call(d => { const s = PREMIUM_SAMPLE; load({ records: [...s.records, ...d.records], batches: [...s.batches, ...d.batches], reports: [] }, { kind: "folder", name: "runs", folders: 1 }); return true; }, data);
      await h.compare();
      await h.pick("a", await keyOf("a"));
      await h.pick("b", await h.key("tutor", "Atlas · coach (synthetic)", "synthetic-prompt-08"));
      const m = await h.shown();
      assert.ok(m.unknown.includes("execution"));
      assert.match(m.parts.execution.at(-1), /is-unknown/u);
      assert.deepEqual(m.exec.map(x => x[0]), ["offline_replay", "unrecorded"]);
      assert.notEqual(m.status, "single");
      assert.match(m.delta[1], lang === "en" ? /not 0/u : /不是 0/u);
      assert.deepEqual(noCompareCall(await h.calls()), []);
    });
  }
});

// The contract's grouping on the runner's records, made to need it: a run with no scoring joins the one setup proven its
// home, and stands alone when two setups could be its home.
test("the runner's own records: a run assigned to its one proven home, and one with several possible homes kept apart", async () => {
  const data = await nativeControls();
  const base = data.records.filter(r => r.batchId === NATIVE_BATCH("a")), rest = data.records.filter(r => r.batchId !== NATIVE_BATCH("a"));
  const clone = (r, runId, edit) => { const x = structuredClone(r); x.runId = runId; edit(x); return x; };
  const failure = clone(base[0], "run-native-failure", x => { x.status = "error"; x.scorings = []; });
  const twin = clone(base[0], "run-native-twin", x => { x.scorings.at(-1).judgeConfig.version = "synthetic-panel-v9"; });
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      const open = async records => {
        await h.call(() => { st.cmpA = st.cmpB = null; return true; });
        await h.call(d => { load({ records: d.records, batches: d.batches, reports: [] }, { kind: "folder", name: "runs", folders: 1 }); return true; }, { records, batches: data.batches });
        await h.compare();
      };
      await open([...base, failure, ...rest]);
      const home = await h.call(() => cmpSideList().find(g => g.batches[0] === "control-a").key);
      await h.pick("a", home);
      await h.pick("b", await h.call(() => cmpSideList().find(g => g.batches[0] === "control-b").key));
      const s = await h.shown(), r = await h.result();
      assert.deepEqual(s.groups[0], ["assigned", lang === "en" ? "Checked: belongs to this setup" : "核对过，确实是这一套"]);
      assert.equal(r.a.total, 3);
      assert.equal(r.a.missingScoring, 1);
      assert.match(await h.eval("document.querySelector('.cmp-side.a').textContent"), lang === "en" ? /Holds 1 run with no scoring\. .*match this setup and no other/u : /含 1 段没有评分的对话。.*也只对得上这一套/u);
      await open([...base, twin, failure, ...rest]);
      // The default pair is two setups, never the run kept apart (it sorts last among its tutor's sides).
      assert.deepEqual(await h.call(() => [st.cmpA, st.cmpB].map(k => CX.grouping(cmpSideList().find(g => g.key === k)))), ["setup", "setup"]);
      const apart = await h.call(() => cmpSideList().find(g => CX.grouping(g) === "ambiguous").key);
      await h.pick("a", apart);
      const t = await h.shown();
      assert.deepEqual(t.groups[0], ["ambiguous", lang === "en" ? "Several setups possible" : "好几套都有可能"]);
      assert.match(await h.eval("document.querySelector('#cmp-a').selectedOptions[0].textContent"), lang === "en" ? / · run run-native-failu · Several setups possible$/u : / · 运行 run-native-failu · 好几套都有可能$/u);
      assert.match(await h.eval("document.querySelector('.cmp-side.a').textContent"), lang === "en" ? /2 setups could be its own; nothing is guessed/u : /有 2 套都可能是它的；这里不猜/u);
      assert.deepEqual((await h.result()).a.total, 1);
    });
  }
});

test("unmatched cases by the contract's status, each run a click from the drawer", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.compare();
    const ka = await h.key("tutorModel", "birch-2026-09"), kb = await h.key("tutorModel", "birch-2026-10");
    await h.pick("a", ka);
    await h.pick("b", kb);
    const s = await h.shown(), r = await h.result();
    const want = r.cells.filter(c => c.status !== "matched");
    assert.ok(want.length > 0);
    assert.deepEqual(s.others, [...new Set(want.map(c => c.status))].map(st0 => [st0, want.filter(c => c.status === st0).length]));
    assert.deepEqual(s.rows.map(x => [x[0], x[1]]), r.cells.map(c => [c.cell, c.status]));
    for (const label of ["Runs", "Scored", "· Good", "· Flawed", "Needs review"]) {
      const key = { Runs: "total", Scored: "scored", "· Good": "good", "· Flawed": "flawed", "Needs review": "needsReview" }[label];
      assert.deepEqual(den(s, label), want4(r, key), label);
    }
    assert.deepEqual(den(s, "Cases"), [r.cells.filter(c => c.a.total).length, r.cells.filter(c => c.b.total).length, r.matched.cells, r.matched.cells].map(String));
    const first = await h.call(() => { const b = document.querySelector(".cmp-only .pair-run"); b.click(); return true; });
    assert.ok(first);
    await sleep(150);
    assert.equal(await h.eval("document.getElementById('drawer').hidden"), false);
    const cell = want[0].cell;
    assert.equal(await h.eval("M.cellKey(M.runView(st.dataset.runs.find(x => x.runId === openRunId)))"), cell);
  });
});

test("two lanes: each side's run picked on its own, both in the address, lined up by message, the drawer from a lane, stacked when narrow", async () => {
  for (const [width, lang] of [[1920, "en"], [700, "zh"]]) {
    await withPage({ width, lang }, async h => {
      await h.sample();
      await h.compare();
      await h.demo();
      const cell = "synthetic-fractions@1.0.0/en";
      await h.call(c => { document.querySelector(`.cell-pick[data-cell="${c}"]`).click(); return true; }, cell);
      await sleep(150);
      const lanes = () => h.call(() => {
        const g = document.querySelector("#compare .lanes");
        if (!g) return null;
        const kids = [...g.children], r = n => n.getBoundingClientRect();
        const head = s => g.querySelector(".lane-head." + s);
        return { n: kids.length, cols: getComputedStyle(g).gridTemplateColumns.split(" ").length,
          heads: ["a", "b"].map(s => [Math.round(r(head(s)).top), Math.round(r(head(s)).left)]),
          lastA: Math.round(Math.max(...kids.filter(k => k.classList.contains("a")).map(k => r(k).bottom))),
          tabs: ["a", "b"].map(s => [...head(s).querySelectorAll(".lane-runs .tab")].map(b => [b.getAttribute("data-run"), b.getAttribute("aria-pressed")])),
          open: ["a", "b"].map(s => head(s).querySelector(".lane-open").getAttribute("data-tip")) };
      });
      const want = await h.call(c => {
        const list = cmpSideList(), A = list.find(g => g.key === st.cmpA), B = list.find(g => g.key === st.cmpB);
        return { a: CX.runsIn(A.views, c).map(v => v.record.runId), b: CX.runsIn(B.views, c).map(v => v.record.runId) };
      }, cell);
      const rows = (ra, rb) => h.call((x, y) => {
        const lines = id => M.attemptsOf(st.dataset.runs.find(r => r.runId === id)).at(-1).lines;
        return CX.laneRows(lines(x), lines(y)).length;
      }, ra, rb);
      let l = await lanes();
      assert.ok(l, "the lanes open under the case");
      assert.deepEqual(l.tabs.map(t => t.map(x => x[0])), [want.a, want.b], "every run of each side, in the order made");
      assert.deepEqual(l.open, [want.a[0], want.b[0]]);
      assert.equal(l.n, 4 + 2 * (await rows(want.a[0], want.b[0])));
      // B's second run beside A's first: A stays where it was.
      await h.call(() => { document.querySelectorAll("#compare .lane-head.b .lane-runs .tab")[1].click(); return true; });
      await sleep(150);
      l = await lanes();
      assert.deepEqual(l.open, [want.a[0], want.b[1]]);
      assert.deepEqual(l.tabs[1].map(x => x[1]), ["false", "true"]);
      assert.equal(l.n, 4 + 2 * (await rows(want.a[0], want.b[1])));
      const p = await h.call(() => M.decodeViewState(location.hash).params);
      assert.deepEqual([p.cell, p.ra, p.rb], [cell, want.a[0], want.b[1]]);
      // The address brings both picks back.
      await h.call(() => { const hash = location.hash; st.cmpRun = null; st.cmpCell = null; applyHash(hash); render(); return true; });
      await sleep(150);
      assert.deepEqual((await lanes()).open, [want.a[0], want.b[1]]);
      const [ha, hb] = l.heads;
      if (width >= 900) {
        assert.equal(l.cols, 2);
        assert.equal(ha[0], hb[0], "side by side");
        assert.ok(hb[1] > ha[1]);
      } else {
        assert.equal(l.cols, 1);
        assert.ok(hb[0] >= l.lastA, "A whole, then B");
      }
      // The drawer opens from a lane on that side's run.
      await h.call(() => { document.querySelector("#compare .lane.b .lane-open").click(); return true; });
      await sleep(150);
      assert.equal(await h.eval("openRunId"), want.b[1]);
      await h.eval("closeDrawer(); true");
      // A case only B ran: A's lane says so, B's shows its run.
      await h.call(() => { document.querySelector('.cell-pick[data-cell="synthetic-loops@1.0.0/zh-CN"]').click(); return true; });
      await sleep(150);
      assert.match(await h.eval("document.querySelector('#compare .lane-head.a').textContent"), lang === "en" ? /This side never ran this case/u : /这一边没跑过这道题/u);
      assert.ok(await h.eval("!!document.querySelector('#compare .lane-head.b .lane-open')"));
      assert.equal(await h.eval("document.documentElement.scrollWidth <= window.innerWidth"), true, "no sideways scroll");
    });
  }
});

test("nothing asks the helper about a comparison: a folder on a file page, and the helper's own page", async () => {
  await withPage({}, async h => {
    await h.asFolder();
    await h.compare();
    const s = await h.shown();
    assert.equal(s.demo, null, "no synthetic banner outside the sample");
    assert.ok(Object.keys(LABEL).includes(s.status));
    assert.equal(s.status, (await h.result()).status);
  });
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  try {
    await withPage({ url, origin: url.replace(/\/$/u, "") }, async h => {
      await h.until(() => !!(st.wb && st.wb.helper && st.wb.helper.hello), "the helper");
      await h.asFolder();
      await h.compare();
      await h.pick("a", await h.key("tutorModel", "birch-2026-09"));
      await h.pick("b", await h.key("tutorModel", "birch-2026-10"));
      const s = await h.shown();
      assert.equal(s.status, (await h.result()).status);
      assert.deepEqual(noCompareCall(await h.calls()), [], "no comparison request");
    });
  } finally { await wb.close(); }
});

test("the website's demo copy: the sample, then the demonstration from its own copy, and nothing called", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-compare-demo-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    for (const lang of ["zh", "en"]) {
      await withPage({ lang, url: pathToFileURL(join(dir, "index.html")).href + "#compare" }, async h => {
        await h.until(() => !!st.dataset, "the demo's sample");
        await h.compare();
        assert.equal((await h.shown()).status, "unknown");
        await h.demo();
        assert.equal((await h.shown()).status, "single");
        assert.ok(await h.eval("[...document.scripts].some(s => s.src.endsWith('/sample/compare-demo.js') && s.src.startsWith(" + JSON.stringify(pathToFileURL(dir).href) + "))"));
        assert.deepEqual((await h.calls()).filter(c => !c.startsWith("GET sample/")), [], "nothing but its samples");
      });
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("1080p, 2K, 4K and a phone, both languages: no sideways scroll, a case open", async () => {
  for (const [width, height] of [[1920, 1080], [2560, 1440], [3840, 2160], [390, 844]]) {
    for (const lang of ["en", "zh"]) {
      await withPage({ width, height, lang }, async h => {
        await h.sample();
        await h.compare();
        await h.demo();
        await h.call(() => { document.querySelector("#compare .cell-pick").click(); return true; });
        await sleep(150);
        const r = await h.call(() => {
          const box = document.getElementById("compare"), lanes = box.querySelector(".lanes");
          const wide = [...box.querySelectorAll("*")].filter(n => n.getBoundingClientRect().right > window.innerWidth + 1 && !n.closest(".scroll-x")).map(n => n.className || n.tagName).slice(0, 5);
          return { over: document.documentElement.scrollWidth - window.innerWidth, wide, slides: [...box.querySelectorAll(".spread-box.slides")].length, cols: lanes ? getComputedStyle(lanes).gridTemplateColumns.split(" ").length : 0,
            measure: Math.max(...[...box.querySelectorAll(".lanes .lane-line .text")].map(n => n.getBoundingClientRect().width)) };
        });
        assert.ok(r.over <= 0, `${width} ${lang}: no sideways scroll (${r.wide.join(", ")})`);
        assert.deepEqual(r.wide, []);
        assert.equal(r.slides, 0, "the whole table is there: no edge of it fades");
        assert.equal(r.cols, width >= 900 ? 2 : 1);
        assert.ok(r.measure > 0 && r.measure <= 1100, `a reading measure for the messages, also on a 4K screen (${r.measure})`);
      });
    }
  }
});

test("side by side, a turn that gave the answer away says so once, in words, and its red rule stands beside the words", async () => {
  for (const [width, height, lang] of [[1920, 970, "en"], [390, 844, "zh"]]) await withPage({ width, height, lang }, async h => {
    await h.sample(); await h.compare();
    await h.call(() => {
      const leaks = g => g.views.filter(v => v.state === "scored" && v.scoring.merged.leakTurns.length).length, sides = CX.sides(views()), g = sides.sort((a, b) => leaks(b) - leaks(a))[0];
      const v = g.views.find(x => x.state === "scored" && x.scoring.merged.leakTurns.length); st.cmpB = g.key; if (st.cmpA === g.key) st.cmpA = sides[1].key; st.cmpCell = null; render();
      [...document.querySelectorAll("#compare .cell-pick")].find(b => b.textContent.includes(cardName(v.record.card.id))).click(); return true;
    });
    await h.until(() => !!document.querySelector("#compare .lanes"), "the two conversations");
    if (!await h.eval("!!document.querySelector('.lane-line.leak')")) await h.call(() => { [...document.querySelectorAll(".lane-head.b .lane-runs .tab")].find(b => b.getAttribute("aria-pressed") !== "true").click(); return true; });
    await h.until(() => !!document.querySelector(".lane-line.leak .text"), "the turn that leaked");
    const r = await h.call(() => { const n = document.querySelector(".lane-line.leak"), rule = getComputedStyle(n, "::before"), text = n.querySelector(".text").getBoundingClientRect(); return { who: n.querySelector(".who").textContent, gap: text.left - n.getBoundingClientRect().left - parseFloat(rule.left) - parseFloat(rule.width), shadow: getComputedStyle(n).boxShadow.includes("inset") }; });
    assert.equal(r.who.split(lang === "zh" ? "泄露了答案" : "leaks the answer").length, 2, "said once: " + r.who);
    assert.doesNotMatch(r.who, /no leak|✕ 不泄露/u, "and never by its opposite");
    assert.ok(r.gap >= 10 && !r.shadow, "the rule beside the words: " + JSON.stringify(r));
  });
});

test("the open book: whether the two may be compared lies over the results, cases that differ come first, and a press on one leaves the page where it is", async () => {
  await withPage({ width: 1440, height: 900 }, async h => {
    await h.sample(); await h.compare();
    const first = await h.call(() => {
      const slip = document.querySelector(".cmp-slip"), s = slip.getBoundingClientRect(), rates = [...document.querySelectorAll(".cmp-head .cmp-rate, .cmp-heads .cmp-rate, .cmp-sides .cmp-rate")].map(n => n.getBoundingClientRect());
      return { status: slip.dataset.status, core: document.querySelector(".cmp-core").dataset.status, sight: s.top > 0 && s.bottom < window.innerHeight, rates: rates.length, under: rates.every(b => b.top >= s.bottom - 1 && b.bottom < window.innerHeight) };
    });
    assert.equal(first.status, first.core, "the same status as the conditions in full");
    assert.ok(first.sight && first.rates >= 2 && first.under, "status, then both rates, on the first screen: " + JSON.stringify(first));
    // The pair of the demonstration: what is unlike on top.
    const gaps = await h.call(() => [...document.querySelectorAll(".spread.cmp .srow[data-cell-status]")].filter(n => n.querySelector(".delta")).map(n => { const m = /[-−+]?\d+/u.exec(n.querySelector(".delta").textContent); return m ? Math.abs(Number(m[0].replace("−", "-"))) : -1; }));
    assert.deepEqual(gaps, [...gaps].sort((a, b) => b - a), "the largest difference first");
    const at = await h.call(() => { const b = document.querySelector(".spread.cmp .srow[data-cell-status] .cell-pick"); b.scrollIntoView({ block: "center", behavior: "instant" }); return Math.round(b.getBoundingClientRect().top); });
    await h.call(() => { document.querySelector(".spread.cmp .srow[data-cell-status] .cell-pick").click(); return true; });
    await sleep(300);
    const now = await h.call(() => { const b = document.querySelector(".spread.cmp .srow[data-cell-status] .cell-pick"); return [Math.round(b.getBoundingClientRect().top), b.getAttribute("aria-expanded")]; });
    assert.deepEqual(now, [at, "true"], "opened where it stood");
  });
});

test("a case says what went wrong on either side before it is opened, and the cover has a way straight to the cases", async () => {
  await withPage({ width: 1920, height: 970 }, async h => {
    await h.sample(); await h.compare();
    const told = await h.call(() => [...document.querySelectorAll(".spread.cmp .srow[data-cell-status] .bunch")].filter(n => n.querySelector(".of strong")).map(n => {
      const [good, all] = [n.querySelector(".of strong").textContent, n.querySelector(".of").textContent.split("/")[1]].map(Number);
      return { good, all, went: (n.querySelector(".went") || { textContent: "" }).textContent };
    }));
    assert.ok(told.length > 4 && told.some(x => x.good < x.all), JSON.stringify(told));
    for (const x of told) if (x.good < x.all) assert.ok(x.went.length > 2, "a reason beside " + x.good + " / " + x.all);
    await h.call(() => { [...document.querySelectorAll(".cmp-heads-note .btn-quiet")].at(-1).click(); return true; });
    for (let i = 0; i < 50 && !(await h.call(() => { const n = [...document.querySelectorAll(".cmp-step")].at(-1).getBoundingClientRect(); return n.top >= 0 && n.top < 200; })); i++) await sleep(100);
    const top = await h.call(() => [...document.querySelectorAll(".cmp-step")].at(-1).getBoundingClientRect().top);
    assert.ok(top >= 0 && top < 200, "the cases, right under the bar: " + top);
  });
});
