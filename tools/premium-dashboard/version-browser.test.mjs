// The update status in Settings → Environment, in a real browser. Chrome or Chromium over CDP (the transport of the
// other Observatory browser tests). The page asks the local helper GET /api/version (Codex's helper) and only shows the
// answer: { currentCommit, latestCommit, status, checkedAt }, status latest, behind, development, different or unknown.
//
// - A page opened as a file and the website's demo copy never ask: no request, no button, said as not visible.
// - Served by the helper over this checkout: Settings asks once when it opens; each status gets its word, its dot and
//   its meaning on hover; only a newer version gets the update commands; Check for updates asks again (one request
//   while one is out, the focus kept on the button, the result said to a screen reader); the answer is kept for ten
//   minutes and dropped when the helper reports another commit; an answer the page cannot use reads as unknown; a helper
//   without the check, an error and no answer in time read as unknown with the reason on hover; a lost helper is not
//   asked; nothing else is called and nothing is updated.
// - With the helper's own answer (no stand-in): whatever this checkout's helper says is shown as it says it.
//
// The stand-in answers replace only GET /api/version, inside the page; every other call goes to the real helper. They
// stand for Codex's endpoint until it lands, and are named where they are used.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, VER, envFacts, renderRailFoot, st, setTimeout, window */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { writeDemo } from "./demo-page.mjs";
import { gitHead } from "./workbench-server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const LATEST = "a50e21a8d3c1f0e5b6a7c8d9e0f1a2b3c4d5e6f7";
const STEPS = "git pull --ff-only\nnpm ci\nnpm run build\nnpm run observatory";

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
    const LANG_SCRIPT = { en: 'try { localStorage.setItem("premium-dashboard-lang", "en"); } catch {}', zh: 'try { localStorage.setItem("premium-dashboard-lang", "zh"); } catch {}' };
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: LANG_SCRIPT[lang] });
    // Every call the page makes, in order; an answer for GET /api/version taken from window.__ver.answers when one is
    // queued ({ status, body, delay } or { never: true } for a helper that does not answer), the helper's own otherwise.
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      window.__ver = { calls: [], answers: [] };
      const real = window.fetch;
      window.fetch = async (u, o) => {
        const key = ((o && o.method) || "GET") + " " + String(u).split("?")[0];
        window.__ver.calls.push(key);
        const a = key === "GET /api/version" ? window.__ver.answers.shift() : null;
        if (!a) return real(u, o);
        if (a.never) return new Promise((ok, fail) => { o.signal.addEventListener("abort", () => fail(new DOMException("aborted", "AbortError"))); });
        if (a.delay) await new Promise(done => setTimeout(done, a.delay));
        return new Response(JSON.stringify(a.body), { status: a.status || 200, headers: { "content-type": "application/json" } });
      };
    })()` });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await sleep(100);
    const h = {
      page,
      eval: expr => page.evaluate(expr),
      call: (fn, ...args) => page.call(fn, ...args),
      click: async selector => {
        const r = await page.call(s => {
          const n = document.querySelector(s);
          if (!n) return null;
          n.scrollIntoView({ block: "center" });
          const b = n.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        }, selector);
        assert.ok(r, "on the page: " + selector);
        await page.click(r.x, r.y);
        await sleep(150);
      },
      until: async (fn, label, args = [], tries = 100) => {
        for (let i = 0; i < tries; i++) { if (await page.call(fn, ...args)) return; await sleep(100); }
        assert.fail("waited for " + label);
      },
      // Answers queued for the next GET /api/version calls (values passed as arguments, never spliced into code).
      answer: (...list) => page.call(l => { window.__ver.answers.push(...l); return true; }, list),
      asked: () => page.call(() => window.__ver.calls.filter(c => c === "GET /api/version").length),
      calls: () => page.call(() => window.__ver.calls.slice()),
      // What the commit row shows: the commit, the state, its word and hover, the meta line, the commands, the button.
      row: () => page.call(() => {
        const v = document.querySelector("#settings-body .v.ver"), q = s => v && v.querySelector(s);
        if (!v) return null;
        const word = q(".ver-state > :last-child");
        return { commit: q(".ver-line > .mono") && q(".ver-line > .mono").textContent, full: q(".ver-line > .mono") && q(".ver-line > .mono").getAttribute("data-tip"),
          state: q(".ver-state").getAttribute("data-state"), word: word.textContent, tip: word.getAttribute("data-tip"),
          meta: q(".ver-meta") ? q(".ver-meta").textContent : null, remote: q(".ver-meta .mono") ? q(".ver-meta .mono").getAttribute("data-tip") : null,
          steps: q(".ver-cmd code") ? q(".ver-cmd code").textContent : null, button: q(".ver-check") ? [q(".ver-check").textContent, q(".ver-check").getAttribute("aria-disabled")] : null };
      }),
      open: async () => { await h.click("#settings-open"); await sleep(100); },
      close: async () => { await page.call(() => { document.getElementById("settings-close").click(); return true; }); await sleep(100); },
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}
async function withHelper(t, run) {
  const { createWorkbench } = await import("./workbench-server.mjs");
  const wb = createWorkbench({ root: repo });
  const url = await wb.listen();
  try { await run({ url, origin: url.replace(/\/$/u, "") }); } finally { await wb.close(); }
}
const helperReady = () => !!(st.wb && st.wb.helper && st.wb.helper.hello);
const settled = () => !VER.busy && !!VER.result;
const answer = (status, extra) => ({ body: { currentCommit: gitHead(repo), latestCommit: status === "latest" ? gitHead(repo) : LATEST, status, checkedAt: new Date().toISOString(), ...extra } });

test("opened as a file and as the website's demo, the page never asks for the version", async () => {
  await withPage({}, async h => {
    await h.click("#load-sample");
    await h.until(() => !!st.dataset, "the sample");
    await h.open();
    assert.equal(await h.row(), null, "no update status without the helper");
    assert.match(await h.eval("document.getElementById('settings-body').textContent"), /Not visible.*Git commit · Update status · Node\.js/u, "said as not visible");
    assert.match(await h.eval("document.getElementById('settings-diag').textContent"), /update: not checked \(no helper\)/u);
    assert.equal(await h.eval("typeof VER === 'object' && VER.busy === false && VER.result === null"), true);
    assert.equal(await h.asked(), 0, "no GET /api/version");
  });
  const dir = mkdtempSync(join(tmpdir(), "observatory-version-demo-"));
  try {
    writeDemo(dir, { csp: "default-src 'none'; script-src 'self' file:; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'" });
    for (const lang of ["zh", "en"]) {
      await withPage({ lang, url: pathToFileURL(join(dir, "index.html")).href }, async h => {
        await h.until(() => !!st.dataset, "the demo's sample");
        await h.open();
        assert.equal(await h.row(), null);
        assert.match(await h.eval("document.getElementById('settings-body').textContent"), lang === "zh" ? /看不到.*更新状态/u : /Not visible.*Update status/u);
        assert.equal(await h.asked(), 0, "the website's demo never asks");
        assert.deepEqual((await h.calls()).filter(c => !c.startsWith("GET sample/")), [], "and calls nothing but its sample");
      });
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("with the helper: each status in both languages, with its word, its dot, its meaning, and commands only for a newer version", { timeout: 300000 }, async t => {
  await withHelper(t, async ({ url, origin }) => {
    const commit = gitHead(repo);
    const words = {
      en: { latest: "Up to date", behind: "Update available", development: "Development version", different: "Differs from the remote", unknown: "Can't check" },
      zh: { latest: "已是最新版本", behind: "有新版本", development: "开发版本", different: "与远端版本不同", unknown: "无法检查" },
    };
    for (const lang of ["en", "zh"]) {
      for (const status of ["latest", "behind", "development", "different", "unknown"]) {
        await withPage({ url, origin, lang }, async h => {
          await h.until(helperReady, "the helper");
          await h.answer(answer(status, status === "unknown" ? { latestCommit: null } : {}));
          await h.open();
          await h.until(settled, "the answer");
          const r = await h.row();
          assert.equal(r.state, status, lang + " " + status);
          assert.equal(r.word, words[lang][status]);
          assert.ok(r.tip && r.tip.length > r.word.length, "its meaning on hover");
          if (commit) assert.deepEqual([r.commit, r.full], [commit.slice(0, 7), commit], "the commit, in full on hover");
          assert.match(r.meta, lang === "zh" ? /^检查于 \d\d:\d\d/u : /^checked \d\d:\d\d/u, "when it was checked");
          assert.equal(r.remote, status === "latest" || status === "unknown" ? null : LATEST, "the remote's newest, for a commit that is not it");
          assert.equal(r.steps, status === "behind" ? STEPS : null, "commands only for a newer version");
          assert.deepEqual(r.button, [lang === "zh" ? "检查更新" : "Check for updates", null]);
          assert.match(await h.eval("document.getElementById('settings-status').textContent"), new RegExp(words[lang][status], "u"), "said to a screen reader");
          assert.match(await h.eval("document.getElementById('settings-diag').textContent"), new RegExp("update: " + status, "u"));
          // The dialog does not scroll sideways, and no hover repeats what is on screen.
          assert.equal(await h.eval("(b => b.scrollWidth <= b.clientWidth)(document.querySelector('.settings-box'))"), true);
          assert.deepEqual(await h.call(() => [...document.querySelectorAll("#settings-body .v.ver [data-tip]")].filter(n => n.textContent.includes(n.getAttribute("data-tip"))).map(n => n.textContent)), []);
          assert.equal(await h.asked(), 1, "asked once, when Settings opened");
          assert.deepEqual((await h.calls()).filter(c => !/^GET \/api\/(hello|suggest|version)$|^POST \/api\/read-config$/u.test(c)), [], "nothing else is called: nothing is updated");
        });
      }
    }
    // On a phone the commands stay readable: the copy button goes under them, nothing is cut.
    await withPage({ url, origin, lang: "zh", width: 390, height: 844 }, async h => {
      await h.until(helperReady, "the helper");
      await h.answer(answer("behind"));
      await h.call(() => { document.getElementById("nav-open").click(); return true; });
      await sleep(200);
      await h.open();
      await h.until(settled, "the answer");
      assert.equal((await h.row()).steps, STEPS);
      assert.equal(await h.call(() => { const c = document.querySelector(".ver-cmd code"); return c.scrollWidth <= c.clientWidth; }), true, "no line of the commands is cut");
      assert.equal(await h.eval("(b => b.scrollWidth <= b.clientWidth)(document.querySelector('.settings-box'))"), true);
    });
  });
});

test("with the helper: Check for updates asks again, once at a time; the answer is kept, then dropped when the commit changes", { timeout: 120000 }, async t => {
  await withHelper(t, async ({ url, origin }) => {
    await withPage({ url, origin }, async h => {
      await h.until(helperReady, "the helper");
      await h.answer(answer("latest"));
      await h.open();
      await h.until(settled, "the first answer");
      assert.equal((await h.row()).state, "latest");
      // Asked again by hand; while the answer is out the button holds the focus and a second press sends nothing.
      await h.answer({ ...answer("behind"), delay: 800 });
      await h.click(".ver-check");
      assert.deepEqual(await h.call(() => [document.activeElement.getAttribute("data-k"), VER.busy]), ["update-check", true]);
      const busy = await h.row();
      assert.deepEqual([busy.state, busy.word, busy.meta, busy.steps, busy.button], ["checking", "Checking…", null, null, ["Check for updates", "true"]]);
      await h.click(".ver-check");
      await h.until(settled, "the second answer");
      assert.equal(await h.asked(), 2, "two presses while one answer was out: one request");
      assert.equal((await h.row()).state, "behind");
      assert.equal(await h.eval("document.activeElement.getAttribute('data-k')"), "update-check", "the focus stays on the button");
      assert.match(await h.eval("document.getElementById('settings-status').textContent"), /^Git commit · Update available · checked \d\d:\d\d · remote newest a50e21a$/u);
      // Closed and opened again within ten minutes: the answer is kept, nothing is asked.
      await h.close();
      await h.open();
      assert.equal((await h.row()).state, "behind");
      assert.equal(await h.asked(), 2);
      // Ten minutes later: asked again.
      await h.close();
      await h.answer(answer("latest"));
      await h.call(() => { VER.at -= 11 * 60 * 1000; return true; });
      await h.open();
      await h.until(settled, "the answer after ten minutes");
      assert.deepEqual([await h.asked(), (await h.row()).state], [3, "latest"]);
      // The helper reports another commit (a git pull with the page open): the answer no longer applies, and Settings,
      // being open, asks about the new commit at once.
      await h.answer({ ...answer("behind"), delay: 400 });
      await h.call(() => { st.wb.helper.hello = { ...st.wb.helper.hello, commit: "b".repeat(40) }; renderRailFoot(); return true; });
      assert.equal((await h.row()).state, "checking", "the old answer is not shown for the new commit");
      await h.until(settled, "the answer for the new commit");
      assert.deepEqual([await h.asked(), (await h.row()).state, (await h.row()).commit], [4, "behind", "bbbbbbb"]);
      // A lost helper is not asked, and offers no check.
      await h.close();
      await h.call(() => { VER.result = null; st.wb.helper.error = "helper_unreachable"; return true; });
      await h.call(() => { document.getElementById("settings-open").click(); return true; });
      await sleep(200);
      assert.deepEqual([(await h.row()).state, (await h.row()).button, await h.asked()], ["never", null, 4]);
      assert.equal(await h.call(() => envFacts().error), "helper_unreachable");
    });
  });
});

test("with the helper: answers the page cannot use, errors and silence read as unknown, with the reason on hover", { timeout: 120000 }, async t => {
  await withHelper(t, async ({ url, origin }) => {
    for (const lang of ["en", "zh"]) {
      await withPage({ url, origin, lang }, async h => {
        await h.until(helperReady, "the helper");
        // A status the page does not know, commits that are not hashes, a time that is not a time.
        await h.answer({ body: { currentCommit: "HEAD", latestCommit: "<b>main</b>", status: "ahead", checkedAt: "soon" } });
        await h.open();
        await h.until(settled, "the odd answer");
        let r = await h.row();
        assert.deepEqual([r.state, r.remote, r.steps], ["unknown", null, null]);
        assert.match(r.tip, lang === "zh" ? /没能和远端比较/u : /could not compare/u);
        assert.match(r.meta, lang === "zh" ? /^检查于 \d\d:\d\d$/u : /^checked \d\d:\d\d$/u, "the time it was asked");
        // A helper without the check (one started before an update): 404 not_found.
        await h.answer({ status: 404, body: { error: "not_found" } });
        await h.click(".ver-check");
        await h.until(settled, "the 404");
        r = await h.row();
        assert.deepEqual([r.state, r.steps], ["unknown", null]);
        assert.match(r.tip, /npm run observatory/u, "start the helper again");
        assert.match(await h.eval("document.getElementById('settings-diag').textContent"), /update: unknown \(not_found\)/u);
        // Another error, by its code.
        await h.answer({ status: 500, body: { error: "internal" } });
        await h.click(".ver-check");
        await h.until(settled, "the 500");
        assert.match((await h.row()).tip, /internal/u);
        // No answer in time: the page stops waiting (shortened here from 30 s).
        await h.call(() => { VER.wait = 400; return true; });
        await h.answer({ never: true });
        await h.click(".ver-check");
        await h.until(settled, "the wait to end");
        r = await h.row();
        assert.equal(r.state, "unknown");
        assert.match(r.tip, lang === "zh" ? /30 秒内没有回答/u : /within 30 s/u);
        assert.equal(await h.asked(), 4);
      });
    }
  });
});

test("with the helper's own answer: whatever this checkout's helper says is shown as it says it", { timeout: 120000 }, async t => {
  await withHelper(t, async ({ url, origin }) => {
    await withPage({ url, origin }, async h => {
      await h.until(helperReady, "the helper");
      await h.open();
      await h.until(settled, "the helper's answer", [], 400);
      const raw = await h.call(async () => {
        const token = document.querySelector('meta[name="observatory-workbench"]').content;
        const r = await window.fetch("/api/version", { cache: "no-store", headers: { "x-observatory-token": token } });
        return { status: r.status, body: await r.json().catch(() => null) };
      });
      const r = await h.row();
      if (raw.status === 404) {
        // Before Codex's endpoint lands: the helper does not have the check.
        assert.deepEqual(raw.body, { error: "not_found" });
        assert.equal(r.state, "unknown");
        assert.match(r.tip, /npm run observatory/u);
      } else {
        assert.equal(raw.status, 200, "the helper answers");
        const states = ["latest", "behind", "development", "different", "unknown"];
        assert.ok(states.includes(raw.body.status), "a status the page knows: " + raw.body.status);
        assert.equal(r.state, raw.body.status, "shown as it says it");
        assert.equal(r.steps, raw.body.status === "behind" ? STEPS : null);
        if (raw.body.currentCommit) assert.equal(raw.body.currentCommit, gitHead(repo), "the commit it compared is this checkout's");
        assert.ok(raw.body.checkedAt === null || !Number.isNaN(Date.parse(raw.body.checkedAt)), "checkedAt is a time");
      }
    });
  });
});
