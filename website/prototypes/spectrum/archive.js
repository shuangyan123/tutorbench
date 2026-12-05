/* global document, location, window */
// The Archive's few controls (archive pages only): the shelf filter on the open questions, the
// search and filters of the register, and opening a question when a link points at it. Every page
// reads in full without this script; it only narrows lists that are already on the page.
(function () {
  "use strict";
  var root = document.documentElement;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };

  // ------------------------------------------------------------ open questions: a link opens its entry
  function openTarget() {
    if (!location.hash || location.hash.length < 2) return;
    var target;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return; }
    if (target && target.tagName === "DETAILS") { target.hidden = false; target.open = true; }
  }
  openTarget();
  window.addEventListener("hashchange", openTarget);

  // ------------------------------------------------------------ status hovers follow the page language
  function hints() {
    var lang = zh() ? "zh" : "en";
    Array.prototype.forEach.call(document.querySelectorAll(".ax-hint[data-title-en]"), function (el) {
      el.title = el.getAttribute("data-title-" + lang);
    });
  }
  hints();
  document.addEventListener("langchange", hints);

  // ------------------------------------------------------------ open questions: filter by shelf
  var shelfButtons = document.querySelectorAll(".ax-filter button[data-shelf]");
  Array.prototype.forEach.call(shelfButtons, function (button) {
    button.addEventListener("click", function () {
      var shelf = button.getAttribute("data-shelf");
      Array.prototype.forEach.call(shelfButtons, function (other) { other.setAttribute("aria-pressed", other === button ? "true" : "false"); });
      Array.prototype.forEach.call(document.querySelectorAll(".ax-q"), function (entry) {
        entry.hidden = shelf !== "" && (" " + entry.getAttribute("data-shelves") + " ").indexOf(" " + shelf + " ") < 0;
      });
    });
  });

  // ------------------------------------------------------------ the register: search, type, shelf, order
  var table = document.querySelector(".b-reg");
  if (!table) return;
  var body = table.tBodies[0];
  var search = document.getElementById("ax-q");
  var type = document.getElementById("ax-type");
  var shelf = document.getElementById("ax-shelf");
  var order = document.getElementById("ax-order");
  var rows = Array.prototype.slice.call(body.querySelectorAll("tr[data-type]"));
  var groups = Array.prototype.slice.call(body.querySelectorAll("tr.grp"));
  var counts = document.querySelectorAll("[data-n]");
  var none = document.querySelector(".b-none");

  function run() {
    var words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var shown = 0;
    rows.forEach(function (row) {
      var text = row.getAttribute("data-text");
      var ok = (!type.value || row.getAttribute("data-type") === type.value) &&
        (!shelf.value || (" " + row.getAttribute("data-shelves") + " ").indexOf(" " + shelf.value + " ") >= 0) &&
        words.every(function (word) { return text.indexOf(word) >= 0; });
      row.hidden = !ok;
      if (ok) shown += 1;
    });
    var byDate = order.value === "date";
    var sorted = rows.slice();
    if (byDate) sorted.sort(function (a, b) { return b.getAttribute("data-date").localeCompare(a.getAttribute("data-date")) || a.getAttribute("data-i") - b.getAttribute("data-i"); });
    var last = "";
    sorted.forEach(function (row) {
      if (!byDate && row.getAttribute("data-type") !== last) {
        last = row.getAttribute("data-type");
        var group = groups.filter(function (g) { return g.getAttribute("data-grp") === last; })[0];
        if (group) body.appendChild(group);
      }
      body.appendChild(row);
    });
    groups.forEach(function (group) {
      group.hidden = byDate || !rows.some(function (row) { return !row.hidden && row.getAttribute("data-type") === group.getAttribute("data-grp"); });
    });
    Array.prototype.forEach.call(counts, function (n) { n.textContent = String(shown); });
    if (none) none.hidden = shown > 0;
  }
  rows.forEach(function (row, i) { row.setAttribute("data-i", String(i)); });
  [search, type, shelf, order].forEach(function (control) {
    control.addEventListener("input", run);
    control.addEventListener("change", run);
  });

  // the placeholder and the options follow the page language
  function words() {
    var lang = zh() ? "zh" : "en";
    search.placeholder = search.getAttribute("data-placeholder-" + lang);
    Array.prototype.forEach.call(document.querySelectorAll(".b-tools option[data-text-en]"), function (option) {
      option.textContent = option.getAttribute("data-text-" + lang);
    });
  }
  words();
  document.addEventListener("langchange", words);
  if (search.value || type.value || shelf.value || order.value !== "type") run();
})();
