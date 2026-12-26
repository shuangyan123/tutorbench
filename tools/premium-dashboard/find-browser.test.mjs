// Quick find in a real browser (Chrome or Chromium over CDP, the same transport as the website's hit test): the page
// from file://, keys pressed and results clicked as a person would. Every record, plan and progress file is synthetic.
//
// - A card result opens exactly that card version: synthetic-tiles v0.9.0 lists its own runs, not the latest's too,
//   and the version stays in the link.
// - A progress file result opens that very file: with its own batch's plan, or with no plan when none is loaded, and
//   the second of two files of one batch is the one shown, with a picker for the other.
// - Importing a folder reads each file a reader can use exactly once, and never a file no reader opens.
//
// The synthetic sample is fetched only when asked for (OBS-002 B-1): a test that reads it presses the sample button, or
// awaits loadSampleScripts() first.
//
// Needs Chrome or Chromium (CHROME_PATH, or google-chrome / chromium on the PATH). Run by the quality CI job.
/* global document, setTimeout */
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launchBrowser, openPage } from "../../scripts/website-browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(here, "index.html")).href;
const sleep = ms => new Promise(done => setTimeout(done, ms));

async function withPage(run) {
  const browser = await launchBrowser(findBrowser());
  try {
    const page = await openPage(browser);
    await page.viewport(1280, 900);
    const external = [];
    browser.waitFor(m => {
      if (m.method === "Network.requestWillBeSent" && !/^(file|data|blob):/u.test(m.params.request.url)) external.push(m.params.request.url);
      return false;
    }, "requests", 600000).promise.catch(() => {});
    const errors = [];
    browser.waitFor(m => {
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      return false;
    }, "errors", 600000).promise.catch(() => {});
    await page.send("Page.navigate", { url: PAGE });
    for (let i = 0; i < 100 && !(await page.evaluate("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    await page.evaluate("localStorage.setItem('premium-dashboard-lang', 'en'); st.lang = 'en'; true");
    const h = {
      page,
      eval: expr => page.evaluate(expr),
      key: async (key, code, vk, text) => {
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, text });
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
      },
      // Opens Find with the / key, types the words and waits for the results.
      find: async words => {
        if (await page.evaluate("document.getElementById('find').hidden")) await h.key("/", "Slash", 191, "/");
        assert.equal(await page.evaluate("document.activeElement && document.activeElement.id"), "find-input", "/ puts the focus in the find box");
        await page.evaluate("document.getElementById('find-input').select(); true");
        await page.send("Input.insertText", { text: words });
        await sleep(300);
      },
      // Clicks, with the mouse, the result whose name and line hold the given text.
      pick: async (name, sub) => {
        const box = await page.call((n, s) => {
          const b = [...document.querySelectorAll("#find-results .find-item")].find(x => x.querySelector(".find-name").textContent === n && x.querySelector(".find-sub").textContent.includes(s));
          if (!b) return null;
          b.scrollIntoView({ block: "center" });
          const r = b.getBoundingClientRect();
          return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
        }, name, sub);
        assert.ok(box, "a result " + name + " · " + sub);
        await page.click(box.x, box.y);
        await page.drawn();
        await sleep(200);
      },
      // Presses the sample button, as a person would, and waits until the sample is open.
      sample: async () => {
        await page.evaluate("document.getElementById('load-sample').click(); true");
        for (let i = 0; i < 100 && !(await page.evaluate("!!st.dataset && st.source.kind === 'sample'")); i++) await sleep(100);
        assert.ok(await page.evaluate("!!st.dataset"), "the sample opens");
      },
      external, errors,
    };
    await run(h);
    assert.deepEqual(external, [], "no request leaves the page");
    assert.deepEqual(errors, [], "no script error");
  } finally {
    await browser.close();
  }
}

test("a card result lists exactly the version chosen, and the link keeps it", async () => {
  await withPage(async h => {
    await h.sample();
    // A filter set before, that would hide what is looked for.
    await h.eval("st.view = 'runs'; st.f.lang = 'zh-CN'; st.runFilter.q = 'tutor:birch'; render(); true");
    const count = v => h.eval(`st.dataset.runs.filter(r => r.card.id === 'synthetic-tiles' && r.card.version === '${v}').length`);
    const old = await count("0.9.0"), latest = await count("1.0.0");
    assert.ok(old > 0 && latest > 0 && latest <= 100, "the sample has both versions");
    const rows = () => h.eval(`[...document.querySelectorAll('#runs table.runs tbody tr[data-run]')].map(tr => tr.querySelector('td.card').textContent)`);

    await h.find("synthetic-tiles");
    assert.deepEqual(await h.eval(`[...document.querySelectorAll('#find-results .find-item .find-sub')].filter(x => x.closest('section').getAttribute('aria-label') === 'Cards').map(x => x.textContent.split(' · ')[0])`), ["v0.9.0", "v1.0.0"]);
    await h.pick("synthetic-tiles", "v0.9.0");
    const a = await rows();
    assert.equal(a.length, old, "v0.9.0 lists its own runs only");
    assert.ok(a.every(c => c.includes("v0.9.0")), "every row is the older version");
    assert.match(await h.eval("document.querySelector('#runs .focus').textContent"), /synthetic-tiles v0\.9\.0/u);
    assert.match(await h.eval("location.hash"), /fcard=synthetic-tiles&fcardv=0\.9\.0/u);
    assert.deepEqual(await h.eval("[st.f.lang, st.runFilter.q]"), ["all", ""], "the earlier filters no longer hide anything");

    await h.find("synthetic-tiles");
    await h.pick("synthetic-tiles", "v1.0.0");
    const b = await rows();
    assert.equal(b.length, latest, "v1.0.0 lists its own runs only");
    assert.ok(b.every(c => c === "synthetic-tiles"), "no older-version row among them");

    // The link opens the same list in a fresh page once the same data is loaded.
    const hash = await h.eval("location.hash");
    await h.page.send("Page.navigate", { url: "about:blank" });
    await sleep(200);
    await h.page.send("Page.navigate", { url: PAGE + hash.replace("fcardv=1.0.0", "fcardv=0.9.0").replace(/&?cards=[^&]*/u, "") + "&cards=all" });
    for (let i = 0; i < 100 && !(await h.eval("document.readyState === 'complete' && typeof st === 'object'")); i++) await sleep(100);
    // The link waits for its data: the sample, opened by hand.
    assert.equal(await h.eval("!!st.pendingHash && !st.dataset"), true, "the link waits for its data");
    await h.sample();
    await sleep(300);
    assert.deepEqual(await h.eval("[st.view, st.runFilter.focus && st.runFilter.focus.cardVersion]"), ["runs", "0.9.0"]);
    assert.equal((await rows()).length, old, "the link narrows to the same version");
  });
});

test("a progress file result opens that very file, never another batch's plan, and two files of one batch are told apart", async () => {
  await withPage(async h => {
    // A folder as the Workbench reads it: the sample's three plans (batch synthetic-workbench) and its progress file,
    // a second, shorter copy of that file from another folder, and the progress file of a batch with no plan loaded.
    await h.eval(`(async () => {
      await loadSampleScripts();
      const s = OBSERVATORY_WORKBENCH_SAMPLE, text = s.progress[0].text;
      const lines = text.trim().split("\\n");
      const file = (path, body) => ({ name: path.split("/").pop(), fullPath: "fx/" + path, size: body.length, text: async () => body,
        arrayBuffer: async () => new TextEncoder().encode(body).buffer });
      const files = [...s.plans.map(p => file(p.path, JSON.stringify(p.value))), file("a/progress/synthetic-workbench.jsonl", text),
        file("b/progress/synthetic-workbench.jsonl", lines.slice(0, 8).join("\\n") + "\\n"),
        file("c/progress/orphan-batch.jsonl", text.replaceAll("synthetic-workbench", "orphan-batch"))];
      await loadFiles(files, "fx");
      return true;
    })()`);
    const plate = () => h.eval(`({
      plan: document.querySelector('#wb-2-title').textContent, planNote: document.querySelector('#wb-2 p.small.faint')?.textContent ?? null,
      progress: document.querySelector('#wb-4 .plate-id').textContent, file: document.querySelector('#wb-4 .plate-foot').textContent,
      picker: [...document.querySelectorAll('#wb-stream-pick option')].map(o => [o.textContent, o.selected]),
      done: document.querySelectorAll('#wb-4 .rf-num')[1]?.textContent ?? null, current: wbCurrent() ? wbCurrent().plan.batchId : null, currentPath: wbCurrent() ? wbCurrent().path : null })`);

    await h.find("orphan-batch");
    assert.match(await h.eval("document.querySelector('#find-results .find-sub').textContent"), /no plan loaded for this batch/u);
    await h.pick("orphan-batch", "c/progress/orphan-batch.jsonl");
    const o = await plate();
    assert.equal(await h.eval("st.view"), "workbench");
    assert.equal(o.currentPath, null, "no plan of another batch stands beside it");
    assert.equal(o.plan, "No plan yet");
    assert.match(o.planNote, /No plan for batch orphan-batch is loaded/u);
    assert.equal(o.progress, "orphan-batch");
    assert.match(o.file, /fx\/c\/progress\/orphan-batch\.jsonl$/u);

    await h.find("synthetic-workbench");
    assert.equal(await h.eval("document.querySelectorAll('#find-results section[aria-label=\"Progress files\"] .find-item').length"), 2, "both files of the batch are listed");
    await h.pick("synthetic-workbench", "fx/b/progress/synthetic-workbench.jsonl");
    const b = await plate();
    assert.equal(b.current, "synthetic-workbench", "its own batch's plan");
    assert.match(b.currentPath, /plans\/2-after-stop\.json$/u, "the newest plan of that batch");
    assert.match(b.file, /fx\/b\/progress\/synthetic-workbench\.jsonl$/u, "the second file, the one chosen");
    assert.deepEqual(b.picker, [["fx/a/progress/synthetic-workbench.jsonl", false], ["fx/b/progress/synthetic-workbench.jsonl", true]]);

    // The picker on the progress plate goes to the other file of the batch.
    await h.eval("const s = document.getElementById('wb-stream-pick'); s.value = s.options[0].value; s.dispatchEvent(new Event('change')); true");
    const a = await plate();
    assert.match(a.file, /fx\/a\/progress\/synthetic-workbench\.jsonl$/u);
    assert.notEqual(a.done, b.done, "the two files are read apart");

    // A plan result goes back to plans: the file chosen by itself is let go.
    await h.find("synthetic-workbench");
    await h.pick("synthetic-workbench", "plans/1-before-run.json");
    assert.equal(await h.eval("wbState().streamSel"), null);
    assert.equal((await plate()).current, "synthetic-workbench");
  });
});

// Importing a folder (loadFiles in app/02-core.js): every file a reader can use is read once, a few files ahead of the
// one being looked at, and what each file is taken to be does not change. Reading each record twice, one file at a time,
// made a folder of 10,000 records take about 13 s (DM-001-F).
test("a folder is read once per file, and files no reader opens are never read", async () => {
  await withPage(async h => {
    const r = await h.eval(`(async () => {
      await loadSampleScripts();
      const s = PREMIUM_SAMPLE, inst = OBSERVATORY_INSTRUMENTS_SAMPLE.files[0], reads = {};
      const file = (path, body) => {
        const bytes = new TextEncoder().encode(body), count = () => { reads[path] = (reads[path] || 0) + 1; };
        return { name: path.split("/").pop(), fullPath: "fx/" + path, size: bytes.length, type: "",
          text: async () => { count(); return body; }, arrayBuffer: async () => { count(); return bytes.slice().buffer; } };
      };
      const recs = s.records.slice(0, 40), batches = [...new Set(recs.map(x => x.batchId))];
      const files = [file("runs/index.jsonl", s.index), ...recs.map(x => file("runs/records/" + x.runId + ".json", JSON.stringify(x))),
        ...batches.map(b => file("runs/batches/" + b + ".json", JSON.stringify(s.batches.find(x => x.batchId === b)))),
        file("other/" + inst.path, JSON.stringify(inst.value)), file("runs/ledger.premium.sqlite", "SQLite format 3"), file("notes.txt", "synthetic")];
      await loadFiles(files, "fx");
      return { picked: files.length, json: files.filter(f => /\\.jsonl?$/u.test(f.name)).length, byClass: st.intake.tally.byClass, runs: st.dataset.runs.length, reads };
    })()`);
    assert.equal(r.runs, 40);
    assert.deepEqual(r.byClass, { read: r.json, skipped: 2, invalid: 0, duplicate: 0, conflict: 0 });
    assert.equal(Object.keys(r.reads).length, r.json, "every JSON and JSONL file is read");
    assert.deepEqual(Object.entries(r.reads).filter(([, n]) => n !== 1), [], "and each exactly once");
    assert.equal(r.reads["runs/ledger.premium.sqlite"] ?? 0, 0, "a database is never read");
    assert.equal(r.reads["notes.txt"] ?? 0, 0, "nor a text file");
  });
});

// The read-ahead behind that (readOnce in app/02-core.js) has a memory budget: whatever it holds, the file being looked at
// included, stays within READ_AHEAD_BUDGET, and a file over READ_AHEAD_MAX_BYTES is never read ahead. The files here only
// claim their sizes (each read returns 8 bytes), so a folder of gigabytes costs nothing to check.
test("reading ahead stays within its memory budget, and a file too large to read ahead is read only when it is reached", async () => {
  await withPage(async h => {
    const r = await h.eval(`(() => {
      const MiB = 1024 * 1024;
      // look at each file in turn, as loadFiles does; after each step, count what the read-ahead holds: every file it
      // has asked for from this one on (a reader reading a file itself only does so below, after the count)
      const walk = (sizes, readEach) => {
        const asked = sizes.map(() => 0);
        const entries = sizes.map((size, i) => ({ path: "runs/records/r" + i + ".json",
          f: { name: "r" + i + ".json", size, type: "", arrayBuffer: () => { asked[i]++; return Promise.resolve(new ArrayBuffer(8)); } } }));
        const read = readOnce(entries, x => /\\.json$/u.test(x.path));
        let maxHeld = 0, maxFiles = 0;
        const pastLarge = [];   // no buffered neighbours when a large file is read on demand
        for (let i = 0; i < sizes.length; i++) {
          const rd = read(i);
          let held = 0, n = 0;
          for (let k = i; k < sizes.length; k++) if (asked[k]) { held += sizes[k]; n++; }
          maxHeld = Math.max(maxHeld, held); maxFiles = Math.max(maxFiles, n);
          if (sizes[i] > READ_AHEAD_MAX_BYTES && i + 1 < sizes.length) pastLarge.push(held);
          if (readEach) rd.arrayBuffer();
        }
        return { maxHeld, maxFiles, asked, pastLarge };
      };
      const fill = (n, size) => Array.from({ length: n }, () => size);
      const mixed = Array.from({ length: 120 }, (_, i) => (i % 17 === 5 ? 200 * MiB : i % 3 ? 13 * 1024 : (i % 7 + 9) * MiB));
      return { MiB, budget: READ_AHEAD_BUDGET, maxFile: READ_AHEAD_MAX_BYTES, ahead: READ_AHEAD, mixedSizes: mixed,
        small: walk(fill(300, 13 * 1024), true),
        atLimit: walk(fill(40, READ_AHEAD_MAX_BYTES), true),
        oneOver: walk([...fill(4, 16 * MiB), 1], true),
        large: walk(fill(60, 15 * MiB), true),
        tooLarge: walk(fill(10, 200 * MiB), false),
        tooLargeRead: walk(fill(10, 200 * MiB), true),
        mixed: walk(mixed, false), mixedRead: walk(mixed, true) };
    })()`);
    assert.ok(r.budget <= 64 * r.MiB, "the budget is at most 64 MiB");
    assert.ok(r.maxFile <= r.budget, "a file read ahead fits in the budget");
    // many small files: the full window, the file being looked at and READ_AHEAD after it
    assert.equal(r.small.maxFiles, r.ahead + 1);
    assert.deepEqual([...new Set(r.small.asked)], [1], "every small file is read exactly once");
    assert.equal(r.oneOver.maxHeld, 64 * r.MiB, "four 16 MiB files fit, a further byte must wait");
    for (const name of ["atLimit", "large", "mixed", "mixedRead"]) assert.ok(r[name].maxHeld <= r.budget, name + ": held " + r[name].maxHeld + " bytes, over the budget");
    // large files still have something read ahead, only fewer of them
    assert.ok(r.large.maxFiles >= 2 && r.large.maxFiles < r.ahead + 1, "large files: " + r.large.maxFiles + " held at once");
    assert.deepEqual([...new Set(r.large.asked)], [1], "every large file is read exactly once");
    assert.deepEqual([...new Set(r.atLimit.asked)], [1], "every file at the size limit is read exactly once");
    // a file too large to read ahead: never read ahead, read once when its reader asks for it
    assert.deepEqual([...new Set(r.tooLarge.asked)], [0], "files over the limit are not read ahead");
    assert.deepEqual([...new Set(r.tooLargeRead.asked)], [1], "and are read once when reached");
    assert.ok(r.mixed.pastLarge.length > 0 && r.mixed.pastLarge.every(bytes => bytes === 0), "an oversized read must not overlap any prefetch");
    r.mixedSizes.forEach((size, i) => {
      assert.equal(r.mixed.asked[i], size > r.maxFile ? 0 : 1, "mixed folder, file " + i + " (" + size + " bytes) read ahead");
      assert.equal(r.mixedRead.asked[i], 1, "mixed folder, file " + i + " read exactly once");
    });
  });
});

test("a second folder waits for a large read, then imports even if that read failed", async () => {
  await withPage(async h => {
    const result = await h.eval(`(async () => {
      const reads = [], limit = 64 * 1024 * 1024;
      const file = (name, size, read) => ({ name, size, type: "", arrayBuffer() {
        reads.push(name);
        return read();
      } });
      const data = async () => new TextEncoder().encode("{}").buffer;
      let rejectFirst, signal;
      const started = new Promise(resolve => { signal = resolve; });
      const first = loadFiles([
        file("large.json", limit, () => new Promise((_, reject) => { rejectFirst = reject; signal(); })),
        file("ignored.jsonl", 2, data),
        file("oversized.json", limit + 1, data),
        file("tail.json", 2, data),
      ], "first");
      await started;
      const second = loadFiles([file("second.json", 2, data)], "second");
      await new Promise(resolve => setTimeout(resolve, 0));
      const whileBlocked = reads.slice();
      rejectFirst(new Error("synthetic read failure"));
      await Promise.all([first, second]);
      return { whileBlocked, reads, folder: st.intake.name };
    })()`);
    assert.deepEqual(result.whileBlocked, ["large.json"]);
    assert.deepEqual(result.reads, ["large.json", "oversized.json", "tail.json", "second.json"]);
    assert.equal(result.folder, "second");
  });
});
