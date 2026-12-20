// Study records, student calibration dependencies and pre-run checks (OBS-002 B8-B, app/22-study.js) in a real browser:
// Chrome or Chromium driven over the DevTools protocol (scripts/website-browser.mjs).
//
// B8-B frame, before Codex's B8-A contract is wired: the page asks nothing and says so in chapters I, II and V and on
// Plate IV. Where a test draws what a verified answer would look like, the study view or the pre-run view is put in
// by hand in the page's own shape (study.js) and the test says so: it checks the page's rules (batches by scoring
// protocol, never one denominator; a calibration row only from Core's answer; a block holds the confirmation and the
// start, unknown is never a pass), not any Core result. No model is called; nothing leaves the page.
/* global Event, catalogueNow, setTimeout, document, neNow, openDossier, prePut, render, renderNewLive, st, window */
import assert from "node:assert/strict";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));

async function withPage({ width = 1440, height = 900, lang = "en", url = PAGE, origin = null } = {}, run) {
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
    // Every request the page makes, by method and path.
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      window.__calls = [];
      const real = window.fetch;
      window.fetch = (u, o) => { window.__calls.push(((o && o.method) || "GET") + " " + String(u).split("?")[0]); return real(u, o); };
    })()` });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await sleep(100);
    const h = {
      page, errors,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      click: async selector => {
        const r = await page.call(s => {
          const n = document.querySelector(s);
          if (!n) return null;
          let b = n.getBoundingClientRect();
          if (b.top < 70 || b.bottom > window.innerHeight) { n.scrollIntoView({ block: "center" }); b = n.getBoundingClientRect(); }
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        }, selector);
        assert.ok(r, "on the page: " + selector);
        await sleep(60);
        await page.click(r.x, r.y);
        await sleep(200);
      },
      fill: async (selector, value) => {
        assert.ok(await page.call((q, v) => { const n = document.querySelector(q); if (!n) return false; n.value = v; n.dispatchEvent(new Event("input", { bubbles: true })); return true; }, selector, value), selector);
        await sleep(150);
      },
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
        await sleep(150);
      },
      until: async (expr, label, tries = 80, args = []) => {
        const now = () => typeof expr === "function" ? page.call(expr, ...args) : page.evaluate(expr);
        for (let i = 0; i < tries; i++) { if (await now()) return; await sleep(150); }
        assert.fail("waited for " + label);
      },
      text: sel => page.call(q => { const n = document.querySelector(q); return n ? n.textContent.replace(/\s+/gu, " ").trim() : null; }, sel),
      lang: async l => { await page.call(x => { st.lang = x; render(); return true; }, l); await sleep(150); },
      open: async (id, ch) => { await page.call((i, c) => { openDossier(i, c); return true; }, id, ch); await sleep(200); },
      // A study view put in by hand, in the page's own shape, for one dossier (the frame's stand-in for B8-A's reader).
      put: async (id, view) => { await page.call((i, v) => { st.sy = { views: new Map([[i, v]]) }; render(); return true; }, id, view); await sleep(150); },
      calls: () => page.call(() => window.__calls.slice()),
      // The reliability table's row for one check: its class, state and basis.
      row: key => page.call(k => {
        const tr = [...document.querySelectorAll("#dos-reliability table.dr-table tbody tr")].find(r => r.querySelector("th").textContent === k);
        return tr ? { cls: tr.className, state: tr.children[1].textContent, what: tr.children[2].textContent } : null;
      }, key),
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

const A = "premium/synthetic-prompt-08";
// The frame's stand-in for a verified answer: four batches, two under one scoring protocol, one under another and one
// whose protocol is not known. Every value is made up for the test and named as such on screen ("frame preview").
const view = lang => ({
  state: "ok", readAt: "2026-12-20T07:30:00Z",
  records: [{
    id: "study-frame-preview", sha256: "sha256:" + "ab".repeat(32),
    question: lang === "zh" ? "导师提示词 08 换成 09（外壳预览）<img src=x onerror=window.__xss=1>" : "Tutor prompt 08 against 09 (frame preview) <img src=x onerror=window.__xss=1>",
    design: { type: "single_variable", holdFixed: ["tutor model", "student"] }, metric: "pass rate", claims: ["frame preview claim"],
    spec: { state: "verified", source: "sha256:" + "11".repeat(32), config: "sha256:" + "22".repeat(32), note: "frame preview" },
    batches: [
      { out: "runs/premium", batchId: "synthetic-prompt-08", role: "A", protocol: { key: "p-panel-v2", label: "panel-v2" }, link: "verified" },
      { out: "runs/premium", batchId: "synthetic-pilot-02", role: "pilot", protocol: { key: "p-panel-v1", label: "panel-v1" }, link: "mismatch" },
      { out: "runs/premium", batchId: "synthetic-prompt-09", role: "B", protocol: { key: "p-panel-v2", label: "panel-v2" }, link: "verified" },
      { out: "runs/premium", batchId: "synthetic-smoke-04", role: "smoke", protocol: null, link: "linked" },
      { out: "runs/premium", batchId: "synthetic-smoke-03", role: "smoke", protocol: { key: "" }, link: "missing" },
    ],
  }],
  calibration: {
    state: "verified", deps: [{ out: "runs/premium", batchId: "synthetic-calibration-16", verdict: "PASS", at: "2026-12-18T10:00:00Z", boundary: "partial",
      scope: [{ dim: "student_model", calibrated: ["student-a"], evaluated: ["student-a"], covered: "yes" }, { dim: "languages", calibrated: ["en"], evaluated: ["en", "zh-CN"], covered: "no" },
        { dim: "cards", calibrated: ["c@1"], evaluated: ["c@1", "d@1"], covered: "maybe" }, { dim: "frame_preview_dimension", calibrated: [], evaluated: ["x"], covered: "unknown" }] }],
  },
});

test("B8 frame, nothing connected: chapters I, II and V and Plate IV say so, nothing reads as verified, and nothing is asked", async () => {
  await withPage({}, async h => {
    await h.sample();
    assert.equal(await h.eval("ObservatoryStudy.WIRED"), false);
    for (const lang of ["en", "zh"]) {
      await h.lang(lang);
      const word = lang === "zh" ? /未接入/u : /Not connected/u;
      await h.open(A, "conclusion");
      // I: the research question comes first, before the batch's own conclusion.
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#dossier > section.dos-plate')].map(s => s.id)"), ["dos-study", "dos-conclusion"]);
      assert.match(await h.text("#dos-study .sy-state"), word);
      assert.equal(await h.eval("document.querySelector('#dos-study .sy-unwired') !== null && !document.querySelector('#dos-study .sy-record') && !document.querySelector('.dos-head .sy-head')"), true);
      await h.open(A, "protocol");
      assert.deepEqual(await h.eval("[...document.querySelectorAll('#dossier > section.dos-plate')].map(s => s.id)"), ["dos-protocol", "dos-spec"]);
      assert.match(await h.text("#dos-spec .sy-state"), word);
      await h.open(A, "reliability");
      const cal = await h.row(lang === "zh" ? "模拟学生校准" : "Student calibration");
      assert.match(cal.cls, /dr-unset/u, JSON.stringify(cal));
      assert.match(cal.what, /B8-A/u, "the row says why: the interface is not wired");
      assert.doesNotMatch(cal.state + cal.what, lang === "zh" ? /已核验|已校准(?!。)/u : /verified|is calibrated/iu);
      assert.match(await h.text("#dos-calib-dep .sy-state"), word);
      assert.equal(await h.eval("document.querySelectorAll('#dos-calib-dep .sy-dep').length"), 0);
      // A calibration batch is itself, and has no dependency plate.
      await h.open("premium/synthetic-calibration-16", "reliability");
      assert.match((await h.row(lang === "zh" ? "模拟学生校准" : "Student calibration")).cls, /dr-self/u);
      assert.equal(await h.eval("!!document.getElementById('dos-calib-dep')"), false);
    }
    // Every other evaluation keeps its own chapters (no study plate for TutorEval and the rest: P-9 is not this round).
    const other = await h.call(() => { const e = catalogueNow().entries.find(x => x.system !== "premium"); return e ? e.id : null; });
    assert.ok(other, "the sample has other evaluations");
    await h.open(other, "conclusion");
    assert.equal(await h.eval("!!document.getElementById('dos-study')"), false);
    assert.deepEqual((await h.calls()).filter(c => /study|calib|preflight|pre-run/iu.test(c)), [], "nothing asked of a helper");
  });
});

test("B8 frame (view put in by hand): a record's batches by scoring protocol, each with its own denominator, never one sum", async () => {
  for (const lang of ["en", "zh"]) {
    await withPage({ lang }, async h => {
      await h.sample();
      // Each batch's own denominator, as its own dossier's chapter I counts it.
      const own = {};
      for (const id of ["synthetic-prompt-08", "synthetic-prompt-09", "synthetic-pilot-02", "synthetic-smoke-04", "synthetic-smoke-03"]) {
        await h.open("premium/" + id, "conclusion");
        own[id] = await h.eval("[document.querySelector('#dos-conclusion .dc-table tbody tr td.num').textContent, document.querySelector('#dos-conclusion .dc-block h3').textContent.match(/[\\d,]+/u)[0]]");
      }
      await h.put(A, view(lang));
      await h.open(A, "conclusion");
      const shown = await h.eval(`(() => { const box = document.getElementById("dos-study");
        return { groups: [...box.querySelectorAll("tr.sy-group th")].map(n => n.textContent),
          rows: [...box.querySelectorAll("tr.sy-batch")].map(r => [r.querySelector("th").textContent, r.className, r.children[2].textContent, r.children[3].textContent]),
          q: box.querySelector(".sy-question").textContent, img: !!box.querySelector("img") || !!window.__xss, text: box.textContent, head: document.querySelector(".dos-head .sy-head") && document.querySelector(".dos-head .sy-head").textContent }; })()`);
      // Groups by Core's key, in the order of their first batch; a batch with no usable key alone.
      assert.equal(shown.groups.length, 4, JSON.stringify(shown.groups));
      assert.match(shown.groups[0], lang === "zh" ? /panel-v2 · 2 个批次，分母各自计算，不相加/u : /panel-v2 · 2 batches, each counted alone, never added/u);
      assert.match(shown.groups[1], /panel-v1/u);
      assert.match(shown.groups[2], lang === "zh" ? /评分协议未知/u : /Scoring protocol unknown/u);
      assert.match(shown.groups[3], lang === "zh" ? /评分协议未知/u : /Scoring protocol unknown/u);
      assert.deepEqual(shown.rows.map(r => r[0].split(" · ")[0]), ["synthetic-prompt-08", "synthetic-prompt-09", "synthetic-pilot-02", "synthetic-smoke-04", "synthetic-smoke-03"]);
      assert.match(shown.rows[0][1], /sy-here/u, "this dossier's own batch is marked");
      // Core's link words; a word outside the contract's list is unknown, never a link.
      assert.deepEqual(shown.rows.map(r => r[1].match(/dr-(\w+)/u)[1]), ["done", "done", "issue", "unknown", "issue"]);
      // Every batch's own count, the same as its dossier's; no total anywhere, within a protocol or across.
      for (const [name, , , den] of shown.rows) {
        const id = name.split(" · ")[0], [scored, total] = own[id];
        assert.match(den, new RegExp((lang === "zh" ? "已计分 " : "scored ") + scored + (lang === "zh" ? " / 全部 " : " of ") + total + "\\b", "u"), id + ": " + den);
      }
      const n = id => Number(own[id][1].replace(/,/gu, "")), s = id => Number(own[id][0].replace(/,/gu, ""));
      const sums = [n("synthetic-prompt-08") + n("synthetic-prompt-09"), s("synthetic-prompt-08") + s("synthetic-prompt-09"),
        n("synthetic-prompt-08") + n("synthetic-prompt-09") + n("synthetic-pilot-02"), Object.keys(own).reduce((a, id) => a + n(id), 0)];
      for (const x of new Set(sums)) assert.doesNotMatch(shown.text.replace(/\d{4}年|\d{2}:\d{2}:\d{2}|\d+ (Dec|December)/gu, ""), new RegExp("(^|[^\\d,.])" + x.toLocaleString("en-GB") + "([^\\d,.]|$)", "u"), "no sum of denominators: " + x);
      // The record's text is text: nothing in it becomes markup.
      assert.match(shown.q, /<img src=x/u);
      assert.equal(shown.img, false);
      // The header names the record only when Core verified it.
      assert.match(shown.head, /study-frame-preview/u);
      // An answer the page no longer holds takes all of it away.
      await h.put(A, { state: "failed", error: "timeout" });
      assert.equal(await h.eval("!!document.querySelector('#dos-study .sy-record') || !!document.querySelector('.dos-head .sy-head')"), false);
      assert.match(await h.text("#dos-study .sy-state"), lang === "zh" ? /读取失败（timeout）/u : /Read failed \(timeout\)/u);
      await h.put(A, { state: "none" });
      assert.match(await h.text("#dos-study .sy-state"), lang === "zh" ? /不属于任何研究记录/u : /belongs to no study record/u);
      // Chapter II: the spec source only as Core states it.
      await h.put(A, view(lang));
      await h.open(A, "protocol");
      assert.match(await h.text("#dos-spec"), lang === "zh" ? /这个批次的配置就是这份规格编译的/u : /this batch's config was compiled from this spec/u);
      const odd = view(lang);
      odd.records[0].spec.state = "probably";
      await h.put(A, odd);
      assert.match(await h.text("#dos-spec .sy-spec"), lang === "zh" ? /^未知$/u : /^unknown$/u);
    });
  }
});

test("B8 frame (view put in by hand): the student calibration dependency and its boundary, only as Core states them", async () => {
  await withPage({}, async h => {
    await h.sample();
    const C = "Student calibration";
    await h.put(A, view("en"));
    await h.open(A, "reliability");
    let cal = await h.row(C);
    assert.match(cal.cls, /dr-verified/u);
    assert.equal(cal.state, "verified by Core");
    assert.match(cal.what, /synthetic-calibration-16 \(pass · covers it in part\)/u);
    const dep = await h.eval(`(() => { const box = document.getElementById("dos-calib-dep");
      return { dl: [...box.querySelectorAll(".sy-dep .de-list dd")].map(n => n.textContent), rows: [...box.querySelectorAll("table.sy-scope tbody tr")].map(r => [r.className, ...[...r.children].map(c => c.textContent)]) }; })()`);
    assert.deepEqual(dep.dl.slice(0, 1).concat(dep.dl.slice(2)), ["pass", "covers it in part"]);
    assert.deepEqual(dep.rows, [
      ["dr-done", "Student model", "student-a", "student-a", "covered"],
      ["dr-issue", "Languages", "en", "en, zh-CN", "not covered"],
      ["dr-unknown", "Cases", "c@1", "c@1, d@1", "unknown"],
      ["dr-unknown", "frame_preview_dimension", "—", "x", "unknown"],
    ], "both sides as Core lists them; covered only by Core's word, any other word unknown");
    // A verdict word the checker does not write is unknown, never a pass or a fail.
    const odd = view("en");
    odd.calibration.deps[0].verdict = "LOOKS_FINE";
    await h.put(A, odd);
    assert.equal(await h.eval("document.querySelector('#dos-calib-dep .sy-dep .de-list dd').textContent"), "unknown (LOOKS_FINE)");
    // Every other state Core may give: none is "calibrated".
    for (const [state, cls, re] of [["none", "dr-none", /depends on no student calibration .* not the same as calibrated/u], ["mismatch", "dr-issue", /does not match/u],
      ["missing", "dr-issue", /not in the checkout/u], ["unverified", "dr-unknown", /could not verify/u], ["unknown", "dr-unknown", /unknown/u], ["calibrated", "dr-unknown", /unknown/u]]) {
      const v = view("en");
      v.calibration = { state, deps: [] };
      await h.put(A, v);
      cal = await h.row(C);
      assert.match(cal.cls, new RegExp(cls, "u"), state + ": " + JSON.stringify(cal));
      assert.match(cal.what, re, state);
      if (state !== "none") assert.match(cal.what, /cannot be taken as calibrated/u, state);
    }
    // No answer held: not established, without the "not wired" words (the page has an answer state of its own).
    await h.put(A, { state: "invalid" });
    cal = await h.row(C);
    assert.match(cal.cls, /dr-unset/u);
    assert.doesNotMatch(cal.what, /B8-A/u);
    assert.equal(await h.eval("document.querySelectorAll('#dos-calib-dep .sy-dep').length"), 0);
    // A calibration batch is itself, whatever a view says.
    await h.call(() => { st.sy.views.set("premium/synthetic-calibration-16", { state: "ok", calibration: { state: "mismatch", deps: [] }, records: [] }); return true; });
    await h.open("premium/synthetic-calibration-16", "reliability");
    assert.match((await h.row(C)).cls, /dr-self/u);
  });
});

// ---------- Plate IV with the helper (Codex's B4-B helper over this checkout; offline replay only) ----------
const built = () => existsSync(join(repo, "dist/src/premium/materials.js"));
async function withHelper(t, tag, run) {
  if (!built()) { t.skip("needs npm run build"); return; }
  const { createWorkbench } = await import("./workbench-server.mjs");
  const rel = "runs/study-browser-" + tag + "-" + process.pid;
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  try {
    await run({ url, origin: url.replace(/\/$/u, ""), rel });
  } finally {
    await wb.close();
    rmSync(join(repo, rel), { recursive: true, force: true });
    for (const d of ["runs/workbench/configs", "runs/workbench"]) if (existsSync(join(repo, d)) && !readdirSync(join(repo, d)).length) rmSync(join(repo, d), { recursive: true, force: true });
  }
}
const ready = "!!(st.wb && st.wb.suggest && st.wb.helper.hello) && !!st.ne && !!neNow().seeded && !!neNow().cardId && !!neNow().tape";

test("B8 frame with the helper (pre-run view put in by hand): Core's block holds the confirmation and the start; warn and unknown never read as a pass", { timeout: 300000 }, async t => {
  await withHelper(t, "pre", async ({ url, origin, rel }) => {
    await withPage({ url: url + "#new", origin }, async h => {
      await h.until(ready, "the helper's materials", 200);
      await h.click(".ne-adv > summary");
      await h.fill("#ne-adv-out", rel);
      await h.click("#ne-make");
      await h.until("!!neNow().plan", "Core's plan", 200);
      // Nothing connected: said on Plate IV, above the lines to tick; the plan confirms as before.
      assert.match(await h.text("#wb-4 #ne-pre"), /Not connected: Core's general pre-run checks \(B8-A\) are not wired to this page\. Nothing here reads as a pass/u);
      assert.equal(await h.eval("wbGate(neNow().plan)"), null);
      assert.equal(await h.eval("!!document.getElementById('ne-confirm')"), true);
      assert.ok(await h.eval("document.getElementById('ne-pre').compareDocumentPosition(document.querySelector('#wb-4 .ne-review')) & Node.DOCUMENT_POSITION_FOLLOWING"), "before the lines to tick");
      const put = async pre => { await h.call(p => { prePut(neNow().plan, p); renderNewLive(); return true; }, pre); await sleep(150); };
      const items = [{ code: "single_variable", status: "unknown", detail: "no study record names a comparison" }, { code: "model_versions_pinned", status: "pass", detail: "pinned" },
        { code: "case_versions_frozen", status: "pass" }, { code: "budget_cap", status: "warn", detail: "cap close to the envelope" }, { code: "eligibility", status: "block", detail: "frame preview" },
        { code: "frame_preview_check", status: "ok" }];
      // Block: no confirmation, no start, and the reason said where the confirmation would be and on Plate V.
      await h.click("#ne-confirm");
      assert.equal(await h.eval("wbConfirmed(neNow().plan)"), true);
      await put({ state: "ok", overall: "block", items });
      assert.equal(await h.eval("wbGate(neNow().plan)"), "preflight");
      assert.equal(await h.eval("wbConfirmed(neNow().plan) || !!neNow().plan.confirm"), false, "a confirmation made before Core's block is withdrawn");
      assert.equal(await h.eval("!!document.getElementById('ne-confirm') || !!document.querySelector('#wb-5 .wb-start')"), false);
      assert.match(await h.text("#wb-4 .ne-confirm-row"), /^blocked by pre-run checks$/u);
      assert.match(await h.text("#wb-5 .wb-hold"), /pre-run checks block this run/u);
      const rows = await h.eval("[...document.querySelectorAll('#ne-pre tr.ne-pre-row')].map(r => [r.className.match(/dr-(\\w+)/u)[1], ...[...r.children].map(c => c.textContent)])");
      assert.deepEqual(rows, [
        ["unknown", "Only one variable differs", "unknown", "no study record names a comparison"], ["done", "Model versions pinned", "pass", "pinned"],
        ["done", "Case versions frozen", "pass", "—"], ["unknown", "Budget cap", "warning", "cap close to the envelope"], ["issue", "Eligibility", "block", "frame preview"],
        ["unknown", "frame_preview_check", "unknown", "—"],
      ], "each line as Core gives it; a word outside the list is unknown");
      assert.match(await h.text("#ne-pre .ne-pre-overall"), /^Overall block · Core blocks this run: it cannot be confirmed or started$/u);
      // Unknown and warn: shown as they are, never as a pass; whether they hold a run is B8-A's to say.
      for (const overall of ["unknown", "warn", "maybe"]) {
        await put({ state: "ok", overall, items });
        assert.equal(await h.eval("wbGate(neNow().plan)"), null, overall);
        assert.match(await h.text("#ne-pre .ne-pre-overall"), new RegExp("^Overall " + (overall === "warn" ? "warning" : "unknown") + " · not a pass", "u"), overall);
        assert.equal(await h.eval("!!document.getElementById('ne-confirm') && !wbConfirmed(neNow().plan)"), true, overall + ": confirmable again, and nothing confirmed by itself");
      }
      // A plan without Core's checks, or checks the contract does not allow: unknown, never a pass.
      await put({ state: "absent" });
      assert.match(await h.text("#ne-pre"), /has no general pre-run checks: their state is unknown, never a pass/u);
      await put({ state: "invalid" });
      assert.match(await h.text("#ne-pre"), /break the contract: their state is unknown, never a pass/u);
      // Zh too.
      await put({ state: "ok", overall: "block", items });
      await h.lang("zh");
      assert.match(await h.text("#wb-4 .ne-confirm-row"), /^执行前检查阻断$/u);
      assert.match(await h.text("#ne-pre .ne-pre-overall"), /^总结果 阻断 · Core 阻断了这次执行：不能确认，也不能开始$/u);
    });
  });
});
