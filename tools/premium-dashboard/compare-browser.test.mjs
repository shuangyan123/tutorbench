// Compare (OBS-002 B7-B, app/21-compare.js) in a real browser: Chrome or Chromium over CDP, the transport of the other
// Observatory browser tests. Codex's comparison contract (B7-A) is not here yet, so the page holds no verdict from the
// Core: these tests check that it says why, reads every number descriptively and asks the helper nothing about a
// comparison; the four verdict states are put into the page by the test, as the screenshots do, and must say so.
//
// - Order: what is compared and how it differs (pickers, swap, both sides, the setups as recorded) before the Core's
//   step, the results and the case-by-case reader.
// - No verdict: the synthetic sample, a page opened as a file, the helper without the contract and a side that is not
//   one tutor in one batch each say why, and say "descriptive comparison only"; nothing asks the helper about it.
// - Verdicts put into the page: single_variable reads as one change's difference, multi_variable and unknown read
//   descriptively, incomparable gives no difference at all; each says it is an interface demo; a swap, another pick or
//   other data drops it for good.
// - Results: pass rates on the cells both sides scored, the denominators, the coverage and the unmatched cells (each
//   run opens the drawer), equal to the model's own counts.
// - Two lanes: a cell opens A beside B, paired by repeat and lined up message by message, with verdicts, reasons,
//   failure evidence and judges; the drawer opens from a lane; on a narrow screen A comes whole, then B.
// - The demonstration pair of the synthetic sample, labelled synthetic, also on the website's demo copy.
// - 1080p, 2K and 4K desktops and a phone, both languages: no sideways scroll, lanes side by side only when wide, the
//   messages kept to a reading measure on the widest screens.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, Event, M, CX, PREMIUM_SAMPLE, getComputedStyle, isEval, load, loadSampleScripts, location, render, st, views, window, setTimeout */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { writeDemo } from "./demo-page.mjs";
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
      // The setups the picker offers, found by what the records hold.
      key: (field, value, batches) => page.call((f, v, b) => {
        const g = M.setups(views().filter(isEval)).filter(x => x.views.some(y => y.state === "scored")).find(x => x.setup[f] === v && (b == null || x.batches.join() === b));
        return g ? g.key : null;
      }, field, value, batches ?? null),
      pick: (side, key) => page.call((s, k) => { const sel = document.getElementById("cmp-" + s); sel.value = k; sel.dispatchEvent(new Event("change")); return sel.value === k; }, side, key),
      // What the compare plate shows, top to bottom.
      shown: () => page.call(() => {
        const box = document.getElementById("compare"), q = s => box.querySelector(s), all = s => [...box.querySelectorAll(s)];
        const order = ["#cmp-a", ".cmp-sides", ".dtable", ".cmp-core", ".cmp-heads", "table.cmp-den", ".cmp-cover", ".spread.cmp"].map(s => q(s));
        const pos = order.map(n => (n ? n.getBoundingClientRect().top + window.scrollY : null));
        return {
          steps: all(".cmp-step h3").map(n => n.textContent), pos,
          demo: q(".cmp-demo") ? { text: q(".cmp-demo").textContent, on: q(".cmp-demo").classList.contains("on") } : null,
          status: q(".cmp-core") && q(".cmp-core").getAttribute("data-status"), title: q(".core-title") && q(".core-title").textContent,
          why: q(".core-why") && q(".core-why").textContent, staged: q(".core-staged") ? q(".core-staged").textContent : null,
          read: q(".cmp-read") && [q(".cmp-read").className, q(".cmp-read").textContent],
          factors: all(".cmp-factors .drow:not(.head)").map(r => [...r.children].map(c => c.textContent)),
          delta: q(".cmp-delta") && [q(".cmp-delta").className, q(".cmp-delta").textContent],
          rates: all(".cmp-head .cmp-rate").map(n => n.textContent),
          den: all("table.cmp-den tbody tr").map(r => [...r.children].map(c => c.textContent)),
          cover: q(".cmp-cover > p") && q(".cmp-cover > p").textContent,
          onlyA: all(".cmp-only.a li").length, onlyB: all(".cmp-only.b li").length,
          chartDelta: all(".spread.cmp .srow:not(.axis-row) .delta").map(n => n.textContent),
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
// A verdict in the page's form, put into the page for the pair on screen (never the Core's: nothing sets one yet).
const VERDICTS = {
  single_variable: { status: "single_variable", code: "verified", factors: [{ id: "tutorModel", state: "same", a: "atlas-2026-11", b: "atlas-2026-11" }, { id: "tutorPrompt", state: "differs", a: "synthetic-coach 1.0.0", b: "synthetic-coach 1.1.0" }], varied: ["tutorPrompt"], matching: { common: 6, onlyA: 0, onlyB: 0 } },
  multi_variable: { status: "multi_variable", code: "verified", factors: [{ id: "tutorPrompt", state: "differs", a: "p1", b: "p2" }, { id: "judgeConfig", state: "differs", a: "v1", b: "v2" }], varied: ["tutorPrompt", "judgeConfig"], matching: null },
  unknown: { status: "unknown", code: "factor_unrecorded", factors: [{ id: "tutorParams", state: "unknown", a: null, b: null }], varied: [], matching: null },
  incomparable: { status: "incomparable", code: "protocol_differs", factors: [], varied: [], matching: null },
};
const stage = (h, v) => h.call(x => {
  const r = CX.checkVerdict(x);
  if (!r.ok) return r.rule;
  st.cmpCore = { kind: "verdict", value: r.value, dataset: st.dataset, a: st.cmpA, b: st.cmpB };
  render();
  return true;
}, v);

test("the sample opens on its demonstration: conditions first, not checked, descriptive only, no request", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      const s = await h.shown();
      assert.equal(s.steps.length, 4);
      assert.deepEqual(s.steps.map(x => x.match(/^[IV]+/u)[0]), ["I", "II", "III", "IV"]);
      // Top to bottom: pickers, both sides, the setups as recorded, the Core's step, results, denominators, coverage, cells.
      assert.ok(s.pos.every(p => p != null), "every part is on screen");
      assert.deepEqual(s.pos, [...s.pos].sort((a, b) => a - b), "in that order");
      assert.ok(s.demo && s.demo.on, "the demonstration is what opens");
      assert.match(s.demo.text, lang === "en" ? /synthetic data.*no model's real results.*no formal research finding/u : /合成数据.*不是任何模型的真实结果.*不是正式科研结论/u);
      assert.equal(await h.call(() => st.cmpA === M.setups(views().filter(isEval)).find(g => g.batches.join() === "synthetic-prompt-08" && g.setup.tutor === "Atlas · coach (synthetic)").key), true);
      assert.equal(s.status, "none");
      assert.equal(s.title, lang === "en" ? "Not checked" : "未核验");
      assert.match(s.why, lang === "en" ? /synthetic sample was never checked by a Core/u : /合成样例没有经过 Core 核验/u);
      assert.equal(s.staged, null);
      assert.match(s.read[0], /\bdesc\b/u);
      assert.match(s.read[1], lang === "en" ? /^Descriptive comparison only\./u : /^只能做描述性比较。/u);
      assert.match(s.delta[1], lang === "en" ? /descriptive difference/u : /描述性差值/u);
      assert.doesNotMatch(s.delta[0], /\b(up|down)\b/u, "a descriptive difference is never coloured as a gain or a loss");
      assert.deepEqual(noCompareCall(await h.calls()), []);
    });
  }
});

