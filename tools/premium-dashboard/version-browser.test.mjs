// The update status in Settings → Environment, in a real browser, over the helper's GET /api/version (Codex, #488):
// currentCommit, branch, dirty, latestCommit, status, checkedAt and runCommit. Chrome or Chromium over CDP (the
// transport of the other Observatory browser tests); the page only shows the helper's answer.
//
// - A page opened as a file and the website's demo copy never ask: no request, no button, said as not visible.
// - The real helper over a throwaway Git repository, with public main's history handed to it instead of GitHub (the
//   helper's own versionFetch seam): the five statuses come from real Git states (a clean main at public main's tip,
//   behind it, with changes, on a branch, ahead, diverged, and public main out of reach or its order unprovable), each
//   with its word, its meaning on hover and when public main was last looked at, in English and Chinese; only a proven
//   newer version gets the update commands.
// - Asking: once when Settings opens, again on Check for updates (one request while one is out, the focus kept, the
//   result said to a screen reader), kept for ten minutes, asked again when the helper reports another commit; never on
//   a timer, and never while Settings is closed and nothing runs.
// - A running replay planned at another commit than the checkout's: the page bar and Settings say so; nothing is
//   updated or stopped, and the update commands say to wait for the run. The run itself is stood in for (patched into
//   the helper's real hello, run and version answers); the commit change under it is a real commit.
// - runCommit belongs to one run (plan, process, start): an ended run's commit is dropped, a new run is asked about
//   once, and an answer that cannot be tied to the run the page knows is not used.
// - Answers the page cannot use, a "behind" or a "latest" without proof, errors and silence read as "can't check".
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH) and git. Run by the quality CI job.
/* global document, Event, Response, VER, envFacts, st, setTimeout, verDiag, window */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";
import { writeDemo } from "./demo-page.mjs";
import { createWorkbench } from "./workbench-server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const STEPS = "git pull --ff-only\nnpm ci\nnpm run build\nnpm run observatory";
const OTHER = "f".repeat(40);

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
    // Every call the page makes, in order. For GET /api/version, an answer queued in window.__ver.answers stands in for
    // the helper's ({ status, body, delay }, or { never: true } for a helper that does not answer). window.__ver.patch
    // adds fields to the helper's real JSON answer for a call (the stand-in for a running replay).
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      window.__ver = { calls: [], answers: [], patch: {} };
      const real = window.fetch;
      window.fetch = async (u, o) => {
        const key = ((o && o.method) || "GET") + " " + String(u).split("?")[0];
        window.__ver.calls.push(key);
        const a = key === "GET /api/version" ? window.__ver.answers.shift() : null;
        if (a && a.never) return new Promise((ok, fail) => { o.signal.addEventListener("abort", () => fail(new DOMException("aborted", "AbortError"))); });
        if (a) {
          if (a.delay) await new Promise(done => setTimeout(done, a.delay));
          return new Response(JSON.stringify(a.body), { status: a.status || 200, headers: { "content-type": "application/json" } });
        }
        const r = await real(u, o), add = window.__ver.patch[key];
        if (!add || !r.ok) return r;
        return new Response(JSON.stringify({ ...(await r.json()), ...add }), { status: 200, headers: { "content-type": "application/json" } });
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
        await page.drawn();
        await sleep(150);
      },
      until: async (fn, label, args = [], tries = 100) => {
        for (let i = 0; i < tries; i++) { if (await page.call(fn, ...args)) return; await sleep(100); }
        assert.fail("waited for " + label);
      },
      // Answers and patches for the helper's calls (values passed as arguments, never spliced into code).
      answer: (...list) => page.call(l => { window.__ver.answers.push(...l); return true; }, list),
      patch: (key, add) => page.call((k, a) => { if (a) window.__ver.patch[k] = a; else delete window.__ver.patch[k]; return true; }, key, add),
      asked: () => page.call(() => window.__ver.calls.filter(c => c === "GET /api/version").length),
      calls: () => page.call(() => window.__ver.calls.slice()),
      // The helper's heartbeat, now rather than in 15 s: the page's own way back into sight.
      beat: async () => {
        const n = await page.call(() => window.__ver.calls.filter(c => c === "GET /api/hello").length);
        await page.call(() => { document.dispatchEvent(new Event("visibilitychange")); return true; });
        await h.until(k => window.__ver.calls.filter(c => c === "GET /api/hello").length > k, "a heartbeat", [n]);
        await sleep(200);
      },
      // What the commit row shows: the commit, the state, its word and hover, the meta line, the run note, the
      // commands and their note, the button.
      row: () => page.call(() => {
        const v = document.querySelector("#settings-body .v.ver"), q = s => v && v.querySelector(s);
        if (!v) return null;
        const word = q(".ver-state > :last-child");
        return { commit: q(".ver-line > .mono") && q(".ver-line > .mono").textContent, full: q(".ver-line > .mono") && q(".ver-line > .mono").getAttribute("data-tip"),
          state: q(".ver-state").getAttribute("data-state"), word: word.textContent, tip: word.getAttribute("data-tip"),
          meta: q(".ver-meta") ? q(".ver-meta").textContent : null, remote: q(".ver-meta .mono") ? q(".ver-meta .mono").getAttribute("data-tip") : null,
          run: q(".ver-run") ? q(".ver-run").textContent : null, steps: q(".ver-cmd code") ? q(".ver-cmd code").textContent : null,
          stepsNote: q(".ver-steps .set-note") ? q(".ver-steps .set-note").textContent : null,
          button: q(".ver-check") ? [q(".ver-check").textContent, q(".ver-check").getAttribute("aria-disabled")] : null };
      }),
      chip: () => page.call(() => { const c = document.querySelector("#source .st-chip.ver-diff"); return c ? [c.textContent, c.getAttribute("data-tip"), c.hidden] : null; }),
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

