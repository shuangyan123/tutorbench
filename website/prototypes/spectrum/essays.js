/* global document, window, location, URL */
/* Teachometry · the essay contents. The row of subjects shows one subject's essays; the choice is kept in
   the address, so it can be sent to someone or gone back to. */
(function () {
  "use strict";
  var row = document.querySelector("[data-subjects]");
  var list = document.querySelector("[data-essays]");
  if (!row || !list) return;
  var root = document.documentElement;
  var buttons = Array.prototype.slice.call(row.querySelectorAll("button"));
  var entries = Array.prototype.slice.call(list.querySelectorAll("[data-subject]"));
  var said = document.querySelector("[data-subject-said]");
  function known(key) { return buttons.some(function (b) { return b.getAttribute("data-subject") === key; }) ? key : ""; }
  function show(key, speak) {
    var n = 0;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-subject") === key)); });
    entries.forEach(function (li) {
      li.hidden = Boolean(key) && li.getAttribute("data-subject") !== key;
      if (!li.hidden) n += 1;
    });
    list.classList.toggle("is-some", Boolean(key));
    if (speak) said.textContent = root.getAttribute("data-lang") === "zh" ? "显示 " + n + " 篇" : n + (n === 1 ? " essay" : " essays");
  }
  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.getAttribute("data-subject"), to = new URL(location.href);
      if (key) to.searchParams.set("subject", key); else to.searchParams.delete("subject");
      window.history.replaceState(window.history.state, "", to);
      show(key, true);
    });
  });
  show(known(new URL(location.href).searchParams.get("subject") || ""), false);
})();