test("swap and pick: the sides exchange, the difference flips, the address follows", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.compare();
    const [a, b] = await h.call(() => [st.cmpA, st.cmpB]);
    const before = await h.shown();
    await h.call(() => { document.querySelector("#compare .swap").click(); return true; });
    await sleep(150);
    assert.deepEqual(await h.call(() => [st.cmpA, st.cmpB]), [b, a]);
    const after = await h.shown();
    assert.deepEqual(after.rates, [...before.rates].reverse());
    const sign = x => x.match(/^([+−±])/u)[1];
    assert.equal(sign(after.chartDelta[0]), sign(before.chartDelta[0]) === "+" ? "−" : sign(before.chartDelta[0]) === "−" ? "+" : "±");
    const p = await h.call(() => M.decodeViewState(location.hash).params);
    assert.deepEqual([p.a, p.b], await h.call((x, y) => [M.shortKey(x), M.shortKey(y)], b, a));
    // Picking the same setup on both sides compares nothing.
    await h.pick("b", b);
    assert.match(await h.eval("document.getElementById('compare').textContent"), /Both sides are the same setup/u);
    assert.equal(await h.eval("!!document.querySelector('#compare .cmp-core')"), false);
  });
});

test("verdicts put into the page: four states, each labelled as an interface demo, dropped by a swap or other data", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      await h.compare();
      for (const [status, v] of Object.entries(VERDICTS)) {
        assert.equal(await stage(h, v), true, status);
        const s = await h.shown();
        assert.equal(s.status, status);
        assert.match(s.staged, lang === "en" ? /^Interface demo: .*not an answer from the local Core/u : /^界面状态演示：.*不是本机 Core 的答复/u, status);
        if (status === "single_variable") {
          assert.match(s.title, lang === "en" ? /^Single variable: only one factor differs \(Tutor prompt\)$/u : /^单变量：只差一项（导师 prompt）$/u);
          assert.match(s.read[0], /\beffect\b/u);
          assert.match(s.read[1], lang === "en" ? /not a formal research finding/u : /不是正式科研结论/u);
          assert.match(s.delta[1], lang === "en" ? /single-variable difference, checked by the Core/u : /Core 核验的单变量差值/u);
          assert.deepEqual(s.factors.map(r => r[3]), lang === "en" ? ["same", "differs"] : ["相同", "不同"]);
          assert.match(await h.eval("document.querySelector('.cmp-core-block').textContent"), lang === "en" ? /6 in common · 0 only in A · 0 only in B/u : /共同 6 组 · 只有 A 0 组 · 只有 B 0 组/u);
        } else {
          assert.match(s.read[0], /\bdesc\b/u, status);
          assert.match(s.read[1], lang === "en" ? /^Descriptive comparison only\./u : /^只能做描述性比较。/u);
        }
        if (status === "multi_variable") assert.match(s.title, lang === "en" ? /^Multiple variables: 2 differ \(Tutor prompt, Judge configuration\)$/u : /^多变量：差 2 项（导师 prompt、评审配置）$/u);
        if (status === "unknown") assert.match(s.why, lang === "en" ? /A factor was not recorded/u : /有因素没有记录/u);
        if (status === "incomparable") {
          assert.match(s.delta[0], /\bnone\b/u);
          assert.match(s.delta[1], lang === "en" ? /Not comparable: no difference given/u : /不可比，不给差值/u);
          assert.ok(s.chartDelta.every(x => x === "—"), "no difference per cell either");
        } else assert.ok(s.chartDelta.some(x => x !== "—"));
      }
      // A verdict belongs to its pair and its data: a swap drops it, and swapping back does not bring it back.
      await stage(h, VERDICTS.single_variable);
      await h.call(() => { document.querySelector("#compare .swap").click(); return true; });
      await sleep(100);
      assert.equal((await h.shown()).status, "none");
      await h.call(() => { document.querySelector("#compare .swap").click(); return true; });
      await sleep(100);
      assert.equal((await h.shown()).status, "none");
      await stage(h, VERDICTS.single_variable);
      await h.sample();
      await h.compare();
      assert.equal((await h.shown()).status, "none", "reloaded data drops it");
      // A malformed verdict is never held.
      assert.equal(await stage(h, { ...VERDICTS.single_variable, varied: [] }), "varied");
    });
  }
});

