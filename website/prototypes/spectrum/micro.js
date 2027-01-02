/* global document, window, matchMedia, requestAnimationFrame, HTMLElement */
// Micro-Review: judge a reply, then read the case for every choice while the marks a teacher would
// leave are drawn on the reply itself. The answer never leaves the page: the forms are never
// submitted and nothing goes into the address, storage or the network.
(function () {
  "use strict";
  var talks = Array.prototype.slice.call(document.querySelectorAll("[data-review]"));
  if (!talks.length) return;
  var root = document.documentElement, NS = "http://www.w3.org/2000/svg", KEYS = ["suitable", "problem", "unsure"];
  var calm = function () { return root.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var all = function (sel, el) { return Array.prototype.slice.call(el.querySelectorAll(sel)); };
  var current = function () { return talks.filter(function (t) { return !t.hidden; })[0]; };
  var formOf = function (t) { return t.querySelector("[data-review-form]"); };

  // ---- the pencil: a stroke is a filled shape that swells and thins, drawn along its own middle line
  function random(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function stroke(points, width, rnd) {
    var left = [], right = [], n = points.length;
    points.forEach(function (p, i) {
      var a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      var t = i / (n - 1), w = width * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.92)), 0.6)) * (0.8 + rnd() * 0.4) / 2;
      left.push([p[0] - (b[1] - a[1]) / d * w, p[1] + (b[0] - a[0]) / d * w]);
      right.unshift([p[0] + (b[1] - a[1]) / d * w, p[1] - (b[0] - a[0]) / d * w]);
    });
    return "M" + left.concat(right).map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("L") + "Z";
  }
  function along(kind, r, rnd) {
    var pts = [], i, n, x, y;
    if (kind === "ring") {
      // once around and a little further, never quite closing where it began
      n = 64; var cx = r.x + r.w / 2, cy = r.y + r.h / 2, rx = r.w / 2 + 9, ry = r.h / 2 + 4;
      for (i = 0; i <= n; i += 1) { var a = -2.5 + (Math.PI * 2 + 0.5) * i / n, out = 1 + 0.05 * i / n; pts.push([cx + Math.cos(a) * rx * out, cy + Math.sin(a) * ry * out + Math.sin(a * 3) * 0.7]); }
      return pts;
    }
    y = r.y + r.h + (kind === "wave" ? 2 : 1); n = Math.max(12, Math.round(r.w / (kind === "wave" ? 3 : 9)));
    var tilt = (rnd() - 0.5) * 3, bow = (rnd() - 0.5) * 3;
    for (i = 0; i <= n; i += 1) {
      var t = i / n; x = r.x - 2 + (r.w + 4) * t;
      pts.push([x, y + tilt * (t - 0.5) + bow * Math.sin(Math.PI * t) + (kind === "wave" ? Math.sin(x / 3.4) * 2.1 : (rnd() - 0.5) * 0.5)]);
    }
    return pts;
  }
  function el(name, attrs) { var e = document.createElementNS(NS, name); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function draw(talk, fresh) {
    var paper = talk.querySelector(".mr-paper"), notes = talk.querySelector("[data-notes]"), old = paper.querySelector(".mr-pencil");
    if (old) old.remove();
    paper.style.minHeight = "";   // measured at its own height, or drawing it again would take back what the notes needed
    var box = paper.getBoundingClientRect(), svg = el("svg", { class: "mr-pencil", "aria-hidden": "true", width: box.width, height: box.height });
    var wait = 0, floor = 0, side = window.getComputedStyle(notes).position === "absolute";
    all("[data-note]", notes).forEach(function (note, k) {
      var kind = note.getAttribute("data-kind"), rnd = random(97 + k * 31);
      var mark = all('[data-mark="' + note.getAttribute("data-note") + '"]', paper).filter(function (m) { return m.getClientRects().length; })[0];
      if (!mark) return;
      var rects = Array.prototype.map.call(mark.getClientRects(), function (r) { return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }; }).filter(function (r) { return r.w > 6; });
      // a mark for a line break (<wbr>) cuts the box of a line in two: one line is one stroke
      rects = rects.reduce(function (lines, r) {
        var l = lines[lines.length - 1];
        if (l && Math.abs(l.y - r.y) < r.h / 2) { l.w = Math.max(l.x + l.w, r.x + r.w) - l.x; } else lines.push(r);
        return lines;
      }, []);
      if (kind === "ring" && rects.length > 1) kind = "line";   // a ring cannot go around words on two lines
      rects.forEach(function (r) {
        var pts = along(kind, r, rnd), id = "mr-ink-" + talk.getAttribute("data-review") + "-" + k + "-" + Math.round(r.y);
        var line = "M" + pts.map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("L");
        var mask = el("mask", { id: id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: box.width, height: box.height });
        var hand = el("path", { d: line, pathLength: 1, class: "mr-hand" }), time = kind === "ring" ? 620 : Math.min(620, 180 + r.w * 0.9);
        hand.style.animationDuration = time + "ms"; hand.style.animationDelay = wait + "ms";
        if (!fresh || calm()) { hand.style.animation = "none"; hand.style.strokeDashoffset = 0; }
        mask.appendChild(hand); svg.appendChild(mask);
        svg.appendChild(el("path", { d: stroke(pts, kind === "ring" ? 2.6 : 3, rnd), mask: "url(#" + id + ")", class: "mr-ink" }));
        wait += time + 60;
      });
      // the note stands in the margin beside its mark; two close marks push the second one down
      if (side) { floor = Math.max(floor, rects[0].y - 2); note.style.top = floor + "px"; floor += note.offsetHeight + 10; } else note.style.top = "";
      note.style.animationDelay = fresh && !calm() ? wait - 160 + "ms" : "0ms";
    });
    paper.appendChild(svg);
    // notes longer than the reply make the sheet longer: none of them runs off its foot
    if (side && floor + 14 > box.height) paper.style.minHeight = Math.ceil(floor + 14) + "px";
  }

  // ---- the selector's knob stands beside the three answers and turns to the one chosen. It is a second
  // way to choose, for a hand that wants to turn something: the radio buttons stay the control
  var FRAMES = 25, knobs = [], shots = [];                 // 5 degrees a frame, from six o'clock round to the right and up
  function knob(form) {
    var box = form.querySelector(".mr-options"), rows = all(".mr-opt", box), inputs = all("input", box);
    var hub = document.createElement("div"), cv = document.createElement("canvas"), cx = cv.getContext("2d"), t = 0, want = 0, pace = 0, clock = 0, busy = false, grip = null;
    hub.className = "mr-knob"; hub.setAttribute("aria-hidden", "true"); cv.width = cv.height = 640; hub.appendChild(cv); box.appendChild(hub); box.setAttribute("data-knob", "");   // the style sheet makes room by this mark, not by :has(), which older browsers lack
    function draw() {
      var f = shots[Math.max(0, Math.min(FRAMES - 1, Math.round(t * (FRAMES - 1))))];
      if (f && f.ok) { cx.clearRect(0, 0, 640, 640); cx.drawImage(f, 0, 0, 640, 640); hub.setAttribute("data-ready", ""); }
    }
    function middle() { var r = hub.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    // where the pointer must stand for a row, 0 to 1
    function toward(row) { var c = middle(), r = row.getBoundingClientRect(); return Math.max(0, Math.min(1, (90 - Math.atan2(r.top + r.height / 2 - c[1], r.left + 22 - c[0]) * 180 / Math.PI) / 120)); }
    function step(now) {
      // a detent: it goes a little past and falls back into place. The numbers are for one sixtieth of a second,
      // and h says how much of one has passed, so a 160 Hz screen turns it no faster
      var h = clock ? Math.min(3, (now - clock) * .06) : 1; clock = now;
      pace = (pace + (want - t) * .17 * h) * Math.pow(.66, h); t += pace * h;
      if (Math.abs(pace) < .0006 && Math.abs(want - t) < .001) { t = want; busy = false; clock = 0; } else requestAnimationFrame(step);
      draw();
    }
    function turn() {
      var k = inputs.findIndex(function (i) { return i.checked; });
      want = k < 0 ? 0 : toward(rows[k]);
      if (calm()) { t = want; draw(); } else if (!busy) { busy = true; requestAnimationFrame(step); }
    }
    function choose(k) { inputs[k].checked = true; turn(); }
    function nearest(e) {
      var c = middle(), at = (90 - Math.atan2(e.clientY - c[1], e.clientX - c[0]) * 180 / Math.PI) / 120, best = 0;
      rows.forEach(function (r, k) { if (Math.abs(toward(r) - at) < Math.abs(toward(rows[best]) - at)) best = k; });
      return best;
    }
    hub.addEventListener("pointerdown", function (e) { grip = { x: e.clientX, y: e.clientY, moved: false }; hub.setPointerCapture(e.pointerId); e.preventDefault(); });
    hub.addEventListener("pointermove", function (e) {
      if (!grip || (!grip.moved && Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 6)) return;
      grip.moved = true; var k = nearest(e); if (!inputs[k].checked) choose(k);
    });
    hub.addEventListener("pointerup", function () {
      if (grip && !grip.moved) { var k = inputs.findIndex(function (i) { return i.checked; }); choose((k + 1) % inputs.length); }   // a push turns it one place on
      grip = null;
    });
    hub.addEventListener("pointercancel", function () { grip = null; });
    form.addEventListener("change", turn);
    knobs.push({ form: form, turn: turn, draw: draw });
  }
  function turned(form) { knobs.forEach(function (k) { if (k.form === form) k.turn(); }); }
  function shoot() {
    var order = [0, 12, 18, 24], i; for (i = 0; i < FRAMES; i += 1) if (order.indexOf(i) < 0) order.push(i);
    (function next() {
      if (!order.length) return;
      var k = order.shift(), f = new window.Image(); shots[k] = f;
      f.onload = function () { f.ok = true; knobs.concat(dials).forEach(function (n) { n.draw(); }); next(); }; f.onerror = next;
      f.src = talks[0].getAttribute("data-knob").replace(/00\.webp$/, "") + (k < 10 ? "0" : "") + k + ".webp";
    })();
  }

  // ---- the three students in a row: a small dial each, turned to what the reader said. It leads back to any of them
  var three = document.querySelector("[data-three]"), TURN = { suitable: 0.96, problem: 0.75, unsure: 0.54 };
  var dials = three ? all("[data-student]", three).map(function (button, i) {
    var cv = document.createElement("canvas"), cx = cv.getContext("2d"), dial = { t: 0, want: 0 };
    cv.width = cv.height = 440; button.querySelector(".mr-dial").appendChild(cv);
    dial.draw = function () {
      var f = shots[Math.round(dial.t * (FRAMES - 1))];
      if (f && f.ok) { cx.clearRect(0, 0, 440, 440); cx.drawImage(f, 0, 0, 440, 440); cv.setAttribute("data-ready", ""); }
    };
    dial.turn = function (to) {
      var from = dial.t, start = 0; if (calm()) { dial.t = to; dial.draw(); return; }
      requestAnimationFrame(function step(now) {
        start = start || now; var k = Math.min(1, (now - start) / 700), e = 1 - Math.pow(1 - k, 3);
        dial.t = from + (to - from) * e; dial.draw(); if (k < 1) requestAnimationFrame(step);
      });
    };
    button.addEventListener("click", function () { go(i); });
    return dial;
  }) : [];
  function place() {
    if (three) all("[data-student]", three).forEach(function (b, i) { if (talks[i].hidden) b.removeAttribute("aria-current"); else b.setAttribute("aria-current", "step"); });
  }
  function word(name) { return three.querySelector('[data-w="' + name + '"]').innerHTML; }
  function label(talk, value) { return formOf(talk).querySelector('input[value="' + value + '"]').parentNode.querySelector("b + span").innerHTML; }
  function record(talk) {
    if (!three) return;
    var i = talks.indexOf(talk), mine = formOf(talk).querySelector("[data-mine] input").value, ours = talk.getAttribute("data-ours");
    three.querySelector('[data-student="' + i + '"]').setAttribute("data-done", "");
    all("[data-said]", three)[i].innerHTML = mine === ours ? word("both") + label(talk, mine) : "<span>" + word("mine") + label(talk, mine) + "</span><span>" + word("ours") + label(talk, ours) + "</span>";
    dials[i].turn(TURN[mine]);
  }
  function go(i) {
    talks.forEach(function (t, k) { t.hidden = k !== i; });
    place();
    window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
    talks[i].querySelector("h2").focus({ preventScroll: true });
    if (talks[i].hasAttribute("data-judged")) requestAnimationFrame(function () { draw(talks[i], false); });
  }

  // ---- a judgment
  function show(talk) {
    var form = formOf(talk), picked = form.querySelector("input:checked");
    all(".mr-opt", form).forEach(function (o) {
      var on = o.querySelector("input") === picked;
      o.toggleAttribute("data-on", on);
      o.querySelector("[data-why]").hidden = !on;
    });
  }
  function judge(talk) {
    var form = formOf(talk), picked = form.querySelector("input:checked");
    if (talk.hasAttribute("data-judged") || !picked) return;
    talk.setAttribute("data-judged", "");
    picked.closest(".mr-opt").setAttribute("data-mine", "");
    form.querySelector('input[value="' + talk.getAttribute("data-ours") + '"]').closest(".mr-opt").setAttribute("data-ours", "");
    form.querySelector(".mr-go").hidden = true;
    form.querySelector("[data-review-status]").innerHTML = document.querySelector("[data-review-done-message]").innerHTML;
    talk.querySelector("[data-notes]").hidden = false;
    talk.querySelector("[data-review-after]").hidden = false;
    show(talk); record(talk);
    picked.focus({ preventScroll: true });
    requestAnimationFrame(function () { draw(talk, true); });
  }
  talks.forEach(function (talk, i) {
    var form = formOf(talk);
    form.addEventListener("submit", function (e) { e.preventDefault(); judge(talk); });
    form.addEventListener("change", function () { if (talk.hasAttribute("data-judged")) show(talk); });
    form.hidden = false; knob(form);
    var next = talk.querySelector("[data-review-next]");
    if (next) next.addEventListener("click", function () { go(i + 1); });
  });
  if (three) { three.hidden = false; place(); }
  var notice = document.querySelector("[data-review-unavailable]");
  if (notice) notice.hidden = true;

  // A, B and C choose while the reader is at the exercise (nothing else holds the focus)
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    var talk = current(), at = document.activeElement, i = "abc".indexOf(e.key.toLowerCase());
    if (e.key.length !== 1 || i === -1 || !(at instanceof HTMLElement) || !(at === document.body || talk.contains(at))) return;
    if (window.scrollY > talk.offsetTop + talk.offsetHeight) return;
    var input = formOf(talk).querySelector('input[value="' + KEYS[i] + '"]');
    e.preventDefault(); input.checked = true; input.focus({ preventScroll: true }); turned(formOf(talk));
    if (talk.hasAttribute("data-judged")) show(talk);
  });

  if (document.readyState === "complete") shoot(); else window.addEventListener("load", shoot);
  function again() { var t = current(); if (t.hasAttribute("data-judged")) draw(t, false); }
  var width = 0;
  if (window.ResizeObserver) new window.ResizeObserver(function (list) { var w = Math.round(list[0].contentRect.width); if (width && w !== width) again(); width = w; }).observe(document.getElementById("main"));
  document.addEventListener("langchange", function () { requestAnimationFrame(again); });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", again);
})();
