/* global document, fetch, URL, location, window, setTimeout, clearTimeout */
// Site search. The bar's search button (or Ctrl/⌘ K, or "/" where the page has no search box of
// its own) opens a sheet under the bar. The first time it opens it loads search-en.json or
// search-zh.json, written at publish with every page's title, headings, description and text
// (src/cli/spectrum-site.ts), and searches that in the reader's browser: no outside service.
// Results stand in groups by the kind of page; the one pointed at shows its picture and how it opens.
// On the missing page the same index guesses which pages the address may have meant.

// How words are looked for on this site: in the search sheet, the case library, the docs and the
// Archive's register alike. An English word is looked for at the start of a word and in its other
// forms ("misconceptions" finds "misconception", "license" finds "licensing"); Chinese, numbers and
// names with a number in them are looked for as they are typed.
window.Words = (function () {
  "use strict";
  // small words say nothing about what is wanted; they count only when there is nothing else
  // \u60a8, the polite "you", is typed but never shown, so the site's fonts do not hold it
  var SMALL = " a an the of to in on for is are was it its this that and or how what who why when where there here do does did i my me you your we our us can could with from at by be as if 的 了 吗 呢 吧 是 有 在 和 与 或 我 你 \u60a8 我们 你们 怎么 怎样 怎么办 办 如何 什么 哪里 哪些 多少 为什么 可以 能 要 想 请问 一下 这个 那个 谁 ";
  var ALSO = { licence: "licens[a-z]*", licences: "licens[a-z]*", gpt: "chatgpt", maths: "math[a-z]*" };
  // every character keeps its place ("…" would become three dots), so that a word found in the folded text is marked where it stands
  function fold(s) {
    var text = String(s), low = text.toLowerCase();
    return (low.length === text.length ? low : text).replace(/[^ -~\u4e00-\u9fff]/gu, function (c) { var n = c.normalize("NFKC").toLowerCase(); return n.length === c.length ? n : c; });
  }
  function family(w) {
    if (ALSO[w]) return ALSO[w];
    if (w.length > 4 && /[^aeiou](?:y|ies|ied)$/.test(w)) return w.replace(/(?:y|ies|ied)$/, "") + "(?:y|i)[a-z]*";
    if (/(?:ss|us|is)$/.test(w)) return "";
    var at = w.replace(/at(?:ions?|ing|ed|es|e)$/, "at"), stem = at === w ? w.replace(/(?:ings?|ed|es|e|s)$/, "") : at;
    if (stem === w || stem.length < 3) return "";
    if (stem.length > 4 || stem + "s" === w) return stem + "[a-z]*";
    return stem + "(?:e|es|ed|er|ers|ing|ings|s)?(?![a-z])";   // a short stem starts too many other words
  }
  // one word to look for: at(text, from) says where it next stands, how long it is and whether it is the very word
  function needle(w, inside) {
    if (inside || !/^[a-z]{2,}$/.test(w)) return { w: w, at: function (hay, from) { var i = hay.indexOf(w, from); return i === -1 ? null : { i: i, n: w.length, very: true }; } };
    var kin = family(w), re = new RegExp("(^|[^a-z])(" + w + "[a-z]*" + (kin ? "|" + kin : "") + ")", "g");
    return { w: w, at: function (hay, from) {
      re.lastIndex = Math.max(0, from - 1);   // the character before a word is part of what is looked for
      var m = re.exec(hay);
      if (m && m.index + m[1].length < from) m = re.exec(hay);
      if (!m) return null;
      var typed = m[2].indexOf(w) === 0;
      return { i: m.index + m[1].length, n: typed ? w.length : m[2].length, very: m[2] === w || m[2] === w + "s" };
    } };
  }
  // the words of a question; inside: also in the middle of a word, for when nothing starts with it
  function seek(q, inside) {
    var all = fold(q).split(/[\s,，、。;；?？!！"“”]+/).filter(Boolean), said = all.filter(function (w) { return SMALL.indexOf(" " + w + " ") === -1; });
    return (said.length ? said : all).slice(0, 8).map(function (w) { return needle(w, inside); });
  }
  // a Chinese question is written without spaces: the same question with its words apart, or "" when it is one word
  function apart(q) {
    if (!/[\u4e00-\u9fff]{3,}/.test(q) || !window.Intl || !window.Intl.Segmenter) return "";
    var parts = Array.from(new window.Intl.Segmenter("zh", { granularity: "word" }).segment(fold(q)), function (p) { return p.segment; }).join(" ");
    return parts === fold(q) ? "" : parts;
  }
  function has(hay, needles) { return needles.every(function (n) { return n.at(hay, 0); }); }
  // ask a question in each way in turn until one finds something: the words as typed, the words of a Chinese question apart, inside words
  function ask(q, find) {
    var ways = [[q]], split = apart(q), found = null;
    if (split) ways.push([split]);
    ways.push([q, true]);
    ways.some(function (way) { found = find(seek(way[0], way[1])); return found; });
    return found;
  }
  // which of a list of texts (folded) answer a question
  function pick(texts, q) {
    return ask(q, function (needles) {
      var found = texts.map(function (t) { return has(t, needles); });
      return found.indexOf(true) === -1 ? null : found;
    }) || texts.map(function () { return !q.trim(); });
  }
  return { fold: fold, ask: ask, pick: pick };
})();
(function () {
  "use strict";
  var open = document.querySelector("[data-search-open]");
  if (!open || !window.HTMLDialogElement) { if (open) open.hidden = true; return; }
  var root = document.documentElement;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  var T = {
    en: { label: "Search Teachometry", ph: "Search essays, cases, methods…", close: "Close", hint: "Titles, headings and text of every page", wait: "Searching…", none: "Nothing matches “{q}”. These are the places most readers go.", one: "1 page", many: "{n} pages", over: "No page in English says “{q}”. These do in their Chinese version:", near: "Nothing matches “{q}”. This is what “{w}” finds:", some: "No page holds every word of “{q}”. These hold some of them:", fail: "The search could not load. Try again in a moment.", keys: "Search (Ctrl K or /)", keysOwn: "Search (Ctrl K)", go: "Often visited" },
    zh: { label: "搜索 Teachometry", ph: "搜索札记、案例、方法……", close: "关闭", hint: "全站每一页的标题、小标题和正文", wait: "正在搜索……", none: "没有找到“{q}”。大家常去的是这几处。", one: "1 页", many: "{n} 页", over: "中文页面里没有“{q}”，下面这些页的英文版里有：", near: "没有找到“{q}”，这是“{w}”的结果：", some: "没有哪一页把“{q}”都写全，下面这些写到了一部分：", fail: "搜索没能加载，请稍后再试。", keys: "搜索（Ctrl K 或 /）", keysOwn: "搜索（Ctrl K）", go: "常去的地方" },
  };
  // with nothing typed yet, the sheet offers the places most readers go
  var PLACES = [
    ["data/cases/", "Cases", "案例"], ["blog/", "Essays", "札记"], ["run/", "Run", "运行"],
    ["methodology/", "Methodology", "方法论"], ["archive/", "Archive", "档案馆"], ["micro-review/", "Micro-Review", "微评审"],
  ];
  // the menu's pictures, by where a page sits (an essay brings its own cover in the index)
  var PICS = [[/^issues\/1\//, "contents-1"], [/^blog\//, "essays"], [/^data\/cases\//, "cases"], [/^data\/$/, "benchmark"], [/^(data|leaderboard|models)\//, "results"], [/^methodology\//, "methodology"], [/^archive\//, "archive"],
    [/^run\//, "run"], [/^docs\//, "docs"], [/^micro-review\//, "micro-review"], [/^observatory\//, "observatory"], [/^work-with-us\//, "work"], [/^community\//, "community"], [/^contact\//, "contact"], [/^(about|charter|privacy)\//, "about"]];
  function route(u) { return u.replace(/^zh-cn\//, ""); }
  function picture(p) {
    var name = "contents";
    PICS.some(function (k) { if (k[0].test(route(p.u))) { name = k[1]; return true; } return false; });
    return new URL(p.i || "assets/menu/" + name + ".webp", base()).pathname;
  }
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
          return { p: p, t: fold(p.t), h: fold(heads.map(function (h) { return h[0]; }).join("   ")), hs: heads.map(function (h) { return [fold(h[0]), h[1]]; }), d: fold(p.d), k: fold(p.k || ""), x: fold(p.x) };
        });
        return data[lang];
      }, function (e) { pending[lang] = null; throw e; });
    }
    return pending[lang];
  }
  var Words = window.Words, fold = Words.fold;
  // how well a page answers one word: 0 when the word is nowhere on it
  function worth(e, needle) {
    var t = needle.at(e.t, 0), h = needle.at(e.h, 0), d = needle.at(e.d, 0), k = needle.at(e.k, 0), s = 0, n = 0, m = needle.at(e.x, 0);
    if (t) s += needle.w.length === 1 ? 6 : (t.very ? 40 : 28) + (t.i === 0 ? 8 : 0);   // a title that says it comes first; one character alone ("接") may be half of another word ("直接")
    if (k) s += k.very ? 14 : 5;                             // then the page that is about it in other words
    if (h) s += h.very ? 5 : 3;
    if (d) s += d.very ? 3 : 2;
    while (m && n < 9) { s += m.very ? 1 : .3; n++; m = needle.at(e.x, m.i + m.n); }
    return s;
  }
  // every word must be found somewhere on the page; with "some", the more of them the better
  function rank(pages, needles, some) {
    var hits = [];
    var worths = needles.map(function (n) { return pages.map(function (e) { return worth(e, n); }); });
    // a word most pages hold ("没有") says less about what is wanted than one that stands on a few ("排行榜")
    var rare = worths.map(function (w) { return needles.length > 1 ? .01 + Math.log((pages.length + 1) / (w.filter(Boolean).length + 1)) : 1; });
    if (needles.length) pages.forEach(function (e, i) {
      var score = 0, held = 0;
      worths.forEach(function (w, k) { if (w[i]) held++; score += w[i] * rare[k]; });
      // the other words a page is listed under hold the whole question: it is the page meant, whatever a longer page repeats
      if (needles.length > 1 && needles.every(function (n) { return n.at(e.k, 0); })) score += 20;
      if (held === needles.length || some && held) hits.push({ e: e, score: score + (some ? held * 100 : 0) });
    });
    hits.sort(function (a, b) { return b.score - a.score || a.e.p.t.length - b.e.p.t.length; });
    return hits.slice(0, 24);
  }
  // the pages for a question, and the words they were found by
  function search(pages, q) {
    return Words.ask(q, function (needles) { var hits = rank(pages, needles); return hits.length ? { hits: hits, by: needles } : null; }) || { hits: [], by: [] };
  }
  function part(pages, q) {
    return Words.ask(q, function (needles) { var hits = needles.length > 1 ? rank(pages, needles, true) : []; return hits.length ? { hits: hits, by: needles } : null; }) || { hits: [], by: [] };
  }
  // the other language's pages may say it: those pages, in the language on screen
  function twin(u) { return route(u).replace(/-zh-CN\/$/, "/"); }
  function across(pages, others, q) {
    var own = {}, found = search(others, q);
    pages.forEach(function (e) { own[twin(e.p.u)] = e; });
    return { hits: found.hits.map(function (h) { return { e: own[twin(h.e.p.u)], score: h.score }; }).filter(function (h) { return h.e; }), by: found.by };
  }
  // a word typed wrong: the word of the site most like it ("misconseption" → "misconception")
  function meant(pages, q) {
    var known = {}, off = false;
    pages.forEach(function (e) { (e.t + " " + e.h + " " + e.k + " " + e.x).split(/[^a-z]+/).forEach(function (w) { if (w.length > 3) known[w] = (known[w] || 0) + 1; }); });
    var all = Object.keys(known), out = fold(q).split(/\s+/).filter(Boolean).map(function (w) {
      if (!/^[a-z]{4,}$/.test(w) || known[w]) return w;
      var best = "", most = .6;
      all.forEach(function (k) { if (Math.abs(k.length - w.length) > 2 || k.charAt(0) !== w.charAt(0)) return; var a = alike(w, k) + Math.min(9, known[k]) / 1000; if (a > most) { most = a; best = k; } });
      if (best) off = true;
      return best || w;
    });
    return off ? out.join(" ") : "";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // the summary's first sentence when the title or the summary's opening holds the word (it says what
  // the page is), else a stretch of the text around the first word found; every word marked
  function first(s) { var m = /^.{24,}?(?:[.!?](?=\s)|[。！？])/.exec(s); return m ? m[0] : s; }
  function where(hay, ts, from) {
    var best = null;
    ts.forEach(function (n) { var p = n.at(hay, from); if (p && (!best || p.i < best.i)) best = p; });
    return best;
  }
  // the address of the first of these words in a page's text: the browser scrolls there and marks it
  // (a browser that does not know this kind of address opens the page at its top)
  function passage(e, ts) {
    var at = null, i, a, z, src = e.p.x;
    for (i = 0; i < ts.length && !at; i++) at = ts[i].at(e.x, 0);
    if (!at) return "";
    a = at.i; z = at.i + at.n;
    if (/[a-z0-9]/i.test(src.charAt(a))) while (a > 0 && /[a-z0-9]/i.test(src.charAt(a - 1))) a--;   // whole words only
    if (/[a-z0-9]/i.test(src.charAt(z - 1))) while (/[a-z0-9]/i.test(src.charAt(z))) z++;
    return "#:~:text=" + encodeURIComponent(src.slice(a, z)).replace(/-/g, "%2D");
  }
  function snippet(e, ts) {
    var lead = first(e.p.d);
    if (where(e.t, ts, 0) || where(fold(lead), ts, 0)) return paint(lead, fold(lead), ts);
    var src = e.p.d, low = e.d, at = null, i;
    for (i = 0; i < ts.length && !at; i++) at = ts[i].at(low, 0);
    if (!at) { src = e.p.x; low = e.x; for (i = 0; i < ts.length && !at; i++) at = ts[i].at(low, 0); }
    if (!at) return esc(lead);
    at = at.i;
    var from = Math.max(0, at - (zh() ? 24 : 60)), to = Math.min(src.length, at + (zh() ? 70 : 160));
    // start at a word, not inside one ("…metry"): skip the cut Latin word and the space after it
    var latin = /[\x21-\x7e]/;
    if (from > 0 && latin.test(src.charAt(from - 1)) && latin.test(src.charAt(from))) {
      while (from < at && latin.test(src.charAt(from))) from++;
      while (from < at && src.charAt(from) === " ") from++;
    }
    while (from > 0 && from < at && /[\s:：,，.。;；、]/.test(src.charAt(from))) from++;
    return (from > 0 ? "…" : "") + paint(src.slice(from, to), low.slice(from, to), ts) + (to < src.length ? "…" : "");
  }
  function paint(piece, lowPiece, ts) {
    var out = "", k = 0, p;
    while (k < piece.length) {
      p = where(lowPiece, ts, k);
      if (!p || !p.n) { out += esc(piece.slice(k)); break; }
      out += esc(piece.slice(k, p.i)) + "<mark>" + esc(piece.slice(p.i, p.i + p.n)) + "</mark>";
      k = p.i + p.n;
    }
    return out;
  }

  var dlg, input, list, status, look, timer = 0;
  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "srch";
    dlg.innerHTML = '<div class="srch-sheet wrap"><form class="srch-form" role="search" method="dialog">' +
      '<label class="srch-label kicker" for="srch-q"></label><div class="srch-row"><input id="srch-q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
      '<button type="button" class="srch-close"></button></div></form><p class="srch-status kicker" aria-live="polite"></p><div class="srch-body"><ol class="srch-list"></ol><aside class="srch-look" aria-hidden="true"></aside></div></div>';
    document.body.appendChild(dlg);
    input = dlg.querySelector("input"); list = dlg.querySelector(".srch-list"); status = dlg.querySelector(".srch-status"); look = dlg.querySelector(".srch-look");
    words();
    dlg.querySelector(".srch-close").addEventListener("click", function () { dlg.close(); });
    dlg.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      // Enter opens the best page for the words as they stand now, once it is found; with nothing typed or nothing
      // found it opens nothing (the places in the list are offers, not answers)
      clearTimeout(timer);
      run().then(function (found) { var best = found && dlg.open && list.querySelector("a[data-hit]"); if (best) best.click(); });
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
    // a result that opens at words in the text says so to the page it opens (spectrum.js)
    list.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[data-hit]");
      if (a && a.getAttribute("href").indexOf(":~:text=") !== -1) try { window.sessionStorage.setItem("teachometry-words", a.pathname); } catch { /* storage is optional */ }
    });
    // the result under the pointer, or holding the focus, shows itself beside the list
    ["pointerover", "focusin"].forEach(function (type) {
      list.addEventListener(type, function (e) { var a = e.target.closest && e.target.closest("a[data-hit]"); if (a) show1(a); });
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
    shown = []; look.textContent = "";
    dlg.removeAttribute("data-found");
    list.classList.add("srch-places");
    list.setAttribute("aria-label", w.go);
    list.innerHTML = PLACES.map(function (p) {
      return '<li><a href="' + esc(new URL(lead + p[0], b).pathname) + '"><img src="' + esc(picture({ u: p[0] })) + '" alt="" width="600" height="684" decoding="async"><b>' + esc(p[zhNow ? 2 : 1]) + "</b></a></li>";
    }).join("");
  }
  var shown = [], pointed = null;
  function show1(a) {
    if (pointed === a) return;
    if (pointed) pointed.removeAttribute("data-now");
    pointed = a; a.setAttribute("data-now", "");
    var p = shown[Number(a.getAttribute("data-hit"))].e.p, words2 = p.o || p.d;
    look.innerHTML = '<div><img src="' + esc(picture(p)) + '" alt="" width="600" height="684" decoding="async"><p' + (/^data\/cases\/./.test(route(p.u)) ? ' class="srch-said"' : "") + ">" + esc(words2) + "</p></div>";
  }
  function keys() {
    var w = t();
    open.setAttribute("aria-keyshortcuts", ownBox ? "Control+K Meta+K" : "Control+K Meta+K /");
    open.title = ownBox ? w.keysOwn : w.keys;
  }
  // what a question finds, and what to say about it: in this language's pages, else in the other's, else for a word typed wrong
  function find(pages, q, lang) {
    var w = t(), found = search(pages, q);
    if (found.hits.length) { found.say = found.hits.length === 1 ? w.one : w.many.replace("{n}", found.hits.length); return Promise.resolve(found); }
    return load(lang === "zh" ? "en" : "zh").then(function (others) { return across(pages, others, q); }, function () { return found; }).then(function (over) {
      if (over.hits.length) { over.say = w.over.replace("{q}", q); return over; }
      var word = meant(pages, q), near = word ? search(pages, word) : found, told = w.near;
      if (!near.hits.length) { near = part(pages, q); told = near.hits.length ? w.some : w.none; }
      near.say = told.replace("{w}", word).replace("{q}", q);
      return near;
    });
  }
  function run() {
    var q = input.value.trim(), lang = zh() ? "zh" : "en", w = t();
    if (!q) { status.textContent = w.hint; places(); return Promise.resolve(false); }
    if (!data[lang]) status.textContent = w.wait;
    // true once the list shows the pages for these words
    return load(lang).then(function (pages) { return input.value.trim() === q && find(pages, q, lang); }).then(function (found) {
      if (!found || input.value.trim() !== q) return false;
      var hits = found.hits, ts = found.by, b = base();
      status.textContent = found.say;
      if (!hits.length) { places(); return false; }
      list.classList.remove("srch-places"); list.removeAttribute("aria-label");
      // groups stand in the order of their best page
      var groups = [], at = {};
      hits.forEach(function (h) { var k = h.e.p.s; if (!at[k]) { at[k] = []; groups.push([k, at[k]]); } at[k].push(h); });
      shown = []; pointed = null;
      dlg.setAttribute("data-found", "");
      list.innerHTML = groups.map(function (g) {
        var before = "";
        return '<li class="srch-group"><h2>' + esc(g[0]) + " <small>" + g[1].length + "</small></h2><ol>" + g[1].map(function (h) {
          var p = h.e.p, pic = picture(p), to = "", n = shown.push(h) - 1;
          // words found in a heading but not in the title: go straight to that section; found in the text: to those words
          if (!where(h.e.t, ts, 0)) {
            h.e.hs.some(function (hd) { if (hd[1] && where(hd[0], ts, 0)) { to = "#" + hd[1]; return true; } return false; });
            to = to || passage(h.e, ts);
          }
          // pages that share one picture show it once, on the first of them
          var img = pic === before ? "" : '<img src="' + esc(pic) + '" alt="" width="600" height="684" decoding="async">';
          before = pic;
          return '<li><a data-hit="' + n + '" href="' + esc(new URL(p.u, b).pathname + to) + '">' + img + "<b>" + paint(p.t, fold(p.t), ts) + '</b><span class="srch-snip">' + snippet(h.e, ts) + "</span></a></li>";
        }).join("") + "</ol></li>";
      }).join("");
      show1(list.querySelector("a"));
      return true;
    }, function () { status.textContent = w.fail; return false; });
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
  // ---- the missing page: the address as it was typed, the pages it may have meant, a search box
  function pairs(s) { var out = []; for (var i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2)); return out; }
  function alike(a, b) {
    if (a === b) return 1;
    var x = pairs(a), y = pairs(b), all = x.length + y.length, same = 0;
    x.forEach(function (p) { var i = y.indexOf(p); if (i !== -1) { same += 2; y.splice(i, 1); } });
    return all ? same / all : 0;
  }
  function plain(u) { return fold(u).replace(/^\/|\/$|index\.html$|\.html?$/g, "").replace(/^zh-cn\/?/, "").replace(/-zh-cn$/, "").replace(/\/$/, ""); }
  var slip = document.querySelector("[data-nf]");
  function guess() {
    var box = slip.querySelector("[data-nf-q]");
    box.placeholder = box.getAttribute(zh() ? "data-ph-zh" : "data-ph-en");
    var typed = location.pathname, read = slip.querySelector("[data-nf-read]"), shownAs = typed;
    try { shownAs = decodeURIComponent(typed); } catch { /* a broken escape stays as typed */ }
    var want = plain(shownAs.slice(base().pathname.length - 1));
    if (!want || want === "404") return;
    slip.querySelector("[data-nf-address]").textContent = shownAs;
    slip.querySelector("[data-nf-for]").hidden = false;
    load(zh() ? "zh" : "en").then(function (pages) {
      var end = function (s) { return s.split("/").pop(); };
      var best = pages.map(function (e) {
        var u = plain(e.p.u);
        return { e: e, s: u ? Math.max(alike(end(want), end(u)) * 0.7 + alike(want, u) * 0.3, alike(want, u)) : 0 };
      }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3).filter(function (g) { return g.s > 0.3; });
      if (!best.length) return;
      read.innerHTML = best.map(function (g) { return '<li><a href="' + esc(new URL(g.e.p.u, base()).pathname) + '"><b>' + esc(g.e.p.t) + "</b> <small>" + esc(g.e.p.s) + "</small></a></li>"; }).join("");
    }, function () { /* the three usual ways out stay */ });
  }
  if (slip) {
    guess();
    document.addEventListener("langchange", guess);
    slip.querySelector("[data-nf-find]").addEventListener("submit", function (e) {
      e.preventDefault();
      var q = e.target.querySelector("input").value;
      show(); input.value = q; run();
    });
  }
  var ownBox = document.querySelector("input[type='search']:not([data-nf-q])");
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