test("results: rates, denominators, coverage and unmatched cells, as the model counts them", async () => {
  await withPage({}, async h => {
    await h.sample();
    await h.compare();
    const ka = await h.key("tutorModel", "birch-2026-09"), kb = await h.key("tutorModel", "birch-2026-10");
    assert.ok(ka && kb);
    assert.ok(await h.pick("a", ka));
    assert.ok(await h.pick("b", kb));
    await sleep(100);
    const want = await h.call((a, b) => {
      const list = M.setups(views().filter(isEval));
      const A = list.find(g => g.key === a), B = list.find(g => g.key === b), c = CX.coverage(A.views, B.views);
      return { base: [c.baseA, c.baseB], all: [c.allA, c.allB], common: c.common.length, onlyA: c.onlyA.length, onlyB: c.onlyB.length, runsB: c.onlyB.flatMap(x => x.views.map(v => v.record.runId)) };
    }, ka, kb);
    const s = await h.shown();
    const row = label => s.den.find(r => r[0] === label).slice(1).map(Number);
    assert.deepEqual(row("Runs"), want.base.map(x => x.total));
    assert.deepEqual(row("Scored"), want.base.map(x => x.scored));
    assert.deepEqual(row("· Fail"), want.base.map(x => x.fail));
    assert.deepEqual(row("Needs review"), want.base.map(x => x.needsReview));
    assert.deepEqual(row("Unscorable (error, invalid student)"), want.base.map(x => x.error + x.studentInvalid));
    assert.deepEqual(row("All runs on this side"), want.all.map(x => x.total));
    assert.equal(s.cover, `${want.common} card–language pairs scored on both sides; ${want.onlyA} only in A; ${want.onlyB} only in B.`);
    assert.equal(s.onlyA, want.onlyA);
    assert.equal(s.onlyB, want.onlyB);
    assert.ok(want.onlyB > 0);
    assert.deepEqual(s.rates, want.base.map(x => Math.round(x.passRate * 100) + "%"));
    // Each unmatched run opens in the drawer.
    await h.call(() => { document.querySelector(".cmp-only.b .pair-run").click(); return true; });
    await sleep(150);
    assert.equal(await h.eval("document.getElementById('drawer').hidden"), false);
    assert.equal(await h.eval("openRunId"), want.runsB[0]);
  });
});

