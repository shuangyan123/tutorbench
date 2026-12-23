/* global document */
/* Teachometry · the evidence matrix. Pointing at a column (or reaching it with the keyboard) puts that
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
