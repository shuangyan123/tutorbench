/* global document, IntersectionObserver, location, URL, URLSearchParams, window */
// The Archive's few controls (archive pages only): the postcard carousel and the strata on the home
// page, the shelf filter on the open questions, the search and filters of the register, and
// opening a question when a link points at it. Every page reads in full without this script: the
// postcards are links, the months are a list, and the lists are already on the page.
(function () {
  "use strict";
  var root = document.documentElement;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };

  // ------------------------------------------------------------ a link opens what it points at: an open question, or a folded part of a record
  function byHash(hash) {
    if (!hash || hash.length < 2) return null;
    try { return document.getElementById(decodeURIComponent(hash.slice(1))); } catch { return null; }
  }
  function reveal(target) {
    if (!target) return false;
    var shut = false;
    for (var el = target; el; el = el.parentElement) {
      if (el.tagName === "DETAILS" && !el.open) { el.hidden = false; el.open = true; shut = true; }
    }
    return shut;
  }
  function openTarget() {
    var target = byHash(location.hash);
    // a target inside a part that was shut is scrolled to once the part is open
    if (reveal(target) && target.tagName !== "DETAILS") target.scrollIntoView();
  }
  openTarget();
  window.addEventListener("hashchange", openTarget);
  // a link to where the page already is fires no hashchange: open the part before the browser scrolls
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) reveal(byHash(a.getAttribute("href")));
  });

  // ------------------------------------------------------------ a record's folded parts: open or close every part at once
  var parts = document.querySelectorAll(".ax-part");
  var all = document.querySelector("[data-parts-all]");
  if (parts.length && all) {
    var sync = function () {
      all.setAttribute("aria-expanded", Array.prototype.every.call(parts, function (d) { return d.open; }) ? "true" : "false");
    };
    all.hidden = false;
    all.addEventListener("click", function () {
      var open = all.getAttribute("aria-expanded") !== "true";
      Array.prototype.forEach.call(parts, function (d) { d.open = open; });
      sync();
    });
    document.addEventListener("toggle", function (e) { if (e.target.classList && e.target.classList.contains("ax-part")) sync(); }, true);
    // a printed record holds every part
    window.addEventListener("beforeprint", function () { Array.prototype.forEach.call(parts, function (d) { d.open = true; }); sync(); });
  }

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
  var thisScript = document.currentScript;

  // ------------------------------------------------------------ the carousel: the postcards turn on an arc, one shelf in sight at a time; the card in front is chosen
  var ring = document.querySelector(".ax-ring");
  var pick = document.querySelector(".ax-pick");
  if (ring && pick) (function () {
    var spin = ring.querySelector(".ax-spin");
    var list = ring.querySelector(".ax-pcs");
    var pcs = Array.prototype.slice.call(list.querySelectorAll(".ax-pc"));   // the postcards
    var links = pcs.map(function (b) { return b.firstElementChild; });
    var side = document.querySelector(".ax-carousel .ax-side");
    var cards = {};
    Array.prototype.forEach.call(pick.querySelectorAll(".ax-card"), function (c) { cards[c.getAttribute("data-for")] = c; });
    var live = pick.querySelector(".ax-cards");
    var pos = pick.querySelector(".ax-pos");
    var prev = pick.querySelector('[data-step="-1"]');
    var next = pick.querySelector('[data-step="1"]');
    var play = pick.querySelector(".ax-play");
    var shelves = side ? Array.prototype.slice.call(side.querySelectorAll(".ax-idx button")) : [];   // the index of shelves
    var firsts = shelves.map(function (b) { return Number(b.getAttribute("data-first")); });
    var narrow = window.matchMedia("(max-width: 680px)");
    var N = pcs.length;
    var STEP = 26;     // degrees between two cards on the arc
    var P = N * STEP;  // a full turn through every card
    var current = -1;
    var angle = 0;     // the arc's own turn, in degrees (drag, keys, buttons, the turning by itself)
    var scrollA = 0;   // and the turn the page's scroll adds while the arc is held: card i is in front when
                       // angle + scrollA is -i * STEP
    // the shelves: the first and last card of each, and each card's shelf
    var ranges = firsts.length ? firsts.map(function (f, k) { return [f, (k + 1 < firsts.length ? firsts[k + 1] : N) - 1]; }) : [[0, N - 1]];
    var shelfOf = pcs.map(function (pc, i) { var on = 0; ranges.forEach(function (r, k) { if (r[0] <= i) on = k; }); return on; });
    var K = 0.1;       // degrees of turn for a pixel of drag
    var anim = 0;
    var opened = 0;
    if (!N || !spin) return;
    ring.classList.add("live");
    pick.hidden = false;
    if (side) side.hidden = false;
    links.forEach(function (a) { a.setAttribute("tabindex", "-1"); a.setAttribute("draggable", "false"); });

    function wrap(i) { return ((i % N) + N) % N; }
    function id(i) { return links[i].getAttribute("data-id"); }
    function take(i) {
      i = wrap(i);
      if (i === current) return;
      if (current >= 0) {
        pcs[current].classList.remove("on");
        links[current].setAttribute("tabindex", "-1");
        cards[id(current)].hidden = true;
      }
      current = i;
      list.style.setProperty("--c", String(i));
      pcs[i].classList.add("on");
      links[i].setAttribute("tabindex", "0");
      cards[id(i)].hidden = false;
      pos.textContent = (i + 1) + " / " + N;
      var on = 0;
      firsts.forEach(function (f, k) { if (f <= i) on = k; });
      shelves.forEach(function (b, k) { b.setAttribute("aria-pressed", k === on ? "true" : "false"); });
    }
    // each card's place on the arc: how many cards it is from the front (the shorter way round), and how
    // far it is in sight: the card in front and two either side, of the front card's shelf only; between
    // two shelves, one gives way to the other
    function round(x, y) { var d = Math.abs(x - y) % N; return Math.min(d, N - d); }
    function place() {
      var f = -(angle + scrollA) / STEP;
      var fw = ((f % N) + N) % N;
      pcs.forEach(function (pc, i) {
        var d = i - f;
        d -= N * Math.round(d / N);
        var r = ranges[shelfOf[i]];
        var away = fw >= r[0] - 0.0001 && fw <= r[1] + 0.0001 ? 0 : Math.min(round(fw, r[0]), round(fw, r[1]));
        var o = Math.max(0, Math.min(1, (2.6 - Math.abs(d)) / 0.6)) * Math.max(0, 1 - away);
        pc.style.setProperty("--d", d.toFixed(3));
        pc.style.setProperty("--k", Math.abs(d).toFixed(2));
        pc.style.setProperty("--q", Math.min(2, Math.abs(d)).toFixed(3));
        pc.style.setProperty("--o", o.toFixed(3));
        pc.classList.toggle("out", o < 0.01);
      });
    }
    function setAngle(a) { angle = a; spin.style.setProperty("--a", (a + scrollA).toFixed(2) + "deg"); place(); }
    function frontOf(a) { return wrap(Math.round(-(a + scrollA) / STEP)); }
    function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function animateTo(a, ms) {
      if (anim) window.cancelAnimationFrame(anim);
      anim = 0;
      if (!ms || reduce.matches) { setAngle(a); return; }
      var from = angle, t0 = 0;
      function frame(now) {
        if (!t0) t0 = now;
        var t = Math.min(1, (now - t0) / ms);
        setAngle(from + (a - from) * ease(t));
        anim = t < 1 ? window.requestAnimationFrame(frame) : 0;
      }
      anim = window.requestAnimationFrame(frame);
    }
    // turn the shortest way round to card i
    function turnTo(i, ms) {
      i = wrap(i);
      take(i);
      var d = (-i * STEP - angle - scrollA) % P;
      d = ((d % P) + 1.5 * P) % P - P / 2;
      animateTo(angle + d, ms === undefined ? 900 : ms);
    }

    // the arc's size follows its column: the card in front about 320 px tall on a wide screen, smaller
    // where the two cards either side would not fit; on a phone the outer ones go past the edges
    function size() {
      place();
      var w = ring.clientWidth;
      var s = narrow.matches ? Math.max(0.62, Math.min(0.95, w / 420)) : Math.max(0.7, Math.min(1.2, w / 800));
      var R = 435 * s;
      K = 180 / (Math.PI * R * 0.9);
      list.style.setProperty("--step", STEP + "deg");
      ring.style.setProperty("--s", s.toFixed(3));
      ring.style.setProperty("--r", R.toFixed(1) + "px");
      // measure the opened arc, held still, and fit the box round the cards in sight
      ring.classList.add("measure");
      var e = spin.style.getPropertyValue("--e");
      spin.style.setProperty("--e", "1");
      var box = ring.getBoundingClientRect(), mid = box.top + box.height / 2, top = Infinity, bottom = -Infinity;
      var dy = parseFloat(ring.style.getPropertyValue("--dy")) || 0;
      pcs.forEach(function (pc) {
        if (pc.classList.contains("out")) return;
        var b = pc.getBoundingClientRect();
        if (b.top < top) top = b.top;
        if (b.bottom > bottom) bottom = b.bottom;
      });
      var pad = 20 * s + 16;   // the paper round the face, and room for a lifted card
      var under = ring.classList.contains("gl") ? 28 : 0;   // and, drawn as paper, for the shadows on the ground
      ring.style.setProperty("--ring-h", Math.round(bottom - top + 2 * pad + under) + "px");
      ring.style.setProperty("--dy", (dy - ((top + bottom) / 2 - mid) - under / 2).toFixed(1) + "px");
      if (e) spin.style.setProperty("--e", e); else spin.style.removeProperty("--e");
      void ring.offsetHeight;
      ring.classList.remove("measure");
    }

    // as the arc comes into view it fans out from a stack. On a wide screen, with motion, the carousel is
    // held on screen for a run of scrolling (.ax-pin): the first part opens it, the rest turns it a few
    // cards on; then the page moves on
    var pin = ring.closest(".ax-pin");
    var carousel = ring.closest(".ax-carousel") || ring.parentNode;
    var tall = window.matchMedia("(min-width: 681px) and (min-height: 560px)");
    var held = false, run = 0, pinTop = 0;
    var TURN = Math.max(3, Math.round(N / 4)) * STEP;
    function hold() {
      held = !!pin && tall.matches && !reduce.matches;
      if (!pin) return;
      pin.classList.toggle("live", held);
      if (!held) { scrollA = 0; setAngle(angle); return; }
      var vh = window.innerHeight;
      var h = carousel.offsetHeight;
      var bar = parseFloat(window.getComputedStyle(root).getPropertyValue("--bar-h")) || 60;
      pinTop = Math.round(Math.max(bar + 16, (vh - h) / 2));
      run = Math.round(vh * 1.5);
      pin.style.setProperty("--stage-h", (h + 40) + "px");
      pin.style.setProperty("--pin-top", pinTop + "px");
      pin.style.setProperty("--run", run + "px");
    }
    function smooth(t) { return t * t * (3 - 2 * t); }
    var openFrame = 0;
    function open() {
      openFrame = 0;
      var e = 1;
      if (held) {
        var p = Math.max(0, Math.min(1, (pinTop - pin.getBoundingClientRect().top) / run));
        e = inside ? 1 : 1 - Math.pow(1 - Math.min(1, p / 0.4), 3);   // focus inside opens it at once
        scrollA = -smooth(Math.max(0, (p - 0.4) / 0.6)) * TURN;
        setAngle(angle);
        if (!anim && !dragging) take(frontOf(angle));
      } else if (!reduce.matches && !inside) {
        var r = ring.getBoundingClientRect();
        var vh = window.innerHeight;
        var t = Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.42 + r.height / 2)));
        e = 1 - Math.pow(1 - t, 3);
      }
      opened = e;
      spin.style.setProperty("--e", e.toFixed(3));
    }
    // when the scroll stops between two cards, the nearer one comes to the front
    var lastScroll = 0, settle = 0;
    function scrolled() {
      lastScroll = Date.now();
      if (!openFrame) openFrame = window.requestAnimationFrame(open);
      if (!held) return;
      window.clearTimeout(settle);
      settle = window.setTimeout(function () {
        var f = (angle + scrollA) / STEP;
        if (!anim && !dragging && Math.abs(f - Math.round(f)) > 0.01) turnTo(frontOf(angle), 450);
      }, 180);
    }

    // it turns by itself, one card at a time, while it is in view and nobody is using it; any use stops it
    var auto = !reduce.matches;
    var seen = false, over = false, inside = false;
    function label(en, zh) {
      play.setAttribute("data-aria-label-en", en);
      play.setAttribute("data-aria-label-zh", zh);
      play.setAttribute("aria-label", window.document.documentElement.getAttribute("data-lang") === "zh" ? zh : en);
    }
    function stopAuto() {
      if (!auto) return;
      auto = false;
      play.classList.add("stopped");
      label("Turn the cards", "转动卡片");
      live.setAttribute("aria-live", "polite");
    }
    function startAuto() {
      auto = true;
      play.classList.remove("stopped");
      label("Stop turning", "停止转动");
      live.setAttribute("aria-live", "off");
    }
    function tick() {
      window.setTimeout(tick, 3400);
      if (auto && seen && !over && !inside && opened > 0.99 && !document.hidden && !dragging && Date.now() - lastScroll > 1500) turnTo(current + 1, 1100);
    }
    play.addEventListener("click", function () { if (auto) stopAuto(); else { startAuto(); turnTo(current + 1, 1100); } });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) { seen = entries[0].isIntersecting; }, { threshold: 0.6 }).observe(ring);
    } else seen = true;
    ring.addEventListener("pointerenter", function (event) { if (event.pointerType === "mouse") over = true; });
    ring.addEventListener("pointerleave", function () { over = false; });
    carousel.addEventListener("focusin", function () { inside = true; open(); });
    carousel.addEventListener("focusout", function (event) { if (!carousel.contains(event.relatedTarget)) { inside = false; open(); } });

    // dragging turns the ring under the pointer; let go and it coasts to the nearest card
    var start = null, dragging = false, dragged = false, vx = 0, lastX = 0, lastT = 0;
    ring.addEventListener("pointerdown", function (event) {
      if (event.button !== 0) return;
      if (anim) { window.cancelAnimationFrame(anim); anim = 0; }
      start = { x: event.clientX, y: event.clientY, a: angle, id: event.pointerId };
      dragging = false; dragged = false; vx = 0; lastX = event.clientX; lastT = event.timeStamp;
    });
    ring.addEventListener("pointermove", function (event) {
      if (!start || event.pointerId !== start.id) return;
      var dx = event.clientX - start.x;
      if (!dragging) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
        dragging = dragged = true;
        stopAuto();
        ring.classList.add("drag");
        try { ring.setPointerCapture(event.pointerId); } catch { /* the pointer is gone */ }
      }
      var dt = Math.max(1, event.timeStamp - lastT);
      vx = 0.8 * ((event.clientX - lastX) / dt) + 0.2 * vx;
      lastX = event.clientX; lastT = event.timeStamp;
      setAngle(start.a + dx * K);
      take(frontOf(angle));
    });
    function release() {
      if (!start) return;
      start = null;
      if (!dragging) return;
      dragging = false;
      ring.classList.remove("drag");
      turnTo(frontOf(angle + vx * 260 * K), 700);
    }
    ring.addEventListener("pointerup", release);
    ring.addEventListener("pointercancel", release);

    // a click turns a card to the front; a click on the card in front opens it
    var pressed = false;
    ring.addEventListener("pointerdown", function () { pressed = true; }, true);
    window.addEventListener("pointerup", function () { window.setTimeout(function () { pressed = false; }, 0); });
    links.forEach(function (a, i) {
      a.addEventListener("click", function (event) {
        if (dragged) { event.preventDefault(); dragged = false; return; }
        if (i !== current) { event.preventDefault(); stopAuto(); turnTo(i); }
      });
      a.addEventListener("focus", function () { if (!pressed && i !== current) turnTo(i); });
    });
    list.addEventListener("keydown", function (event) {
      var to = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: N - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      stopAuto();
      turnTo(to);
      links[current].focus({ preventScroll: true });
    });
    // a sideways swipe on a trackpad turns it too
    var wheelEnd = 0;
    ring.addEventListener("wheel", function (event) {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      stopAuto();
      if (anim) { window.cancelAnimationFrame(anim); anim = 0; }
      setAngle(angle - event.deltaX * K);
      take(frontOf(angle));
      window.clearTimeout(wheelEnd);
      wheelEnd = window.setTimeout(function () { turnTo(frontOf(angle), 500); }, 140);
    }, { passive: false });
    shelves.forEach(function (b, k) { b.addEventListener("click", function () { stopAuto(); turnTo(firsts[k]); }); });
    prev.addEventListener("click", function () { stopAuto(); turnTo(current - 1); });
    next.addEventListener("click", function () { stopAuto(); turnTo(current + 1); });

    function motion() {
      play.hidden = reduce.matches;
      if (reduce.matches) stopAuto();
      hold();
      open();
    }
    size();
    turnTo(0, 0);
    motion();
    window.setTimeout(tick, 2600);
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("resize", function () { size(); hold(); open(); });
    ring.addEventListener("paper", function () { size(); hold(); open(); });
    if (tall.addEventListener) tall.addEventListener("change", function () { hold(); open(); });
    if (reduce.addEventListener) reduce.addEventListener("change", motion);

    // where WebGL 2 works, archive-gl.js draws these same cards as paper, with light and shadow; the
    // cards here stay the links, and stay in sight wherever it does not run (?gl=0 keeps them)
    if (window.WebGL2RenderingContext && thisScript && thisScript.src && !/[?&]gl=0(&|$)/.test(location.search)) {
      var paper = document.createElement("script");
      paper.src = new URL("archive-gl.js", thisScript.src).href;
      paper.async = true;
      document.head.appendChild(paper);
    }
  })();

  // ------------------------------------------------------------ the strata: each month has its own layer, level with it; the month at the middle of the screen is lit
  var dig = document.querySelector(".ax-dig");
  if (dig && "IntersectionObserver" in window) (function () {
    var months = Array.prototype.slice.call(dig.querySelectorAll(".ax-month"));
    if (!months.length) return;
    function at(i) { months.forEach(function (m, n) { m.classList.toggle("on", n === i); }); }
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { if (entry.isIntersecting) at(months.indexOf(entry.target)); });
    }, { rootMargin: "-50% 0px -50% 0px" });
    months.forEach(function (m) { seen.observe(m); });
    dig.classList.add("live");
    at(0);
  })();

  // the address keeps a page's filters, so a reload or a shared link shows the same list (defaults stay out of it)
  function keepInAddress(values) {
    if (!window.history || !window.history.replaceState) return;
    var params = new URLSearchParams(location.search);
    Object.keys(values).forEach(function (key) { if (values[key]) params.set(key, values[key]); else params.delete(key); });
    var query = params.toString();
    window.history.replaceState(window.history.state, "", location.pathname + (query ? "?" + query : "") + location.hash);
  }
  var asked = new URLSearchParams(location.search);

  // ------------------------------------------------------------ open questions: filter by shelf; the count says how many are shown
  var shelfButtons = Array.prototype.slice.call(document.querySelectorAll(".ax-filter button[data-shelf]"));
  var questionCounts = document.querySelectorAll("[data-qn]");
  function showShelf(shelf) {
    var shown = 0;
    shelfButtons.forEach(function (other) { other.setAttribute("aria-pressed", other.getAttribute("data-shelf") === shelf ? "true" : "false"); });
    Array.prototype.forEach.call(document.querySelectorAll(".ax-q"), function (entry) {
      entry.hidden = shelf !== "" && (" " + entry.getAttribute("data-shelves") + " ").indexOf(" " + shelf + " ") < 0;
      if (!entry.hidden) shown += 1;
    });
    Array.prototype.forEach.call(questionCounts, function (n) { n.textContent = String(shown); });
    keepInAddress({ shelf: shelf });
  }
  shelfButtons.forEach(function (button) {
    button.addEventListener("click", function () { showShelf(button.getAttribute("data-shelf")); });
  });
  if (shelfButtons.length && asked.get("shelf") && shelfButtons.some(function (b) { return b.getAttribute("data-shelf") === asked.get("shelf"); })) showShelf(asked.get("shelf"));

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
    keepInAddress({ q: search.value.trim(), type: type.value, shelf: shelf.value, order: order.value === "type" ? "" : order.value });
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
  // a filter in the address (a reload, a shared link) is set before the first run; an unknown value is ignored
  function choose(select, value) { if (value && Array.prototype.some.call(select.options, function (o) { return o.value === value; })) select.value = value; }
  if (asked.get("q")) search.value = asked.get("q");
  choose(type, asked.get("type"));
  choose(shelf, asked.get("shelf"));
  choose(order, asked.get("order"));
  if (search.value || type.value || shelf.value || order.value !== "type") run();

  // the toolbar stays on screen while the list scrolls under it: a row reached with Tab stops below it, not behind it
  var tools = document.querySelector(".b-tools");
  function toolsHeight() {
    var held = tools && window.getComputedStyle(tools).position === "sticky";
    root.style.setProperty("--tools-h", held ? tools.offsetHeight + "px" : "0px");
  }
  toolsHeight();
  window.addEventListener("resize", toolsHeight);
  document.addEventListener("langchange", toolsHeight);
})();
