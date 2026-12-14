// Quick find and the import summary: the two pure parts behind app/12-find.js and app/13-intake.js.
//
// Quick find lists everything a person may know by name, from everything that is loaded, whatever the page's filters
// are: batch ids, run ids, tutors and their versions, cards and their versions, other-evaluation files, and workbench
// plans and progress files. A name matches exactly, by its start or anywhere inside it; several words must all match.
// It finds; it never scores, counts results or changes what a view shows.
//
// The import summary says what became of every file the person picked, each file in exactly one class:
//   read       read as something the page knows, under its evaluation system (systems are never added together)
//   skipped    not something the page reads, with the reason (not JSON, a database, an older copy, an unknown JSON)
//   invalid    could not be read (not valid JSON) or does not have the shape its kind promises
//   duplicate  a second copy of a record or batch file, byte for byte the same content as the first
//   conflict   a second copy whose content differs from the first; the first is used, as the dataset's warnings say
// Nothing here reads a file or goes on the network: the page hands over what it already read.
(function (root) {
  "use strict";

  const norm = s => String(s ?? "").normalize("NFKC").toLowerCase().trim();

  // ---------- quick find ----------
  // The words of a query. A pasted Observatory address (…#runs?batch=…&run=…) is read for the run, or else the batch, it names.
  function parseFind(text) {
    const raw = String(text ?? "").trim();
    const named = {};
    for (const m of raw.matchAll(/(?:^|[?&#])(run|batch)=([^&\s#]+)/gu)) {
      try { named[m[1]] = decodeURIComponent(m[2]); } catch { named[m[1]] = m[2]; }
    }
    const from = named.run || named.batch || null;
    const terms = norm(from || raw).split(/\s+/u).filter(Boolean);
    return { raw, terms, link: from ? { kind: named.run ? "run" : "batch", value: from } : null, empty: !terms.length };
  }

  const KINDS = ["batch", "run", "tutor", "card", "instrument", "plan", "stream"];

  // One entry per thing a person can look for. name is what they would type; also holds other words that point to it
  // (a batch's kind, a tutor's model). A run matches on its run id only, so a batch name never lists all its runs.
  function entry(kind, name, also, data) {
    const n = norm(name);
    return { kind, name: String(name ?? ""), key: n, bare: n.replace(/^run-/u, ""), also: (also || []).map(norm).filter(Boolean), data };
  }

  // Builds the list from what the page holds. dataset is PremiumDashboardModel.buildDataset's result; model is
  // PremiumDashboardModel; copies maps a batch id to every file that held it, in the order read ({ root, path, same });
  // inst is the other-evaluation files in plate order; plans and streams are the workbench's.
  function buildIndex(src) {
    const s = src || {}, M = s.model, d = s.dataset, out = [];
    if (d && M) {
      const byBatch = new Map();
      for (const r of d.runs) {
        if (!byBatch.has(r.batchId)) byBatch.set(r.batchId, []);
        byBatch.get(r.batchId).push(r);
      }
      for (const b of d.batches) {
        const runs = byBatch.get(b.batchId) || [], info = M.batchInfo(b);
        const report = d.reports && d.reports.get ? d.reports.get(b.batchId) : null;
        const copies = (s.copies && s.copies.get(b.batchId)) || [];
        out.push(entry("batch", b.batchId, [b.kind], {
          batchId: b.batchId, batchKind: b.kind || null, cls: M.batchClass(b, report), status: info.status || null, done: info.done, planned: info.planned ?? null,
          records: runs.length, cards: [...new Set(runs.map(r => r.card.id))].sort(), createdAt: b.createdAt || null,
          root: copies.length ? copies[0].root : null, copies: copies.slice(1).map(c => ({ root: c.root, path: c.path, same: c.same })),
        }));
      }
      // Batches some record names but no batch file holds.
      for (const [batchId, runs] of byBatch) {
        if (d.batches.some(b => b.batchId === batchId)) continue;
        out.push(entry("batch", batchId, [], { batchId, batchKind: runs[0].batchKind || null, cls: null, status: null, done: null, planned: null,
          records: runs.length, cards: [...new Set(runs.map(r => r.card.id))].sort(), createdAt: runs[0].createdAt || null, root: null, copies: [], noBatchFile: true }));
      }
      for (const r of d.runs) {
        out.push(entry("run", r.runId, [], { runId: r.runId, batchId: r.batchId, who: r.probe ? r.probe.probeId : r.tutor.label || r.tutor.id,
          cardId: r.card.id, cardVersion: r.card.version, lang: r.card.lang, repeat: r.repeat ? r.repeat.index : null, status: r.status, createdAt: r.createdAt || null,
          superseded: !!(d.supersededBy && d.supersededBy[r.runId]) }));
      }
      // A tutor once per version: the same name at two versions is listed twice, each with its version.
      const tutors = new Map();
      for (const r of d.runs) {
        if (r.probe) continue;
        const label = r.tutor.label || r.tutor.id, version = M.versionKey(r), k = label + "\u0000" + version;
        if (!tutors.has(k)) tutors.set(k, { label, id: r.tutor.id || null, version, models: new Set(), batches: new Set(), runs: 0, first: r.createdAt || null });
        const x = tutors.get(k);
        x.runs++; x.batches.add(r.batchId);
        for (const m of [r.tutor.requestedModel, r.tutor.resolvedModel, r.tutor.pinnedVersion, r.tutor.provider]) if (m) x.models.add(m);
      }
      for (const x of tutors.values()) {
        out.push(entry("tutor", x.label, [x.id, x.version, ...x.models], { label: x.label, id: x.id, version: x.version, runs: x.runs,
          batches: [...x.batches].sort(), models: [...x.models], first: x.first, versions: [...tutors.values()].filter(y => y.label === x.label).length }));
      }
      // A card once per version.
      const cards = new Map();
      for (const r of d.runs) {
        const k = r.card.id + "\u0000" + r.card.version;
        if (!cards.has(k)) cards.set(k, { id: r.card.id, version: r.card.version, contentHash: r.card.contentHash || null, langs: new Set(), runs: 0, batches: new Set() });
        const x = cards.get(k);
        x.runs++; x.langs.add(r.card.lang); x.batches.add(r.batchId);
      }
      for (const x of cards.values()) {
        out.push(entry("card", x.id, [x.id + "@" + x.version], { id: x.id, version: x.version, contentHash: x.contentHash, langs: [...x.langs].sort(),
          runs: x.runs, batches: [...x.batches].sort(), latest: d.latestCard ? d.latestCard[x.id] === x.version : true,
          versions: [...cards.values()].filter(y => y.id === x.id).length }));
      }
    }
    (s.inst || []).forEach((x, i) => {
      const name = x.runId || x.version || x.path;
      out.push(entry("instrument", name, [x.path, x.tutor && x.tutor.label, x.tutor && x.tutor.key, x.dataset && x.dataset.id,
        x.dataset && x.dataset.id && x.dataset.id + "@" + x.dataset.version, x.corpus && x.corpus.id, x.version], {
        plate: i + 1, instKind: x.kind, path: x.path, runId: x.runId || null, who: x.tutor ? x.tutor.label : x.evaluation && x.evaluation.tutor ? x.evaluation.tutor.label : null,
        dataset: x.dataset ? x.dataset.id + "@" + x.dataset.version : null, corpus: x.corpus ? x.corpus.id : null, at: x.startedAt || null }));
    });
    (s.plans || []).forEach((p, i) => out.push(entry("plan", (p.plan && p.plan.batchId) || p.path, [p.path], { index: i, batchId: p.plan ? p.plan.batchId : null, path: p.path, source: p.source || null })));
    // A progress file once per file: two files of one batch are two results, told apart by their paths.
    const streams = s.streams || [], plans = s.plans || [];
    streams.forEach((x, i) => out.push(entry("stream", x.batchId || x.path, [x.path], { index: i, batchId: x.batchId || null, path: x.path,
      files: streams.filter(y => y.batchId === x.batchId).length, hasPlan: plans.some(p => p.plan && p.plan.batchId === x.batchId) })));
    return out;
  }

  // How well one entry matches: 0 its name exactly, 1 its name starts with the words, 2 its name holds them, 3 every
  // word is in its name or its other words. null when some word is nowhere.
  function rankOf(e, q) {
    const whole = q.terms.join(" ");
    if (e.key === whole || e.bare === whole) return 0;
    if (e.key.startsWith(whole) || e.bare.startsWith(whole)) return 1;
    if (q.terms.every(w => e.key.includes(w))) return 2;
    if (q.terms.every(w => e.key.includes(w) || e.also.some(a => a.includes(w)))) return 3;
    return null;
  }

  // Every match, grouped by kind in a fixed order, best first; a group lists its first `limit` and says how many it has.
  function find(index, query, opts) {
    const q = typeof query === "string" ? parseFind(query) : query;
    const limit = (opts && opts.limit) || 6;
    const groups = new Map(KINDS.map(k => [k, []]));
    if (!q.empty) {
      for (const e of index) {
        const rank = rankOf(e, q);
        if (rank != null) groups.get(e.kind).push({ e, rank });
      }
    }
    const out = [];
    for (const [kind, list] of groups) {
      if (!list.length) continue;
      list.sort((a, b) => a.rank - b.rank || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name));
      out.push({ kind, total: list.length, exact: list.filter(x => x.rank === 0).length, items: list.slice(0, limit).map(x => ({ ...x.e.data, kind: x.e.kind, name: x.e.name, rank: x.rank })) });
    }
    return { query: q, groups: out, total: out.reduce((n, g) => n + g.total, 0) };
  }

  // Files the page did not read whose path holds every word: why a name a person knows may not be found.
  function unreadMatches(intake, query) {
    const q = typeof query === "string" ? parseFind(query) : query;
    if (q.empty || !intake) return [];
    return intake.files.filter(f => f.cls !== "read" && q.terms.every(w => norm(f.path).includes(w)));
  }

  // ---------- the import summary ----------
  const DB = /\.(?:sqlite3?|db|sqlite-wal|sqlite-shm|db-wal|db-shm)$/iu;
  const extOf = p => { const m = /\.([^./]+)$/u.exec(String(p)); return m ? "." + m[1].toLowerCase() : ""; };

  // Why a file was not read, from its path alone (the page calls this only for files it did not read).
  // nested: the file sits in a runs folder's subfolder where only an older copy can be (records/, batches/ or
  // index.jsonl below the runs folder's own).
  function skipReason(path, nested) {
    const p = String(path);
    if (DB.test(p)) return "database";
    const ext = extOf(p);
    if (nested) return "nested-copy";
    if (ext === ".json") return "json-unknown";
    if (ext === ".jsonl") return "jsonl-unknown";
    return "not-json";
  }

  const WHAT_ORDER = ["record", "batch", "index", "report", "expectations", "review", "gate", "probes", "result", "corpus-result", "health-report", "audit",
    "plan", "progress", "config", "ledger", "snapshot", "file"];
  // files: [{ path, size, cls, system, what, reason, detail }] as the page classed them while reading.
  // Returns the counts a person needs to read the folder: by class, by evaluation system, and the reasons.
  function tally(files) {
    const list = files || [];
    const byClass = { read: 0, skipped: 0, invalid: 0, duplicate: 0, conflict: 0 };
    const systems = new Map(), reasons = new Map(), exts = new Map();
    for (const f of list) {
      byClass[f.cls] = (byClass[f.cls] || 0) + 1;
      if (f.cls === "read") {
        if (!systems.has(f.system)) systems.set(f.system, new Map());
        const w = systems.get(f.system);
        w.set(f.what, (w.get(f.what) || 0) + 1);
      } else if (f.cls === "skipped") {
        reasons.set(f.reason, (reasons.get(f.reason) || 0) + 1);
        if (f.reason === "not-json") { const e = extOf(f.path) || "—"; exts.set(e, (exts.get(e) || 0) + 1); }
      }
    }
    const order = ["premium", "tutor-eval", "tutor-health", "p1-audit", "workbench", "quota"];
    const sys = [...systems.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([system, whats]) => ({ system, files: [...whats.values()].reduce((n, v) => n + v, 0),
        what: [...whats.entries()].sort((a, b) => WHAT_ORDER.indexOf(a[0]) - WHAT_ORDER.indexOf(b[0])).map(([what, n]) => ({ what, n })) }));
    return {
      total: list.length, byClass, systems: sys,
      reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([reason, n]) => ({ reason, n })),
      extensions: [...exts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([ext, n]) => ({ ext, n })),
    };
  }

  root.ObservatoryLocate = { parseFind, buildIndex, find, unreadMatches, skipReason, tally, KINDS };
})(globalThis);