test("two lanes: A beside B by repeat, lined up message by message, the drawer from a lane, stacked when narrow", async () => {
  for (const [width, lang] of [[1920, "en"], [700, "zh"]]) {
    await withPage({ width, lang }, async h => {
      await h.sample();
      await h.compare();
      const ka = await h.key("tutorModel", "birch-2026-09"), kb = await h.key("tutorModel", "birch-2026-10");
      await h.pick("a", ka);
      await h.pick("b", kb);
      const cell = "synthetic-shadows@1.0.0/en";
      await h.call(c => { document.querySelector(`.cell-pick[data-cell="${c}"]`).click(); return true; }, cell);
      await sleep(150);
      const lanes = () => h.call(() => {
        const g = document.querySelector("#compare .lanes");
        if (!g) return null;
        const kids = [...g.children], r = n => n.getBoundingClientRect();
        return { n: kids.length, cols: getComputedStyle(g).gridTemplateColumns.split(" ").length,
          heads: kids.filter(k => k.classList.contains("lane-head")).map(k => [k.classList.contains("a") ? "a" : "b", k.textContent, Math.round(r(k).top), Math.round(r(k).left)]),
          lastA: Math.round(Math.max(...kids.filter(k => k.classList.contains("a")).map(k => r(k).bottom))),
          tabs: [...document.querySelectorAll("#compare .lanes-top .tab")].map(b => [b.textContent, b.getAttribute("aria-pressed")]),
          leak: kids.filter(k => k.classList.contains("b") && k.classList.contains("leak")).length,
          ev: kids.filter(k => k.classList.contains("lane-facts")).map(k => k.textContent) };
      });
      const want = await h.call((a, b, c) => {
        const list = M.setups(views().filter(isEval)), A = list.find(g => g.key === a), B = list.find(g => g.key === b);
        const inCell = g => g.views.filter(v => M.cellKey(v) === c);
        const pairs = CX.repeatPairs(inCell(A), inCell(B));
        const lines = v => (v ? M.attemptsOf(v.record).at(-1).lines : []);
        return pairs.map(p => ({ index: p.index, a: p.a && p.a.record.runId, b: p.b && p.b.record.runId, rows: CX.laneRows(lines(p.a), lines(p.b)).length }));
      }, ka, kb, cell);
      let l = await lanes();
      assert.ok(l, "the lanes open under the cell");
      assert.equal(l.n, 4 + 2 * want[0].rows, "two heads, two fact blocks, then one place per side per message");
      assert.deepEqual(l.tabs.map(x => x[1]), want.map((_, i) => (i === 0 ? "true" : "false")));
      assert.ok(l.ev.some(t => (lang === "en" ? /Leak at turn/u : /泄露/u).test(t)), "failure evidence in a lane");
      assert.ok(l.leak > 0, "the leaked turn is marked");
      const [ha, hb] = l.heads;
      if (width >= 900) {
        assert.equal(l.cols, 2);
        assert.equal(ha[2], hb[2], "side by side");
        assert.ok(hb[3] > ha[3]);
      } else {
        assert.equal(l.cols, 1);
        assert.ok(hb[2] >= l.lastA, "A whole, then B");
      }
      // The second repeat, and the address keeps it.
      if (want.length > 1) {
        await h.call(() => { document.querySelectorAll("#compare .lanes-top .tab")[1].click(); return true; });
        await sleep(150);
        l = await lanes();
        assert.equal(l.n, 4 + 2 * want[1].rows);
        assert.equal((await h.call(() => M.decodeViewState(location.hash).params)).rep, String(want[1].index));
      }
      // The drawer opens from a lane on that run.
      await h.call(() => { document.querySelector("#compare .lane.b .lane-open").click(); return true; });
      await sleep(150);
      assert.equal(await h.eval("openRunId"), want[want.length > 1 ? 1 : 0].b);
      assert.equal(await h.eval("document.documentElement.scrollWidth <= window.innerWidth"), true, "no sideways scroll");
    });
  }
});

