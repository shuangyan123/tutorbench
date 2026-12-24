/* global document, window, fetch, DOMParser */
// Teachometry · two languages side by side, and a revision shown in the text (the Charter, the case files).
// A page of the site holds one language, so the other is fetched when it is asked for: the same page at its
// other address, whose blocks correspond one to one inside every [data-twin]. Nothing is loaded before that.
(function () {
  "use strict";
  var root = document.documentElement;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  var still = function () { return root.getAttribute("data-motion") === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches; };

  /* ---------------------------------------------------------------- side by side */
  var button = document.querySelector("[data-both]"), holds = document.querySelectorAll("[data-twin]");
  var elsewhere = button && button.getAttribute("data-both");   // a case's other language is another page of the same site language
  var on = false, other = null;
  // the block in the other language alone: this page's own language taken out, the other's marks taken off
  function only(block, lang) {
    var one = block.cloneNode(true), off = lang === "zh" ? "en" : "zh";
    if (one.classList.contains(off)) return null;
    if (/^H\d$/.test(one.tagName)) { var line = document.createElement("p"); line.className = one.className; line.lang = one.lang; line.append.apply(line, one.childNodes); one = line; }   // the page keeps one title
    each(one.querySelectorAll("." + off), function (el) { el.remove(); });
    each([one].concat(Array.prototype.slice.call(one.querySelectorAll("." + lang + ", [id]"))), function (el) {
      el.classList.remove(lang); el.removeAttribute("id");
    });
    one.classList.add("is-twin"); if (!elsewhere) one.lang = lang === "zh" ? "zh-CN" : "en";
    return one;
  }
  function twins(page, lang) {
    return Array.prototype.map.call(page.querySelectorAll("[data-twin]"), function (hold) {
      return Array.prototype.map.call(hold.children, function (block) { return only(block, lang); }).filter(Boolean);
    });
  }
  function load() {
    var lang = zh() !== !!elsewhere ? "en" : "zh";
    if (!elsewhere && document.querySelector("[data-twin] ." + lang)) return Promise.resolve(twins(document, lang));   // this page holds both
    var link = document.querySelector('link[rel="alternate"][hreflang="' + (lang === "zh" ? "zh-Hans" : "en") + '"]');
    var where = elsewhere || (link && new window.URL(link.href).pathname);
    if (!where) return Promise.reject(new Error("no other edition"));
    return fetch(where).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then(function (html) { return twins(new DOMParser().parseFromString(html, "text/html"), lang); });
  }
  function close() {
    each(document.querySelectorAll(".is-twin"), function (el) { el.remove(); });
    each(holds, function (hold) { hold.classList.remove("is-both"); });
  }
  function open(sets) {
    each(holds, function (hold, i) {
      var mine = Array.prototype.filter.call(hold.children, function (b) { return window.getComputedStyle(b).display !== "none"; });
      if (!sets[i] || sets[i].length !== mine.length) return;   // blocks that do not correspond stay as they are
      hold.classList.add("is-both");
      mine.forEach(function (block, k) { block.after(sets[i][k].cloneNode(true)); });
    });
  }
  // the reader stays at the line they were reading while the page changes under them
  function keep(change) {
    var line = window.innerHeight * .3, at = null;
    each(holds, function (hold) { var r = hold.getBoundingClientRect(); if (r.top <= line && r.bottom > line) at = hold; });
    at = at || button; var was = at.getBoundingClientRect(), share = was.height && at !== button ? (line - was.top) / was.height : 0;
    change();
    var now = at.getBoundingClientRect();
    window.scrollBy({ top: now.top + share * now.height - (was.top + share * was.height), behavior: "instant" });
  }
  function say() {
    button.setAttribute("aria-pressed", String(on));
    each(button.querySelectorAll(".en, .zh"), function (words) {
      if (!words.hasAttribute("data-off")) words.setAttribute("data-off", words.textContent);
      words.textContent = on ? button.getAttribute(words.classList.contains("zh") ? "data-on-zh" : "data-on-en") : words.getAttribute("data-off");
    });
  }
  if (button) {
    button.addEventListener("click", function () {
      if (on) { on = false; keep(close); say(); return; }
      button.setAttribute("aria-busy", "true");
      (other ? Promise.resolve(other) : load()).then(function (sets) {
        other = sets; on = true; keep(function () { open(sets); }); say();
      }, function () {
        // the other edition did not arrive: open it as a page instead
        var toggle = document.querySelector("[data-lang-toggle]");
        if (toggle) toggle.focus();
      }).then(function () { button.removeAttribute("aria-busy"); });
    });
    document.addEventListener("langchange", function () { if (on) { close(); on = false; say(); } other = null; });
  }

  /* ---------------------------------------------------------------- a revision, in the text */
  var shows = document.querySelectorAll("[data-show]");
  if (!shows.length) return;
  var walk = null, list = [], place = 0, from = null;
  function visible(el) { return el.getClientRects().length > 0; }
  function go(to) {
    if (!list.length) return;
    each(list, function (el) { el.classList.remove("is-at"); });
    place = (to + list.length) % list.length;
    list[place].classList.add("is-at");
    list[place].scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
    walk.querySelector("[data-walk-at]").textContent = (place + 1) + " / " + list.length;
  }
  function stop(back) {
    each(document.querySelectorAll(".ch-was.is-lit"), function (el) { el.classList.remove("is-lit", "is-at"); });
    each(shows, function (b) { b.setAttribute("aria-pressed", "false"); });
    if (walk) walk.hidden = true;
    list = [];
    if (back && from) { from.scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" }); from.focus({ preventScroll: true }); }
  }
  function make() {
    walk = document.createElement("div"); walk.className = "ch-walk"; walk.hidden = true;
    walk.setAttribute("role", "group");
    walk.innerHTML = '<span data-walk-of></span><b data-walk-at aria-live="polite"></b>'
      + '<button type="button" data-step="-1">↑</button><button type="button" data-step="1">↓</button><button type="button" data-step="0">✕</button>';
    walk.addEventListener("click", function (event) {
      var b = event.target.closest("button"); if (!b) return;
      var step = Number(b.getAttribute("data-step"));
      if (step) go(place + step); else stop(true);
    });
    document.querySelector("main").append(walk);
  }
  function name(b) {
    var of = b.getAttribute(zh() ? "data-of-zh" : "data-of-en");
    walk.querySelector("[data-walk-of]").textContent = zh() ? of + "这次修订" : "Revision of " + of;
    walk.setAttribute("aria-label", zh() ? "这次修订改过的句子" : "Sentences this revision wrote");
    var words = zh() ? ["上一句", "下一句", "收起，回到修订记录"] : ["Previous sentence", "Next sentence", "Close, back to the history"];
    each(walk.querySelectorAll("button"), function (button_, i) { button_.setAttribute("aria-label", words[i]); });
  }
  each(shows, function (b) {
    b.addEventListener("click", function () {
      var was = b.getAttribute("aria-pressed") === "true";
      stop(false);
      if (was) return;
      if (!walk) make();
      from = b; b.setAttribute("aria-pressed", "true"); name(b); walk.hidden = false;
      list = Array.prototype.filter.call(document.querySelectorAll('.ch-was[data-wrote="' + b.getAttribute("data-show") + '"]'), visible);
      each(list, function (el) { el.classList.add("is-lit"); });
      list = list.filter(function (el, i) { return !i || el.getAttribute("data-s") !== list[i - 1].getAttribute("data-s"); });   // a sentence the Archive quotes from is in two pieces
      go(0);
    });
  });
  document.addEventListener("keydown", function (event) { if (event.key === "Escape" && list.length) stop(true); });
  document.addEventListener("langchange", function () { if (list.length) stop(false); });
})();
