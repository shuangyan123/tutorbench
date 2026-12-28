/* global document, window, location, URLSearchParams */
// Run and Docs pages of the Spectrum prototype. A port of the live site.js handlers (run console tabs
// and copy buttons; docs search, category filters and the reference count), made bilingual: labels
// and status lines carry both languages, and attributes swap with the language toggle.
(function () {
  "use strict";
  var root = document.documentElement;
  function zh() { return root.getAttribute("data-lang") === "zh"; }

  // attributes that come in two languages: data-<name>-en / data-<name>-zh
  function applyAttrs() {
    ["aria-label", "placeholder"].forEach(function (name) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-" + name + "-en]"), function (el) {
        el.setAttribute(name, el.getAttribute("data-" + name + (zh() ? "-zh" : "-en")));
      });
    });
  }
  applyAttrs();
  document.addEventListener("langchange", applyAttrs);

  /* ---- the rack: pointing at a tube draws it out, and what its student says is set below the picture */
  var rack = document.querySelector("[data-rack]");
  if (rack) {
    var tubes = Array.prototype.slice.call(rack.querySelectorAll(".rn-rack a")), said = rack.querySelector("[data-rack-said]"), drawn = null, along = false;
    var draw = function (a) {
      if (!a || a === drawn) return;
      if (drawn) drawn.removeAttribute("data-on");
      drawn = a; a.setAttribute("data-on", "");
      said.querySelector("b").textContent = a.getAttribute("data-n");
      var words = said.querySelector(a.lang === "zh-CN" ? "q .zh" : "q .en") || said.querySelector("q");
      // the words with their marks: a sum in them stays on one line
      words.replaceChildren.apply(words, Array.from((a.firstElementChild || a).cloneNode(true).childNodes));
    };
    var twin = function () { if (drawn) draw(tubes.filter(function (a) { return a.getAttribute("data-n") === drawn.getAttribute("data-n") && (a.lang === "zh-CN") === zh(); })[0]); };
    var under = function (e) { return e.target.closest(".rn-rack a"); };
    rack.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse") draw(under(e)); });
    rack.addEventListener("focusin", function (e) { draw(under(e)); });
    // a finger: the first tap draws the tube and reads it, a second one opens the case
    rack.addEventListener("click", function (e) {
      var a = under(e);
      if (a && window.matchMedia("(hover: none)").matches && along !== a) { e.preventDefault(); along = a; draw(a); }
    });
    document.addEventListener("langchange", twin);
    draw(tubes.filter(function (a) { return a.offsetParent !== null; })[0]);
  }

  /* ---- run console: tabs (arrow keys, Home, End) with an address each, and a copy button on every step */
  var consoleEl = document.querySelector(".run-console");
  if (consoleEl) {
    var tabs = Array.prototype.slice.call(consoleEl.querySelectorAll("[data-run-tab]"));
    var panels = Array.prototype.slice.call(consoleEl.querySelectorAll("[data-run-panel]"));
    var idOf = function (tab) { return tab.getAttribute("data-run-tab"); };
    var select = function (id, focus, keep) {
      tabs.forEach(function (tab) {
        var on = idOf(tab) === id;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
        if (on && focus) tab.focus();
      });
      panels.forEach(function (p) { p.hidden = p.getAttribute("data-run-panel") !== id; });
      if (!keep) window.history.replaceState(window.history.state, "", "#" + id);
    };
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(idOf(tab), false); });
      tab.addEventListener("keydown", function (e) {
        var n = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % tabs.length
          : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i + tabs.length - 1) % tabs.length
            : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
        if (n !== null) { e.preventDefault(); select(idOf(tabs[n]), true); }
      });
    });
    var fromAddress = function () {
      var id = location.hash.slice(1);
      if (tabs.some(function (t) { return idOf(t) === id; })) select(id, false, true);
    };
    fromAddress();
    window.addEventListener("hashchange", fromAddress);

    var typed = function (el) { return el.textContent.trim(); };
    Array.prototype.forEach.call(consoleEl.querySelectorAll("[data-copy-run]"), function (b) {
      b.addEventListener("click", function () {
        var all = b.getAttribute("data-copy-run") === "all";
        var from = b.closest(all ? "[data-run-panel]" : "li");
        var code = from.querySelectorAll(all ? "ol pre code" : "pre code");
        window.Copy.press(b, Array.prototype.map.call(code, typed).join("\n"), code);
      });
    });
  }

  /* ---- the checklist: ticked by hand, copied as a run record to paste next to the results */
  var form = document.querySelector("[data-run-form]");
  var record = document.querySelector("[data-copy-form]");
  if (form && record) {
    record.hidden = false;
    record.addEventListener("click", function () {
      var lang = zh() ? "data-zh" : "data-en";
      window.Copy.press(record, [zh() ? "TutorBench 运行记录" : "TutorBench run record"].concat(Array.prototype.map.call(form.querySelectorAll("input"), function (box) {
        return "- [" + (box.checked ? "x" : " ") + "] " + box.getAttribute(lang) + (zh() ? "：" : ": ");
      })).join("\n") + "\n", form.querySelectorAll("label"));
    });
  }

  /* ---- what the Quickstart prints: a line shows the student's words and the reply behind it */
  var hear = Array.prototype.slice.call(document.querySelectorAll("[data-hear]"));
  var heard = document.querySelectorAll("[data-heard] > div");
  hear.forEach(function (line, i) {
    var show = function () {
      hear.forEach(function (other, k) { other.setAttribute("aria-pressed", String(k === i)); if (heard[k]) heard[k].hidden = k !== i; });
    };
    line.addEventListener("click", show);
    line.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") show(); });
  });

  /* ---- docs: a copy button on each command block, as on the run console */
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy-code]"), function (button) {
    button.addEventListener("click", function () {
      var sheet = button.closest(".ops");
      var code = sheet && sheet.querySelector("pre code");
      if (code) window.Copy.press(button, code.textContent || "", [code]);
    });
  });

  /* ---- docs: search, category filters, count */
  var docs = document.querySelector(".docs-page");
  var field = docs && docs.querySelector("input[data-doc-search]");
  if (field) {
    var clear = docs.querySelector("[data-doc-search-clear]");
    var filters = Array.prototype.slice.call(docs.querySelectorAll("button[data-doc-category]"));
    var entries = Array.prototype.slice.call(docs.querySelectorAll("[data-doc-entry]"));
    var texts = entries.map(function (entry) { return window.Words.fold(entry.getAttribute("data-doc-search") || ""); });
    var status = docs.querySelector("[data-doc-status]");
    var empty = docs.querySelector("[data-doc-empty]"), wider = docs.querySelector("[data-doc-wider]"), elsewhere = 0;
    var active = "all";
    // the index: pointing at an entry, or reaching it with Tab, opens the line about it; one is always open in
    // each group, so the page keeps its height (run.css does this only with a mouse; on touch all lines show)
    var open = function (group, li) {
      if (group.open === li) return;
      if (group.open) group.open.classList.remove("is-open");
      li.classList.add("is-open"); group.open = li;
    };
    var groups = Array.prototype.map.call(docs.querySelectorAll(".dc-g"), function (el) {
      var group = { el: el, items: Array.prototype.slice.call(el.querySelectorAll("li")), open: null };
      group.items.forEach(function (li) {
        li.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") open(group, li); });
        li.addEventListener("focusin", function () { open(group, li); });
      });
      return group;
    });
    var sheet = docs.querySelector(".dc-groups");
    if (sheet) sheet.classList.add("is-live");
    var fill = function (tpl, visible) { return tpl.split("{visible}").join(String(visible)).split("{count}").join(String(entries.length)); };
    var update = function () {
      var q = field.value.trim(), visible = 0, said = window.Words.pick(texts, q);
      entries.forEach(function (entry, i) {
        var show = (active === "all" || entry.getAttribute("data-doc-category") === active) && said[i];
        entry.hidden = !show; if (show) visible += 1;
      });
      if (status) {
        var all = visible === entries.length && active === "all" && !q;
        var k = all ? "all" : "f";
        // a published page carries one language only, so each span is looked up by its own class
        ["en", "zh"].forEach(function (l) {
          var said = status.querySelector("." + l);
          if (said) said.textContent = fill(status.getAttribute("data-tpl-" + k + "-" + l), visible);
        });
      }
      groups.forEach(function (group) {
        var shown = group.items.filter(function (li) { return !li.hidden; });
        group.el.hidden = shown.length === 0;
        if (shown.length) open(group, shown.indexOf(group.open) === -1 ? shown[0] : group.open);
      });
      if (empty) empty.hidden = visible !== 0;
      if (sheet) sheet.hidden = visible === 0;
      // nothing here: the way on is the same words in every category, or, where no document has them, no words
      elsewhere = visible ? 0 : said.filter(Boolean).length;
      if (wider) wider.textContent = zh() ? (elsewhere ? "全部文档里有 " + elsewhere + " 条，看看" : "清空搜索") : (elsewhere ? "Show the " + elsewhere + " in all documents" : "Clear the search");
      if (clear) clear.hidden = q.length === 0;
      // the address keeps the category and the search, so a reload or a shared link shows the same list
      if (window.history && window.history.replaceState) {
        var params = new URLSearchParams(location.search);
        if (active !== "all") params.set("category", active); else params.delete("category");
        if (field.value.trim()) params.set("q", field.value.trim()); else params.delete("q");
        var query = params.toString();
        try { window.history.replaceState(window.history.state, "", location.pathname + (query ? "?" + query : "") + location.hash); } catch { /* sandboxed viewers */ }
      }
    };
    var pick = function (b) {
      active = b.getAttribute("data-doc-category") || "all";
      filters.forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      update();
    };
    filters.forEach(function (b) { b.addEventListener("click", function () { pick(b); }); });
    if (wider) wider.addEventListener("click", function () {
      if (!elsewhere) field.value = "";
      pick(filters[0]);
      field.focus();
    });
    field.addEventListener("input", update);
    if (clear) clear.addEventListener("click", function () { field.value = ""; update(); field.focus(); });
    if (field.form) field.form.addEventListener("submit", function (e) { e.preventDefault(); });
    var asked = new URLSearchParams(location.search);
    var askedCategory = asked.get("category");
    filters.forEach(function (b) {
      if (askedCategory && b.getAttribute("data-doc-category") === askedCategory) {
        active = askedCategory;
        filters.forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      }
    });
    if (asked.get("q")) field.value = asked.get("q");
    update();
  }
})();
