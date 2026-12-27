/* global document, window */
/* Teachometry · two things to run along: the file of cards on the Benchmark page, and the evidence matrix. Pointing at a column (or reaching it with the keyboard) puts that
   student's words on the line under the matrix; each column is a link to its case. */
(function () {
  "use strict";
  var box = document.querySelector("[data-matrix]");
  var line = box && box.querySelector("[data-matrix-read]");
  if (!line) return;
  var on = null;
  function shown(a) { return a && a.offsetParent !== null; }
  function read(a) {
    if (!shown(a) || a === on) return;
    if (on) on.removeAttribute("data-on");
    on = a;
    a.setAttribute("data-on", "");
    line.innerHTML = "<b></b><span></span>";
    line.firstChild.textContent = a.querySelector(".mx-t").textContent;
    line.lastChild.innerHTML = a.querySelector(".mx-q").innerHTML;
    line.lang = a.lang || "en";
  }
  function first() { on = null; Array.prototype.some.call(box.querySelectorAll(".mx-g a"), function (a) { if (shown(a)) { read(a); return true; } return false; }); }
  box.addEventListener("pointerover", function (e) { read(e.target.closest(".mx-g a")); });
  box.addEventListener("focusin", function (e) { read(e.target.closest(".mx-g a")); });
  document.addEventListener("langchange", first);
  first();
})();

/* The file of cards. The card pointed at rises and its student is read out above the file; a finger
   can run along the cards the way it would along a drawer. Each card is a link to its case. */
(function () {
  "use strict";
  var box = document.querySelector("[data-file]");
  if (!box) return;
  var said = box.querySelector("[data-file-said] a"), cards = Array.prototype.slice.call(box.querySelectorAll(".bx-cards ol a")), on = null, run = false;
  var words = said.querySelector("q"), topic = said.querySelector("q + span");
  function shown(a) { return a.offsetParent !== null; }
  function read(a) {
    if (!a || a === on || !shown(a)) return;
    if (on) on.removeAttribute("data-on");
    on = a; a.setAttribute("data-on", "");
    words.innerHTML = a.querySelector(".bx-q").innerHTML; topic.textContent = a.querySelector(".bx-t").textContent;
    said.setAttribute("href", a.getAttribute("href")); said.lang = a.lang;
  }
  function own() { return document.documentElement.getAttribute("data-lang") === "zh" ? "zh-CN" : "en"; }
  function first() { on = on && shown(on) && on.lang === own() ? on : null; if (!on) { cards.forEach(function (a) { a.removeAttribute("data-on"); }); read(cards.filter(function (a) { return a.lang === own() && shown(a); })[0]); } }
  box.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse") read(e.target.closest(".bx-cards ol a")); });
  box.addEventListener("focusin", function (e) { read(e.target.closest(".bx-cards ol a")); });
  // a finger: the first touch reads a card, running along reads the next ones; a tap on the raised card opens it
  box.addEventListener("touchmove", function (e) {
    var t = e.touches[0], a = document.elementFromPoint(t.clientX, t.clientY); a = a && a.closest(".bx-cards ol a");
    if (a) { run = true; read(a); }
  }, { passive: true });
  box.addEventListener("click", function (e) {
    var a = e.target.closest(".bx-cards ol a");
    if (a && window.matchMedia("(hover: none)").matches && (run || !a.hasAttribute("data-seen"))) {
      e.preventDefault(); cards.forEach(function (c) { c.removeAttribute("data-seen"); }); a.setAttribute("data-seen", ""); read(a);
    }
    run = false;
  });
  document.addEventListener("langchange", first);
  first();
})();

/* What the cases cover: a row's hairlines are its cases. Pointing at a row lights the same cases in every
   other row and counts them there; a phone, which cannot point, gets the capabilities folded instead. */
(function () {
  "use strict";
  var box = document.querySelector("[data-cover]"), say = document.querySelector("[data-cover-say]");
  if (!box || !say) return;
  var key = say.previousElementSibling, on = null, SVG = "http://www.w3.org/2000/svg";
  if (window.matchMedia("(max-width: 700px)").matches) Array.prototype.forEach.call(box.querySelectorAll("[data-band]"), function (d) { d.open = false; });
  var rows = Array.prototype.slice.call(box.querySelectorAll(".bx-strip")).map(function (svg) {
    var path = svg.querySelector(".bx-lit"), li = svg.closest("li"), n = li.querySelector(".bx-n");
    return { li: li, svg: svg, n: n, was: n.innerHTML, at: path.getAttribute("d").match(/\d+(?=\.5)/g).map(Number), both: null };
  });
  function zh() { return document.documentElement.getAttribute("data-lang") === "zh"; }
  function brush(row) {
    if (row === on) return;
    on = row;
    box.toggleAttribute("data-brush", !!row);
    say.hidden = !row; key.hidden = !!row;
    rows.forEach(function (r) {
      var same = row ? r.at.filter(function (i) { return row.at.indexOf(i) >= 0; }) : [];
      if (!r.both && same.length) { r.both = document.createElementNS(SVG, "path"); r.both.setAttribute("class", "bx-both"); r.svg.appendChild(r.both); }
      if (r.both) r.both.setAttribute("d", same.map(function (i) { return "M" + i + ".5 0V1"; }).join(""));
      r.li.toggleAttribute("data-has", same.length > 0);
      if (!row || r === row) r.n.innerHTML = r.was;
      else r.n.innerHTML = same.length + " <small>/ " + r.at.length + "</small>";
    });
    if (!row) return;
    var name = row.li.querySelector(".bx-k"), own = name.querySelector(zh() ? ".zh" : ".en") || name, n = row.at.length;
    say.style.setProperty("--c", window.getComputedStyle(row.li).getPropertyValue("--c") || "var(--lead-deep)");
    say.firstChild.textContent = own.textContent;
    say.lastChild.textContent = zh() ? n + " 个案例。其他行里亮着的，就是这 " + n + " 个。" : n + " cases. What is lit in the other rows is the same " + n + ".";
  }
  function of(e) { var li = e.target.closest("li"), r = li && rows.filter(function (x) { return x.li === li; })[0]; return r || null; }
  box.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse") { var r = of(e); if (r) brush(r); } });
  box.addEventListener("pointerleave", function () { brush(null); });
  box.addEventListener("focusin", function (e) { if (e.target.matches(":focus-visible")) brush(of(e)); });
  box.addEventListener("focusout", function (e) { if (!box.contains(e.relatedTarget)) brush(null); });
})();
