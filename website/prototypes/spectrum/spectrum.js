/* global window, document, navigator, history, location, performance, requestAnimationFrame, setTimeout, IntersectionObserver, URL, CustomEvent, clearTimeout */
/* Teachometry · Spectrum — prototype interactions.
   1) 语言切换  2) 顶栏状态  3) 封面见 cover.js  4) 分光滚动叙事  5) 图版架  5b) 光谱签名与图 4  6) 进场与复制 */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return reduceQuery.matches || root.getAttribute("data-motion") === "reduce"; }
  function lang() { return root.getAttribute("data-lang") === "zh" ? "zh" : "en"; }

  /* ------------------------------------------------------------ 0 a new page opens at its top
     Some preview hosts carry the previous page's scroll position across a link. A new page starts at
     the top; a #anchor and the back/forward buttons keep their own position. */
  var PLACE = "teachometry-place";   // where the reader was when they switched language
  var RELOAD = "teachometry-reload"; // where the reader was when the page last went away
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
  function readerPlace() {
    var list = marks(), y = window.scrollY, at = null;
    list.forEach(function (m) { if (m.top <= y + 1) at = m; });
    if (!at) return { id: "", f: y / Math.max(1, root.scrollHeight) };   // no marks: the same share of the page
    return { id: at.id, f: (y - at.top) / Math.max(1, nextTop(list, at.top) - at.top) };
  }
  function placeY(place) {
    var list = marks(), at = null;
    list.forEach(function (m) { if (m.id === place.id) at = m; });
    if (!at) return place.id ? 0 : Math.round(place.f * root.scrollHeight);
    return Math.max(0, Math.round(at.top + Math.min(1, Math.max(0, place.f)) * (nextTop(list, at.top) - at.top)));
  }
  // The home page lays out the sections below its cover only as they come near the screen
  // (spectrum.css), and until then each stands in at a guessed height, so a #anchor or a remembered
  // place lower down would land a screen or more away. Before going to one, lay them all out.
  var lazySecs = document.querySelector(".hero ~ .sec");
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
    window.addEventListener("pagehide", function () {
      var at = readerPlace(); at.path = location.pathname;
      try { window.sessionStorage.setItem(RELOAD, JSON.stringify(at)); } catch { /* storage is optional */ }
    });
    if (place || (location.hash && location.hash.length > 1)) layOutAll();
    if (nav && nav.type === "back_forward") return;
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
      contents: ["Kaleidoscope No. 01, this issue’s cover.", "万花筒 01 号，本期封面。"],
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
    function links() { return Array.prototype.slice.call(menu.querySelectorAll(".menu-col a[href]")); }
    function resting() { var a = menu.querySelector('a[aria-current="page"][data-pic]'); return a ? a.getAttribute("data-pic") : "contents"; }
    function point(a) {
      links().forEach(function (l) { l.toggleAttribute("data-on", l === a); });
      if (grid) grid.toggleAttribute("data-pointing", !!a);
      if (a) show(a.getAttribute("data-pic"));
    }
    menu.addEventListener("pointerover", function (e) { if (e.pointerType !== "touch") { var a = e.target.closest(".menu-col a"); if (a) point(a); } });
    if (grid) grid.addEventListener("pointerleave", function () { point(null); });
    menu.addEventListener("focusin", function (e) { var a = e.target.closest(".menu-col a"); if (a && a.matches(":focus-visible")) point(a); });
    /* arrows move through the lists as they stand on the page, Home and End go to the ends, and a letter
       goes to the next name that starts with it */
    menu.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var all = links(), at = all.indexOf(document.activeElement), to = null;
      if (at < 0) return;
      var cols = Array.prototype.slice.call(menu.querySelectorAll(".menu-col")).map(function (c) { return Array.prototype.slice.call(c.querySelectorAll("a[href]")); });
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
          var a = all[(at + i) % all.length], b = a.querySelector("b");
          if (b && (b.innerText || b.textContent).trim().toLowerCase().indexOf(e.key.toLowerCase()) === 0) to = a;
        }
      }
      if (to) { e.preventDefault(); to.focus(); }
    });
    function set(open, focusBack) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      document.documentElement.classList.toggle("menu-open", open && !!narrow && narrow.matches);
      if (open) { point(null); show(resting()); warm(); var first = menu.querySelector("a"); if (first) first.focus({ preventScroll: true }); }
      else if (focusBack) btn.focus({ preventScroll: true });
    }
    btn.addEventListener("click", function () { set(menu.hidden); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) set(false, true); });
    document.addEventListener("click", function (e) { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) set(false); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    // Tab past the last link (or back before the first) closes the menu, so focus never moves on
    // to the page hidden under it
    menu.addEventListener("focusout", function (e) {
      var to = e.relatedTarget;
      if (!menu.hidden && to && !menu.contains(to) && !btn.contains(to)) set(false);
    });
  })();

  /* ------------------------------------------------------------ 0b' the bar folds when it is full
     Under 1100px the bar's links live only in the menu (spectrum.css). Wider than that they can still
     run out of room, when the reader sets a larger text size; then they fold into the menu too,
     instead of pushing Run off the screen. */
  (function () {
    var bar = document.querySelector("[data-bar]");
    var nav = bar && bar.querySelector(".nav");
    var mark = bar && bar.querySelector(".wordmark");
    var end = bar && bar.querySelector(".bar-end");
    if (!nav || !mark || !end || !window.ResizeObserver) return;
    function fit() {
      bar.removeAttribute("data-fold");
      if (window.getComputedStyle(nav).display === "none") return;
      var cs = window.getComputedStyle(bar);
      var room = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var side = Math.max(mark.getBoundingClientRect().width, end.getBoundingClientRect().width) + 24;
      if (nav.scrollWidth + 2 * side > room) bar.setAttribute("data-fold", "");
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
        a.pathname = base + (zh ? "/zh-cn" + plain : plain);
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
      if (at) { at.path = other; try { window.sessionStorage.setItem(PLACE, JSON.stringify(at)); } catch { /* storage is optional */ } }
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

  /* ------------------------------------------------------------ 2 bar */
  var bar = document.querySelector("[data-bar]");
  function updateBar() {
    if (!bar) return;
    if (window.scrollY > 24) bar.setAttribute("data-scrolled", ""); else bar.removeAttribute("data-scrolled");
  }

  /* ------------------------------------------------------------ 3 cover: see cover.js (Blender frames) */

  /* ------------------------------------------------------------ 4 dispersion (figure stays, readings scroll) */
  var disp = document.querySelector("[data-disp]");
  var dispWide = window.matchMedia("(min-width: 961px) and (min-height: 600px)");
  var fig2 = disp ? disp.querySelector("[data-fig2]") : null;
  var labels = disp ? disp.querySelectorAll(".proof-scale li") : [];
  var readings = disp ? disp.querySelectorAll(".reading") : [];
  function dispMode() {
    if (!disp) return;
    disp.setAttribute("data-mode", dispWide.matches ? "scrolly" : "static");
    updateDisp();
  }
  function mark(list, idx) {
    Array.prototype.forEach.call(list, function (el, i) {
      if (i === idx) el.setAttribute("data-active", ""); else el.removeAttribute("data-active");
      if (i < idx) el.setAttribute("data-lit", ""); else el.removeAttribute("data-lit");
    });
  }
  function updateDisp() {
    if (!disp) return;
    if (disp.getAttribute("data-mode") !== "scrolly") { mark(labels, -1); mark(readings, -1); if (fig2) fig2.removeAttribute("data-active"); return; }
    var line = window.innerHeight * .58, idx = 0;
    Array.prototype.forEach.call(readings, function (el, i) { if (el.getBoundingClientRect().top < line) idx = i; });
    mark(labels, idx); mark(readings, idx);
    if (fig2) fig2.setAttribute("data-active", String(idx));
  }

  /* ------------------------------------------------------------ 5 specimen shelf */
  var SUBJ = {
    mathematics: ["Mathematics", "数学"], programming: ["Programming", "编程"], science: ["Science", "科学"],
    history_or_social_studies: ["History & social studies", "历史与社会"], language: ["Language", "语言"]
  };
  var LEVEL = {
    beginner: ["Beginner", "入门"], elementary: ["Elementary", "小学低年级"], "upper-elementary": ["Upper elementary", "小学高年级"],
    "middle-school": ["Middle school", "初中"], secondary: ["Secondary", "高中"]
  };
  var STATE = {
    conceptual_misconception: ["Conceptual misconception", "概念误解"], procedural_error: ["Procedural error", "步骤错误"],
    overconfident_incorrect: ["Overconfident, incorrect", "自信但有错"], partial_understanding: ["Partial understanding", "部分理解"],
    novice: ["Novice", "初学"], stuck_without_attempt: ["Stuck, no attempt yet", "卡住，尚未尝试"],
    uncertain_but_correct: ["Correct but unsure", "做对了但不确定"], correct_answer_wrong_reasoning: ["Correct answer, wrong reasoning", "答案对，推理错"]
  };
  var T = {
    all: ["All", "全部"], state: ["Learner state", "学生状态"], no: ["Plate", "图版"],
    count: function (n, total) { return lang() === "zh" ? ("显示 " + n + " / " + total + " 个情境 · 每个都有中英两版，共 48 个案例") : ("Showing " + n + " of " + total + " situations · each in English and Chinese, 48 cases"); }
  };
  function L(pair) { return pair ? pair[lang() === "zh" ? 1 : 0] : ""; }
  /* a topic as a title in sentence case ("multiplication as groups" → "Multiplication as groups"); Chinese has no case */
  function topic(t) { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); }
  var shelf = document.querySelector("[data-shelf]");
  var filters = document.querySelector("[data-filters]");
  var countEl = document.querySelector("[data-shelf-count]");
  var current = "all";
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function renderShelf() {
    if (!shelf || !window.SPECIMENS) return;
    var all = window.SPECIMENS;
    var counts = {}; all.forEach(function (s) { counts[s.subject] = (counts[s.subject] || 0) + 1; });
    var keys = Object.keys(SUBJ).filter(function (k) { return counts[k]; });
    filters.setAttribute("aria-label", lang() === "zh" ? "按学科筛选" : "Filter by subject");
    filters.innerHTML = ["all"].concat(keys).map(function (k) {
      var label = k === "all" ? L(T.all) : L(SUBJ[k]);
      var n = k === "all" ? all.length : counts[k];
      return '<button type="button" class="chip" data-subj="' + k + '" aria-pressed="' + (k === current) + '">' + esc(label) + "<b>" + n + "</b></button>";
    }).join("");
    var list = all.filter(function (s) { return current === "all" || s.subject === current; });
    var lk = lang() === "zh" ? "zh" : "en";
    shelf.setAttribute("aria-label", lang() === "zh" ? "公开案例" : "Public cases");
    shelf.innerHTML = list.map(function (s) {
      var v = s[lk] || s.en;
      var idx = all.indexOf(s) + 1;
      return '<li class="spec">' +
        '<p class="spec-meta"><span class="no">' + L(T.no) + " " + String(idx).padStart(2, "0") + "</span><span>" + esc(L(SUBJ[s.subject])) + " · " + esc(L(LEVEL[s.level]) || s.level) + "</span></p>" +
        "<h3>" + esc(topic(v.topic)) + "</h3>" +
        '<blockquote lang="' + (lk === "zh" ? "zh-CN" : "en") + '">' + esc(v.msg) + "</blockquote>" +
        '<p class="spec-state">' + esc(L(T.state)) + " · <b>" + esc(L(STATE[s.state]) || s.state) + "</b></p>" +
        sigBlock(s) +
        "</li>";
    }).join("");
    if (countEl) countEl.textContent = T.count(list.length, all.length);
  }
  if (filters) filters.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-subj]"); if (!b) return;
    current = b.getAttribute("data-subj"); renderShelf(); shelf.scrollTo({ left: 0, behavior: reduced() ? "auto" : "smooth" });
  });
  function shelfStep(dir) {
    if (!shelf) return;
    var card = shelf.querySelector(".spec"); var w = card ? card.getBoundingClientRect().width + 22 : 400;
    shelf.scrollBy({ left: dir * w * (window.innerWidth > 900 ? 2 : 1), behavior: reduced() ? "auto" : "smooth" });
  }
  var prev = document.querySelector("[data-shelf-prev]"), next = document.querySelector("[data-shelf-next]");
  if (prev) prev.addEventListener("click", function () { shelfStep(-1); });
  if (next) next.addEventListener("click", function () { shelfStep(1); });
  function navLabels() {
    if (prev) prev.setAttribute("aria-label", lang() === "zh" ? "上一组" : "Previous");
    if (next) next.setAttribute("aria-label", lang() === "zh" ? "下一组" : "Next");
  }

  /* ------------------------------------------------------------ 5b spectral signatures (signature.js) */
  var SIG = window.Signature;
  var LAMBDA = ["λ1", "λ2", "λ3", "λ4", "λ5"];
  function capList(caps) {
    return caps.map(function (c) { return SIG.name(c, lang()); }).join(lang() === "zh" ? "、" : ", ");
  }
  function sigBlock(s) {
    if (!SIG || !s.caps) return "";
    var zh = lang() === "zh";
    var bs = SIG.bands(s.caps).map(function (b) { return '<b style="color:var(--c' + b + ')">' + LAMBDA[b] + "</b>"; }).join(" ");
    var label = (zh ? "光谱签名：这道题测 " : "Spectral signature. This case measures ") + capList(s.caps) + (zh ? "。未评分。" : ". Not scored.");
    return '<div class="spec-sig" role="img" aria-label="' + esc(label) + '">' + SIG.svg(s.caps, { h: 34 }) +
      '<p class="sig-foot" aria-hidden="true"><span>' + bs + " · " + s.caps.length + (zh ? " 条谱线" : " lines") + "</span><em>" + (zh ? "未评分" : "not scored") + "</em></p></div>";
  }

  // Fig. 4 — the atlas: all 24 situations as line spectra, plus the summed spectrum of all 48 cases
  var atlas = document.querySelector("[data-atlas]");
  var atlasCounts = {};
  function renderAtlas() {
    if (!atlas || !SIG || !window.SPECIMENS) return;
    var zh = lang() === "zh", all = window.SPECIMENS, lk = zh ? "zh" : "en";
    atlasCounts = {};
    all.forEach(function (s) { s.caps.forEach(function (c) { atlasCounts[c] = (atlasCounts[c] || 0) + 2; }); }); // each situation = 2 cases
    var max = 0; Object.keys(atlasCounts).forEach(function (k) { max = Math.max(max, atlasCounts[k]); });
    var weights = {}; Object.keys(atlasCounts).forEach(function (k) { weights[k] = atlasCounts[k] / max; });
    var order = Object.keys(SUBJ);
    var rows = all.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) {
      return (order.indexOf(a.s.subject) - order.indexOf(b.s.subject)) || (a.i - b.i);
    });
    var head = '<div class="atlas-head" aria-hidden="true"><span class="a-lab"></span><span class="a-bands">' +
      SIG.BANDS.map(function (b, bi) { return '<span style="--n:' + b.caps.length + ";--c:var(--c" + bi + ");--bead:var(--bead" + bi + ')"><i></i><b>' + LAMBDA[bi] + "</b><em>" + (zh ? b.zh : b.en) + "</em></span>"; }).join("") + "</span></div>";
    var last = "";
    var body = rows.map(function (r) {
      var s = r.s, v = s[lk] || s.en, sub = "";
      if (s.subject !== last) { last = s.subject; sub = '<li class="a-sub" aria-hidden="true">' + esc(L(SUBJ[s.subject])) + "</li>"; }
      return sub + '<li class="a-row"><span class="a-lab"><span class="a-no">' + String(r.i + 1).padStart(2, "0") + '</span><span class="a-t">' + esc(topic(v.topic)) + "</span></span>" +
        '<span class="a-sig" role="img" aria-label="' + esc((zh ? "图版 " : "Plate ") + (r.i + 1) + "：" + capList(s.caps)) + '">' + SIG.svg(s.caps, { h: 16 }) + "</span></li>";
    }).join("");
    // the summed row is the keyboard's way in: one stop, and the arrow keys move from line to line
    var sum = '<li class="a-row a-sum"><span class="a-lab"><span class="a-no">Σ</span><span class="a-t">' + (zh ? "全部 48 个案例" : "All 48 cases") + "</span></span>" +
      '<span class="a-sig" data-atlas-sum role="slider" tabindex="0" aria-valuemin="1" aria-valuemax="' + SIG.AXIS.length + '" aria-valuenow="1" aria-label="' + (zh ? "所有案例叠加后的光谱：线越粗，测这项能力的案例越多。用左右方向键逐条查看" : "Summed spectrum of all cases: the thicker the line, the more cases measure that capability. Use the left and right arrow keys to read line by line") + '">' + SIG.svg(null, { h: 30, weights: weights, ticks: false, cls: "sig-sum" }) + "</span></li>";
    atlas.querySelector("[data-atlas-body]").innerHTML = head + '<ol class="atlas-rows">' + body + sum + '</ol><i class="a-cursor" aria-hidden="true"></i>';
    atlasRead(-1);
  }
  function atlasRead(slot) {
    var out = atlas.querySelector("[data-atlas-read]"); if (!out) return;
    var zh = lang() === "zh";
    if (slot < 0) {
      out.innerHTML = zh ? "把指针移到谱线上，看它是哪一项能力。" : "Point at a line to see which capability it is.";
      atlas.removeAttribute("data-hover"); return;
    }
    var a = SIG.AXIS[slot], b = SIG.BANDS[a.band], n = atlasCounts[a.cap] || 0;
    out.innerHTML = '<b style="color:var(--c' + a.band + ')">' + LAMBDA[a.band] + " " + (zh ? b.zh : b.en) + "</b> · " + esc(SIG.name(a.cap, lang())) + " · " +
      (zh ? n + " / 48 个案例" : n + " of 48 cases");
    atlas.setAttribute("data-hover", "");
  }
  // the hairline through every row, at one capability's place, and the line that names it
  function atlasAt(slot, svg) {
    var bodyEl = atlas.querySelector("[data-atlas-body]"), cur = atlas.querySelector(".a-cursor");
    var r = svg.getBoundingClientRect(), br = bodyEl.getBoundingClientRect();
    cur.style.left = (r.left - br.left + (slot + 0.5) * r.width / SIG.AXIS.length) + "px";
    cur.style.top = "0px";
    atlasRead(slot);
  }
  if (atlas) atlas.addEventListener("pointermove", function (e) {
    var svg = e.target.closest && e.target.closest(".a-sig");
    if (!svg || !atlas.querySelector(".a-cursor")) { atlasRead(-1); return; }
    var r = svg.getBoundingClientRect();
    atlasAt(Math.max(0, Math.min(SIG.AXIS.length - 1, Math.floor((e.clientX - r.left) / r.width * SIG.AXIS.length))), svg);
  });
  var atlasSlot = 0;
  function atlasStep(sum, slot) {
    atlasSlot = Math.max(0, Math.min(SIG.AXIS.length - 1, slot));
    var a = SIG.AXIS[atlasSlot], n = atlasCounts[a.cap] || 0;
    sum.setAttribute("aria-valuenow", atlasSlot + 1);
    sum.setAttribute("aria-valuetext", SIG.name(a.cap, lang()) + (lang() === "zh" ? "，" + n + " 个案例" : ", " + n + " cases"));
    atlasAt(atlasSlot, sum);
  }
  if (atlas) atlas.addEventListener("focusin", function (e) { if (e.target.matches("[data-atlas-sum]:focus-visible")) atlasStep(e.target, atlasSlot); });
  if (atlas) atlas.addEventListener("focusout", function () { atlasRead(-1); });
  if (atlas) atlas.addEventListener("keydown", function (e) {
    if (!e.target.matches("[data-atlas-sum]")) return;
    var to = { ArrowRight: atlasSlot + 1, ArrowUp: atlasSlot + 1, ArrowLeft: atlasSlot - 1, ArrowDown: atlasSlot - 1, Home: 0, End: SIG.AXIS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); atlasStep(e.target, to);
  });
  if (atlas) atlas.addEventListener("pointerleave", function () { atlasRead(-1); });

  /* ------------------------------------------------------------ 6 reveal + copy */
  var reveals = document.querySelectorAll("[data-reveal], .rail");
  if ("IntersectionObserver" in window && !reduced()) {
    var io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { en.target.setAttribute("data-in", ""); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -12% 0px" });
    Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
  } else {
    Array.prototype.forEach.call(reveals, function (el) { el.setAttribute("data-in", ""); });
  }
  var copyBtn = document.querySelector("[data-copy]");
  if (copyBtn) copyBtn.addEventListener("click", function () {
    var code = document.querySelector("[data-term] code");
    var text = code ? code.textContent.split("\n").filter(function (l) { return l.trim().indexOf("#") !== 0; }).join("\n") : "";
    var done = function () {
      var en = copyBtn.querySelector(".en"), zh = copyBtn.querySelector(".zh");
      if (en) en.textContent = "Copied"; if (zh) zh.textContent = "已复制";
      setTimeout(function () { if (en) en.textContent = "Copy"; if (zh) zh.textContent = "复制"; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done); else done();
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
      a.textContent = num ? num.textContent.trim().replace(/\.$/, "") : "·";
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
      var r = a.getBoundingClientRect(), w = Math.min(420, document.documentElement.clientWidth - 24);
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
        var done = function () { a.setAttribute("data-copied", ""); a.textContent = "✓"; setTimeout(function () { a.removeAttribute("data-copied"); a.textContent = "#"; }, 1600); };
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
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(function () { a.textContent = lang() === "zh" ? "已复制" : "Copied"; setTimeout(rest, 1600); }, function () { /* the address now holds the link */ });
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
    var labels = b.querySelectorAll("[data-copy-label]");
    var say = function (en, zh) { if (labels[0]) labels[0].textContent = en; if (labels[1]) labels[1].textContent = zh; };
    b.addEventListener("click", function () {
      var from = document.getElementById(b.getAttribute("data-copy-from"));
      if (!from || !navigator.clipboard || !navigator.clipboard.writeText) return;
      var shown = from.cloneNode(true);
      Array.prototype.forEach.call(shown.querySelectorAll(lang() === "zh" ? ".en" : ".zh"), function (n) { n.remove(); });
      navigator.clipboard.writeText(shown.textContent.replace(/\s+/g, " ").trim()).then(function () {
        say("Copied", "已复制");
        setTimeout(function () { say("Copy", "复制"); }, 1800);
      }, function () { say("Copy failed", "复制失败"); });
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

  /* ------------------------------------------------------------ wiring */
  langListeners.push(renderShelf, renderAtlas, navLabels);
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; updateBar(); updateDisp(); });
  }, { passive: true });
  window.addEventListener("resize", function () { dispMode(); updateBar(); });
  if (dispWide.addEventListener) dispWide.addEventListener("change", dispMode);
  if (reduceQuery.addEventListener) reduceQuery.addEventListener("change", dispMode);

  renderShelf(); renderAtlas(); navLabels(); dispMode(); updateBar();
})();
