/* Teachometry · an essay as it is read: notes stand in the margin beside the line that cites them, the
   contents list says how long the section still takes, a phone gets the contents one tap away, a selected
   sentence can be copied with its source, and the essays list remembers how far each one was read. Loaded
   by the essays and, for the phone's contents button, by the methodology.
   Without this file the essay is whole: notes at the end, contents at the top. */
/* global window, document, navigator, location, requestAnimationFrame, setTimeout, clearTimeout, CustomEvent */
(function () {
  "use strict";
  var root = document.documentElement;
  var article = document.querySelector("article.essay-text"), prose = article && article.querySelector(".prose");
  var toc = document.querySelector(".essay-toc");
  if (!article || !prose || !toc) return;
  var essay = !!document.querySelector("main.es");
  function zh() { return root.getAttribute("data-lang") === "zh"; }
  function L(en, cn) { return zh() ? cn : en; }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function make(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el; }
  function shown(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }
  var links = Array.prototype.slice.call(toc.querySelectorAll("a[href*='#']"));
  var secs = links.map(function (a) { return document.getElementById(decodeURIComponent(a.hash.slice(1))); });
  var relabel = [];
  document.addEventListener("langchange", function () { relabel.forEach(function (fn) { fn(); }); });

  /* ------------------------------------------------------------ notes in the margin (journal.css shows them where there is room) */
  if (essay) {
    var cited = {};
    each(prose.querySelectorAll("a.fn[href^='#']"), function (a) {
      var id = a.getAttribute("href").slice(1), note = document.getElementById(id), key = (a.closest(".zh") ? "zh" : "en") + id;
      if (!note || cited[key]) return;
      cited[key] = true;
      var side = make("small", "sn");
      side.setAttribute("aria-hidden", "true");   // the same words stand in the list of sources
      side.appendChild(make("b", "", a.textContent.trim()));
      var copy = note.cloneNode(true);
      each(copy.querySelectorAll(".fn-back"), function (b) { b.remove(); });
      each(copy.querySelectorAll("a"), function (b) { b.tabIndex = -1; });
      while (copy.firstChild) side.appendChild(copy.firstChild);
      a.parentNode.insertBefore(side, a);
      ["mouseenter", "focus"].forEach(function (t) { a.addEventListener(t, function () { side.setAttribute("data-on", ""); }); });
      ["mouseleave", "blur"].forEach(function (t) { a.addEventListener(t, function () { side.removeAttribute("data-on"); }); });
    });
    // the text column is set in ems, so a reader's larger type leaves less margin: under 150px the notes stay in the list
    var em = function () { return parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16; };
    var margin = function () { prose.toggleAttribute("data-margin", article.clientWidth - prose.offsetWidth - 3 * em() >= 9.4 * em()); };
    margin();
    if (window.ResizeObserver) new window.ResizeObserver(margin).observe(prose);
  }

  /* ------------------------------------------------------------ how long the section being read still takes, and how far the essay was read */
  var KEY = "teachometry-read", slug = location.pathname.split("/").filter(function (s) { return s && s !== "index.html"; }).pop();
  function kept() { try { return JSON.parse(window.localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } }
  function keep(at, id) {
    var all = kept(), was = all[slug] || {};
    if (was.p >= at && was.s) return;
    all[slug] = { p: Math.max(at, was.p || 0), s: id };
    try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage is optional */ }
  }
  var left = essay ? links.map(function (a) {
    var fold = make("span", "toc-s"), line = make("span", "");
    fold.setAttribute("aria-hidden", "true");
    fold.appendChild(line);
    a.appendChild(fold);
    return line;
  }) : [];
  // reading time of each section: 230 English words, or 420 Chinese characters, a minute (as in the byline)
  var minutes = [];
  function measure() {
    minutes = secs.map(function (h) {
      var text = "";
      for (var el = h && h.nextElementSibling; el && el.tagName !== "H2" && !el.matches(".sources, .callout.boundary"); el = el.nextElementSibling) if (shown(el)) text += " " + el.textContent;
      return zh() ? text.replace(/\s/g, "").length / 420 : text.trim().split(/\s+/).length / 230;
    });
  }
  if (essay) { measure(); relabel.push(measure); }
  var tick = false, lastAt = -1;
  function read() {
    tick = false;
    if (!essay) return;
    var vh = window.innerHeight, line = vh * 0.4, tops = secs.map(function (h) { return h ? h.getBoundingClientRect().top : Infinity; });
    var box = prose.getBoundingClientRect(), at = -1;
    tops.forEach(function (t, i) { if (t <= line) at = i; });
    links.forEach(function (a, i) { if (i === at) a.setAttribute("data-left", ""); else a.removeAttribute("data-left"); });
    if (at >= 0) {
      var end = at + 1 < tops.length ? tops[at + 1] : box.bottom, part = Math.min(1, Math.max(0, (line - tops[at]) / Math.max(1, end - tops[at])));
      var m = minutes[at] * (1 - part), n = Math.round(m);
      var say = m < 0.6 ? L("under a minute left", "还剩不到 1 分钟") : L("about " + n + " min left", "还剩大约 " + n + " 分钟");
      if (left[at].textContent !== say) left[at].textContent = say;
    }
    var far = Math.round(100 * Math.min(1, Math.max(0, (vh * 0.9 - box.top) / Math.max(1, box.height))));
    if (at >= 0 && far - lastAt >= 2) { lastAt = far; keep(far >= 97 ? 100 : far, secs[at].id); }
  }
  // someone who stopped part of the way is offered the section they stopped in
  (function () {
    var was = essay && kept()[slug], by = document.querySelector(".essay-by"), n = was ? secs.findIndex(function (h) { return h && h.id === was.s; }) : -1;
    if (!by || n < 1 || was.p >= 97 || location.hash) return;
    var a = make("a", "essay-resume");
    a.href = "#" + was.s;
    var name = function () { a.textContent = L("Go on from §" + (n + 1), "从 §" + (n + 1) + " 接着读"); };
    name(); relabel.push(name);
    by.appendChild(a);
  })();
  window.addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(read); } }, { passive: true });

  /* ------------------------------------------------------------ a phone's contents: a button over the text, a sheet from below */
  (function () {
    var small = window.matchMedia("(max-width: 860px)");
    var b = make("button", "toc-btn"), sheet = make("dialog", "toc-sheet");
    if (!sheet.showModal) return;
    b.type = "button";
    b.setAttribute("aria-haspopup", "dialog");
    b.hidden = true;
    var word = make("span", ""), no = make("span", "toc-btn-no");
    b.appendChild(word); b.appendChild(no);
    var head = make("p", "toc-sheet-h"), close = make("button", "toc-sheet-x"), list = toc.querySelector("ol").cloneNode(true);
    close.type = "button";
    each(list.querySelectorAll(".toc-s"), function (s) { s.remove(); });
    sheet.appendChild(head); sheet.appendChild(close); sheet.appendChild(list);
    var names = function () {
      word.textContent = head.textContent = L("Contents", "目录");
      close.textContent = L("Close", "关闭");
      sheet.setAttribute("aria-label", L("Contents", "目录"));
    };
    names(); relabel.push(names);
    document.body.appendChild(b); document.body.appendChild(sheet);
    var items = Array.prototype.slice.call(list.querySelectorAll("a")), was = null;
    function place() {
      var t = toc.getBoundingClientRect(), e = article.getBoundingClientRect();
      var away = !(small.matches && t.bottom < 0 && e.bottom > window.innerHeight * 0.7);
      if (b.hidden !== away) b.hidden = away;
      var at = -1;
      links.forEach(function (a, i) { if (a.hasAttribute("aria-current")) at = i; });
      // this runs on every frame of a scroll, and a word written again, even the same one, has the whole page styled again
      if (at === was) return;
      was = at;
      no.textContent = at >= 0 ? "§" + (at + 1) : "";
      items.forEach(function (a, i) { if (i === at) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
    }
    b.addEventListener("click", function () { place(); sheet.showModal(); });
    close.addEventListener("click", function () { sheet.close(); });
    sheet.addEventListener("click", function (e) { if (e.target === sheet || e.target.closest("a")) sheet.close(); });
    var t = false;
    window.addEventListener("scroll", function () { if (!t) { t = true; requestAnimationFrame(function () { t = false; place(); }); } }, { passive: true });
    window.addEventListener("resize", place);
    place();
  })();

  /* ------------------------------------------------------------ a selected sentence can be copied with its source */
  if (essay && navigator.clipboard) (function () {
    var pill = make("button", "cp-pill"), wait = null, chosen = "", chosenAt = null;
    pill.type = "button";
    pill.hidden = true;
    document.body.appendChild(pill);
    function address(node) {
      var c = document.querySelector('link[rel="canonical"]'), at = null;
      secs.forEach(function (h) { if (h && h.compareDocumentPosition(node) & 4) at = h; });
      return (c && c.href ? c.href : location.href.split("#")[0]) + (at ? "#" + at.id : "");
    }
    function look() {
      var s = window.getSelection(), text = "";
      if (s && s.rangeCount && !s.isCollapsed && prose.contains(s.getRangeAt(0).commonAncestorContainer)) {
        // the sentence as it is read, without the numbers of its notes
        var part = s.getRangeAt(0).cloneContents();
        each(part.querySelectorAll(".fn, .sn, .h-link, .no"), function (n) { n.remove(); });
        text = part.textContent.replace(/\s+/g, " ").trim();
      }
      if (text.length < (zh() ? 4 : 12) || text.length > 700) { pill.hidden = true; return; }
      chosen = text; chosenAt = s.getRangeAt(0).startContainer;
      pill.textContent = L("Copy with its source", "带出处复制");
      pill.hidden = false;
      var rects = s.getRangeAt(0).getClientRects(), r = rects[rects.length - 1], w = pill.offsetWidth;
      if (!r) { pill.hidden = true; return; }
      pill.style.left = Math.max(12, Math.min(r.right - w / 2, root.clientWidth - w - 12)) + window.scrollX + "px";
      pill.style.top = r.bottom + 10 + window.scrollY + "px";
    }
    document.addEventListener("selectionchange", function () { clearTimeout(wait); wait = setTimeout(look, 260); });
    pill.addEventListener("mousedown", function (e) { e.preventDefault(); });   // the press must not drop the selection
    pill.addEventListener("click", function () {
      var h = document.querySelector("h1.essay-title"), own = h.querySelector(zh() ? ".zh" : ".en") || h, title = own.textContent.replace(/\s+/g, " ").trim();
      var out = L("“" + chosen + "”\nTeachometry, “" + title + "”\n", "「" + chosen + "」\nTeachometry《" + title + "》\n") + address(chosenAt);
      var s = window.getSelection(), range = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
      navigator.clipboard.writeText(out).then(function () { if (range) document.dispatchEvent(new CustomEvent("copied", { detail: range })); pill.textContent = L("Copied", "已复制"); }, function () { pill.textContent = L("Copy failed", "复制失败"); });
      setTimeout(function () { pill.hidden = true; }, 1400);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") pill.hidden = true; });
  })();
  read();
})();
