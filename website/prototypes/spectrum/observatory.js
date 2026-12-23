/* global document, matchMedia */
/* Teachometry · Observatory: the plants of Plate I answer to a pointer, a finger and the arrow keys, the key's
   four words light their part of the drawing, and each view's name shows its sheet. */
(function () {
  "use strict";
  var root = document.documentElement, plate = document.querySelector("[data-plate]");
  if (!plate) return;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  var all = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var data = JSON.parse(plate.querySelector("[data-plate-data]").textContent), one = plate.querySelector("[data-one]"), home = one.parentNode, after = one.nextSibling;
  var plants = all("[data-run]", plate), on = null, narrow = matchMedia("(max-width: 760px)");

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function show(button, by) {
    if (button === on && by !== "language") return;
    if (on) { on.removeAttribute("aria-pressed"); on.tabIndex = -1; }
    on = button; on.setAttribute("aria-pressed", "true"); on.tabIndex = 0;
    var d = data.runs[+button.getAttribute("data-run")], say = zh() ? 1 : 0, card = el("div", "ob-big"), side = el("div"), who = el("p", "ob-who"), list = el("ol");
    card.setAttribute("data-k", d.k);
    // large, a plant fills its place whatever its height: the box is cut to it
    var drawing = button.querySelector("svg").cloneNode(true), top = 60 - d.n * 46 / 15 - 12.6; drawing.setAttribute("viewBox", "0 " + top + " 20 " + (60 - top));
    who.appendChild(el("b", "", data.kind[d.k][say])); who.appendChild(document.createTextNode((say ? "\u2002" : " ") + data.card[d.c][say] + " · " + d.w.replace(" (synthetic)", "")));
    list.lang = d.l === "zh" ? "zh-CN" : "en";
    // a long conversation is told by its first two turns and its last one
    var most = 9, keep = d.t.length <= most ? d.t.length : 5;
    d.t.forEach(function (t, k) {
      if (k >= keep && k < d.t.length - 2) { if (k === keep) { var gap = el("li", "more", zh() ? "……中间还有 " + (d.t.length - keep - 2) + " 句" : "… " + (d.t.length - keep - 2) + " more messages"); gap.lang = zh() ? "zh-CN" : "en"; list.appendChild(gap); } return; }
      var turn = (k + 1) / 2, li = el("li", k % 2 ? "tutor" + (d.x.indexOf(turn) >= 0 ? " gave" : "") : "", data.texts[t]);
      li.style.setProperty("--i", Math.min(k, 8)); list.appendChild(li);
    });
    side.appendChild(who); side.appendChild(list); card.appendChild(drawing); card.appendChild(side);
    if (by) card.className += by === "language" ? "" : " grow";
    one.textContent = ""; one.appendChild(card);
    if (narrow.matches && by === "touch") button.closest("li").after(one);
  }
  function start() { return plants.filter(function (b) { var d = data.runs[+b.getAttribute("data-run")]; return d.l === (zh() ? "zh" : "en") && d.c === "loops" && d.x.length && d.n === 2; })[0]; }
  plate.addEventListener("pointerover", function (e) { var b = e.pointerType === "mouse" && e.target.closest("[data-run]"); if (b) show(b, "mouse"); });
  plate.addEventListener("click", function (e) { var b = e.target.closest("[data-run]"); if (b) show(b, "touch"); });
  plate.addEventListener("focusin", function (e) { var b = e.target.closest("[data-run]"); if (b && b.matches(":focus-visible")) show(b, "keys"); });
  plate.addEventListener("keydown", function (e) {
    var b = e.target.closest("[data-run]"), k = plants.indexOf(b), go = { ArrowRight: k + 1, ArrowLeft: k - 1 }[e.key];
    if (!b || (e.key !== "ArrowUp" && e.key !== "ArrowDown" && go === undefined)) return;
    if (go === undefined) {                 // the plant of the row above or below that stands closest
      var x = b.getBoundingClientRect().left, rows = all(".ob-field", plate), next = rows[rows.indexOf(b.parentNode) + (e.key === "ArrowUp" ? -1 : 1)];
      if (!next) return;
      go = plants.indexOf(all("[data-run]", next).sort(function (p, q) { return Math.abs(p.getBoundingClientRect().left - x) - Math.abs(q.getBoundingClientRect().left - x); })[0]);
    }
    if (plants[go]) { e.preventDefault(); plants[go].focus(); }
  });
  narrow.addEventListener("change", function () { if (!narrow.matches) home.insertBefore(one, after); });
  document.addEventListener("langchange", function () { show(on || start(), "language"); });
  show(start(), "first");

  // the key: a word lights its part, and the part its word
  var key = document.querySelector("[data-key]");
  function light(e) { var at = e.target.closest("[data-for], [data-part]"); if (at) key.setAttribute("data-lit", at.getAttribute("data-for") || at.getAttribute("data-part")); else key.removeAttribute("data-lit"); }
  key.addEventListener("pointerover", light); key.addEventListener("click", light);
  key.addEventListener("pointerleave", function () { key.removeAttribute("data-lit"); });

  // the views: one name at a time carries its line and its sheet
  var views = document.querySelector("[data-views]"), items = all("li", views);
  views.setAttribute("data-live", "");
  function open(e) { var li = e.target.closest("li"); if (li && !li.hasAttribute("data-on")) items.forEach(function (i) { i.toggleAttribute("data-on", i === li); }); }
  views.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse" && e.target.closest("h3")) open(e); });
  views.addEventListener("focusin", open);
  views.addEventListener("viewer-back", open);   // full screen, the reader went on to another view (viewer.js)
})();
