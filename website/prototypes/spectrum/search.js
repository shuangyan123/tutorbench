/* global document, fetch, URL, location, window, setTimeout, clearTimeout */
// Site search. The bar's search button (or Ctrl/⌘ K, or "/" where the page has no search box of
// its own) opens a sheet under the bar. The first time it opens it loads search-en.json or
// search-zh.json, written at publish with every page's title, headings, description and text
// (src/cli/spectrum-site.ts), and searches that in the reader's browser: no outside service.
(function () {
  "use strict";
  var open = document.querySelector("[data-search-open]");
  if (!open || !window.HTMLDialogElement) { if (open) open.hidden = true; return; }
  var root = document.documentElement;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  var T = {
    en: { label: "Search Teachometry", ph: "Search essays, cases, methods…", close: "Close", hint: "Titles, headings and text of every page", none: "Nothing matches “{q}”.", one: "1 page", many: "{n} pages", fail: "The search could not load. Try again in a moment.", keys: "Search (Ctrl K or /)", keysOwn: "Search (Ctrl K)", go: "Often visited" },
    zh: { label: "搜索 Teachometry", ph: "搜索札记、案例、方法……", close: "关闭", hint: "全站每一页的标题、小标题和正文", none: "没有找到“{q}”。", one: "1 页", many: "{n} 页", fail: "搜索没能加载，请稍后再试。", keys: "搜索（Ctrl K 或 /）", keysOwn: "搜索（Ctrl K）", go: "常去的地方" },
  };
  // with nothing typed yet, the sheet offers the places most readers go
  var PLACES = [
    ["methodology/", "Methodology", "方法论"], ["data/cases/", "Cases", "案例"], ["archive/", "Archive", "档案馆"],
    ["blog/", "Essays", "札记"], ["run/", "Run", "运行"],
  ];
  var t = function () { return T[zh() ? "zh" : "en"]; };
  // the site root, from the manifest link every page carries (pages sit at different depths)
  var base = function () {
    var m = document.querySelector('link[rel="manifest"]');
    return new URL(".", m ? m.href : location.href);
  };
  var data = {}, pending = {};
  function load(lang) {
    if (data[lang]) return Promise.resolve(data[lang]);
    if (!pending[lang]) {
      pending[lang] = fetch(new URL("search-" + lang + ".json", base())).then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      }).then(function (j) {
        data[lang] = j.pages.map(function (p) {
          // a heading is its text, or [text, id] when the section can be linked to
          var heads = p.h.map(function (h) { return typeof h === "string" ? [h, ""] : h; });
          return { p: p, t: fold(p.t), h: fold(heads.map(function (h) { return h[0]; }).join("   ")), hs: heads.map(function (h) { return [fold(h[0]), h[1]]; }), d: fold(p.d), x: fold(p.x) };
        });
        return data[lang];
      }, function (e) { pending[lang] = null; throw e; });
    }
    return pending[lang];
  }
  function fold(s) { return String(s).normalize("NFKC").toLowerCase(); }
  function terms(q) { return fold(q).split(/[\s,，、。;；]+/).filter(Boolean).slice(0, 8); }
  function count(hay, term) { var n = 0, i = hay.indexOf(term); while (i !== -1 && n < 9) { n++; i = hay.indexOf(term, i + term.length); } return n; }
  function search(pages, q) {
    var ts = terms(q);
    if (!ts.length) return [];
    var hits = [];
    pages.forEach(function (e) {
      var score = 0;
      for (var i = 0; i < ts.length; i++) {
        var w = ts[i], s = 0;
        if (e.t.indexOf(w) !== -1) s += 12 + (e.t.indexOf(w) === 0 ? 4 : 0);
        if (e.h.indexOf(w) !== -1) s += 5;
        if (e.d.indexOf(w) !== -1) s += 3;
        s += count(e.x, w);
        if (!s) return;          // every word must be found somewhere on the page
        score += s;
      }
      hits.push({ e: e, score: score });
    });
    hits.sort(function (a, b) { return b.score - a.score || a.e.p.t.length - b.e.p.t.length; });
    return hits.slice(0, 24);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // the description when it holds a word (it says what the page is), else a stretch of the text
  // around the first word found; every word marked
  function snippet(e, ts) {
    var src = e.p.d, low = e.d, at = -1, i;
    for (i = 0; i < ts.length && at === -1; i++) at = low.indexOf(ts[i]);
    if (at === -1) { src = e.p.x; low = e.x; for (i = 0; i < ts.length && at === -1; i++) at = low.indexOf(ts[i]); }
    if (at === -1) { src = e.p.d; low = e.d; at = 0; }
    var from = Math.max(0, at - (zh() ? 24 : 60)), to = Math.min(src.length, at + (zh() ? 70 : 160));
    // start at a word, not inside one ("…metry"): skip the cut Latin word and the space after it
    var latin = /[\x21-\x7e]/;
    if (from > 0 && latin.test(src.charAt(from - 1)) && latin.test(src.charAt(from))) {
      while (from < at && latin.test(src.charAt(from))) from++;
      while (from < at && src.charAt(from) === " ") from++;
    }
    while (from > 0 && from < at && /[\s:：,，.。;；、]/.test(src.charAt(from))) from++;
    var piece = src.slice(from, to), lowPiece = low.slice(from, to), out = "", k = 0;
    while (k < piece.length) {
      var best = -1, len = 0;
      for (var j = 0; j < ts.length; j++) { var p = lowPiece.indexOf(ts[j], k); if (p !== -1 && (best === -1 || p < best)) { best = p; len = ts[j].length; } }
      if (best === -1) { out += esc(piece.slice(k)); break; }
      out += esc(piece.slice(k, best)) + "<mark>" + esc(piece.slice(best, best + len)) + "</mark>";
      k = best + len;
    }
    return (from > 0 ? "…" : "") + out + (to < src.length ? "…" : "");
  }

  var dlg, input, list, status, timer = 0;
  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "srch";
    dlg.innerHTML = '<div class="srch-sheet wrap"><form class="srch-form" role="search" method="dialog">' +
      '<label class="srch-label kicker" for="srch-q"></label><div class="srch-row"><input id="srch-q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
      '<button type="button" class="srch-close"></button></div></form><p class="srch-status kicker" aria-live="polite"></p><ol class="srch-list"></ol></div>';
    document.body.appendChild(dlg);
    input = dlg.querySelector("input"); list = dlg.querySelector(".srch-list"); status = dlg.querySelector(".srch-status");
    words();
    dlg.querySelector(".srch-close").addEventListener("click", function () { dlg.close(); });
    dlg.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var first = list.querySelector("a"); if (first) first.click();
    });
    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(run, 90); });
    // a click on the shade around the sheet closes it
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    // ↓ ↑ move between the input and the results
    dlg.addEventListener("keydown", function (e) {
      // Esc closes at once (a search box would otherwise spend the first press clearing itself)
      if (e.key === "Escape") { e.preventDefault(); dlg.close(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      var links = [input].concat(Array.prototype.slice.call(list.querySelectorAll("a")));
      var i = links.indexOf(document.activeElement); if (i === -1) return;
      e.preventDefault();
      links[Math.max(0, Math.min(links.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
    });
    dlg.addEventListener("close", function () { open.setAttribute("aria-expanded", "false"); open.focus(); });
  }
  function words() {
    if (!dlg) return;
    var w = t();
    dlg.setAttribute("aria-label", w.label);
    dlg.querySelector(".srch-label").textContent = w.label;
    input.placeholder = w.ph;
    dlg.querySelector(".srch-close").textContent = w.close;
    if (!input.value) { status.textContent = w.hint; places(); }
  }
  function places() {
    var zhNow = zh(), b = base(), w = t();
    var lead = zhNow && root.hasAttribute("data-route-lang") ? "zh-cn/" : "";
    list.classList.add("srch-places");
    list.setAttribute("aria-label", w.go);
    list.innerHTML = PLACES.map(function (p) {
      return '<li><a href="' + esc(new URL(lead + p[0], b).pathname) + '"><b>' + esc(p[zhNow ? 2 : 1]) + "</b></a></li>";
    }).join("");
  }
  function keys() {
    var w = t();
    open.setAttribute("aria-keyshortcuts", ownBox ? "Control+K Meta+K" : "Control+K Meta+K /");
    open.title = ownBox ? w.keysOwn : w.keys;
  }
  function run() {
    var q = input.value.trim(), lang = zh() ? "zh" : "en", w = t();
    if (!q) { status.textContent = w.hint; places(); return; }
    load(lang).then(function (pages) {
      if (input.value.trim() !== q) return;
      var hits = search(pages, q), ts = terms(q), b = base();
      list.classList.remove("srch-places"); list.removeAttribute("aria-label");
      status.textContent = hits.length ? (hits.length === 1 ? w.one : w.many.replace("{n}", hits.length)) : w.none.replace("{q}", q);
      list.innerHTML = hits.map(function (h) {
        var p = h.e.p;
        // words found in a heading but not in the title: go straight to that section
        var to = "";
        if (!ts.some(function (w2) { return h.e.t.indexOf(w2) !== -1; })) {
          h.e.hs.some(function (hd) { if (hd[1] && ts.some(function (w2) { return hd[0].indexOf(w2) !== -1; })) { to = "#" + hd[1]; return true; } return false; });
        }
        return '<li><a href="' + esc(new URL(p.u, b).pathname + to) + '"><span class="srch-sec kicker">' + esc(p.s) + "</span><b>" + esc(p.t) + "</b><span class=\"srch-snip\">" + snippet(h.e, ts) + "</span></a></li>";
      }).join("");
    }, function () { status.textContent = w.fail; });
  }
  function show() {
    if (!dlg) build();
    if (dlg.open) return;
    dlg.showModal();
    open.setAttribute("aria-expanded", "true");
    input.focus(); input.select();
    load(zh() ? "zh" : "en").catch(function () { /* said when a search runs */ });
  }
  open.addEventListener("click", show);
  // "Search the site" on the missing-page sheet opens the search with the words of the address asked for
  Array.prototype.forEach.call(document.querySelectorAll("[data-search-address]"), function (b) {
    b.addEventListener("click", function () {
      var last = decodeURIComponent(location.pathname).replace(/\/(index\.html)?$/, "").split("/").pop() || "";
      show();
      input.value = last.replace(/\.html?$/, "").replace(/[-_.+]+/g, " ").trim();
      if (input.value) run();
    });
  });
  var ownBox = document.querySelector("input[type='search']");
  // the index starts loading when a reader reaches for the button, so the first search is quick
  var warm = function () { load(zh() ? "zh" : "en").catch(function () { /* said when a search runs */ }); };
  open.addEventListener("pointerenter", warm);
  open.addEventListener("focus", warm);
  keys();
  document.addEventListener("keydown", function (e) {
    var tgt = e.target, typing = tgt && (tgt.isContentEditable || /^(input|textarea|select)$/i.test(tgt.tagName));
    if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey) && !e.altKey) { e.preventDefault(); show(); return; }
    // "/" stays with the page's own search box where there is one (spectrum.js)
    if (e.key === "/" && !ownBox && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented) { e.preventDefault(); show(); }
  });
  document.addEventListener("langchange", function () { words(); keys(); if (dlg && dlg.open) run(); });
})();
