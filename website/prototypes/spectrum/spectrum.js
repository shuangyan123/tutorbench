/* global window, document, navigator, history, location, performance, requestAnimationFrame, setTimeout, IntersectionObserver, URL, CustomEvent, clearTimeout */
/* Teachometry · Spectrum — prototype interactions.
   1) 语言切换  2) 顶栏状态  3) 封面见 cover.js  4) 分光滚动叙事  5) 图版架  5b) 光谱签名与图 4  6) 进场与复制
   The full-screen view of a figure is in viewer.js. */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return reduceQuery.matches || root.getAttribute("data-motion") === "reduce"; }
  function lang() { return root.getAttribute("data-lang") === "zh" ? "zh" : "en"; }
  // a reader with a mouse: a page is opened ahead while the pointer rests on its link (the build's speculation rules)
  window.addEventListener("pointermove", function mouse(event) {
    if (event.pointerType !== "mouse") return;
    window.removeEventListener("pointermove", mouse);
    root.setAttribute("data-hover", "");
  }, { passive: true });

  /* ------------------------------------------------------------ older iPhones: where a Chinese line may break
     Titles and short texts are held together and break between phrases (spectrum.css, word-break: keep-all). Safari up to
     16 then breaks at no comma or full stop either: a sentence ran off the screen, or its comma began the next line.
     Only a browser that does so gets a mark (<wbr>) after each of them; every other one keeps the page as it came. */
  (function () {
    if (root.getAttribute("data-route-lang") !== "zh" || !window.CSS || window.CSS.supports("word-break", "auto-phrase")) return;
    var probe = document.createElement("span");
    probe.textContent = "一，一"; probe.style.cssText = "position:absolute;visibility:hidden;width:1em;font:16px/16px serif;word-break:keep-all;overflow-wrap:normal";
    document.body.appendChild(probe);
    var breaks = probe.offsetHeight > 20;
    probe.remove();
    if (breaks) return;
    var walk = document.createTreeWalker(document.body, 4), texts = [], before = null, stop = /[，；：。？！、][”’」\u300f）》\u3011]*(?![”’」\u300f）》\u3011，；：。？！、…—“‘「\u300e（《\u3010\s])/g;
    while (walk.nextNode()) if (/[，；：。？！、]/.test(walk.currentNode.data) && !walk.currentNode.parentNode.closest("script, style, template, title, textarea, pre, code, svg")) texts.push(walk.currentNode);
    texts.forEach(function (text) {
      var box = text.parentNode, kept = window.getComputedStyle(box), last;
      // a comma in a piece of its own joins the piece it follows
      before = box.previousSibling;
      if (/^[，；：。？！、]$/.test(text.data) && before && before.nodeType === 1 && before.className === box.className && (last = before.lastChild)) {
        while (last && last.nodeType === 1 && last.tagName === "WBR") last = last.previousSibling;
        if (last && last.nodeType === 3) { last.data += text.data; box.before(document.createElement("wbr")); text.data = ""; return; }
      }
      if (kept.wordBreak !== "keep-all") return;
      if (kept.whiteSpace === "nowrap") {   // kept on one line: it breaks where it ends
        if (/[，；：。？！、][”’」\u300f）》\u3011]*$/.test(text.data) && !text.nextSibling) box.after(document.createElement("wbr"));
        return;
      }
      var parts = text.data.replace(stop, "$&\u0000").split("\u0000");
      parts.slice(1).forEach(function (part, i) { text.before(parts[i], document.createElement("wbr")); });
      text.data = parts[parts.length - 1];
    });
  })();

  /* ------------------------------------------------------------ 0 a new page opens at its top
     Some preview hosts carry the previous page's scroll position across a link. A new page starts at
     the top; a #anchor and the back/forward buttons keep their own position. */
  var PLACE = "teachometry-place";   // where the reader was when they switched language
  var RELOAD = "teachometry-reload"; // where the reader was when the page last went away
  var FOLDS = "teachometry-folds";   // for each page left in this tab, which of its parts the reader had unfolded
  // the parts of a page that fold, as a row of 1 (open) and 0 (shut); both languages fold the same parts
  function folds() { return Array.prototype.map.call(document.querySelectorAll("main details"), function (d) { return d.open ? 1 : 0; }).join(""); }
  function refold(row) {
    var parts = document.querySelectorAll("main details");
    if (!row || row.length !== parts.length || row === folds()) return;
    root.classList.add("refold");   // they were open already: nothing unrolls before the reader's eyes
    Array.prototype.forEach.call(parts, function (d, i) { d.open = row.charAt(i) === "1"; });
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove("refold"); }); });
  }
  // the reader's place, as the last marked heading or figure above the reading line and how far it
  // is from there to the next one, so the other language (whose text runs longer or shorter) opens
  // at the same place
  function marks() {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll("main [id]"), function (el) {
      var r = el.getBoundingClientRect();
      if (r.width || r.height) out.push({ id: el.id, top: r.top + window.scrollY });
    });
    return out.sort(function (a, b) { return a.top - b.top; });
  }
  function nextTop(list, top) {
    for (var i = 0; i < list.length; i++) if (list[i].top > top + 1) return list[i].top;
    return root.scrollHeight;
  }
  // closer than that: which block of text stands at the reading line, counted down the page (the two
  // languages of a page are built from one list of blocks), and where on the screen its first line is
  function blocks() { return document.querySelectorAll("main :is(h1, h2, h3, h4, p, li, blockquote, figure, tr, dt, dd)"); }
  function inPart(part) { return Array.prototype.filter.call(blocks(), function (b) { return part.contains(b); }); }
  // a contents list or a caption that stays on the screen says nothing about the place
  function stays(el) {
    for (; el && el.tagName !== "MAIN"; el = el.parentElement) if (/sticky|fixed/.test(window.getComputedStyle(el).position)) return true;
    return false;
  }
  function readerPlace() {
    var list = marks(), y = window.scrollY, at = null, all = blocks(), line = window.innerHeight * .3, near = null, gap = 1e9;
    Array.prototype.forEach.call(all, function (el, i) {
      var r = el.getBoundingClientRect(), d = Math.abs(r.top - line);
      if (r.height && d < gap && !stays(el)) { gap = d; near = { el: el, n: i, of: all.length, tag: el.tagName, dy: Math.round(r.top), says: el.textContent.trim().slice(0, 60) }; }
    });
    // the two languages of the charter differ by a line or two in each part: there the block is found again from the end of its part
    if (near) {
      var part = near.el.closest("main section[id]");
      if (part) { near.part = part.id; near.left = inPart(part).reverse().indexOf(near.el); }
      delete near.el;
    }
    list.forEach(function (m) { if (m.top <= y + 1) at = m; });
    if (!at) return { id: "", f: y / Math.max(1, root.scrollHeight), near: near };   // no marks: the same share of the page
    return { id: at.id, f: (y - at.top) / Math.max(1, nextTop(list, at.top) - at.top), near: near };
  }
  function placeY(place) {
    var list = marks(), at = null, all = place.near ? blocks() : [], el = place.near && all[place.near.n];
    var part = place.near && place.near.part && all.length !== place.near.of && document.getElementById(place.near.part);
    var twins = part ? inPart(part).reverse() : [], twin = twins[Math.min(place.near.left, twins.length - 1)];
    if (twin) return Math.max(0, Math.round(twin.getBoundingClientRect().top + window.scrollY - place.near.dy));
    // a case's card is there in both languages, and the page shows one of them: go to its twin
    var id = el && el.hidden && el.getAttribute("data-case-id");
    if (id) el = document.querySelector('[data-case-id="' + (/-zh-CN$/.test(id) ? id.slice(0, -6) : id + "-zh-CN") + '"]');
    var same = place.near && place.near.says && Array.prototype.filter.call(all, function (b) { return b.tagName === place.near.tag && !b.hidden && b.textContent.trim().slice(0, 60) === place.near.says; });
    if (same && same.length === 1) el = same[0];   // a reload: the block is known by its words, whatever a script has added above it
    if (el && !el.hidden && (same && same.length === 1 || all.length === place.near.of && el.tagName === place.near.tag)) return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - place.near.dy));
    list.forEach(function (m) { if (m.id === place.id) at = m; });
    if (!at) return place.id ? 0 : Math.round(place.f * root.scrollHeight);
    return Math.max(0, Math.round(at.top + Math.min(1, Math.max(0, place.f)) * (nextTop(list, at.top) - at.top)));
  }
  // The home page lays out the sections below its cover only as they come near the screen
  // (spectrum.css), and until then each stands in at a guessed height, so a #anchor or a remembered
  // place lower down would land a screen or more away. Before going to one, lay them all out.
  var lazySecs = document.querySelector(":is(.hero, .k2) ~ .sec");
  function layOutAll() { if (lazySecs) root.classList.add("sec-all"); }
  function samePage(a) { return a.pathname.replace(/index\.html$/, "") === location.pathname.replace(/index\.html$/, ""); }
  if (lazySecs) {
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href*='#']");
      if (a && a.origin === location.origin && samePage(a) && a.hash.length > 1) layOutAll();
    }, true);
    window.addEventListener("hashchange", layOutAll);
  }
  (function () {
    var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    var place = null;
    try { place = JSON.parse(window.sessionStorage.getItem(PLACE) || "null"); window.sessionStorage.removeItem(PLACE); } catch { /* storage is optional */ }
    if (place && place.path !== location.pathname) place = null;
    // A reload keeps the reader where they were: their place is noted as the page goes away and
    // found again by heading, as after a language switch (the home page's sections below the cover
    // are laid out lazily, so a bare scroll position would land somewhere else).
    var reload = !!(nav && nav.type === "reload");
    if (reload && !place) {
      try { place = JSON.parse(window.sessionStorage.getItem(RELOAD) || "null"); } catch { /* storage is optional */ }
      if (place && place.path !== location.pathname) place = null;
    }
    // What the reader had unfolded is unfolded again after a reload, on the way back, and in the other
    // language: without it the page is shorter than it was and the same place shows other words.
    var first = folds(), kept = {}, row = place && place.folds;
    try { kept = JSON.parse(window.sessionStorage.getItem(FOLDS) || "{}"); } catch { /* storage is optional */ }
    if (!row && nav && (reload || nav.type === "back_forward")) row = kept[location.pathname];
    if (row) {
      refold(row);
      document.addEventListener("DOMContentLoaded", function () { refold(row); }, { once: true });   // after the page's own scripts
    }
    window.addEventListener("pagehide", function () {
      var at = readerPlace(), now = folds(); at.path = location.pathname;
      try {
        window.sessionStorage.setItem(RELOAD, JSON.stringify(at));
        kept = JSON.parse(window.sessionStorage.getItem(FOLDS) || "{}");
        if (now === first) delete kept[location.pathname]; else kept[location.pathname] = now;
        window.sessionStorage.setItem(FOLDS, JSON.stringify(kept));
      } catch { /* storage is optional */ }
    });
    if (place || (location.hash && location.hash.length > 1)) layOutAll();
    if (nav && nav.type === "back_forward") return;
    // An address can also name words on the page ("#:~:text=…", from this site's search or an outside
    // one): the browser goes to them itself. It hides that part from scripts, but the navigation's own
    // record keeps it, and the site's search leaves a note for browsers that drop it there too.
    var words = "";
    try { words = window.sessionStorage.getItem("teachometry-words"); window.sessionStorage.removeItem("teachometry-words"); } catch { /* storage is optional */ }
    if (!place && (nav && /#.*:~:text=/.test(nav.name) || words === location.pathname)) {
      root.style.scrollBehavior = "auto";   // at once, not gliding past the whole page
      window.addEventListener("load", function () { setTimeout(function () { root.style.scrollBehavior = ""; }, 1500); }, { once: true });
      return;
    }
    var touched = false;   // once the reader scrolls, leave the page where they put it
    ["wheel", "touchstart", "keydown", "mousedown"].forEach(function (t) { window.addEventListener(t, function () { touched = true; }, { once: true, passive: true }); });
    function jump(fn) {
      var before = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      fn();
      root.style.scrollBehavior = before;
    }
    // the heading or note a #anchor names
    function target() {
      if (!location.hash || location.hash.length < 2) return null;
      try { return document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return null; }
    }
    var anchored = !!(location.hash && location.hash.length > 1) && !(reload && place);
    function toTop() {
      if (touched || anchored) return;
      jump(function () {
        window.scrollTo(0, place ? placeY(place) : 0);
        // when the host page scrolls instead of this frame, bring the frame's top into view as well
        if (window.self !== window.top) { try { root.scrollIntoView({ block: "start", behavior: "instant" }); } catch { /* ignore */ } }
      });
    }
    // A page opened at a #anchor: the browser goes there before the web fonts arrive, and the text
    // above the anchor then changes length, so the reader would be left a paragraph or a screen
    // away from it. Seat the anchor again once the page and its fonts have settled.
    function toAnchor() {
      var el = touched ? null : target();
      if (el) jump(function () { el.scrollIntoView({ block: "start" }); });
    }
    var settle = anchored ? toAnchor : toTop;
    if (!anchored) toTop();
    window.addEventListener("load", function () { settle(); setTimeout(settle, 60); }, { once: true });
    // web fonts can change the page's length after load; keep the reader's place once they settle
    if ((place || anchored) && document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(function () { setTimeout(settle, 30); });
      if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", function () { setTimeout(settle, 30); });
    }
  })();

  /* ------------------------------------------------------------ 0b site menu */
  (function () {
    var btn = document.querySelector("[data-menu-toggle]");
    var menu = document.querySelector("[data-menu]");
    if (!btn || !menu) return;
    // mark the page we are on
    var here = location.pathname.replace(/index\.html$/, "");
    Array.prototype.forEach.call(menu.querySelectorAll("a[href]"), function (a) {
      if (a.hash || a.origin !== location.origin) return;
      if (a.pathname.replace(/index\.html$/, "") === here) a.setAttribute("aria-current", "page");
    });
    // on a phone or tablet the open menu holds the page still: a swipe scrolls the menu, never the
    // page under it, so closing it returns the reader to the same place
    var narrow = window.matchMedia ? window.matchMedia("(max-width: 1099px)") : null;
    /* the picture beside the lists: the cover of the section pointed at, with a line about it */
    var MENU = {
      contents: ["Kaleidoscope No. 02, this issue’s cover.", "万花筒 02 号，本期封面。"],
      "contents-1": ["Kaleidoscope No. 01, the first issue’s cover.", "万花筒 01 号，第 1 期封面。"],
      methodology: ["Four steel blocks wrung into one length.", "四块钢制量块，研合成一段长度。"],
      cases: ["Forty-eight cards, one drawer.", "四十八张卡，一个抽屉。"],
      results: ["Sealed until the evidence is ready.", "证据齐备之前，封存。"],
      archive: ["Cores are drilled once and kept.", "岩芯只钻一次，永久保存。"],
      essays: ["Stepping stones: how small should a step be?", "汀步：一步该有多小？"],
      run: ["Same cases. Different Tutors. Comparable evidence.", "相同案例。不同 Tutor。可比较的证据。"],
      observatory: ["Synthetic sample, not a result from any model.", "合成示例，不是任何模型的结果。"],
      docs: ["A map of the files, not a replacement.", "是文件的地图，不是替代。"],
      "micro-review": ["The pointer rests: no judgment yet.", "指针停在原位：还没有判断。"],
      benchmark: ["A survey mark: every reading refers to it.", "一枚测量标志：每次读数都以它为准。"],
      about: ["An answer is not teaching.", "答案不等于教学。"],
      charter: ["Dated and signed. Every change is a new, dated revision.", "注明日期并署名。每次修改都是一份新的、有日期的修订。"],
      community: ["Different perspectives. Stronger evidence.", "不同视角，更有力的证据。"],
      work: ["Made to measure: cut to the product in front of it.", "量体裁衣：按眼前的产品来裁。"],
      contact: ["Put it through the slot.", "投进这个口就行。"]
    };
    var figure = menu.querySelector("[data-menu-pic]");
    var grid = menu.querySelector(".menu-grid");
    var logo = document.querySelector(".wordmark img");
    var base = logo ? logo.src.replace(/logo\/[^/]*$/, "") : "assets/";   // the site's assets folder, from any page
    var wide = window.matchMedia ? window.matchMedia("(min-width: 1100px)") : null;
    var shown = null;
    function picture(key) { return base + (key === "charter" ? "logo/teachometry-seal.svg" : "menu/" + key + ".webp"); }
    function show(key) {
      if (!figure || !MENU[key] || key === shown || !wide || !wide.matches) return;
      shown = key;
      var stage = figure.querySelector(".menu-pic-stage"), line = figure.querySelector("p");
      if (!stage) {
        figure.innerHTML = '<div class="menu-pic-stage"></div><p></p>';
        stage = figure.firstChild; line = figure.lastChild;
      }
      var im = new window.Image();
      im.alt = "";
      im.src = picture(key);
      var place = function () {
        if (shown !== key) return;   // the reader has pointed at something else since
        stage.appendChild(im);
        line.textContent = MENU[key][lang() === "zh" ? 1 : 0];
        while (stage.children.length > 2) stage.removeChild(stage.firstChild);
      };
      if (im.decode) im.decode().then(place, place); else im.onload = place;
    }
    var warmed = false;
    function warm() {   // fetch the other covers while the menu is open, so pointing at a link shows its cover at once
      if (warmed || !wide || !wide.matches || navigator.connection && navigator.connection.saveData) return;
      warmed = true;
      setTimeout(function () { if (!menu.hidden) links().forEach(function (a) { var k = a.getAttribute("data-pic"); if (MENU[k]) new window.Image().src = picture(k); }); else warmed = false; }, 250);
    }
    function links() { return Array.prototype.slice.call(menu.querySelectorAll(".menu-first a[href], .menu-col a[href]")).filter(function (a) { return a.offsetParent !== null || menu.hidden; }); }
    function resting() { var a = menu.querySelector('a[aria-current="page"][data-pic]') || menu.querySelector('a[data-pic^="contents"]'); return a ? a.getAttribute("data-pic") : "contents"; }
    function point(a) {
      links().forEach(function (l) { l.toggleAttribute("data-on", l === a); });
      if (grid) grid.toggleAttribute("data-pointing", !!a);
      if (a) show(a.getAttribute("data-pic"));
    }
    menu.addEventListener("pointerover", function (e) { if (e.pointerType !== "touch") { var a = e.target.closest(".menu-grid a"); if (a) point(a); } });
    if (grid) grid.addEventListener("pointerleave", function () { point(null); });
    menu.addEventListener("focusin", function (e) { var a = e.target.closest(".menu-grid a"); if (a && a.matches(":focus-visible")) point(a); });
    /* arrows move through the lists as they stand on the page, Home and End go to the ends, and a letter
       goes to the next name that starts with it */
    menu.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var all = links(), at = all.indexOf(document.activeElement), to = null;
      if (at < 0) return;
      var cols = Array.prototype.slice.call(menu.querySelectorAll(".menu-first, .menu-col")).map(function (c) { return Array.prototype.slice.call(c.querySelectorAll("a[href]")); });
      var c = 0; cols.forEach(function (list, i) { if (list.indexOf(all[at]) >= 0) c = i; });
      if (e.key === "ArrowDown") to = all[(at + 1) % all.length];
      else if (e.key === "ArrowUp") to = all[(at + all.length - 1) % all.length];
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        var side = cols[(c + (e.key === "ArrowRight" ? 1 : cols.length - 1)) % cols.length];
        to = side[Math.min(cols[c].indexOf(all[at]), side.length - 1)];
      }
      else if (e.key === "Home") to = all[0];
      else if (e.key === "End") to = all[all.length - 1];
      else if (e.key.length === 1 && /\S/.test(e.key)) {
        for (var i = 1; i <= all.length && !to; i++) {
          var a = all[(at + i) % all.length], b = a.querySelector("b") || a;
          if ((b.innerText || b.textContent).trim().toLowerCase().indexOf(e.key.toLowerCase()) === 0) to = a;
        }
      }
      if (to) { e.preventDefault(); to.focus(); }
    });
    function set(open, focusBack) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      document.documentElement.classList.toggle("menu-open", open && !!narrow && narrow.matches);
      if (open) { point(null); show(resting()); warm(); var first = links()[0]; if (first) first.focus({ preventScroll: true }); }
      else if (focusBack) btn.focus({ preventScroll: true });
    }
    btn.addEventListener("click", function () { set(menu.hidden); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) set(false, true); });
    document.addEventListener("click", function (e) { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) set(false); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    // on a phone it stands at the foot of the screen: a stroke down puts it away
    var from = null;
    menu.addEventListener("touchstart", function (e) { from = menu.scrollTop < 1 && e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
    menu.addEventListener("touchmove", function (e) { if (from !== null && e.touches[0].clientY - from > 70 && window.matchMedia("(max-width: 720px)").matches) { from = null; set(false, true); } }, { passive: true });
    // Tab past the last link (or back before the first) closes the menu, so focus never moves on
    // to the page hidden under it
    menu.addEventListener("focusout", function (e) {
      var to = e.relatedTarget;
      if (!menu.hidden && to && !menu.contains(to) && !btn.contains(to)) set(false);
    });
  })();

  /* ------------------------------------------------------------ 0b' the bar folds when it is full
     On a phone the bar's links live only in the menu (spectrum.css). Wider than that they stand in the
     middle of the window while there is room on both sides, then in the middle of what the name and the
     buttons leave (data-snug); and when even that is full, as with a larger text size, they fold into
     the menu too, instead of pushing the menu's own button off the screen. */
  (function () {
    var bar = document.querySelector("[data-bar]");
    var nav = bar && bar.querySelector(".nav");
    var mark = bar && bar.querySelector(".wordmark");
    var end = bar && bar.querySelector(".bar-end");
    if (!nav || !mark || !end || !window.ResizeObserver) return;
    function fit() {
      bar.removeAttribute("data-fold");
      bar.removeAttribute("data-snug");
      if (window.getComputedStyle(nav).display === "none") return;
      var cs = window.getComputedStyle(bar);
      var room = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var a = mark.getBoundingClientRect().width + 32, b = end.getBoundingClientRect().width + 32;
      if (nav.scrollWidth + 2 * Math.max(a, b) <= room) return;
      bar.setAttribute(nav.scrollWidth + a + b <= room ? "data-snug" : "data-fold", "");
    }
    var ro = new window.ResizeObserver(fit);
    ro.observe(bar);
    ro.observe(end);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  })();

  /* ------------------------------------------------------------ 0b'' boxes that scroll sideways
     A table or code block wider than its box scrolls inside it. Mark the ones that really do
     (data-scrolls, and data-more while there is more to the right) and show a "swipe" hint only
     for those. */
  (function () {
    var boxes = document.querySelectorAll(".tbl-wrap, pre");
    if (!boxes.length || !window.ResizeObserver) return;
    function mark(box) {
      var more = box.scrollWidth - box.clientWidth > 2;
      box.toggleAttribute("data-scrolls", more);
      box.toggleAttribute("data-more", more && Math.ceil(box.scrollLeft + box.clientWidth) < box.scrollWidth - 2);
      var next = box.nextElementSibling;
      var hint = next && next.querySelector("[data-swipe-hint]");
      if (hint) hint.hidden = !more;
    }
    function all() { Array.prototype.forEach.call(boxes, mark); }
    var ro = new window.ResizeObserver(function (list) { list.forEach(function (e) { mark(e.target); }); });
    Array.prototype.forEach.call(boxes, function (box) {
      ro.observe(box);
      box.addEventListener("scroll", function () { mark(box); }, { passive: true });
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(all);
  })();

  /* ------------------------------------------------------------ 0c the missing page's links
     The 404 page answers at any address, in Chinese under /zh-cn/ or for a reader who reads Chinese
     (the head script), and its links lead on to the pages in the language it is shown in. */
  (function () {
    if (root.hasAttribute("data-route-lang")) return;
    // the site's base path, from the manifest every page links at the site root: "" at the domain root
    var m = document.querySelector('link[rel="manifest"]');
    var base = m ? new URL(".", m.href).pathname.replace(/\/$/, "") : "";
    function relink() {
      var zh = lang() === "zh";
      Array.prototype.forEach.call(document.querySelectorAll("a[href]"), function (a) {
        if (a.origin !== location.origin || a.pathname.indexOf(base + "/") !== 0 || a.hash && a.pathname === location.pathname) return;
        var rest = a.pathname.slice(base.length);
        if (/\.[a-z0-9]+$/i.test(rest)) return;   // a file
        var plain = rest.replace(/^\/zh-cn(?=\/|$)/, "") || "/";
        // the attribute, not a.pathname: that would write the whole address, which the style sheet marks as leaving the site
        a.setAttribute("href", base + (zh ? "/zh-cn" + plain : plain) + a.search + a.hash);
      });
    }
    relink();
    document.addEventListener("langchange", relink);
  })();

  /* ------------------------------------------------------------ 1 language */
  function otherLanguagePath(root) {
    // published site: /…/page/ in English, /…/zh-cn/page/ in Chinese; data-route-depth is how many
    // folders the page sits below the site root, so the other address is built from this URL alone
    var depth = parseInt(root.getAttribute("data-route-depth") || "", 10);
    var lang = root.getAttribute("data-route-lang");
    if (isNaN(depth) || depth < 0 || (lang !== "en" && lang !== "zh")) return null;
    var parts = location.pathname.replace(/[^/]*$/, "").split("/").filter(Boolean);
    var cut = parts.length - depth - (lang === "zh" ? 1 : 0);
    if (cut < 0 || (lang === "zh" && parts[cut] !== "zh-cn")) return null;
    var rest = depth ? parts.slice(parts.length - depth) : [];
    var path = parts.slice(0, cut).concat(lang === "en" ? ["zh-cn"] : [], rest);
    return "/" + path.join("/") + (path.length ? "/" : "");
  }
  var langListeners = [];
  function setLang(next) {
    // remember the choice, so the next page (and the next visit) opens in it
    try { window.localStorage.setItem("teachometry-lang", next); } catch { /* storage is optional */ }
    // published site: each language has its own URL, so the toggle goes to the other page
    var other = otherLanguagePath(root);
    if (other) {
      if (window.scrollY > 24) layOutAll();
      var at = window.scrollY > 24 ? readerPlace() : null;
      if (at) { at.path = other; at.folds = folds(); try { window.sessionStorage.setItem(PLACE, JSON.stringify(at)); } catch { /* storage is optional */ } }
      location.href = location.origin + other;
      return;
    }
    root.setAttribute("data-lang", next);
    root.lang = next === "zh" ? "zh-CN" : "en";
    try {
      var url = new URL(location.href);
      url.searchParams.set("lang", next);
      history.replaceState(null, "", url);
    } catch { /* 预览环境可能不允许改地址，忽略 */ }
    langListeners.forEach(function (fn) { fn(next); });
    document.dispatchEvent(new CustomEvent("langchange", { detail: next }));
  }
  var toggle = document.querySelector("[data-lang-toggle]");
  if (toggle) toggle.addEventListener("click", function () { setLang(lang() === "zh" ? "en" : "zh"); });
  // the toggle names the language it leads to, in the page's own language
  function toggleLabel() {
    var label = toggle && toggle.getAttribute(lang() === "zh" ? "data-aria-label-zh" : "data-aria-label-en");
    if (label) toggle.setAttribute("aria-label", label);
  }
  toggleLabel();
  langListeners.push(toggleLabel);

  /* ------------------------------------------------------------ 2 bar
     Reading down, the bar steps aside once the first screen is behind; the first scroll back up brings
     it in again, and so does the keyboard reaching one of its links. */
  var bar = document.querySelector("[data-bar]");
  var wasAt = window.scrollY, ran = 0;
  function barHeld() {
    return reduced() || !!bar.querySelector('[aria-expanded="true"]') || !!bar.querySelector(":focus-visible");
  }
  function updateBar() {
    if (!bar) return;
    var y = Math.min(Math.max(0, window.scrollY), Math.max(0, root.scrollHeight - window.innerHeight)), by = y - wasAt;
    wasAt = y;
    if (y > 24) bar.setAttribute("data-scrolled", ""); else bar.removeAttribute("data-scrolled");
    ran = by * ran < 0 ? by : ran + by;   // how far the page has gone this way without turning back
    if (y < window.innerHeight * 0.6 || ran < -24 || barHeld()) root.removeAttribute("data-bar-away");
    else if (ran > 90) root.setAttribute("data-bar-away", "");
  }
  if (bar) bar.addEventListener("focusin", function () { ran = 0; if (bar.querySelector(":focus-visible")) root.removeAttribute("data-bar-away"); });
  // the short line under the section you are in goes to the link pointed at, and back when you leave
  (function () {
    var nav = bar && bar.querySelector(".nav"), here = nav && nav.querySelector('a[aria-current="page"]');
    if (!here) return;
    function to(a) {
      var h = here.getBoundingClientRect(), r = a.getBoundingClientRect();
      here.style.setProperty("--to", Math.round(r.left + r.width / 2 - h.left - h.width / 2) + "px");
    }
    function over(e) { var a = e.target.closest("a"); if (a && nav.contains(a) && e.pointerType !== "touch") to(a); }
    nav.addEventListener("pointerover", over);
    nav.addEventListener("focusin", over);
    nav.addEventListener("pointerleave", function () { to(here); });
    nav.addEventListener("focusout", function (e) { if (!nav.contains(e.relatedTarget)) to(here); });
  })();

  /* ------------------------------------------------------------ 3 cover: see cover.js (Blender frames) */

  /* ------------------------------------------------------------ 4–5 the home page's own sections: see home.js */

  /* ------------------------------------------------------------ 6 reveal + copy
     What comes into view arrives once: a large title rises line by line, a picture comes up like a print
     in a tray, a drawn figure (data-reveal) starts drawing. The text never moves. What the first screen
     shows is there from the start, and nothing waits when the reader asks for less motion. */
  var reveals = document.querySelectorAll("[data-reveal], .rail");
  if ("IntersectionObserver" in window && !reduced()) {
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { en.target.setAttribute("data-in", ""); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -12% 0px" });
    Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
    arrive();
  } else {
    Array.prototype.forEach.call(reveals, function (el) { el.setAttribute("data-in", ""); });
  }
  function arrive() {
    var edge = window.innerHeight * 0.92, canRise = !!(document.body.animate && window.CSS && window.CSS.supports("mask-clip", "no-clip"));
    var shows = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting) return;
        shows.unobserve(en.target);
        if (en.target.tagName === "IMG") develop(en.target); else rise(en.target);
      });
    }, { rootMargin: "0px 0px -9% 0px" });
    Array.prototype.forEach.call(document.querySelectorAll("main h2"), function (h) {
      if (!canRise || h.closest("dialog, [data-still]") || parseFloat(window.getComputedStyle(h).fontSize) < 29) return;
      var r = h.getBoundingClientRect();
      if (r.top < edge || !r.height && r.top <= 0) return;
      h.setAttribute("data-rise", "");
      shows.observe(h);
    });
    Array.prototype.forEach.call(document.querySelectorAll("main img"), function (im) {
      if (im.closest("[data-still], .ax-ring, .ax-dig, .stage") || (im.getAttribute("width") || 0) < 200 || /\.svg/.test(im.src)) return;
      // a picture that only looks in at the foot of the first screen is there from the start as well; one of these that
      // is a moment behind this script simply appears, and only a late one develops
      if (im.getBoundingClientRect().top < window.innerHeight) { if (!im.complete) window.setTimeout(function () { if (!im.complete) develop(im); }, 700); return; }
      im.setAttribute("data-dev", "");
      shows.observe(im);
    });
  }
  // a picture develops when it is both in view and here; until then its stand-in shows (data-soft)
  function develop(im) {
    var go = function () {
      if (document.prerendering) { im.removeAttribute("data-dev"); return; }   // here before the page is: nothing to wait for
      im.setAttribute("data-dev", "in");
      im.addEventListener("animationend", function () { im.removeAttribute("data-dev"); }, { once: true });
    };
    if (im.complete) go();
    else { im.addEventListener("load", go, { once: true }); im.addEventListener("error", function () { im.removeAttribute("data-dev"); }, { once: true }); }
  }
  // Each line of a title comes up out of its own line, the lower ones a moment later. The words stay one
  // piece of text: the title moves as a whole, and a mask with a band for every line opens as it goes.
  function rise(h) {
    var range = document.createRange(), at = h.getBoundingClientRect(), lines = [], far = 0, wide = 0;
    range.selectNodeContents(h);
    Array.prototype.forEach.call(range.getClientRects(), function (r) {   // the lines as they are set, whatever their sizes
      if (r.width < 2 || r.height < 6) return;
      wide = Math.max(wide, r.right - at.right);   // a long word can stand out of its column
      var row = lines.filter(function (w) { return Math.min(w.b, r.bottom) - Math.max(w.t, r.top) > Math.min(r.height, w.b - w.t) * 0.55; })[0];
      if (row) { row.t = Math.min(row.t, r.top); row.b = Math.max(row.b, r.bottom); } else if (r.height < at.height * 1.6) lines.push({ t: r.top, b: r.bottom });
    });
    h.removeAttribute("data-rise");
    if (!lines.length || lines.length > 9) return;
    lines.sort(function (a, b) { return a.t - b.t; });
    lines.forEach(function (w) { w.t -= at.top; w.b -= at.top; far = Math.max(far, (w.b - w.t) * 0.9); });
    var LONG = 900, LATER = 95, all = LONG + LATER * (lines.length - 1), STEPS = 24, frames = [], s;
    var out = function (t) { t = Math.min(1, Math.max(0, t)); return 1 - Math.pow(1 - t, 4); };
    var bands = function (fn) { return lines.map(fn).join(", "); };
    var steps = function (ms) {
      return {
        transform: "translateY(" + (far * (1 - out(ms / LONG))).toFixed(2) + "px)",
        maskSize: bands(function (w, k) { return "calc(100% + 1em + " + wide.toFixed(1) + "px) " + (out((ms - k * LATER) / LONG) * (w.b - w.t + 4)).toFixed(2) + "px"; }),
      };
    };
    for (s = 0; s <= STEPS; s++) frames.push(steps(all * s / STEPS));
    h.style.maskImage = bands(function () { return "linear-gradient(#000, #000)"; });
    h.style.maskRepeat = "no-repeat";
    h.style.maskClip = "no-clip";
    h.style.maskPosition = bands(function (w) { return "-.5em " + (w.t - 2).toFixed(2) + "px"; });
    var clear = function () { h.style.maskImage = h.style.maskRepeat = h.style.maskClip = h.style.maskPosition = ""; if (!h.getAttribute("style")) h.removeAttribute("style"); };
    h.animate(frames, { duration: all }).finished.then(clear, clear);
  }

  // Copied words light up where they stand: every copy button says so with a "copied" event that names
  // the element or the range that was copied.
  document.addEventListener("copied", function (e) {
    var of = e.detail, range = of;
    if (!of || !document.body.animate) return;
    if (of.nodeType) { range = document.createRange(); range.selectNodeContents(of); }
    var box = (of.nodeType ? of : of.startContainer.parentElement).closest("pre, .tbl-wrap"), clip = box && box.getBoundingClientRect();
    var rows = [];
    Array.prototype.forEach.call(range.getClientRects(), function (r) {
      var l = clip ? Math.max(r.left, clip.left) : r.left, x = clip ? Math.min(r.right, clip.right) : r.right;
      if (x - l < 1 || r.height < 6 || r.height > 160) return;
      var row = rows.filter(function (w) { return Math.min(w.b, r.bottom) - Math.max(w.t, r.top) > Math.min(r.height, w.b - w.t) * 0.5; })[0];
      if (row) { row.l = Math.min(row.l, l); row.r = Math.max(row.r, x); row.t = Math.min(row.t, r.top); row.b = Math.max(row.b, r.bottom); }
      else rows.push({ l: l, r: x, t: r.top, b: r.bottom });
    });
    var layer = document.createElement("div");
    layer.className = "copied";
    layer.setAttribute("aria-hidden", "true");
    rows.slice(0, 60).forEach(function (w, i) {
      var m = document.createElement("i");
      m.style.cssText = "left:" + (w.l + window.scrollX - 3) + "px;top:" + (w.t + window.scrollY) + "px;width:" + (w.r - w.l + 6) + "px;height:" + (w.b - w.t) + "px";
      layer.appendChild(m);
      if (!reduced()) m.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 260, delay: Math.min(i, 12) * 28, easing: "cubic-bezier(.3, .1, .2, 1)", fill: "backwards" });
    });
    document.body.appendChild(layer);
    layer.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 1500, easing: "ease-out" }).onfinish = function () { layer.remove(); };
  });
  function copied(what) { document.dispatchEvent(new CustomEvent("copied", { detail: what })); }

  // Every Copy button of the site goes through here (this file, run.js): it writes the text, lights it up where
  // it stands, and says so on the button and to a screen reader. A published page carries one language only, so
  // a label is known by its class, never by its place among the labels.
  window.Copy = (function () {
    var told = null;
    function write(text, done) {
      var older = function () {
        var area = document.createElement("textarea"), ok;
        area.value = text; area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.opacity = "0";
        document.body.appendChild(area); area.select();
        try { ok = document.execCommand("copy"); } catch { ok = false; }
        area.remove(); done(ok);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, older);
      else older();
    }
    function tell(words) {
      if (!told) { told = document.createElement("p"); told.className = "visually-hidden"; told.setAttribute("role", "status"); document.body.appendChild(told); }
      window.setTimeout(function () { told.textContent = words; }, 50);   // a new region is heard only when its words come after it
    }
    function say(button, ok) {
      var labels = Array.prototype.slice.call(button.querySelectorAll(".en, .zh"));
      if (!button.words) {
        button.words = labels.map(function (l) { return Array.prototype.slice.call(l.childNodes); });
        button.style.minWidth = button.getBoundingClientRect().width + "px";   // a shorter word leaves everything beside it in place
      }
      labels.forEach(function (l) { l.textContent = l.classList.contains("zh") ? (ok ? "已复制" : "复制失败") : (ok ? "Copied" : "Copy failed"); });
      tell(lang() === "zh" ? (ok ? "已复制" : "复制失败") : (ok ? "Copied" : "Copy failed"));
      window.clearTimeout(button.back);
      button.back = window.setTimeout(function () {
        labels.forEach(function (l, i) { l.textContent = ""; button.words[i].forEach(function (n) { l.appendChild(n); }); });
        button.words = null; button.style.minWidth = "";
        tell("");
      }, 1800);
    }
    return {
      /** button: the one pressed; text: what to copy; from: the elements whose words these are */
      press: function (button, text, from) {
        var active = document.activeElement === button;
        write(text, function (ok) {
          if (active) button.focus({ preventScroll: true });
          if (ok) Array.prototype.forEach.call(from || [], copied);
          say(button, ok);
        });
      },
    };
  })();

  var copyBtn = document.querySelector("[data-copy]");
  if (copyBtn) copyBtn.addEventListener("click", function () {
    var codes = Array.prototype.slice.call(document.querySelectorAll("[data-term] code"));
    window.Copy.press(copyBtn, codes.map(function (c) { return c.textContent; }).join("\n"), codes);
  });

  /* ------------------------------------------------------------ 7 reading aids
     Long pages (the essays, the methodology, the Charter, the case library and the docs) get small
     aids that need script: the section being read is marked, an essay shows how far it has been read,
     notes can be read where they are cited, a section's link can be copied, and "/" goes to search. */
  var zhPage = function () { return lang() === "zh"; };
  // functions run on scroll: each one only reads the layout and returns what it will change, and the
  // changes are made after every reader has read, so one scroll frame lays the page out once
  var readers = [];

  // the links of an "on this page" list, and the section each one names
  function sectionLinks(links) {
    var pairs = [];
    Array.prototype.forEach.call(links, function (a) {
      var id = (a.getAttribute("href") || "").split("#")[1];
      var el = id ? document.getElementById(decodeURIComponent(id)) : null;
      if (el) pairs.push([a, el]);
    });
    return pairs;
  }
  // 7a "On this page": the section whose heading has passed the reading line is marked current
  function spy(pairs, after) {
    if (!pairs.length) return;
    var current = null;
    readers.push(function () {
      var line = window.innerHeight * 0.3, at = null;
      pairs.forEach(function (p) { if (p[1].getBoundingClientRect().top <= line) at = p[0]; });
      if (at === current) return null;
      return function () {
        if (current) current.removeAttribute("aria-current");
        if (at) at.setAttribute("aria-current", "location");
        current = at;
        if (after) after(at);
      };
    });
  }
  spy(sectionLinks(document.querySelectorAll(".essay-toc a[href*='#']")));

  // 7b the Charter: a narrow index of its sections at the right edge, the one being read marked; the
  //    closing sections carry no numeral and show a dot (the mission opens the text and needs no mark)
  (function () {
    var body = document.querySelector(".ch-body");
    var secs = body ? body.querySelectorAll(".ch-sec[id]") : [];
    var links = [];
    Array.prototype.forEach.call(secs, function (sec) {
      var num = sec.querySelector(".ch-num");
      if (!num && !links.length) return;
      var t = sec.querySelector(".ch-t " + (zhPage() ? ".zh" : ".en")) || sec.querySelector(".ch-t");
      var a = document.createElement("a");
      a.href = "#" + sec.id;
      a.textContent = num ? num.textContent.trim().replace(/\.$/, "") : "§";
      if (t) {
        a.setAttribute("data-name", t.textContent.trim());
        a.setAttribute("aria-label", (num ? a.textContent + " · " : "") + t.textContent.trim());
      }
      links.push(a);
    });
    if (links.length < 2) return;
    var nav = document.createElement("nav");
    nav.className = "ch-index";
    nav.setAttribute("aria-label", zhPage() ? "宪章各条" : "Articles of the Charter");
    var ol = document.createElement("ol");
    links.forEach(function (a) { var li = document.createElement("li"); li.appendChild(a); ol.appendChild(li); });
    nav.appendChild(ol);
    nav.hidden = true;
    body.appendChild(nav);
    spy(sectionLinks(links));
    readers.push(function () {
      var r = body.getBoundingClientRect(), vh = window.innerHeight;
      var on = r.top < vh * 0.4 && r.bottom > vh * 0.6;
      return nav.hidden === on ? function () { nav.hidden = !on; } : null;
    });
  })();

  // 7c an essay: a hairline under the bar shows how far it has been read
  (function () {
    var text = document.querySelector("article.essay-text:not(.method-text)");
    var barEl = document.querySelector("[data-bar]");
    if (!text || !barEl || !document.querySelector("[data-share]")) return;
    var line = document.createElement("div");
    line.className = "read-line";
    line.setAttribute("aria-hidden", "true");
    barEl.appendChild(line);
    readers.push(function () {
      var r = text.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.min(1, Math.max(0, (vh * 0.3 - r.top) / Math.max(1, r.height - vh * 0.4)));
      return function () { line.style.transform = "scaleX(" + p.toFixed(4) + ")"; };
    });
  })();

  // 7d notes: each source leads back to where it is cited, and a citation shows its source in place
  (function () {
    var fns = document.querySelectorAll("article.essay-text a.fn[href^='#']");
    if (!fns.length) return;
    var visible = function (el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); };
    Array.prototype.forEach.call(fns, function (a) {
      var id = a.getAttribute("href").slice(1);
      var note = document.getElementById(id);
      if (!note || document.getElementById("ref-" + id) || !visible(a)) return;
      a.id = "ref-" + id;
      var back = document.createElement("a");
      back.className = "fn-back";
      back.href = "#ref-" + id;
      back.textContent = "↩";
      back.setAttribute("aria-label", zhPage() ? "回到正文" : "Back to the text");
      var into = note.lastElementChild && note.lastElementChild.tagName !== "A" ? note.lastElementChild : note;
      into.appendChild(document.createTextNode(" "));
      into.appendChild(back);
    });
    var pop = document.createElement("div");
    pop.className = "fn-pop";
    pop.id = "fn-pop";
    pop.setAttribute("role", "tooltip");
    pop.hidden = true;
    document.body.appendChild(pop);
    var owner = null, hideT = null;
    function show(a) {
      var note = document.getElementById(a.getAttribute("href").slice(1));
      if (!note) return;
      clearTimeout(hideT);
      var copy = note.cloneNode(true);
      Array.prototype.forEach.call(copy.querySelectorAll(".fn-back, [id]"), function (el) { if (el.classList.contains("fn-back")) el.remove(); else el.removeAttribute("id"); });
      pop.innerHTML = "";
      var n = document.createElement("b");
      n.textContent = a.textContent.trim();
      pop.appendChild(n);
      while (copy.firstChild) pop.appendChild(copy.firstChild);
      pop.hidden = false;
      var r = a.getBoundingClientRect(), w = Math.min(26.25 * parseFloat(window.getComputedStyle(document.documentElement).fontSize), document.documentElement.clientWidth - 24);
      var left = Math.max(12, Math.min(r.left + window.scrollX - 24, window.scrollX + document.documentElement.clientWidth - w - 12));
      pop.style.width = w + "px";
      pop.style.left = left + "px";
      pop.style.top = (r.bottom + window.scrollY + 8) + "px";
      if (owner && owner !== a) owner.removeAttribute("aria-describedby");
      owner = a;
      a.setAttribute("aria-describedby", "fn-pop");
    }
    function hide(now) {
      clearTimeout(hideT);
      hideT = setTimeout(function () {
        pop.hidden = true;
        if (owner) owner.removeAttribute("aria-describedby");
        owner = null;
      }, now ? 0 : 180);
    }
    var touch = window.matchMedia("(hover: none)");
    Array.prototype.forEach.call(fns, function (a) {
      a.addEventListener("mouseenter", function () { if (!touch.matches) show(a); });
      a.addEventListener("mouseleave", function () { if (!touch.matches) hide(); });
      a.addEventListener("focus", function () { show(a); });
      a.addEventListener("blur", function () { hide(); });
      // on a touch screen the first tap shows the source; a second tap on the same mark goes to the notes
      a.addEventListener("click", function (e) {
        if (touch.matches && owner !== a) { e.preventDefault(); show(a); }
        else hide(true);
      });
    });
    pop.addEventListener("mouseenter", function () { clearTimeout(hideT); });
    pop.addEventListener("mouseleave", function () { hide(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !pop.hidden) hide(true); });
    document.addEventListener("click", function (e) {
      if (!pop.hidden && !pop.contains(e.target) && !(e.target.closest && e.target.closest("a.fn"))) hide(true);
    });
    window.addEventListener("resize", function () { hide(true); });
  })();

  // 7e an essay's section headings offer their own link: "#" copies it; so do an Archive record's
  // sections (a folded part is linked by its fold); the Charter has its own chapter anchors
  (function () {
    var heads = document.querySelectorAll("article.essay-text h2[id], main.ax h2.s[id]");
    var made = [];
    // the link's name says which section it copies: "Copy the link to “Why does learning change the brain?”"
    function name(h) {
      var zh = lang() === "zh", own = h.querySelector(zh ? ".zh" : ".en"), text = (own || h).textContent.replace(/[#✓]\s*$/, "").trim();
      return zh ? "复制本节链接：" + text : "Copy the link to “" + text + "”";
    }
    Array.prototype.forEach.call(heads, function (h) {
      // the title's own words, not a language half of the heading (the link would hide with it)
      var title = h.lastElementChild;
      if (!title || title.classList.contains("en") || title.classList.contains("zh")) title = h;
      // beside the number, where there is one: after the last word it could fall onto a line of its own
      title = h.querySelector(":scope > .no") || title;
      var id = h.id || h.closest("[id]").id;
      var a = document.createElement("a");
      a.className = "h-link";
      a.href = "#" + id;
      a.textContent = "#";
      made.push([a, h]);
      a.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        try { history.replaceState(null, "", "#" + id); } catch { /* the address bar is optional */ }
        var url = location.href;
        var done = function () { copied(h); a.setAttribute("data-copied", ""); a.textContent = "✓"; setTimeout(function () { a.removeAttribute("data-copied"); a.textContent = "#"; }, 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { /* the address now holds the link */ });
      });
      title.appendChild(document.createTextNode(" "));
      title.appendChild(a);
    });
    Array.prototype.forEach.call(document.querySelectorAll("details.ax-part[id] > .in"), function (body) {
      var part = body.parentNode, h = part.querySelector("summary h3"), p = document.createElement("p"), a = document.createElement("a");
      if (!h) return;
      p.className = "ax-part-link"; a.href = "#" + part.id;
      var rest = function () { a.textContent = lang() === "zh" ? "复制这一节的链接" : "Copy the link to this part"; };
      rest();
      a.addEventListener("click", function (e) {
        e.preventDefault();
        try { history.replaceState(null, "", "#" + part.id); } catch { /* the address bar is optional */ }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(function () { copied(h); a.textContent = lang() === "zh" ? "已复制" : "Copied"; setTimeout(rest, 1600); }, function () { /* the address now holds the link */ });
      });
      document.addEventListener("langchange", rest);
      p.appendChild(a); body.appendChild(p);
      made.push([a, h]);
    });
    function names() { made.forEach(function (m) { m[0].setAttribute("aria-label", name(m[1])); }); }
    names();
    document.addEventListener("langchange", names);
  })();

  // 7e2 a citation's Copy button copies the citation in the language on screen
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy-from]"), function (b) {
    b.addEventListener("click", function () {
      var from = document.getElementById(b.getAttribute("data-copy-from"));
      if (!from) return;
      var shown = from.cloneNode(true);
      Array.prototype.forEach.call(shown.querySelectorAll(lang() === "zh" ? ".en" : ".zh"), function (n) { n.remove(); });
      // a citation is one line of text; a command keeps its lines
      window.Copy.press(b, from.tagName === "CODE" || from.querySelector("pre") ? shown.textContent.trim() : shown.textContent.replace(/\s+/g, " ").trim(), [from]);
    });
  });

  // 7f "/" goes to the page's search box (the case library, the docs), as on most sites with one
  (function () {
    var box = document.querySelector("input[type='search']");
    if (!box) return;
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
      e.preventDefault();
      box.focus();
      box.select();
    });
  })();

  // 7g ← and → turn to the previous and the next essay, case or record, as the links at its foot do;
  //    the links show the key. A box, list or control that uses the arrows itself keeps them.
  (function () {
    var links = { ArrowLeft: document.querySelector('[data-turn="prev"], .essay-nav a.prev'), ArrowRight: document.querySelector('[data-turn="next"], .essay-nav a.next') };
    if (!links.ArrowLeft && !links.ArrowRight) return;
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) Object.keys(links).forEach(function (key) {
      var at = links[key] && links[key].querySelector(".kicker, .nx-k"), cap = document.createElement("kbd");
      if (!at) return;
      cap.textContent = key === "ArrowLeft" ? "←" : "→";
      cap.setAttribute("aria-hidden", "true");
      at.insertBefore(cap, key === "ArrowLeft" ? at.firstChild : null);
    });
    document.addEventListener("keydown", function (e) {
      var a = links[e.key], t = e.target;
      if (!a || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (document.querySelector("dialog[open]") || bar && bar.querySelector('[aria-expanded="true"]')) return;
      if (t && t !== document.body && t !== root && (t.isContentEditable || t.closest("input, textarea, select, audio, video, [role=slider], [role=tablist], [role=radiogroup], [tabindex='0'], .ax-ring"))) return;
      if (window.visualViewport && window.visualViewport.scale > 1.01) return;   // zoomed in: the arrows move the view
      e.preventDefault();
      a.click();
    });
  })();

  if (readers.length) {
    var readTick = false;
    var runReaders = function () {
      readTick = false;
      readers.map(function (fn) { return fn(); }).forEach(function (write) { if (write) write(); });
    };
    window.addEventListener("scroll", function () { if (!readTick) { readTick = true; requestAnimationFrame(runReaders); } }, { passive: true });
    window.addEventListener("resize", runReaders);
    window.addEventListener("load", runReaders);
    runReaders();
  }

  /* ------------------------------------------------------------ 8 a page opened ahead of the click
     Out of sight nothing is laid out, and a typeface is only asked for by laid-out text. So such a page is
     laid out once when it has loaded and again when its typefaces are here: the click only has to show it. */
  if (document.prerendering) window.addEventListener("load", function () {
    void document.body.offsetHeight;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { void document.body.offsetHeight; });
  }, { once: true });

  /* ------------------------------------------------------------ 9 once the published page stands */
  (function () {
    if (!root.hasAttribute("data-route-lang")) return;
    var sheet = document.querySelector("link[data-fonts][data-more]"), site = document.currentScript.src.replace(/[^/]*$/, "");
    window.addEventListener("load", function () { (window.requestIdleCallback || window.setTimeout)(function () { faces(); keep(); }); }, { once: true });
    // A page starts with the font files cut to its own text. The list of the whole Chinese faces follows now, for
    // words that only come up later (search results, a new choice).
    function faces() {
      if (!sheet) return;
      var more = document.createElement("link");
      more.rel = "stylesheet";
      more.href = site + "fonts-more.css";
      document.head.appendChild(more);
    }
    // The site's own files are kept for the next visit (sw.js). Those this page has already loaded are handed over from
    // the browser's cache, so they are not asked for again then.
    function keep() {
      if (!navigator.serviceWorker || !window.fetch) return;
      var had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register(site + "sw.js").then(function () {
        if (had) return;
        navigator.serviceWorker.addEventListener("controllerchange", function () {
          var files = performance.getEntriesByType("resource").map(function (file) { return file.name; }).filter(function (name) { return name.indexOf(site) === 0 && /\?v=/.test(name); });
          (function next() {   // one after another: the reader may be scrolling
            if (files.length) window.fetch(files.shift(), { cache: "force-cache", priority: "low" }).catch(function () { /* the next visit asks for it */ }).then(next);
          })();
        }, { once: true });
      }).catch(function () { /* a browser that keeps nothing (a private window) loads the site as before */ });
    }
  })();

  /* ------------------------------------------------------------ wiring */
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; updateBar(); });
  }, { passive: true });
  window.addEventListener("resize", updateBar);
  updateBar();
})();
