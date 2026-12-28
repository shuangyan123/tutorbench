/* global document, window, history, location, URLSearchParams, setTimeout, matchMedia, IntersectionObserver */
// Case library. The filters are one sentence: each underlined word opens its options, and the
// options say how many cases would be left. Everything a reader chooses is kept in the address
// (the keys and values are the ones earlier versions of the page used), and the list grows
// at its end instead of being cut into pages.
(function () {
  "use strict";
  var form = document.getElementById("case-filters");
  if (!form) return;
  var root = document.documentElement;
  var all = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var fields = all("input[data-case-filter]", form);
  var cards = all("[data-case-item]");
  var search = document.querySelector("[data-case-search]");
  var sort = document.querySelector("[data-case-sort]");
  var results = document.querySelector("[data-case-results]");
  var grid = results.querySelector(".cx-grid");
  var more = document.querySelector("[data-case-pagination]");
  var next = document.querySelector("[data-case-next]");
  var views = all("[data-case-view]");
  var count = document.getElementById("case-result-count");
  var empty = document.getElementById("case-filter-empty");
  var scope = document.querySelector("[data-case-scope]");
  var scopeSwitch = document.querySelector("[data-case-scope-switch]");
  var restart = document.querySelector("[data-case-reset]");
  var said = JSON.parse(form.getAttribute("data-case-words"));
  var size = Number(results.getAttribute("data-page-size")) || 12;
  // each filter key, and the attribute of a card that answers it
  var KEYS = { subject: "caseSubject", learnerLevel: "caseLearnerLevel", taskDifficulty: "caseTaskDifficulty", pedagogicalDifficulty: "casePedagogicalDifficulty",
    capability: "caseCapabilities", studentState: "caseStudentState", locale: "caseLocale", disclosurePolicy: "caseDisclosurePolicy" };
  var NAMES = Object.keys(KEYS);
  var page = 1, hits = [], shown = [];
  // the words each card can be found by, and the cards that answer the reader's question (search.js: Words)
  var asked = cards.map(function (card) { return { card: card, text: window.Words.fold(card.dataset.caseSearchText || "") }; }), answer = cards;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  var say = function (en, cn) { return zh() ? cn : en; };
  var calm = function () { return root.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches; };
  // Half the cases are Chinese, half English: the library opens on the reader's language
  // ("auto", kept out of the address) and one button shows every language.
  var own = function () { return zh() ? "zh-CN" : "en"; };
  var autoLocale = false;

  function group(key, whole) {
    return fields.filter(function (f) { return f.getAttribute("data-case-filter") === key && (whole === undefined || f.hasAttribute("data-case-filter-all") === whole); });
  }
  function choose(key, list) {
    var some = false;
    group(key, false).forEach(function (f) { f.checked = list.indexOf(f.value) !== -1; some = some || f.checked; });
    group(key, true).forEach(function (f) { f.checked = !some; });
  }
  function values() {
    var v = {};
    NAMES.forEach(function (k) { v[k] = group(k, false).filter(function (f) { return f.checked; }).map(function (f) { return f.value; }); });
    return v;
  }
  function query() {
    var q = search.value.trim().toLowerCase(), found = window.Words.pick(asked.map(function (a) { return a.text; }), q);
    answer = asked.filter(function (a, i) { return found[i]; }).map(function (a) { return a.card; });
    return q;
  }
  function matches(card, v, but) {
    if (answer.indexOf(card) === -1) return false;
    return NAMES.every(function (k) {
      if (k === but || !v[k].length) return true;
      var has = (card.dataset[KEYS[k]] || "").split(" ");
      return v[k].some(function (x) { return has.indexOf(x) !== -1; });
    });
  }
  function view() { return results.getAttribute("data-view") === "compact" ? "compact" : "cards"; }

  function syncUrl(v, q) {
    var p = new URLSearchParams(location.search);
    NAMES.concat(["q", "sort", "view", "page"]).forEach(function (k) { p.delete(k); });
    NAMES.forEach(function (k) { if (k !== "locale" || !autoLocale) v[k].forEach(function (x) { p.append(k, x); }); });
    if (!autoLocale && !v.locale.length) p.set("locale", "all");
    if (q) p.set("q", q);
    if (sort.value !== "case-id-asc") p.set("sort", sort.value);
    if (view() === "compact") p.set("view", "compact");
    if (page > 1) p.set("page", String(page));
    var s = p.toString();
    try { history.replaceState(history.state, "", location.pathname + (s ? "?" + s : "") + location.hash); } catch { /* sandboxed viewers */ }
  }

  // ---- the sentence, its options and the line under it
  function phrase(key, list) {
    var at = zh() ? 1 : 0, w = said[key];
    if (!list.length) return w.any[at];
    var name = function (x) { return w.said[x][at]; };
    if (list.length === 1) return name(list[0]);
    if (list.length === 2) return name(list[0]) + say(" or ", "或") + name(list[1]);
    return name(list[0]) + say(" or " + (list.length - 1) + " others", "等 " + list.length + " 种");
  }
  function words(v, q) {
    all("[data-case-word]", form).forEach(function (b) {
      var key = b.getAttribute("data-case-word");
      b.textContent = phrase(key, v[key]);
      b.toggleAttribute("data-chosen", v[key].length > 0 && !(key === "locale" && autoLocale));
    });
    // how many cases each option would leave, given everything else the reader has chosen
    NAMES.forEach(function (k) {
      var pool = cards.filter(function (c) { return matches(c, v, k); });
      group(k).forEach(function (f) {
        var whole = f.hasAttribute("data-case-filter-all");
        var n = whole ? pool.length : pool.filter(function (c) { return (c.dataset[KEYS[k]] || "").split(" ").indexOf(f.value) !== -1; }).length;
        f.parentNode.querySelector("small").textContent = n;
        f.disabled = !whole && n === 0 && !f.checked;
      });
    });
    var t = count.getAttribute(zh() ? "data-tpl-zh" : "data-tpl-en") || "{count}";
    count.textContent = !hits.length ? say("0 cases", "0 个案例") : t.split("{start}").join(1).split("{end}").join(shown.length).split("{count}").join(hits.length);
    var one = v.locale.length === 1;
    scopeSwitch.textContent = one ? say("Show both languages", "两种语言都看") : say(own() === "en" ? "Only cases in English" : "Only cases in Chinese", "只看中文案例");
    scope.hidden = false;
    restart.hidden = !(q || sort.value !== "case-id-asc" || NAMES.some(function (k) { return k !== "locale" && v[k].length; }));
    search.placeholder = search.getAttribute(zh() ? "data-ph-zh" : "data-ph-en") || "";
    all("option", sort).forEach(function (o) { o.textContent = o.getAttribute(zh() ? "data-zh" : "data-en"); });
    var left = Math.min(size, hits.length - shown.length);
    more.hidden = left <= 0;
    next.textContent = say("Show " + left + " more", "再看 " + left + " 个");
  }

  function order() {
    var by = sort.value, id = function (c) { return c.dataset.caseId || ""; };
    cards.sort(function (a, b) {
      var r = id(a).localeCompare(id(b), "en", { numeric: true });
      if (by === "case-id-desc") r *= -1;
      if (by === "subject") r = a.dataset.caseSubject.localeCompare(b.dataset.caseSubject, "en");
      if (by === "learner-level") r = a.dataset.caseLearnerLevel.localeCompare(b.dataset.caseLearnerLevel, "en");
      if (by === "task-difficulty") r = Number(a.dataset.caseTaskDifficulty) - Number(b.dataset.caseTaskDifficulty);
      return r || id(a).localeCompare(id(b), "en", { numeric: true });
    });
  }

  // ---- a change is seen: cards that stay glide to their new places, the others fade out and in
  var moving = [];
  function settle() { moving.forEach(function (m) { m.cancel(); }); moving = []; all(".cx-gone", grid).forEach(function (g) { g.remove(); }); }
  function play(el, frames, options) { var a = el.animate(frames, options); moving.push(a); return a; }
  function near(r) { return r.bottom > -200 && r.top < window.innerHeight + 200; }
  function lay(glide) {
    settle();
    glide = glide && !calm() && typeof grid.animate === "function";
    var before = new Map(), box = grid.getBoundingClientRect();
    if (glide) shown.forEach(function (c) { var r = c.getBoundingClientRect(); if (r.height && near(r)) before.set(c, r); });
    shown = hits.slice(0, page * size);
    // what waits behind "show more" is marked: on paper the whole list is printed (cases.css)
    cards.forEach(function (c) { c.hidden = shown.indexOf(c) === -1; c.toggleAttribute("data-more", c.hidden && hits.indexOf(c) !== -1); grid.appendChild(c); });
    grid.hidden = hits.length === 0;
    empty.hidden = hits.length !== 0;
    if (!glide || grid.hidden) return;
    before.forEach(function (r, c) {
      if (!c.hidden) return;
      var ghost = c.cloneNode(true);
      ghost.className += " cx-gone"; ghost.hidden = false; ghost.setAttribute("aria-hidden", "true"); ghost.inert = true;
      ["data-case-item", "id"].forEach(function (a) { ghost.removeAttribute(a); });
      ghost.style.cssText = "left:" + (r.left - box.left) + "px;top:" + (r.top - box.top) + "px;width:" + r.width + "px;height:" + r.height + "px";
      grid.appendChild(ghost);
      play(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease-out", fill: "forwards" }).onfinish = function () { ghost.remove(); };
    });
    shown.forEach(function (c) {
      var r = c.getBoundingClientRect(), was = before.get(c);
      if (!near(r)) return;
      if (was) {
        if (was.left !== r.left || was.top !== r.top) play(c, [{ transform: "translate(" + (was.left - r.left) + "px," + (was.top - r.top) + "px)" }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.7,.2,1)" });
      } else play(c, [{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 140, easing: "ease-out", fill: "backwards" });
    });
  }
  function update(options) {
    var o = options || {}, v = values(), q = query();
    hits = cards.filter(function (c) { return matches(c, v); });
    page = Math.min(page, Math.max(1, Math.ceil(hits.length / size)));
    lay(o.glide);
    words(v, q);
    if (!o.quiet) syncUrl(v, q);
  }
  function changed() { page = 1; update({ glide: true }); }

  // ---- restore from the address
  var p = new URLSearchParams(location.search);
  NAMES.forEach(function (k) { choose(k, p.getAll(k)); });
  if (!p.getAll("locale").length) { autoLocale = true; choose("locale", [own()]); }
  search.value = p.get("q") || "";
  if (all("option", sort).some(function (o) { return o.value === p.get("sort"); })) sort.value = p.get("sort");
  function look(to) {
    results.setAttribute("data-view", to);
    views.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-case-view") === to)); });
  }
  look(p.get("view") === "compact" ? "compact" : "cards");
  page = Math.max(1, Math.floor(Number(p.get("page"))) || 1);

  // ---- a word opens its options under itself (from the foot of the screen on a phone)
  var opened = null;
  function shut(back) {
    if (!opened) return;
    var was = opened; opened = null;
    was.panel.hidden = true; form.removeAttribute("data-open");
    was.word.setAttribute("aria-expanded", "false");
    if (back) was.word.focus({ preventScroll: true });
  }
  function place() {
    if (!opened) return;
    var home = form.getBoundingClientRect(), w = opened.word.getClientRects(), r = w[w.length - 1], wide = opened.panel.offsetWidth;
    opened.panel.style.left = Math.max(0, Math.min(r.left - home.left - 20, home.width - wide)) + "px";
    opened.panel.style.top = r.bottom - home.top + 12 + "px";
  }
  function open(word) {
    var key = word.getAttribute("data-case-word"), same = opened && opened.word === word;
    shut(same);
    if (same) return;
    opened = { word: word, panel: document.getElementById("case-words-" + key) };
    opened.panel.hidden = false; form.setAttribute("data-open", key);
    word.setAttribute("aria-expanded", "true");
    place();
    var first = opened.panel.querySelector("input:checked") || opened.panel.querySelector("input");
    first.focus({ preventScroll: true });
  }
  all("[data-case-word]", form).forEach(function (b) { 
    b.addEventListener("click", function () { open(b); });
    b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(b); } });
  });
  all("[data-case-words-done]", form).forEach(function (b) { b.addEventListener("click", function () { shut(true); }); });
  form.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && opened) { e.preventDefault(); shut(true); }
    if (e.key === "Enter" && e.target.matches("input[data-case-filter]")) { e.preventDefault(); e.target.click(); shut(true); }
    // in a list of options the up and down keys walk the list
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.matches("input[data-case-filter]")) {
      var list = all("input:enabled", opened.panel), i = list.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
      e.preventDefault(); if (list[i]) list[i].focus();
    }
  });
  document.addEventListener("pointerdown", function (e) {
    if (opened && !opened.panel.contains(e.target) && !(e.target.closest && e.target.closest("[data-case-word]"))) shut(false);
  });
  document.addEventListener("focusin", function (e) {
    if (opened && !opened.panel.contains(e.target) && e.target !== opened.word) shut(false);
  });
  window.addEventListener("resize", place);

  fields.forEach(function (f) {
    f.addEventListener("change", function () {
      var key = f.getAttribute("data-case-filter");
      if (key === "locale") autoLocale = false;
      choose(key, f.hasAttribute("data-case-filter-all") ? [] : group(key, false).filter(function (x) { return x.checked; }).map(function (x) { return x.value; }));
      changed(); place();
    });
  });
  search.addEventListener("input", changed);
  sort.addEventListener("change", function () { order(); changed(); });
  form.addEventListener("submit", function (e) { e.preventDefault(); });
  scopeSwitch.addEventListener("click", function () { autoLocale = false; choose("locale", values().locale.length === 1 ? [] : [own()]); changed(); });
  // "Start over" goes back to how the library opens: the reader's own language, nothing else chosen
  form.addEventListener("reset", function () {
    setTimeout(function () {
      NAMES.forEach(function (k) { choose(k, []); });
      autoLocale = true; choose("locale", [own()]); search.value = ""; sort.value = "case-id-asc"; order(); changed();
      all("[data-case-word]", form).filter(function (b) { return b.offsetParent; })[0].focus({ preventScroll: true });
    }, 0);
  });
  views.forEach(function (b) { b.addEventListener("click", function () { look(b.getAttribute("data-case-view")); update(); }); });

  // ---- the list grows when its end comes into view; the button does the same by hand
  function grow(byHand) {
    var from = shown.length;
    if (from >= hits.length) return;
    page += 1; update({ glide: true });
    if (byHand) shown[from].querySelector("a").focus({ preventScroll: true });
  }
  next.addEventListener("click", function (e) { grow(e.detail === 0); });
  if (window.IntersectionObserver) {
    var scrolled = false;
    window.addEventListener("scroll", function () { scrolled = true; }, { passive: true, once: true });
    new IntersectionObserver(function (entries) {
      if (scrolled && entries[0].isIntersecting && document.activeElement !== next) grow(false);
    }, { rootMargin: "0px 0px 120px" }).observe(more);
  }

  // ---- "Draw one at random": a card comes up out of the drawer in the picture
  var drawn = document.querySelector("[data-case-drawn]"), before = null;
  all("[data-case-draw]").forEach(function (b) {
    b.addEventListener("click", function () {
      var from = (hits.length ? hits : cards).filter(function (c) { return c !== before; });
      if (!from.length) from = hits;
      before = from[Math.floor(Math.random() * from.length)];
      var card = before.querySelector("a").cloneNode(true);
      drawn.textContent = ""; drawn.appendChild(card);
      drawn.parentNode.dispatchEvent(new window.CustomEvent("scrub-hold", { detail: 1 }));   // the drawer is open for it
      if (!calm() && card.animate) card.animate([{ opacity: 0, transform: "translate(-34%, -92%) scale(.34)" }, { opacity: 1, transform: "translate(-30%, -96%) scale(.42)", offset: 0.25 }, { transform: "none" }], { duration: 1050, delay: 260, fill: "backwards", easing: "cubic-bezier(.3,.7,.2,1)" });
      var r = drawn.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) drawn.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
    });
  });

  document.addEventListener("langchange", function () {
    shut(false);
    if (autoLocale) { choose("locale", [own()]); page = 1; }
    drawn.textContent = "";
    update();
  });

  order();
  update({ quiet: true });
  results.setAttribute("data-live", "");   // from here on the script says which cards show (cases.css)
})();