// A throwaway Git repository on main: commit A, then B on top. Public main's history is handed to the helper instead
// of GitHub's answer, as rows of { sha, parents } with the tip first.
function repoAB() {
  const dir = mkdtempSync(join(tmpdir(), "observatory-version-repo-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=Observatory test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a],
    { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q");
  git("checkout", "-q", "-b", "main");
  const commit = (text, msg) => { writeFileSync(join(dir, "a.txt"), text); git("add", "a.txt"); git("commit", "-q", "-m", msg); return git("rev-parse", "HEAD"); };
  const A = commit("a\n", "a"), B = commit("b\n", "b");
  return { dir, git, commit, A, B };
}
const history = rows => async () => new Response(JSON.stringify(rows.map(([sha, ...parents]) => ({ sha, parents: parents.map(p => ({ sha: p })) }))), { status: 200 });
const offline = async () => { throw new Error("offline"); };
// fetchFor(repo) gives the helper's versionFetch; setup(repo) puts the repository in the state the test needs.
async function withRepoHelper(fetchFor, setup, run) {
  const repo = repoAB();
  try {
    if (setup) setup(repo);
    const wb = createWorkbench({ root: repo.dir, versionFetch: fetchFor(repo) });
    const url = await wb.listen();
    try { await run({ url, origin: url.replace(/\/$/u, ""), repo }); } finally { await wb.close(); }
  } finally { rmSync(repo.dir, { recursive: true, force: true }); }
}
const helperReady = () => !!(st.wb && st.wb.helper && st.wb.helper.hello);
const settled = () => !VER.busy && !!VER.result;
// The page's language, switched from Settings itself (the dialog stays open and is drawn again).
const toZh = h => h.call(() => { document.querySelector('#settings-body input[name="set-lang"][value="zh"]').click(); return true; }).then(() => sleep(250));

test("opened as a file and as the website's demo, the page never asks for the version", async () => {
  await withPage({}, async h => {
    await h.click("#pick-more");
    await h.click("#load-sample");
    await h.until(() => !!st.dataset, "the sample");
    await h.open();
    assert.equal(await h.row(), null, "no update status without the helper");
    assert.match(await h.eval("document.getElementById('settings-body').textContent"), /Not visible.*Git commit · Update status · Node\.js/u, "said as not visible");
    assert.match(await h.eval("document.getElementById('settings-diag').textContent"), /update: not checked \(no helper\)/u);
    assert.equal(await h.asked(), 0, "no GET /api/version");
    assert.equal(await h.chip(), null);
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

// The five statuses from real Git states through the real helper: [name, public main's history, setup, status,
// English word, Chinese word, what the hover must say].
const CASES = [
  ["a clean main at public main's tip", r => history([[r.B, r.A], [r.A]]), null, "latest", "Up to date", "已是最新版本", /same commit/u],
  ["a clean main behind public main", r => history([[r.B, r.A], [r.A]]), r => r.git("reset", "-q", "--hard", r.A), "behind", "Update available", "有新版本", /verified ancestor/u],
  ["main with uncommitted changes", r => history([[r.B, r.A], [r.A]]), r => writeFileSync(join(r.dir, "new.txt"), "x\n"), "development", "Development version", "开发版本", /Uncommitted changes/u],
  ["another branch", r => history([[r.B, r.A], [r.A]]), r => r.git("checkout", "-q", "-b", "feature/x"), "development", "Development version", "开发版本", /On branch feature\/x/u],
  ["a detached HEAD", r => history([[r.B, r.A], [r.A]]), r => r.git("checkout", "-q", "--detach"), "development", "Development version", "开发版本", /A detached HEAD/u],
  ["local main ahead of public main", r => history([[r.A]]), null, "development", "Development version", "开发版本", /ahead of public main/u],
  ["local main and public main diverged", r => history([[r.B, r.A], [r.A]]), r => { r.git("reset", "-q", "--hard", r.A); r.commit("c\n", "c"); }, "different", "Differs from the remote", "与远端版本不同", /branched apart/u],
  ["public main out of reach", () => offline, null, "unknown", "Can't check", "无法检查", /Not enough evidence/u],
  // Public main's tip and its parent are not in this repository and its history does not reach this commit: the order
  // cannot be proven, so no newer version is said.
  ["public main whose order cannot be proven", () => history([["c".repeat(40), "d".repeat(40)]]), null, "unknown", "Can't check", "无法检查", /Not enough evidence/u],
];
for (const [name, fetchFor, setup, status, en, zh, tipRe] of CASES) {
  test("with the real helper, " + name + ": " + status, { timeout: 120000 }, async () => {
    await withRepoHelper(fetchFor, setup, async ({ url, origin, repo }) => {
      const head = repo.git("rev-parse", "HEAD");
      await withPage({ url, origin }, async h => {
        await h.until(helperReady, "the helper");
        assert.equal(await h.asked(), 0, "nothing asked before Settings opens");
        await h.open();
        await h.until(settled, "the helper's answer");
        let r = await h.row();
        assert.deepEqual([r.state, r.word], [status, en]);
        assert.match(r.tip, tipRe, "its meaning on hover");
        assert.deepEqual([r.commit, r.full], [head.slice(0, 7), head], "the commit, in full on hover");
        assert.match(r.meta, /^checked \d\d:\d\d/u, "when public main was last looked at");
        assert.notEqual(r.remote, head, "public main's newest only when it is not this commit: nothing said twice");
        if (status === "behind" || status === "different") assert.match(r.remote || "", /^[0-9a-f]{40}$/u, "the newer or other commit, in full on hover");
        assert.equal(r.steps, status === "behind" ? STEPS : null, "commands only for a proven newer version");
        assert.deepEqual(r.button, ["Check for updates", null]);
        assert.equal(r.run, null, "no run, no version difference");
        assert.match(await h.eval("document.getElementById('settings-status').textContent"), new RegExp(en, "u"), "said to a screen reader");
        assert.match(await h.eval("document.getElementById('settings-diag').textContent"), new RegExp("update: " + status, "u"));
        assert.equal(await h.eval("(b => b.scrollWidth <= b.clientWidth)(document.querySelector('.settings-box'))"), true, "no sideways scroll");
        assert.deepEqual(await h.call(() => [...document.querySelectorAll("#settings-body .v.ver [data-tip]")].filter(n => n.textContent.includes(n.getAttribute("data-tip"))).map(n => n.textContent)), [],
          "no hover repeats what is on screen");
        await toZh(h);
        r = await h.row();
        assert.deepEqual([r.state, r.word], [status, zh], "the same answer in Chinese");
        assert.match(r.meta, /^检查于 \d\d:\d\d/u);
        if (status === "behind") assert.match(r.stepsNote, /Ctrl\+C/u);
        assert.equal(await h.asked(), 1, "asked once, when Settings opened; a language switch asks nothing");
        assert.deepEqual((await h.calls()).filter(c => !/^GET \/api\/(hello|suggest|version)$|^POST \/api\/read-config$/u.test(c)), [], "nothing else is called: nothing is updated");
      });
    });
  });
}

test("on a phone the update commands stay readable: the copy button goes under them, nothing is cut", { timeout: 120000 }, async () => {
  await withRepoHelper(r => history([[r.B, r.A], [r.A]]), r => r.git("reset", "-q", "--hard", r.A), async ({ url, origin }) => {
    await withPage({ url, origin, lang: "zh", width: 390, height: 844 }, async h => {
      await h.until(helperReady, "the helper");
      await h.call(() => { document.getElementById("nav-open").click(); return true; });
      await sleep(200);
      await h.open();
      await h.until(settled, "the answer");
      const r = await h.row();
      assert.deepEqual([r.word, r.steps], ["有新版本", STEPS]);
      assert.equal(await h.call(() => { const c = document.querySelector(".ver-cmd code"); return c.scrollWidth <= c.clientWidth; }), true, "no line of the commands is cut");
      assert.equal(await h.eval("(b => b.scrollWidth <= b.clientWidth)(document.querySelector('.settings-box'))"), true);
    });
  });
});

test("asking: Settings opening, Check for updates once at a time, kept ten minutes, a real new commit; never on a timer", { timeout: 120000 }, async () => {
  await withRepoHelper(r => history([[r.B, r.A], [r.A]]), null, async ({ url, origin, repo }) => {
    await withPage({ url, origin }, async h => {
      await h.until(helperReady, "the helper");
      // Settings closed and nothing running: the heartbeat asks nothing about the version, however often it beats.
      await h.beat();
      await h.beat();
      await sleep(1000);
      assert.equal(await h.asked(), 0, "no background polling");
      await h.open();
      await h.until(settled, "the first answer");
      assert.equal((await h.row()).state, "latest");
      // Asked again by hand; while the answer is out the button keeps the focus and a second press sends nothing.
      await h.answer({ body: { currentCommit: repo.B, branch: "main", dirty: false, latestCommit: repo.B, status: "latest", checkedAt: new Date().toISOString(), runCommit: null }, delay: 800 });
      await h.click(".ver-check");
      assert.deepEqual(await h.call(() => [document.activeElement.getAttribute("data-k"), VER.busy]), ["update-check", true]);
      const busy = await h.row();
      assert.deepEqual([busy.state, busy.word, busy.meta, busy.steps, busy.button], ["checking", "Checking…", null, null, ["Check for updates", "true"]]);
      await h.click(".ver-check");
      await h.until(settled, "the second answer");
      assert.equal(await h.asked(), 2, "two presses while one answer was out: one request");
      assert.equal(await h.eval("document.activeElement.getAttribute('data-k')"), "update-check", "the focus stays on the button");
      // Closed and opened again within ten minutes: the answer is kept, nothing is asked.
      await h.close();
      await h.open();
      assert.deepEqual([(await h.row()).state, await h.asked()], ["latest", 2]);
      // Ten minutes later, at the next opening: asked again.
      await h.close();
      await h.call(() => { VER.at -= 11 * 60 * 1000; return true; });
      await h.open();
      await h.until(settled, "the answer after ten minutes");
      assert.equal(await h.asked(), 3);
      // A real commit in the checkout while Settings is open: the next heartbeat sees another commit, the old answer no
      // longer applies and the helper is asked about the new one, once.
      const C = repo.commit("c\n", "c");
      await h.beat();
      await h.until(settled, "the answer for the new commit");
      let r = await h.row();
      assert.deepEqual([r.commit, r.state, await h.asked()], [C.slice(0, 7), "development", 4], "local main is now ahead of public main");
      assert.match(r.tip, /ahead of public main/u);
      await h.beat();
      assert.equal(await h.asked(), 4, "the same commit again: nothing asked");
      // A lost helper is not asked, and offers no check.
      await h.close();
      await h.call(() => { VER.result = null; st.wb.helper.error = "helper_unreachable"; return true; });
      await h.call(() => { document.getElementById("settings-open").click(); return true; });
      await sleep(200);
      r = await h.row();
      assert.deepEqual([r.state, r.button, await h.asked()], ["never", null, 4]);
      assert.equal(await h.call(() => envFacts().error), "helper_unreachable");
    });
  });
});

// The helper reports one run at a time (GET /api/hello's run and GET /api/run): its plan, process and start are the
// run's identity. GET /api/version's runCommit is whichever run the helper has when it answers, so it is this page's
// run only when that same run was running before the question and still is after it.
const standInRun = (n, state = "running") => ({ state, planId: "stand-in-plan-" + n, pid: 4000 + n, startedAt: "2026-12-17T13:0" + n + ":00.000Z",
  endedAt: null, exitCode: null, batchId: "stand-in-" + n, out: "runs/premium" });
const RUN_CALLS = /^GET \/api\/(hello|suggest|version|run)$|^POST \/api\/read-config$/u;

test("a running replay planned at another commit: said on the page bar and in Settings, never updated or stopped", { timeout: 120000 }, async () => {
  await withRepoHelper(r => history([[r.B, r.A], [r.A]]), null, async ({ url, origin, repo }) => {
    for (const lang of ["en", "zh"]) {
      await withPage({ url, origin, lang }, async h => {
        await h.until(helperReady, "the helper");
        const planned = repo.git("rev-parse", "HEAD");
        // A replay runs, planned at this commit (stood in: the helper's hello and GET /api/run say it runs, its
        // version answer names the run's commit). A new run: asked once; the same commit, so no difference.
        await h.patch("GET /api/hello", { run: standInRun(1) });
        await h.patch("GET /api/run", standInRun(1));
        await h.patch("GET /api/version", { runCommit: planned });
        await h.beat();
        await h.until(settled, "the answer about the new run");
        assert.equal(await h.asked(), 1, "a run first seen: asked once");
        assert.equal(await h.chip(), null);
        await h.beat();
        assert.equal(await h.asked(), 1, "the same run, the same commit: nothing asked");
        // The checkout moves under it (a real commit): asked once more, and the difference is said.
        const C = repo.commit(lang + "\n", "moved " + lang);
        await h.beat();
        await h.until(() => !VER.busy && window.__ver.calls.filter(c => c === "GET /api/version").length === 2, "the answer");
        assert.equal(await h.asked(), 2);
        const chip = await h.chip();
        assert.equal(chip[0], lang === "zh" ? "版本差异" : "Version differs");
        assert.equal(chip[2], false, "it stays on the bar");
        assert.ok(chip[1].includes(planned.slice(0, 7)) && chip[1].includes(C.slice(0, 7)), "the run's commit and the checkout's, on hover");
        assert.match(chip[1], lang === "zh" ? /不会更新或中断/u : /neither updates nor stops/u);
        await h.beat();
        assert.equal(await h.asked(), 2, "no further asking while nothing changes");
        // Settings: the status and the difference; opening asks nothing new.
        await h.click("#source .st-chip.ver-diff");
        let r = await h.row();
        assert.equal(await h.asked(), 2);
        assert.equal(r.state, "development");
        assert.ok(r.run.includes(planned.slice(0, 7)) && r.run.includes(C.slice(0, 7)));
        assert.match(await h.eval("document.getElementById('settings-diag').textContent"), new RegExp("\\(run " + planned + "\\)", "u"));
        // A newer version during the run (stood in): the commands say to wait for the run, since Ctrl+C would stop it.
        await h.answer({ body: { currentCommit: C, branch: "main", dirty: false, latestCommit: OTHER, status: "behind", checkedAt: new Date().toISOString(), runCommit: planned } });
        await h.click(".ver-check");
        await h.until(settled, "the stand-in answer");
        r = await h.row();
        assert.equal(r.steps, STEPS);
        assert.match(r.stepsNote, lang === "zh" ? /等它结束/u : /wait until it ends/u);
        assert.ok(r.run, "the difference is still said");
        // Nothing was updated or stopped: no call but hello, suggest, read-config, version and run (all reading).
        assert.deepEqual((await h.calls()).filter(c => !RUN_CALLS.test(c)), []);
        // The run ends: the difference goes, from the bar and from Settings.
        await h.patch("GET /api/hello", null);
        await h.patch("GET /api/run", null);
        await h.beat();
        assert.equal(await h.chip(), null);
        r = await h.row();
        assert.equal(r.run, null);
        assert.match(r.stepsNote, /Ctrl\+C/u);
        assert.doesNotMatch(r.stepsNote, lang === "zh" ? /等它结束/u : /wait until it ends/u);
      });
    }
  });
});

test("the version difference belongs to one run: an ended run's commit is cleared, each new run is asked about once", { timeout: 120000 }, async () => {
  await withRepoHelper(r => history([[r.B, r.A], [r.A]]), null, async ({ url, origin, repo }) => {
    await withPage({ url, origin }, async h => {
      await h.until(helperReady, "the helper");
      const diag = () => h.call(() => verDiag(envFacts().h));
      // hello: the run the heartbeat sees; api: the run GET /api/run reports; runCommit: what GET /api/version names.
      const helperRuns = async (hello, api, runCommit) => {
        await h.patch("GET /api/hello", hello ? { run: hello } : null);
        await h.patch("GET /api/run", api);
        await h.patch("GET /api/version", runCommit ? { runCommit } : null);
      };
      const askedSettled = async n => { await h.until(k => !VER.busy && window.__ver.calls.filter(c => c === "GET /api/version").length >= k, n + " asks", [n]); await sleep(150); };
      // Run 1, planned at this commit; then the checkout moves under it (a real commit): the difference is said.
      const planned = repo.B;
      await helperRuns(standInRun(1), standInRun(1), planned);
      await h.beat();
      await h.until(() => !VER.busy, "any answer about run 1");
      assert.equal(await h.chip(), null, "planned at the checkout's commit: no difference");
      const before = await h.asked(), C = repo.commit("c\n", "moved");
      await h.beat();
      await askedSettled(before + 1);
      assert.ok((await h.chip())[1].includes(planned.slice(0, 7)), "run 1's commit, on hover");
      assert.match(await diag(), new RegExp("\\(run " + planned + "\\)", "u"));
      // Run 1 ends: its version identity goes with it, from the page bar, Settings and the diagnostics.
      await helperRuns(standInRun(1, "exited"), standInRun(1, "exited"), null);
      await h.beat();
      assert.equal(await h.chip(), null);
      assert.doesNotMatch(await diag(), /\(run /u, "an ended run's commit is not kept");
      // Run 2 starts, planned at the checkout's commit now: asked once, and run 1's commit is not reused for it.
      const asked = await h.asked();
      await helperRuns(standInRun(2), standInRun(2), C);
      await h.beat();
      await askedSettled(asked + 1);
      assert.equal(await h.chip(), null, "run 2 was planned at the checkout's commit: no difference");
      assert.match(await diag(), new RegExp("\\(run " + C + "\\)", "u"), "run 2's own commit");
      await h.beat();
      await h.beat();
      assert.equal(await h.asked(), asked + 1, "asked once for run 2; no polling while nothing changes");
      // Run 2 ends and run 3 starts between two heartbeats, planned at another commit: asked once, said.
      await helperRuns(standInRun(3), standInRun(3), OTHER);
      await h.beat();
      await askedSettled(asked + 2);
      assert.ok((await h.chip())[1].includes(OTHER.slice(0, 7)), "run 3's commit");
      // The helper answers while another run has replaced run 3 (the heartbeat has not seen it yet): that runCommit
      // cannot be tied to the run the page knows, so nothing is said until the page has seen run 4 and asked once.
      await helperRuns(standInRun(3), standInRun(4), repo.A);
      await h.open();
      await h.click(".ver-check");
      await askedSettled(asked + 3);
      assert.equal(await h.chip(), null, "no difference said for a run the answer cannot be tied to");
      assert.equal((await h.row()).run, null);
      assert.doesNotMatch(await diag(), /\(run /u);
      await helperRuns(standInRun(4), standInRun(4), repo.A);
      await h.beat();
      await askedSettled(asked + 4);
      assert.ok((await h.chip())[1].includes(repo.A.slice(0, 7)), "run 4's commit, once the page has seen run 4");
      assert.ok((await h.row()).run.includes(repo.A.slice(0, 7)));
      // Run 4 ends: everything about it goes; asking stops.
      await helperRuns(standInRun(4, "exited"), standInRun(4, "exited"), null);
      await h.beat();
      assert.equal(await h.chip(), null);
      assert.equal((await h.row()).run, null);
      assert.doesNotMatch(await diag(), /\(run /u);
      await h.beat();
      assert.equal(await h.asked(), asked + 4, "nothing asked once no run is going");
      // Nothing was updated, withdrawn or stopped: reading calls only.
      assert.deepEqual((await h.calls()).filter(c => !RUN_CALLS.test(c)), []);
    });
  });
});

test("\"latest\" stands only with two valid, equal full commits; anything less reads as can't check", { timeout: 120000 }, async () => {
  await withRepoHelper(() => offline, null, async ({ url, origin, repo }) => {
    await withPage({ url, origin }, async h => {
      await h.until(helperReady, "the helper");
      const now = new Date().toISOString(), B = repo.B;
      const latest = (currentCommit, latestCommit) => ({ body: { currentCommit, branch: "main", dirty: false, latestCommit, status: "latest", checkedAt: now, runCommit: null } });
      await h.answer(latest(B, B));
      await h.open();
      await h.until(settled, "the proven latest");
      assert.equal((await h.row()).state, "latest", "two equal full commits: up to date");
      const cases = [[B, null, "no public main commit"], [null, B, "no local commit"], [null, null, "neither"],
        [B.slice(0, 7), B.slice(0, 7), "short commits"], ["g".repeat(40), "g".repeat(40), "not hexadecimal"],
        [B + "0", B + "0", "too long"], [B, repo.A, "two different commits"]];
      for (const [cur, lat, why] of cases) {
        await h.answer(latest(cur, lat));
        await h.click(".ver-check");
        await h.until(settled, why);
        const r = await h.row();
        assert.deepEqual([r.state, r.steps], ["unknown", null], "latest with " + why + " is not up to date");
        assert.match(r.tip, /Not enough evidence/u);
        assert.match(await h.call(() => verDiag(envFacts().h)), /^unknown/u);
      }
      assert.equal(await h.asked(), cases.length + 1);
    });
  });
});

test("answers the page cannot use, a newer version without proof, errors and silence read as can't check", { timeout: 120000 }, async () => {
  await withRepoHelper(() => offline, null, async ({ url, origin, repo }) => {
    for (const lang of ["en", "zh"]) {
      await withPage({ url, origin, lang }, async h => {
        await h.until(helperReady, "the helper");
        const now = new Date().toISOString();
        // A status the page does not know, commits that are not full hashes, a time that is not a time.
        await h.answer({ body: { currentCommit: "HEAD", latestCommit: "<b>main</b>", status: "ahead", checkedAt: "soon" } });
        await h.open();
        await h.until(settled, "the odd answer");
        let r = await h.row();
        assert.deepEqual([r.state, r.remote, r.steps], ["unknown", null, null]);
        assert.match(r.tip, lang === "zh" ? /证据不够/u : /Not enough evidence/u);
        assert.match(r.meta, lang === "zh" ? /^检查于 \d\d:\d\d$/u : /^checked \d\d:\d\d$/u, "the time it was asked");
        // "behind" without public main's commit, or with the same commit: nothing proves a newer version.
        for (const latestCommit of [null, repo.B]) {
          await h.answer({ body: { currentCommit: repo.B, branch: "main", dirty: false, latestCommit, status: "behind", checkedAt: now, runCommit: null } });
          await h.click(".ver-check");
          await h.until(settled, "the unproven behind");
          r = await h.row();
          assert.deepEqual([r.state, r.steps], ["unknown", null], "no newer version said without proof");
        }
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
        assert.equal(await h.asked(), 6, "one request per answer: the odd one, two unproven, 404, 500, the silent one");
      });
    }
  });
});
