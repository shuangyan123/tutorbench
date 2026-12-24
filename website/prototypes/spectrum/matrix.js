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
