/* global document, IntersectionObserver, location, URL, URLSearchParams, window */
// The Archive's few controls (archive pages only): the postcard carousel and the strata on the home
// page, the shelf filter on the open questions, the search and filters of the register, and
// opening a question when a link points at it. Every page reads in full without this script: the
// postcards are links, the months are a list, and the lists are already on the page.
(function () {
  "use strict";
  var root = document.documentElement;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  // how much larger than drawn the page stands: spectrum.css lets it grow with a large window
  var grown = function () { return parseFloat(window.getComputedStyle(root).fontSize) / 16 || 1; };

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
    var before = null;
    window.addEventListener("beforeprint", function () { before = Array.prototype.map.call(parts, function (d) { return d.open; }); Array.prototype.forEach.call(parts, function (d) { d.open = true; }); sync(); });
    // and afterwards the screen is as the reader left it
    window.addEventListener("afterprint", function () { if (before) Array.prototype.forEach.call(parts, function (d, i) { d.open = before[i]; }); before = null; sync(); });
  }

  // ------------------------------------------------------------ code: a link to lines of code opens them in place, as they were at the commit the record names; the way to GitHub stands beside them
  var codeAt = document.querySelector("main[data-code]");
  if (codeAt && window.fetch) (function () {
    var held = null, count = 0;
    function lines() {
      held = held || window.fetch(codeAt.getAttribute("data-code")).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
      return held;
    }
    function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
    function sheet(a, pin) {
      var last = pin.from + pin.lines.length - 1, z = zh();
      var fig = el("figure", "ax-code"), cap = el("figcaption"), pre = el("pre"), code = el("code");
      cap.appendChild(el("b", "", pin.path));
      cap.appendChild(el("span", "", z ? "第 " + (last === pin.from ? last : pin.from + "–" + last) + " 行 · 提交 " + pin.commit : (last === pin.from ? "line " + last : "lines " + pin.from + "–" + last) + " · commit " + pin.commit));
      var out = el("a", "", z ? "在 GitHub 上看" : "See it on GitHub");
      out.href = a.href; out.rel = "noopener"; out.setAttribute("data-out", "");
      cap.appendChild(out);
      pin.lines.forEach(function (text, i) {
        var row = el("span", "row");
        row.appendChild(el("i", "", String(pin.from + i)));
        row.appendChild(document.createTextNode(text + "\n"));
        code.appendChild(row);
      });
      pre.tabIndex = 0;
      pre.setAttribute("role", "region");
      pre.setAttribute("aria-label", pin.path);
      pre.appendChild(code);
      fig.appendChild(cap); fig.appendChild(pre);
      return fig;
    }
    // under the row of a table, at the end of a list's item, or after the paragraph
    function place(a, fig) {
      var row = a.closest("tr");
      if (row) {
        var wide = 0;
        Array.prototype.forEach.call(row.cells, function (c) { wide += c.colSpan; });
        var tr = el("tr", "ax-coderow"), td = el("td");
        td.colSpan = wide; td.appendChild(fig); tr.appendChild(td);
        row.parentNode.insertBefore(tr, row.nextSibling);
        return tr;
      }
      var li = a.closest("li");
      if (li) li.appendChild(fig);
      else { var p = a.closest("p, blockquote, figcaption, dd") || a; p.parentNode.insertBefore(fig, p.nextSibling); }
      return fig;
    }
    Array.prototype.forEach.call(codeAt.querySelectorAll("a[data-lines]"), function (a) {
      a.classList.add("ax-pinned");
      a.setAttribute("aria-expanded", "false");
    });
    codeAt.addEventListener("click", function (event) {
      var a = event.target.closest && event.target.closest("a.ax-pinned");
      if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      var open = a.axCode;
      if (open) { open.remove(); a.axCode = null; a.setAttribute("aria-expanded", "false"); return; }
      lines().then(function (all) {
        var pin = all[a.href];
        if (!pin) throw new Error("no lines");
        if (a.axCode) return;
        a.axCode = place(a, sheet(a, pin));
        a.axCode.id = "code-" + (count += 1);
        a.setAttribute("aria-controls", a.axCode.id);
        a.setAttribute("aria-expanded", "true");
      }).catch(function () { location.href = a.href; });
    });
  })();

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

  // ------------------------------------------------------------ the cover: over the core boxes the pointer carries a loupe, so the pencil on their labels can be read
  var cover = document.querySelector("[data-loupe]");
  if (cover && window.matchMedia("(hover: hover) and (pointer: fine)").matches) (function () {
    var pic = cover.querySelector("img");
    // the outline of the three boxes in the picture, as fractions of its width and height (the floor holds nothing to read)
    var BOXES = [[0.40, 0.235], [0.625, 0.21], [0.635, 0.12], [0.80, 0.10], [1.01, 0.18], [1.01, 0.79], [0.62, 0.945], [0.60, 0.80], [0.40, 0.32]];
    var ZOOM = 2.5;
    var lens = null, waiting = 0, last = null;
    // how the picture lies in the stage (object-fit: cover, and its object-position)
    function lie() {
      var W = cover.clientWidth, H = cover.clientHeight, w = pic.naturalWidth || 16, h = pic.naturalHeight || 9;
      var k = Math.max(W / w, H / h);
      var at = window.getComputedStyle(pic).objectPosition.split(" ").map(parseFloat);
      return { w: w * k, h: h * k, x: (W - w * k) * at[0] / 100, y: (H - h * k) * at[1] / 100 };
    }
    function inside(u, v) {
      var on = false;
      for (var i = 0, j = BOXES.length - 1; i < BOXES.length; j = i, i += 1) {
        var a = BOXES[i], b = BOXES[j];
        if ((a[1] > v) !== (b[1] > v) && u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0]) on = !on;
      }
      return on;
    }
    function draw() {
      waiting = 0;
      var box = cover.getBoundingClientRect(), x = last.x - box.left, y = last.y - box.top, p = lie();
      var u = (x - p.x) / p.w, v = (y - p.y) / p.h;
      var on = pic.naturalWidth > pic.naturalHeight && inside(u, v);
      if (on && !lens) {
        lens = document.createElement("span");
        lens.className = "ax-loupe";
        lens.setAttribute("aria-hidden", "true");
        lens.style.backgroundImage = 'url("' + cover.getAttribute("data-loupe") + '")';
        cover.appendChild(lens);
      }
      cover.classList.toggle("seek", on);
      if (!lens) return;
      lens.classList.toggle("on", on);
      if (!on) return;
      lens.style.transform = "translate(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px)";
      lens.style.backgroundSize = (p.w * ZOOM).toFixed(0) + "px " + (p.h * ZOOM).toFixed(0) + "px";
      lens.style.backgroundPosition = (118 - u * p.w * ZOOM).toFixed(1) + "px " + (118 - v * p.h * ZOOM).toFixed(1) + "px";
    }
    cover.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "mouse") return;
      last = { x: event.clientX, y: event.clientY };
      if (!waiting) waiting = window.requestAnimationFrame(draw);
    });
    cover.addEventListener("pointerleave", function () { cover.classList.remove("seek"); if (lens) lens.classList.remove("on"); });
  })();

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
    // under the cards, a scale with one mark for each of them, the shelves set a little apart: it is read
    // like the depth marks on a core box, and dragged like a ruler
    var scale = pick.querySelector("[data-scale]");
    var marks = [], hand = null;
    if (scale) {
      scale.innerHTML = '<div class="track">' + pcs.map(function (_pc, i) { return '<i' + (i > 0 && firsts.indexOf(i) >= 0 ? ' class="gap"' : "") + "></i>"; }).join("") + '<b></b></div>';
      marks = Array.prototype.slice.call(scale.querySelectorAll("i"));
      hand = scale.querySelector("b");
      scale.setAttribute("role", "slider");
      scale.setAttribute("tabindex", "0");
      scale.setAttribute("aria-valuemin", "1");
      scale.setAttribute("aria-valuemax", String(pcs.length));
      scale.setAttribute("data-aria-label-en", "Turn to a card");
      scale.setAttribute("data-aria-label-zh", "转到哪一张");
      scale.setAttribute("aria-label", zh() ? "转到哪一张" : "Turn to a card");
    }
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
      if (scale) {
        scale.setAttribute("aria-valuenow", String(i + 1));
        scale.setAttribute("aria-valuetext", links[i].querySelector(".ax-pc-name").textContent.trim());
      }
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
    // where card f (a fraction between two cards) stands on the scale, in px
    function markAt(f) {
      var i = Math.max(0, Math.min(N - 1, Math.floor(f))), j = Math.min(N - 1, i + 1);
      return marks[i].offsetLeft + (marks[j].offsetLeft - marks[i].offsetLeft) * Math.min(1, Math.max(0, f - i));
    }
    function point() {
      if (!scale) return;
      var f = (((-(angle + scrollA) / STEP) % N) + N) % N;
      hand.style.transform = "translateX(" + markAt(f > N - 0.5 ? 0 : f).toFixed(1) + "px)";
      marks.forEach(function (m, i) { m.style.setProperty("--n", Math.max(0, 1 - Math.abs(i - f) / 3).toFixed(2)); });
    }
    function setAngle(a) { angle = a; spin.style.setProperty("--a", (a + scrollA).toFixed(2) + "deg"); place(); point(); }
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
      place(); point();
      var w = ring.clientWidth;
      var k = grown();
      var s = narrow.matches ? Math.max(0.62, Math.min(0.95, w / 420)) : Math.max(0.7, Math.min(1.2, w / 800 / k));
      var R = 435 * s * k;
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
      var pad = (20 * s + 16) * k;   // the paper round the face, and room for a lifted card
      var under = ring.classList.contains("gl") ? 28 * k : 0;   // and, drawn as paper, for the shadows on the ground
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
      var bar = 60 * grown();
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

    // the scale: press or drag anywhere on it, or use the arrow keys
    if (scale) {
      var held2 = null;
      var toMark = function (event) {
        var x = event.clientX - scale.firstChild.getBoundingClientRect().left, best = 0, near = Infinity;
        marks.forEach(function (m, i) { var d = Math.abs(m.offsetLeft - x); if (d < near) { near = d; best = i; } });
        if (best !== current) turnTo(best, 420);
      };
      scale.addEventListener("pointerdown", function (event) {
        if (event.button !== 0) return;
        held2 = event.pointerId; stopAuto();
        try { scale.setPointerCapture(held2); } catch { /* the pointer is gone */ }
        scale.classList.add("drag");
        toMark(event);
      });
      scale.addEventListener("pointermove", function (event) { if (event.pointerId === held2) toMark(event); });
      ["pointerup", "pointercancel"].forEach(function (name) { scale.addEventListener(name, function () { held2 = null; scale.classList.remove("drag"); }); });
      scale.addEventListener("keydown", function (event) {
        var to = { ArrowLeft: current - 1, ArrowDown: current - 1, ArrowRight: current + 1, ArrowUp: current + 1, Home: 0, End: N - 1 }[event.key];
        if (to === undefined) return;
        event.preventDefault(); stopAuto(); turnTo(to, 420);
      });
    }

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
    shelves.forEach(function (b, k) {
      b.addEventListener("click", function () { stopAuto(); turnTo(firsts[k]); });
      // pointed at, a shelf brings its own cards round, and they rise; its marks on the scale darken
      var wait = 0;
      function light(on) {
        pcs.forEach(function (pc, i) { pc.classList.toggle("lit", on && shelfOf[i] === k); });
        marks.forEach(function (m, i) { m.classList.toggle("lit", on && shelfOf[i] === k); });
      }
      b.addEventListener("pointerenter", function (event) {
        if (event.pointerType !== "mouse") return;
        light(true);
        wait = window.setTimeout(function () { if (shelfOf[current] !== k) { stopAuto(); turnTo(firsts[k]); } }, 170);
      });
      b.addEventListener("pointerleave", function () { window.clearTimeout(wait); light(false); });
    });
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

  // ------------------------------------------------------------ open questions: one open at a time. The line pressed stays where it is on the screen, whatever closes above it
  var questions = Array.prototype.slice.call(document.querySelectorAll(".ax-q"));
  function only(one) {
    questions.forEach(function (q) {
      if (q === one || !q.open) return;
      q.classList.add("now");
      q.open = false;
      window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { q.classList.remove("now"); }); });
    });
  }
  questions.forEach(function (q) {
    q.firstElementChild.addEventListener("click", function (event) {
      if (q.open || (event.target.closest && event.target.closest("a"))) return;
      var line = q.firstElementChild, top = line.getBoundingClientRect().top;
      only(q);
      var moved = line.getBoundingClientRect().top - top;
      if (moved) window.scrollBy({ top: moved, behavior: "instant" });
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
  var texts = rows.map(function (row) { return window.Words.fold(row.getAttribute("data-text") || ""); });
  var groups = Array.prototype.slice.call(body.querySelectorAll("tr.grp"));
  var counts = document.querySelectorAll("[data-n]");
  var none = document.querySelector(".b-none"), wider = none && none.querySelector("[data-ax-reset]"), elsewhere = 0;

  function run() {
    var said = window.Words.pick(texts, search.value);
    var shown = 0;
    rows.forEach(function (row, i) {
      var ok = (!type.value || row.getAttribute("data-type") === type.value) &&
        (!shelf.value || (" " + row.getAttribute("data-shelves") + " ").indexOf(" " + shelf.value + " ") >= 0) &&
        said[i];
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
    // nothing here: the way on is the same words on every shelf, or, where nobody has them, no words
    elsewhere = shown ? 0 : said.filter(Boolean).length;
    if (wider) wider.textContent = zh() ? (elsewhere ? "全部档案里有 " + elsewhere + " 条，看看" : "清空搜索") : (elsewhere ? "Show the " + elsewhere + " in all records" : "Clear the search");
    keepInAddress({ q: search.value.trim(), type: type.value, shelf: shelf.value, order: order.value === "type" ? "" : order.value });
  }
  rows.forEach(function (row, i) { row.setAttribute("data-i", String(i)); });
  [search, type, shelf, order].forEach(function (control) {
    control.addEventListener("input", run);
    control.addEventListener("change", run);
  });

  if (wider) wider.addEventListener("click", function () {
    if (elsewhere) { type.value = ""; shelf.value = ""; } else search.value = "";
    run();
    search.focus();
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
  var fullHeight = 0;
  function toolsHeight() {
    var held = tools && window.getComputedStyle(tools).position === "sticky";
    root.style.setProperty("--tools-h", held ? tools.offsetHeight + "px" : "0px");
  }
  // once the list scrolls under it, the toolbar folds to one line and gives the page the room back
  if (tools && "IntersectionObserver" in window) {
    var edge = document.createElement("div");
    edge.style.height = "1px";
    tools.parentNode.insertBefore(edge, tools);
    new IntersectionObserver(function (entries) {
      if (window.getComputedStyle(tools).position !== "sticky") { tools.classList.remove("tight"); return; }
      var past = !entries[0].isIntersecting && entries[0].boundingClientRect.top < window.innerHeight / 2;
      if (past === tools.classList.contains("tight")) return;
      if (past) fullHeight = tools.offsetHeight;
      tools.classList.toggle("tight", past);
      tools.style.setProperty("--tools-give", past ? Math.max(0, fullHeight - tools.offsetHeight) + "px" : "0px");
      toolsHeight();
    }, { rootMargin: "-" + (Math.round(60 * grown()) + 2) + "px 0px 0px 0px" }).observe(edge);
  }
  toolsHeight();
  window.addEventListener("resize", toolsHeight);
  document.addEventListener("langchange", toolsHeight);
})();
