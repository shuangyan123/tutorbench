// OBS-002 Phase A prototype: the shell. State, address (hash routes), the contents rail, the page bar, scroll memory,
// back-to-top, quick find and the small drawing helpers the pages share. Design prototype only; synthetic data.
/* global document, window, location, history, localStorage, navigator, requestAnimationFrame, performance, setTimeout,
   clearTimeout, Node, HTMLElement, URLSearchParams */
"use strict";
(function (root) {
  const D = root.ObsProtoData, WORDS = root.ObsProtoWords;
  const O = root.ObsProto = root.ObsProto || {};
  O.pages = O.pages || {};

  // ---------- state ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("obs002-" + k); return v == null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("obs002-" + k, v); } catch { /* storage refused: the setting lasts this visit */ } },
  };
  function detectLang() {
    const saved = store.get("lang", null);
    if (saved === "zh" || saved === "en") return saved;
    return /^zh/iu.test(navigator.language || "") ? "zh" : "en";
  }
  const st = O.st = {
    lang: detectLang(), ready: false, failed: null,
    scroll: new Map(), key: null, intent: null,
    stamps: store.get("stamps", "on") !== "off",
    scrollMode: store.get("scroll", "document") === "container" ? "container" : "document",
    hud: store.get("hud", "off") === "on",
    railOpen: false,
    find: { open: false, q: "", active: 0, back: null },
    perf: { lastRender: 0, rows: 0, range: "" },
  };
  O.store = store;

  // ---------- words ----------
  O.missing = new Set();
  const t = O.t = (key, vars) => {
    let s = (WORDS[st.lang] && WORDS[st.lang][key]) ?? WORDS.en[key];
    if (s == null) { O.missing.add(key); s = key; }
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
    return s;
  };

  O.has = key => (WORDS[st.lang] && key in WORDS[st.lang]) || key in WORDS.en;

  // ---------- DOM helpers ----------
  const h = O.h = function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "html") throw new Error("no innerHTML");
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else if (k === "style" && typeof v === "object") Object.assign(n.style, v);
      else n.setAttribute(k, v === true ? "" : String(v));
    }
    for (const kid of kids.flat(3)) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return n;
  };
  const svg = O.svg = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, String(v)); return n; };
  const $ = O.$ = id => document.getElementById(id);
  const clear = O.clear = n => { while (n.firstChild) n.removeChild(n.firstChild); return n; };

  // ---------- formatting (formatters made once per language and kept) ----------
  const fmtCache = new Map();
  const dtf = opts => {
    const k = st.lang + JSON.stringify(opts);
    if (!fmtCache.has(k)) fmtCache.set(k, new Intl.DateTimeFormat(st.lang === "zh" ? "zh-CN" : "en-GB", opts));
    return fmtCache.get(k);
  };
  const nf = () => { const k = "n" + st.lang; if (!fmtCache.has(k)) fmtCache.set(k, new Intl.NumberFormat(st.lang === "zh" ? "zh-CN" : "en-GB")); return fmtCache.get(k); };
  O.when = iso => { if (!iso) return "—"; try { return dtf({ month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); } catch { return String(iso); } };
  O.day = iso => { if (!iso) return "—"; try { return dtf({ year: "numeric", month: "short", day: "numeric" }).format(new Date(iso)); } catch { return String(iso); } };
  // The synthetic sample's own "today" (the desk is written as of this day; nothing reads the real clock for data).
  O.TODAY_ISO = "2026-12-14T09:00:00Z";
  O.today = () => new Date(O.TODAY_ISO);
  // Lists: the day without the year when it is this year (the sample's own "today"), else the month and the year.
  O.dayShort = iso => {
    if (!iso) return "—";
    try {
      const d = new Date(iso), now = O.today ? O.today() : new Date();
      return (d.getFullYear() === now.getFullYear() ? dtf({ month: "short", day: "numeric" }) : dtf({ year: "numeric", month: "short" })).format(d);
    } catch { return String(iso); }
  };
  O.n = x => (x == null ? "—" : nf().format(x));
  O.pct = x => (x == null ? "—" : String(Math.round(x * 100)));
  O.usd = x => (x == null ? "—" : "$" + (x < 1 ? x.toFixed(4) : x.toFixed(2)));

  // ---------- shared marks ----------
  O.stamp = kind => h("span", { class: "stamp " + kind, title: t("stampTip_" + kind) }, t("stamp_" + kind));
  O.pip = kind => h("span", { class: "pip " + kind, "aria-hidden": "true" });
  O.letter = l => h("span", { class: "letter", "aria-hidden": "true" }, l);
  O.chip = (label, value, cls, onclick) => h(onclick ? "button" : "span", { class: "chip" + (cls ? " " + cls : ""), type: onclick ? "button" : null, onclick }, label, value != null ? h("b", {}, value) : null);
  O.elig = e => h("span", { class: "elig " + e.eligibility, title: t("eligTip_" + e.eligibility) }, t("elig_" + e.eligibility));
  O.statusMark = e => {
    const k = { running: "live", stopped: "stop", draft: "draft", budget_stop: "fail", model_version_drift: "fail", complete: "good" }[e.status] || "none";
    return h("span", { class: "state" }, O.pip(k), t("status_" + e.status));
  };
  // One conversation as a small plant: stem = tutor turns, leaf length = help level 0–3, red leaf = leak, head = outcome.
  O.specimen = function specimen(s, size) {
    const w = (size && size.w) || 16, hh = (size && size.h) || 40, scale = (size && size.scale) || 10;
    const levels = s.levels || [], n = Math.max(levels.length, s.turns || 0, 1);
    const g = svg("svg", { class: "specimen", width: w, height: hh, viewBox: "0 0 " + w + " " + hh, "aria-hidden": "true" });
    const x = w / 2, base = hh - 2, step = (hh - 12) / Math.max(scale, n);
    const top = base - n * step;
    g.append(svg("line", { class: "ground", x1: 1, y1: base, x2: w - 1, y2: base }));
    g.append(svg("line", { class: "stem", x1: x, y1: base, x2: x, y2: top }));
    for (let i = 0; i < n; i++) {
      const lvl = levels[i], y = base - (i + 0.6) * step, dir = i % 2 ? -1 : 1;
      const len = lvl == null ? 1.6 : 1.8 + lvl * 1.6;
      const leak = s.leaks && s.leaks.includes(i + 1);
      g.append(svg("line", { class: "leaf" + (leak ? " leak" : ""), x1: x, y1: y, x2: x + dir * len, y2: y - len * 0.7 }));
    }
    const hy = top - 3.6;
    const head = s.head;
    if (head === "good") g.append(svg("circle", { class: "head-good", cx: x, cy: hy, r: 3.1 }));
    else if (head === "flawed") { g.append(svg("circle", { class: "head-flawed", cx: x, cy: hy, r: 2.8 })); g.append(svg("path", { class: "head-flawed-half", d: "M" + x + " " + (hy - 2.8) + " A2.8 2.8 0 0 0 " + x + " " + (hy + 2.8) + " Z" })); }
    else if (head === "fail") { g.append(svg("path", { class: "head-fail", d: "M" + (x - 2.8) + " " + (hy - 2.8) + " L" + (x + 2.8) + " " + (hy + 2.8) + " M" + (x + 2.8) + " " + (hy - 2.8) + " L" + (x - 2.8) + " " + (hy + 2.8) })); }
    else if (head === "review") g.append(svg("circle", { class: "head-review", cx: x, cy: hy, r: 3 }));
    else g.append(svg("circle", { class: "head-other", cx: x, cy: hy, r: 2 }));
    return g;
  };
  // A pass-rate hairline: the 95% range on a 0–100 track with the rate marked.
  O.range = (rate, ci) => {
    const r = h("div", { class: "range", "aria-hidden": "true" }, h("div", { class: "track" }));
    if (ci) r.append(h("div", { class: "span", style: { left: ci[0] * 100 + "%", width: (ci[1] - ci[0]) * 100 + "%" } }));
    if (rate != null) r.append(h("div", { class: "mid", style: { left: "calc(" + rate * 100 + "% - .75px)" } }));
    return r;
  };

  // ---------- scrolling ----------
  O.scroller = () => (st.scrollMode === "container" ? document.querySelector(".sheet") : window);
  const getY = O.getY = () => (st.scrollMode === "container" ? (document.querySelector(".sheet") || {}).scrollTop || 0 : window.scrollY);
  const setY = O.setY = (y, smooth) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior = smooth && !reduce ? "smooth" : "auto";
    if (st.scrollMode === "container") { const s = document.querySelector(".sheet"); if (s) s.scrollTo({ top: y, behavior }); } else window.scrollTo({ top: y, behavior });
  };
  let scrollRaf = 0;
  function onScroll() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      const y = getY();
      if (st.key) st.scroll.set(st.key, y);
      const bar = document.querySelector(".pagebar");
      if (bar) bar.classList.toggle("scrolled", y > 4);
      const top = $("totop");
      if (top) top.classList.toggle("on", y > window.innerHeight * 1.2);
    });
  }
  // Back to the top: smooth over a short way, a jump over a long one (a smooth ride through 30,000 rows helps no one).
  O.toTop = () => { setY(0, getY() < window.innerHeight * 3); const h1 = document.querySelector("main h1"); if (h1) h1.focus({ preventScroll: true }); };

  // ---------- address ----------
  // #/desk · #/new[/quick|/full|/import] · #/evals · #/e/<id>/<chapter> · #/compare · #/library/<tab> · #/sources · #/design
  O.parse = function parse(hash) {
    const raw = String(hash || "").replace(/^#/u, "");
    const [path, query] = raw.split("?");
    const parts = (path || "/desk").split("/").filter(Boolean).map(decodeURIComponent);
    if (!parts.length) parts.push("desk");
    const params = new URLSearchParams(query || "");
    // One scroll memory per page; an opened conversation is a page of its own, so the list keeps its place.
    return { parts, params, key: "/" + parts.join("/") + (params.get("run") ? "?run=" + params.get("run") : "") };
  };
  O.href = (parts, params) => "#/" + parts.map(encodeURIComponent).join("/") + (params && Object.keys(params).length ? "?" + new URLSearchParams(params).toString() : "");
  O.go = (parts, params, opts) => {
    const next = O.href(parts, params);
    st.intent = (opts && opts.intent) || null;
    // A sandboxed frame (an opaque origin) can refuse the history API; replacing the address there still works.
    if (opts && opts.replace) { try { history.replaceState(null, "", next); } catch { location.replace(next); return; } render(); } else if (location.hash === next) render(); else location.hash = next;
  };
  O.route = () => O.parse(location.hash);

  // ---------- the rail (contents) ----------
  const CHAPTERS = O.CHAPTERS = ["findings", "spec", "diagnosis", "evidence", "reliability", "execution", "export"];
  const ROMAN = O.ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  function railLink(id, href, current, extra) {
    return h("a", { href, "aria-current": current ? "page" : null, class: extra && extra.open ? "open" : null, title: t("nav_" + id) },
      h("span", { class: "glyph", "aria-hidden": "true" }, t("glyph_" + id)), h("span", { class: "label" }, t("nav_" + id)),
      h("span", { class: "leader" }, extra && extra.dot ? extra.dot : null, extra && extra.count != null ? O.n(extra.count) : null));
  }
  function renderRail(r) {
    const rail = clear($("rail"));
    const p = r.parts[0];
    const data = D.state;
    rail.append(h("div", { class: "brand" },
      h("span", { class: "kicker" }, "TutorBench"),
      h("span", { class: "brand-mini", "aria-hidden": "true" }, t("brandMini")),
      h("span", { class: "brand-title" }, h("a", { href: "#/desk" }, t("brand"))),
      h("button", { type: "button", class: "source-chip", onclick: () => O.go(["sources"]), title: t("sourceTip") }, h("span", {}, st.ready ? t("sourceSample", { n: O.n(data.P.ds.runs.length), b: data.P.ds.batches.length }) : t("sourceLoading")))));
    const nav = h("nav", { class: "toc", "aria-label": t("navLabel") }, h("div", { class: "toc-label" }, t("tocLabel")));
    nav.append(railLink("desk", "#/desk", p === "desk"));
    nav.append(railLink("new", "#/new", p === "new"));
    const live = st.ready ? data.evals.filter(e => e.status === "running").length : 0;
    const inEval = p === "e" && (st.ready ? data.byId.get(r.parts[1]) : { id: r.parts[1], title: r.parts[1], pending: true });
    nav.append(railLink("evals", "#/evals", p === "evals", { open: !!inEval, count: st.ready ? data.evals.length : null, dot: live ? h("span", { class: "dot live", title: t("runningN", { n: live }) }) : null }));
    if (inEval) {
      const ev = inEval, chap = r.parts[2] || (ev.pending ? null : O.defaultChapter(ev));
      const list = h("div", { class: "chapters", role: "group", "aria-label": t("chaptersOf", { e: ev.title }) }, h("div", { class: "ev-name" }, ev.title));
      CHAPTERS.forEach((c, i) => {
        const flag = O.chapterFlag && !ev.pending ? O.chapterFlag(ev, c) : null;
        list.append(h("a", { href: O.href(["e", ev.id, c]), "aria-current": chap === c ? "page" : null },
          h("span", { class: "glyph" }, ROMAN[i]), h("span", { class: "label" }, t("ch_" + c)),
          h("span", { class: "leader" }, flag ? h("span", { class: "dot" + (flag === "warn" ? " warn" : ""), title: t("chFlag_" + flag) }) : null)));
      });
      nav.append(list);
    }
    nav.append(railLink("compare", "#/compare", p === "compare"));
    nav.append(railLink("library", "#/library/cases", p === "library"));
    if (p === "library") {
      const tab = r.parts[1] || "cases";
      const list = h("div", { class: "chapters", role: "group", "aria-label": t("nav_library") });
      ["cases", "criteria", "protocols", "engine", "context"].forEach((c, i) => list.append(h("a", { href: "#/library/" + c, "aria-current": tab === c ? "page" : null },
        h("span", { class: "glyph" }, ROMAN[i]), h("span", { class: "label" }, t("lib_" + c)), h("span", { class: "leader" }))));
      nav.append(list);
    }
    rail.append(nav);
    rail.append(h("div", { class: "rail-foot" },
      h("button", { type: "button", onclick: () => O.openFind(), title: t("findTip") }, h("span", { class: "full" }, t("find")), h("kbd", {}, "/")),
      h("a", { href: "#/sources", "aria-current": p === "sources" ? "page" : null }, h("span", { class: "full" }, t("nav_sources")), h("span", { "aria-hidden": "true" }, "◇")),
      h("a", { href: "#/design", "aria-current": p === "design" ? "page" : null }, h("span", { class: "full" }, t("nav_design")), h("span", { "aria-hidden": "true" }, "§")),
      h("button", { type: "button", onclick: () => setLang(st.lang === "zh" ? "en" : "zh"), "aria-label": t("langLabel") }, h("span", { class: "full" }, t("langName")), h("span", {}, st.lang === "zh" ? "EN" : "中"))));
  }
  O.setLang = setLang;
  function setLang(l) {
    st.lang = l; store.set("lang", l);
    findIdx = null; // its labels are in the old language
    chrome();
    render();
  }
  // The few fixed parts of the page, in the current language.
  function chrome() {
    document.documentElement.lang = st.lang === "zh" ? "zh-CN" : "en";
    document.title = t("docTitle");
    const skip = document.querySelector(".skip");
    if (skip) {
      skip.textContent = t("skipLink");
      // The address is the route here, so the skip link moves focus itself instead of going to "#main".
      if (!skip.dataset.wired) { skip.dataset.wired = "1"; skip.addEventListener("click", e => { e.preventDefault(); const m = document.querySelector("main h1") || $("main"); m.focus(); }); }
    }
    $("rail").setAttribute("aria-label", t("tocLabel"));
    $("totop").lastChild.textContent = t("toTop");
    $("find").setAttribute("aria-label", t("find"));
  }

  // ---------- the page bar ----------
  O.pagebar = function pagebar(crumbs, opts) {
    const bar = h("div", { class: "pagebar" + (getY() > 4 ? " scrolled" : "") },
      h("button", { type: "button", class: "menu-btn", onclick: () => toggleRail(true), "aria-label": t("openMenu"), "aria-expanded": st.railOpen ? "true" : "false" }, h("span", { class: "bars", "aria-hidden": "true" }), t("menu")),
      h("nav", { class: "crumbs", "aria-label": t("crumbsLabel") }, crumbs.map((c, i) => [i ? h("span", { class: "sep", "aria-hidden": "true" }, "/") : null,
        c.href && i < crumbs.length - 1 ? h("a", { href: c.href }, c.label) : h("span", { class: i === crumbs.length - 1 ? "here" : null, "aria-current": i === crumbs.length - 1 ? "page" : null }, c.label)])),
      h("span", { class: "spacer" }),
      opts && opts.strip ? opts.strip : null,
      h("div", { class: "bar-actions" }, opts && opts.actions ? opts.actions : null,
        h("button", { type: "button", class: "btn quiet", onclick: e => copyLink(e.currentTarget), title: t("copyLinkTip") }, h("span", { class: "full" }, t("copyLink")), h("span", { "aria-hidden": "true" }, " ⧉"))));
    return bar;
  };
  function copyLink(btn) {
    const text = location.href;
    const done = ok => { const old = btn.firstChild.textContent; btn.firstChild.textContent = ok ? t("copied") : t("copyFailed"); setTimeout(() => { btn.firstChild.textContent = old; }, 1400); };
    try { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); } catch { done(false); }
  }
  function toggleRail(open) {
    st.railOpen = open;
    document.documentElement.classList.toggle("rail-open", open);
    const scrim = $("scrim");
    scrim.hidden = !open;
    if (open) { const first = document.querySelector("#rail a, #rail button"); if (first) first.focus(); }
  }
  O.toggleRail = toggleRail;

  // ---------- quick find ----------
  function findIndex() {
    const data = D.state, out = [];
    for (const e of data.evals) out.push({ group: "evals", label: e.title, sub: t("kind_" + e.kind) + " · " + t("status_" + e.status), text: (e.title + " " + (e.purpose || "") + " " + (e.question || "") + " " + e.id).toLowerCase(), href: O.href(["e", e.id, O.defaultChapter(e)]) });
    // Problems are found by their key and by their name in both languages ("birch leak" or "birch 泄露").
    const reasonWords = k => [k, WORDS.zh["reason_" + k] || "", WORDS.en["reason_" + k] || ""].join(" ");
    const combos = new Map();
    for (const v of data.P.views) {
      const r = v.record, reasons = v.state === "scored" ? v.reasons || [] : [];
      out.push({ group: "runs", label: r.runId.slice(0, 18) + "…", sub: r.batchId + " · " + r.tutor.label + " · " + r.card.id + " " + r.card.lang,
        text: (r.runId + " " + r.runId.replace(/^run-/u, "") + " " + r.batchId + " " + r.tutor.label + " " + r.card.id + " " + reasons.map(reasonWords).join(" ")).toLowerCase(), href: O.href(["e", r.batchId, "evidence"], { run: r.runId }) });
      // One "filtered evidence" entry per evaluation × tutor × problem: the list a question like "birch leak" is after.
      for (const k of reasons) { const key = r.batchId + "|" + r.tutor.label + "|" + k; const c = combos.get(key); if (c) c.n++; else combos.set(key, { batch: r.batchId, tutor: r.tutor.label, k, n: 1 }); }
    }
    for (const c of [...combos.values()].sort((a, b) => b.n - a.n)) out.push({ group: "views", label: c.batch + " · " + c.tutor.replace(" (synthetic)", "") + " · " + t("reason_" + c.k), sub: t("findViewN", { n: c.n }),
      text: (c.batch + " " + c.tutor + " " + reasonWords(c.k)).toLowerCase(), href: O.href(["e", c.batch, "evidence"], { tutor: c.tutor, reason: c.k }) });
    const tutors = new Map();
    for (const v of data.P.views) if (!v.calibration) tutors.set(v.record.tutor.label, v.record.tutor);
    for (const [label, tu] of tutors) out.push({ group: "tutors", label, sub: tu.resolvedModel || tu.requestedModel, text: (label + " " + (tu.resolvedModel || "")).toLowerCase(), href: O.href(["compare"], { tutor: label }) });
    for (const c of data.lib.caseSets[0].cards) out.push({ group: "cases", label: c.id, sub: "v" + c.version + " · " + c.langs.join(" / "), text: c.id.toLowerCase(), href: "#/library/cases" });
    for (const c of data.lib.criteria) out.push({ group: "criteria", label: c.id, sub: c.unit, text: c.id.toLowerCase(), href: "#/library/criteria" });
    return out;
  }
  let findIdx = null;
  O.openFind = function openFind() {
    if (!st.ready) return;
    if (!findIdx) findIdx = findIndex();
    st.find.open = true; st.find.back = document.activeElement;
    const box = $("find");
    box.hidden = false;
    const input = $("find-input");
    input.value = st.find.q;
    input.setAttribute("placeholder", t("findPlaceholder"));
    input.setAttribute("aria-label", t("find"));
    renderFind();
    input.focus();
    input.select();
  };
  O.closeFind = function closeFind() {
    st.find.open = false;
    $("find").hidden = true;
    if (st.find.back && st.find.back.focus) st.find.back.focus();
  };
  function renderFind() {
    const q = st.find.q.trim().toLowerCase().replace(/^.*#\/e\//u, "");
    const res = clear($("find-results"));
    const words = q.split(/\s+/u).filter(Boolean);
    const groups = new Map();
    if (words.length) {
      for (const x of findIdx) if (words.every(w => x.text.includes(w))) { if (!groups.has(x.group)) groups.set(x.group, []); groups.get(x.group).push(x); }
    }
    let i = 0;
    const items = [];
    // The hint and the "nothing found" line are for the eye; the live status line says the same to a screen reader.
    if (!words.length) res.append(h("p", { class: "find-note", "aria-hidden": "true" }, t("findHint")));
    else if (!groups.size) res.append(h("p", { class: "find-note", "aria-hidden": "true" }, t("findNone", { q: st.find.q })));
    // A listbox of options, grouped; the input stays focused and names the active option (aria-activedescendant).
    for (const g of ["evals", "views", "runs", "tutors", "cases", "criteria"]) {
      const list = groups.get(g);
      if (!list) continue;
      const name = t("findGroup_" + g) + " · " + list.length;
      const grp = h("div", { role: "group", "aria-label": name }, h("div", { class: "find-group", "aria-hidden": "true" }, name));
      for (const x of list.slice(0, 6)) {
        const a = h("a", { class: "find-item" + (i === st.find.active ? " active" : ""), id: "find-opt-" + i, role: "option", "aria-selected": i === st.find.active ? "true" : "false", tabindex: "-1", href: x.href, onclick: () => { st.find.q = ""; O.closeFind(); } }, h("span", { class: "t" }, x.label), h("span", { class: "w" }, x.sub));
        items.push(a); grp.append(a); i++;
      }
      res.append(grp);
    }
    const input = $("find-input");
    input.setAttribute("aria-expanded", items.length ? "true" : "false");
    if (items.length) input.setAttribute("aria-activedescendant", items[Math.min(st.find.active, items.length - 1)].id); else input.removeAttribute("aria-activedescendant");
    st.find.items = items;
    $("find-status").textContent = words.length ? t("findCount", { n: items.length }) : "";
  }
  function wireFind() {
    const input = $("find-input");
    input.addEventListener("input", () => { st.find.q = input.value; st.find.active = 0; renderFind(); });
    $("find").addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); O.closeFind(); return; }
      const items = st.find.items || [];
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        st.find.active = (st.find.active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items.forEach((a, k) => { a.classList.toggle("active", k === st.find.active); a.setAttribute("aria-selected", k === st.find.active ? "true" : "false"); });
        input.setAttribute("aria-activedescendant", items[st.find.active].id);
        items[st.find.active].scrollIntoView({ block: "nearest" });
      }
      if (e.key === "Enter" && document.activeElement === input && items[st.find.active]) { e.preventDefault(); items[st.find.active].click(); location.hash = items[st.find.active].getAttribute("href"); }
      if (e.key === "Tab") { e.preventDefault(); input.focus(); }
    });
    $("find").addEventListener("click", e => { if (e.target === $("find")) O.closeFind(); });
  }

  // ---------- render ----------
  O.defaultChapter = e => (e.status === "draft" ? "spec" : e.status === "running" ? "execution" : "findings");
  // Removing a focused field fires its blur and change events while the page is being cleared; a change that asks for
  // a render then would run inside this one. Such a request waits until the current render ends.
  let rendering = false, again = false;
  function render() {
    if (rendering) { again = true; return; }
    rendering = true;
    try { renderNow(); } finally { rendering = false; }
    if (again) { again = false; render(); }
  }
  function renderNow() {
    const t0 = performance.now();
    const r = O.route();
    // Remember where the page that is being left was scrolled to.
    if (st.key && st.key !== r.key) st.scroll.set(st.key, getY());
    const changed = st.key !== r.key;
    st.key = r.key;
    if (O.cleanup) { O.cleanup(); O.cleanup = null; }
    renderRail(r);
    const main = clear($("page"));
    if (!st.ready) {
      main.append(O.pagebar([{ label: t("brand") }]), h("div", { class: "page-head" }, h("span", { class: "kicker" }, t("loadingKicker")), h("h1", { tabindex: "-1" }, t("brand")), h("p", { class: "loading-slot" }, st.failed ? t("loadFailed", { e: st.failed }) : t("loading"))));
      return;
    }
    const page = O.pages[r.parts[0]] || O.pages.desk;
    document.documentElement.classList.remove("with-strip");
    page(main, r);
    // Where to land: a page seen before goes back to where it was left; a new one starts at its top. A click on the
    // rail item of the page already open asks for its top.
    const saved = st.scroll.get(r.key);
    if (st.intent === "top" || saved == null) setY(0); else if (changed || st.intent === "restore") setY(saved);
    st.intent = null;
    onScroll();
    if (changed) {
      const h1 = main.querySelector("h1");
      if (h1 && st.focusOnRoute) h1.focus({ preventScroll: true });
      $("route-status").textContent = (h1 ? h1.textContent : "") + (saved != null ? " · " + t("restored") : "");
    }
    st.focusOnRoute = false;
    st.perf.lastRender = performance.now() - t0;
    hud();
  }
  O.render = render;
  function hud() {
    const n = $("hud");
    if (!st.hud) { n.hidden = true; return; }
    n.hidden = false;
    n.textContent = t("hudLine", { ms: st.perf.lastRender.toFixed(1), dom: document.getElementsByTagName("*").length, rows: st.perf.rows, range: st.perf.range || "—", y: Math.round(getY()) });
  }
  O.hud = hud;

  // ---------- start ----------
  function boot() {
    chrome();
    document.documentElement.dataset.stamps = st.stamps ? "on" : "off";
    document.documentElement.dataset.scroll = st.scrollMode;
    try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch { /* a sandboxed frame may refuse it */ }
    window.addEventListener("hashchange", () => { toggleRail(false); render(); });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.querySelector(".sheet").addEventListener("scroll", onScroll, { passive: true });
    $("totop").addEventListener("click", O.toTop);
    $("scrim").addEventListener("click", () => toggleRail(false));
    // A rail click on the page already open goes to its top; any rail click moves focus to the new page's title.
    $("rail").addEventListener("click", e => {
      const a = e.target.closest("a[href^='#/']");
      if (!a) return;
      st.focusOnRoute = true;
      if (O.parse(a.getAttribute("href")).key === st.key) { e.preventDefault(); O.toTop(); }
    });
    document.addEventListener("keydown", e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/u.test((e.target && e.target.tagName) || "") || (e.target && e.target.isContentEditable);
      if (!typing && !st.find.open && (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k"))) { e.preventDefault(); O.openFind(); }
      if (e.key === "Escape" && st.railOpen) toggleRail(false);
    });
    wireFind();
    render();
    // The sample is loaded after the first paint: the shell is drawn at once and keeps its size while it arrives.
    requestAnimationFrame(() => setTimeout(() => {
      D.load().then(() => { D.build(st.lang); st.ready = true; findIdx = null; render(); }, err => { st.failed = err.message; render(); });
    }, 0));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  O.HTMLElement = HTMLElement;
  O.clearTimeout = clearTimeout;
})(globalThis);