test("no verdict without the Core: a file page, the helper without the contract, a mixed side; nothing asks", async () => {
  // A folder read on a page opened as a file: no helper.
  await withPage({}, async h => {
    await h.asFolder();
    await h.compare();
    const s = await h.shown();
    assert.equal(s.demo, null, "no demonstration outside the sample");
    assert.equal(s.status, "none");
    assert.match(s.why, /No local helper is connected/u);
  });
  // The helper's own page: the contract is not here, so the page says so and asks nothing about a comparison.
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  try {
    await withPage({ url, origin: url.replace(/\/$/u, "") }, async h => {
      await h.until(() => !!(st.wb && st.wb.helper && st.wb.helper.hello), "the helper");
      await h.asFolder();
      await h.compare();
      const ka = await h.key("tutorModel", "atlas-2026-10");
      const kb = await h.key("tutorModel", "birch-2026-09");
      await h.pick("a", ka);
      await h.pick("b", kb);
      let s = await h.shown();
      assert.equal(s.status, "none");
      assert.match(s.why, /not connected yet \(waiting for Codex's contract\).*does not decide this itself/u);
      assert.match(s.read[1], /^Descriptive comparison only\./u);
      // A side drawn from several batches cannot be sent at all.
      const many = await h.call(() => { const g = M.setups(views().filter(isEval)).find(x => x.batches.length > 1 && x.views.some(v => v.state === "scored")); return g.key; });
      await h.pick("b", many);
      s = await h.shown();
      assert.match(s.why, /^B is not one tutor in one batch/u);
      assert.match(await h.eval("document.querySelector('.cmp-side.b').textContent"), /Spans \d+ batches/u);
      assert.deepEqual(noCompareCall(await h.calls()), [], "no comparison request");
    });
  } finally { await wb.close(); }
});

test("the website's demo copy opens compare on the synthetic demonstration and calls nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "observatory-compare-demo-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    for (const lang of ["zh", "en"]) {
      await withPage({ lang, url: pathToFileURL(join(dir, "index.html")).href + "#compare" }, async h => {
        await h.until(() => !!st.dataset, "the demo's sample");
        await h.compare();
        const s = await h.shown();
        assert.ok(s.demo && s.demo.on);
        assert.equal(s.status, "none");
        assert.deepEqual((await h.calls()).filter(c => !c.startsWith("GET sample/")), [], "nothing but its sample");
      });
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("1080p, 2K, 4K and a phone, both languages: no sideways scroll, a cell open", async () => {
  for (const [width, height] of [[1920, 1080], [2560, 1440], [3840, 2160], [390, 844]]) {
    for (const lang of ["en", "zh"]) {
      await withPage({ width, height, lang }, async h => {
        await h.sample();
        await h.compare();
        await h.call(() => { document.querySelector("#compare .cell-pick").click(); return true; });
        await sleep(150);
        const r = await h.call(() => {
          const box = document.getElementById("compare"), lanes = box.querySelector(".lanes");
          const wide = [...box.querySelectorAll("*")].filter(n => n.getBoundingClientRect().right > window.innerWidth + 1 && !n.closest(".scroll-x")).map(n => n.className || n.tagName).slice(0, 5);
          return { over: document.documentElement.scrollWidth - window.innerWidth, wide, cols: lanes ? getComputedStyle(lanes).gridTemplateColumns.split(" ").length : 0,
            measure: Math.max(...[...box.querySelectorAll(".lanes .lane-line .text")].map(n => n.getBoundingClientRect().width)) };
        });
        assert.ok(r.over <= 0, `${width} ${lang}: no sideways scroll (${r.wide.join(", ")})`);
        assert.deepEqual(r.wide, []);
        assert.equal(r.cols, width >= 900 ? 2 : 1);
        assert.ok(r.measure > 0 && r.measure <= 1100, `a reading measure for the messages, also on a 4K screen (${r.measure})`);
      });
    }
  }
});
