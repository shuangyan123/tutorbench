/* global document, IntersectionObserver, location, window */
// The Archive's few controls (archive pages only): the postcard ledge and the strata shaft on the
// home page, the shelf filter on the open questions, the search and filters of the register, and
// opening a question when a link points at it. Every page reads in full without this script: the
// postcards are links, the months are a list, and the lists are already on the page.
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
    Array.prototype.forEach.call(document.querySelectorAll(".ax [data-aria-label-en]"), function (el) {
      el.setAttribute("aria-label", el.getAttribute("data-aria-label-" + lang));
    });
  }
  hints();
  document.addEventListener("langchange", hints);

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ------------------------------------------------------------ the ledge: slide along it; the card at the middle is lifted out
  var board = document.querySelector(".ax-board");
  var pick = document.querySelector(".ax-pick");
  if (board && pick) (function () {
    var pcs = Array.prototype.slice.call(board.querySelectorAll(".ax-pc"));   // the postcards
    var links = pcs.map(function (b) { return b.firstElementChild; });
    var cards = {};
    Array.prototype.forEach.call(pick.querySelectorAll(".ax-card"), function (c) { cards[c.getAttribute("data-for")] = c; });
    var pos = pick.querySelector(".ax-pos");
    var prev = pick.querySelector('[data-step="-1"]');
    var next = pick.querySelector('[data-step="1"]');
    var shelves = Array.prototype.slice.call(pick.querySelectorAll(".ax-idx button"));   // the index of shelves
    var firsts = shelves.map(function (b) { return Number(b.getAttribute("data-first")); });
    var current = -1;
    var settling = 0;   // while the row glides to a chosen card, the cards it passes are not lifted
    if (!pcs.length) return;
    board.classList.add("live");
    pick.hidden = false;
    links.forEach(function (a) { a.setAttribute("tabindex", "-1"); a.setAttribute("draggable", "false"); });

    function id(i) { return links[i].getAttribute("data-id"); }
    function take(i) {
      i = Math.max(0, Math.min(pcs.length - 1, i));
      if (i === current) return i;
      if (current >= 0) {
        pcs[current].classList.remove("on");
        links[current].setAttribute("tabindex", "-1");
        cards[id(current)].hidden = true;
      }
      current = i;
      pcs[i].classList.add("on");
      links[i].setAttribute("tabindex", "0");
      cards[id(i)].hidden = false;
      pos.textContent = (i + 1) + " / " + pcs.length;
      prev.disabled = i === 0;
      next.disabled = i === pcs.length - 1;
      var on = 0;
      firsts.forEach(function (f, k) { if (f <= i) on = k; });
      shelves.forEach(function (b, k) { b.setAttribute("aria-pressed", k === on ? "true" : "false"); });
      return i;
    }
    function offsetOf(i) {
      var b = pcs[i].getBoundingClientRect();
      var r = board.getBoundingClientRect();
      return board.scrollLeft + (b.left + b.width / 2) - (r.left + board.clientWidth / 2);
    }
    function glide(i, instant) {
      take(i);
      settling = Date.now() + (instant || reduce.matches ? 0 : 700);
      board.scrollTo({ left: offsetOf(current), behavior: instant || reduce.matches ? "auto" : "smooth" });
    }
    function nearest() {
      var r = board.getBoundingClientRect();
      var mid = r.left + board.clientWidth / 2;
      var best = 0, gap = Infinity;
      pcs.forEach(function (b, i) {
        var q = b.getBoundingClientRect();
        var d = Math.abs(q.left + q.width / 2 - mid);
        if (d < gap) { gap = d; best = i; }
      });
      return best;
    }
    var frame = 0;
    board.addEventListener("scroll", function () {
      if (frame || Date.now() < settling) return;
      frame = window.requestAnimationFrame(function () { frame = 0; take(nearest()); });
    }, { passive: true });

    // a click lifts a card out; a click on the card that is out opens it. Focus from the keyboard
    // lifts a card too, but focus that comes with a press waits for the click.
    var dragged = false;
    var pressed = false;
    board.addEventListener("pointerdown", function () { pressed = true; }, true);
    links.forEach(function (a, i) {
      a.addEventListener("click", function (event) {
        pressed = false;
        if (dragged) { event.preventDefault(); return; }
        if (i !== current) { event.preventDefault(); glide(i); }
      });
      a.addEventListener("focus", function () { if (!pressed && i !== current) glide(i); });
    });
    window.addEventListener("pointerup", function () { window.setTimeout(function () { pressed = false; }, 0); });
    shelves.forEach(function (b, k) { b.addEventListener("click", function () { glide(firsts[k]); }); });
    prev.addEventListener("click", function () { glide(current - 1); });
    next.addEventListener("click", function () { glide(current + 1); });
    board.addEventListener("keydown", function (event) {
      var to = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: pcs.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      glide(to);
      links[current].focus({ preventScroll: true });
    });

    // with a mouse the shelf can be dragged as well as scrolled
    var start = null;
    board.addEventListener("pointerdown", function (event) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      start = { x: event.clientX, left: board.scrollLeft };
      dragged = false;
    });
    window.addEventListener("pointermove", function (event) {
      if (!start) return;
      var dx = event.clientX - start.x;
      if (!dragged && Math.abs(dx) > 5) { dragged = true; board.classList.add("drag"); }
      if (dragged) board.scrollLeft = start.left - dx;
    });
    window.addEventListener("pointerup", function () {
      if (!start) return;
      start = null;
      if (dragged) {
        board.classList.remove("drag");
        glide(nearest());
        window.setTimeout(function () { dragged = false; }, 0);
      }
    });

    // begin in the middle of the row, with cards on both sides
    glide(Math.floor((pcs.length - 1) / 2), true);
    window.addEventListener("resize", function () { glide(current, true); });

    // the shelf opens folded: the cards stand in a ring, like a rotary card file, and turn as the page
    // scrolls; then, while the stage holds still, they leave the ring one by one, the middle ones first,
    // and fly to their places on the ledge. Scrolling back folds them up again. Wide screens only, and
    // never when reduced motion is asked for; elsewhere the cards simply stand on the ledge.
    var unfold = board.parentNode.closest(".ax-unfold");
    var stage = unfold && unfold.querySelector(".ax-stage");
    var wide = window.matchMedia("(min-width: 900px)");
    if (!stage) return;
    var N = pcs.length, fly = null, flyers = [], lip = null, order = [], folded = false, tick = 0, last = -1;
    var RING_S = 0.7, RING_IN = 26, RING_TILT = -14, W = 266.4, H = 189;
    var air = null;   // the 3D space inside the fly layer
    function ease(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
    function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
    function on() {
      if (folded) return;
      folded = true;
      unfold.classList.add("fold");
      fly = document.createElement("div");
      fly.className = "ax-fly";
      fly.setAttribute("aria-hidden", "true");
      air = document.createElement("div");
      fly.appendChild(air);
      flyers = pcs.map(function (pc) {
        var c = document.createElement("div");      // a copy: the picture side in front, the written side behind
        c.className = pc.className.replace("ax-pc", "ax-fc");
        var back = pc.querySelector(".ax-pc-back");
        c.innerHTML = '<span class="sh"></span><span class="fr"></span><span class="bk">' + (back ? back.innerHTML : "") + "</span>";
        air.appendChild(c);
        return c;
      });
      lip = document.createElement("div");
      lip.className = "ax-fly-lip";
      air.appendChild(lip);
      stage.appendChild(fly);
      board.classList.add("folding");
      render();
    }
    function off() {
      if (!folded) return;
      folded = false;
      unfold.classList.remove("fold");
      unfold.style.removeProperty("--stage-h");
      board.classList.remove("folding");
      if (fly) fly.remove();
      fly = null; air = null; flyers = [];
      pcs.forEach(function (pc) { pc.style.opacity = ""; });
      pick.style.opacity = "";
    }
    function render() {
      tick = 0;
      if (!folded) return;
      var r = unfold.getBoundingClientRect();
      var run = Math.max(1, unfold.offsetHeight - stage.offsetHeight);
      var top = parseFloat(window.getComputedStyle(stage).top) || 0;
      var raw = (top - r.top) / run, p = clamp(raw);
      if ((r.bottom < 0 || r.top > window.innerHeight) && p === last) return;   // out of sight and settled
      last = p;
      var st = fly.getBoundingClientRect(), bd = board.getBoundingClientRect(), sg = stage.getBoundingClientRect();
      var ul = board.firstElementChild.getBoundingClientRect();
      var cx = sg.left + sg.width / 2 - st.left, cy = bd.top - st.top + 70;
      // where each card stands on the ledge, and the order they leave in: nearest the middle first
      var at = pcs.map(function (pc) {
        var q = pc.getBoundingClientRect();
        return { x: q.left - st.left, y: q.top - st.top - (pc.classList.contains("on") ? 16 : 0), t: parseFloat(pc.style.getPropertyValue("--t")) || 0, d: Math.abs(q.left + q.width / 2 - (bd.left + bd.width / 2)) };
      });
      // the far ones leave first, out of sight along the ledge, then the shelf fills in from the edges,
      // and the card at the middle lands last, where the ring was
      var half = bd.width / 2;
      order = at.map(function (a, i) { return i; }).sort(function (a, b) { return at[b].d - at[a].d; });
      var far = order.filter(function (i) { return at[i].d > half; }).length, near = N - far;
      var spin = raw * 150;
      air.style.perspectiveOrigin = cx + "px " + cy + "px";
      var done = true;
      order.forEach(function (i, k) {
        var s0 = k < far ? 0.03 + 0.17 * k / Math.max(1, far - 1) : 0.22 + 0.5 * (k - far) / Math.max(1, near - 1);
        var u = clamp((p - s0) / 0.26), e = ease(u);
        var c = flyers[i], a = at[i];
        if (u >= 1) { c.style.display = "none"; pcs[i].style.opacity = ""; return; }
        done = false;
        c.style.display = "";
        pcs[i].style.opacity = "0";   // not visibility: the real card stays a link for screen readers
        var th = i * 360 / N + spin;
        var end = Math.round(th / 360) * 360;
        var X = (cx - W / 2) + (a.x - (cx - W / 2)) * e;
        var Y = (cy - H / 2) + (a.y - (cy - H / 2)) * e - 110 * Math.sin(Math.PI * e);
        var Z = 240 * Math.sin(Math.PI * e);
        var A = RING_TILT * (1 - e), B = th + (end - th) * e, D = (RING_IN + W * RING_S / 2) * (1 - e);
        var S = RING_S + (1 - RING_S) * e, T = a.t * e;
        c.style.transform = "translate3d(" + X.toFixed(1) + "px," + Y.toFixed(1) + "px," + Z.toFixed(1) + "px) rotateX(" + A.toFixed(2) + "deg) rotateY(" + B.toFixed(2) + "deg) translateX(" + D.toFixed(1) + "px) rotateZ(" + T.toFixed(2) + "deg) scale(" + S.toFixed(3) + ")";
        c.firstElementChild.style.opacity = clamp((u - 0.8) / 0.2).toFixed(2);   // its shadow on the wall comes as it lands
      });
      // the ledge's lip, drawn again in front of the cards in the air, so a card lands behind it
      lip.style.cssText = "left:" + (bd.left - st.left) + "px;width:" + bd.width + "px;top:" + (ul.top - st.top) + "px;background-position-x:" + (ul.left - bd.left) + "px";
      fly.style.display = done ? "none" : "";
      board.classList.toggle("folding", !done);
      pick.style.opacity = (0.15 + 0.85 * clamp((p - 0.8) / 0.2)).toFixed(2);
    }
    // tabbing into the shelf while it is still folded: finish the unfold, so the focused card shows
    board.addEventListener("focusin", function () {
      if (!folded || last >= 1) return;
      var top = parseFloat(window.getComputedStyle(stage).top) || 0;
      var run = Math.max(1, unfold.offsetHeight - stage.offsetHeight);
      window.scrollTo({ top: unfold.getBoundingClientRect().top + window.scrollY - top + run, behavior: "instant" });
    });
    function want() { last = -1; if (wide.matches && !reduce.matches) { on(); unfold.style.setProperty("--stage-h", stage.offsetHeight + "px"); } else off(); }
    want();
    window.addEventListener("scroll", function () { if (folded && !tick) tick = window.requestAnimationFrame(render); }, { passive: true });
    window.addEventListener("resize", function () { want(); if (folded && !tick) tick = window.requestAnimationFrame(render); });
    if (reduce.addEventListener) reduce.addEventListener("change", want);
  })();

  // ------------------------------------------------------------ the strata: the shaft steps down one layer a month
  var dig = document.querySelector(".ax-dig");
  if (dig && "IntersectionObserver" in window) (function () {
    var months = Array.prototype.slice.call(dig.querySelectorAll(".ax-month"));
    var layers = Array.prototype.slice.call(dig.querySelectorAll(".ax-shaft .ax-ly"));
    var col = dig.querySelector(".ax-shaft .ax-col");
    var win = dig.querySelector(".ax-shaft .ax-win");
    var depth = dig.querySelectorAll("[data-d]");
    var current = 0;
    if (!months.length || months.length !== layers.length) return;

    function place() {
      var ly = layers[current];
      var y = ly.offsetTop + ly.offsetHeight / 2 - win.clientHeight / 2;
      y = Math.max(0, Math.min(y, col.offsetHeight - win.clientHeight));
      col.style.transform = "translateY(" + (-y).toFixed(1) + "px)";
    }
    function at(i) {
      current = i;
      months.forEach(function (m, n) { m.classList.toggle("on", n === i); });
      layers.forEach(function (l, n) { l.classList.toggle("on", n === i); });
      Array.prototype.forEach.call(depth, function (d) { d.textContent = String(i + 1); });
      place();
    }
    // the month crossing the middle of the screen is the one the shaft shows
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) at(months.indexOf(entry.target));
      });
    }, { rootMargin: "-50% 0px -50% 0px" });
    months.forEach(function (m) { seen.observe(m); });
    window.addEventListener("resize", place);
    dig.classList.add("live");
    at(0);
  })();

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
