/* Teachometry · Methodology: the one case as three sheets turned one at a time, the knowledge map as a
   graph that answers a click, and the reply whose sentences light up with the dimension being read.
   Without this file the page is complete: the three layers follow one another, the map is a list and
   the reply carries the dimensions' numbers. */
/* global window, document, requestAnimationFrame, setTimeout, clearTimeout, ResizeObserver */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return reduceQuery.matches || root.getAttribute("data-motion") === "reduce"; }
  function zh() { return root.getAttribute("data-lang") === "zh"; }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function $(sel, from) { return (from || document).querySelector(sel); }
  // the words of an element in the language on screen
  function words(el) { var own = $(zh() ? ".zh" : ".en", el); return (own || el).textContent.replace(/\s+/g, " ").trim(); }
  // a piece of type that a script makes clickable becomes a button in place, with the same look
  function toButton(el) {
    var b = document.createElement("button");
    b.type = "button";
    each(el.attributes, function (a) { b.setAttribute(a.name, a.value); });
    while (el.firstChild) b.appendChild(el.firstChild);
    el.parentNode.replaceChild(b, el);
    return b;
  }

  /* ------------------------------------------------------------ §2: three sheets, one in front */
  (function () {
    var deck = $("[data-sheets]");
    if (!deck) return;
    var sheets = Array.prototype.slice.call(deck.children), front = 0, busy = false;
    var tabs = sheets.map(function (s) { return toButton($(".kc-step", s)); });
    deck.classList.add("is-stack");
    function place() {
      sheets.forEach(function (s, i) {
        var pos = (i - front + sheets.length) % sheets.length;
        s.setAttribute("data-pos", pos);
        $(".kc-in", s).inert = pos !== 0;
        if (pos) tabs[i].removeAttribute("aria-current"); else tabs[i].setAttribute("aria-current", "true");
      });
      fit();
    }
    function bring(i) {
      if (i === front || busy) return;
      var old = sheets[front];
      if (reduced() || !old.animate) { front = i; place(); return; }
      // the front sheet slides out to the side, and goes in again behind the others
      busy = true;
      old.animate([{ transform: "none" }, { transform: "translate(46%, 14px) rotate(3deg)" }], { duration: 300, easing: "cubic-bezier(.4, 0, .7, .4)" }).onfinish = function () {
        var from = "translate(46%, 14px) rotate(3deg)";
        front = i;
        place();
        old.animate([{ transform: from }, { transform: window.getComputedStyle(old).transform }], { duration: 420, easing: "cubic-bezier(.2, .7, .2, 1)" });
        busy = false;
      };
    }
    tabs.forEach(function (t, i) { t.addEventListener("click", function (e) { e.stopPropagation(); bring(i === front ? (i + 1) % sheets.length : i); }); });
    // a click anywhere on the front sheet turns it, unless the reader is selecting its text
    deck.addEventListener("click", function (e) {
      if (e.target.closest("a, button") || String(window.getSelection())) return;
      bring((front + 1) % sheets.length);
    });
    // the pile is as tall as the sheet in front
    function fit() {
      var css = window.getComputedStyle(sheets[front]);
      deck.style.setProperty("--sheet", Math.ceil(tabs[front].offsetHeight + $(".kc-in", sheets[front]).offsetHeight + parseFloat(css.paddingBottom)) + "px");
    }
    place();
    if ("ResizeObserver" in window) { var ro = new ResizeObserver(fit); sheets.forEach(function (s) { ro.observe($(".kc-in", s)); }); }
  })();

  /* ------------------------------------------------------------ §2: the map */
  (function () {
    var graph = $("[data-graph]");
    if (!graph) return;
    var lanes = $(".kg-lanes", graph), say = $("[data-graph-say]", graph);
    var nodes = {}, edges = [], chosen = null;
    each(graph.querySelectorAll("[data-kn]"), function (el) {
      var id = el.getAttribute("data-kn");
      nodes[id] = { el: toButton(el), into: [], out: [] };
    });
    Object.keys(nodes).forEach(function (id) {
      (nodes[id].el.getAttribute("data-from") || "").split(" ").forEach(function (from) {
        if (!nodes[from]) return;
        nodes[id].into.push(from);
        nodes[from].out.push(id);
        edges.push({ from: from, to: id, path: null });
      });
    });
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "kg-lines");
    // the lines pass behind the names: a mask takes them out where words stand
    var run = document.createElementNS(NS, "g"), mask = document.createElementNS(NS, "mask"), page = document.createElementNS(NS, "rect"), gaps = {};
    mask.id = "kg-behind";
    mask.setAttribute("maskUnits", "userSpaceOnUse");
    page.setAttribute("fill", "#fff");
    mask.appendChild(page);
    Object.keys(nodes).forEach(function (id) { gaps[id] = mask.appendChild(document.createElementNS(NS, "rect")); gaps[id].setAttribute("rx", 7); });
    run.setAttribute("mask", "url(#kg-behind)");
    edges.forEach(function (e) { e.path = document.createElementNS(NS, "path"); e.path.setAttribute("pathLength", 1); run.appendChild(e.path); });
    svg.appendChild(mask);
    svg.appendChild(run);
    lanes.appendChild(svg);
    function size(rect, x, y, w, h) { rect.setAttribute("x", x.toFixed(1)); rect.setAttribute("y", y.toFixed(1)); rect.setAttribute("width", w.toFixed(1)); rect.setAttribute("height", h.toFixed(1)); }
    // every curve leaves its dot to the right and arrives from the left
    function draw() {
      var box = lanes.getBoundingClientRect();
      if (window.getComputedStyle(svg).display === "none") return;
      var at = {};
      Object.keys(nodes).forEach(function (id) {
        var r = $("i", nodes[id].el).getBoundingClientRect();
        at[id] = [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2];
        var t = $(".kn-t", nodes[id].el).getBoundingClientRect();
        size(gaps[id], t.left - box.left - 5, t.top - box.top - 1, t.width + 10, t.height + 3);
      });
      size(mask, 0, 0, box.width, box.height);
      size(page, 0, 0, box.width, box.height);
      svg.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
      edges.forEach(function (e) {
        var a = at[e.from], b = at[e.to], dx = Math.max(24, (b[0] - a[0]) * 0.5);
        e.path.setAttribute("d", "M" + a[0].toFixed(1) + " " + a[1].toFixed(1) + "C" + (a[0] + dx).toFixed(1) + " " + a[1].toFixed(1) + " " + (b[0] - dx).toFixed(1) + " " + b[1].toFixed(1) + " " + b[0].toFixed(1) + " " + b[1].toFixed(1));
      });
    }
    function list(ids) {
      var names = ids.map(function (id) { return words($(".kn-t", nodes[id].el)); });
      if (zh()) return names.map(function (n) { return "「" + n + "」"; }).join("");
      return names.length < 2 ? names.join("") : names.slice(0, -1).join("; ") + " and " + names[names.length - 1];
    }
    function sentence(id) {
      var n = nodes[id], parts = [];
      if (zh()) {
        if (n.into.length) parts.push("前面铺垫的是" + list(n.into));
        if (n.out.length) parts.push("往后有助于" + list(n.out));
        return parts.join("，") + "。";
      }
      if (n.into.length) parts.push("Helped by " + list(n.into) + ".");
      if (n.out.length) parts.push("Helps with " + list(n.out) + ".");
      return parts.join(" ");
    }
    function light(id) {
      var n = id && nodes[id];
      if (n) graph.setAttribute("data-lit", ""); else graph.removeAttribute("data-lit");
      Object.keys(nodes).forEach(function (k) {
        var near = n && (k === id ? "self" : n.into.indexOf(k) >= 0 ? "in" : n.out.indexOf(k) >= 0 ? "out" : "");
        if (near) nodes[k].el.setAttribute("data-near", near); else nodes[k].el.removeAttribute("data-near");
      });
      edges.forEach(function (e) { e.path.setAttribute("class", n && (e.from === id || e.to === id) ? "on" : ""); });
    }
    // the lines of one point, and the sentence that says what they mean
    function show(id) {
      light(id);
      say.hidden = !id;
      if (!id) return;
      say.textContent = "";
      var b = document.createElement("b");
      b.textContent = words($(".kn-t", nodes[id].el));
      say.appendChild(b);
      say.appendChild(document.createTextNode(sentence(id)));
    }
    function choose(id) {
      if (chosen) nodes[chosen].el.removeAttribute("aria-pressed");
      chosen = id;
      if (id) nodes[id].el.setAttribute("aria-pressed", "true");
      show(id);
    }
    Object.keys(nodes).forEach(function (id) {
      var el = nodes[id].el;
      el.addEventListener("click", function () { choose(chosen === id ? null : id); });
      // a mouse passing over shows a point; a click keeps it
      el.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") show(id); });
      el.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") show(chosen); });
    });
    graph.addEventListener("keydown", function (e) { if (e.key === "Escape" && chosen) choose(null); });
    choose(graph.getAttribute("data-first"));
    draw();
    if ("ResizeObserver" in window) new ResizeObserver(draw).observe(lanes); else window.addEventListener("resize", draw);
    document.addEventListener("langchange", function () { choose(chosen); setTimeout(draw, 60); });
  })();

  /* ------------------------------------------------------------ §3: the dimension being read lights its sentence */
  (function () {
    var lens = $("[data-lens]");
    if (!lens) return;
    var rows = Array.prototype.slice.call(lens.querySelectorAll(".dims > li"));
    var parts = Array.prototype.slice.call(lens.querySelectorAll(".lr"));
    var on = null, held = null;
    rows.forEach(function (row) {
      var b = toButton($(".d-name", row));
      b.addEventListener("click", function () { hold(row.getAttribute("data-dim")); });
      b.addEventListener("focus", function () { hold(row.getAttribute("data-dim")); });
      row.addEventListener("click", function () { if (!String(window.getSelection())) hold(row.getAttribute("data-dim")); });
    });
    parts.forEach(function (p) { p.addEventListener("click", function () { if (!String(window.getSelection())) hold(p.getAttribute("data-dim")); }); });
    lens.setAttribute("data-on", "");
    function light(key) {
      if (key === on) return;
      on = key;
      rows.concat(parts).forEach(function (el) { el.classList.toggle("is-on", el.getAttribute("data-dim") === key); });
      rows.forEach(function (row) { $(".d-name", row).setAttribute("aria-pressed", String(row.getAttribute("data-dim") === key)); });
    }
    // a click stays until the page has moved on by a third of the window
    function hold(key) { held = window.scrollY; light(key); }
    var tick = false;
    function read() {
      tick = false;
      if (held !== null && Math.abs(window.scrollY - held) < window.innerHeight / 3) return;
      held = null;
      var line = window.innerHeight * 0.42, best = null, near = Infinity;
      rows.forEach(function (row) {
        var r = row.getBoundingClientRect(), d = Math.abs((r.top + r.bottom) / 2 - line);
        if (d < near) { near = d; best = row; }
      });
      if (best) light(best.getAttribute("data-dim"));
    }
    window.addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(read); } }, { passive: true });
    read();
  })();

  /* ------------------------------------------------------------ a figure as wide as the page passes over the contents list */
  (function () {
    var toc = $(".essay-toc"), wide = document.querySelectorAll(".fig-span");
    if (!toc || !wide.length) return;
    var tick = false, t = null;
    function read() {
      tick = false;
      var a = toc.getBoundingClientRect(), over = false;
      each(wide, function (f) { var r = f.getBoundingClientRect(); if (r.top < a.bottom + 12 && r.bottom > a.top - 12 && r.left < a.right) over = true; });
      clearTimeout(t);
      if (over) toc.setAttribute("data-under", ""); else t = setTimeout(function () { toc.removeAttribute("data-under"); }, 60);
    }
    window.addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(read); } }, { passive: true });
    window.addEventListener("resize", read);
    read();
  })();
})();
