/* global document, window, matchMedia, getComputedStyle, GLASS, Path2D, ResizeObserver, requestAnimationFrame, cancelAnimationFrame */
/* Teachometry · Observatory: the plants of Plate I answer to a pointer, a finger and the arrow keys, the key's
   four words light their part of the drawing, and each view's name shows its sheet. */
(function () {
  "use strict";
  var root = document.documentElement, plate = document.querySelector("[data-plate]");
  if (!plate) return;
  var zh = function () { return root.getAttribute("data-lang") === "zh"; };
  var all = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var data = JSON.parse(plate.querySelector("[data-plate-data]").textContent), one = plate.querySelector("[data-one]"), under = null;
  var plants = all("[data-run]", plate), on = null, narrow = matchMedia("(max-width: 760px)");

  /* The plants are drawn by the tool's own script (observatory/try/look/glass.js) from the tool's own flowers; the line
     drawings in the page stand in for them where that cannot be loaded. */
  var ob = document.querySelector(".ob"), glass = typeof GLASS === "undefined" ? null : GLASS, calm = matchMedia("(prefers-reduced-motion: reduce)"), sheet = document.createElement("canvas");
  function plant(d) { return { n: d.n, kind: d.k, levels: d.h, leaks: new Set(d.x), left: !!d.left, seed: d.s }; }
  /* one plant on one canvas of w by h: its foot at x, y; k is the size of its parts, step the length of one turn */
  function paint(canvas, d, o) {
    var size = Math.min(3, window.devicePixelRatio || 1) * (o.sharp || 1), W = Math.round(o.w * size), H = Math.round(o.h * size), out = canvas.getContext("2d"), g = sheet.getContext("2d");
    canvas.width = sheet.width = W; canvas.height = sheet.height = H; canvas.style.width = o.w + "px"; canvas.style.height = o.h + "px";
    g.setTransform(size, 0, 0, size, 0, 0); g.imageSmoothingQuality = "high";
    var at = glass.draw(g, d, { x: o.x, y: o.y, step: o.step, k: o.k, dpr: size, seed: d.seed, grow: o.grow, alpha: d.kind === "needs_review" ? .8 : 1 });
    out.setTransform(size, 0, 0, size, 0, 0);
    if (o.over) o.over(out, at);
    else { glass.shade(out, sheet, o.w, o.h, o.k * .42, o.k * .16, .3); out.drawImage(sheet, 0, 0, o.w, o.h); }
  }
  function canvasOf(box) { var c = box.querySelector("canvas"); if (!c) { c = document.createElement("canvas"); c.setAttribute("aria-hidden", "true"); box.appendChild(c); } return c; }
  /* a small plant stands on the foot of its box and leans out of it on both sides */
  function stand(box) {
    var k = parseFloat(getComputedStyle(box).fontSize), w = box.offsetWidth + k * 3, h = box.offsetHeight + k;
    if (!box.offsetWidth) return;
    // a plant whose box is as it was is drawn already
    var c = canvasOf(box), as = [w, h, k, window.devicePixelRatio, box.getAttribute("data-run")].join();
    if (c.drawn === as) return;
    c.drawn = as;
    paint(c, plant(data.runs[+box.getAttribute("data-run")]), { w: w, h: h, x: w / 2, y: h - k * .5, step: k * .5, k: k, sharp: box.tagName === "BUTTON" ? 1.4 : 1 });
  }
  /* the large one beside the title fills its place, whatever its height, and grows up into it */
  var growing = 0;
  function standLarge(box, grow) {
    var d = plant(data.runs[+box.parentNode.getAttribute("data-run")]), w = box.offsetWidth, h = box.offsetHeight, from = 0;
    if (!w || !h) return;
    var k = Math.min(w * .3, (h - 28) / (d.n * .5 + 1.6)), step = Math.min(k * 1.15, (h - 28 - k * 1.6) / d.n), c = canvasOf(box), room = Math.round(k * .7);   // a long leaf reaches past the place
    c.style.left = -room + "px";
    cancelAnimationFrame(growing);
    (function frame(now) {
      from = from || now || 0;
      var u = grow && !calm.matches ? Math.min(1, ((now || from) - from) / 760) : 1;
      paint(c, d, { w: w + 2 * room, h: h, x: w * .46 + room, y: h - 14, step: step, k: k, grow: u === 1 ? 1 : 1 - Math.pow(1 - u, 2) });
      if (u < 1) growing = requestAnimationFrame(frame);
    })(grow ? window.performance.now() : 0);
  }
  /* The large plant comes first. The others are drawn a few at a time the first time round, so that the page answers the
     reader meanwhile, and the rows come into sight together; when the page changes its width all are drawn again at once. */
  var planted = false, planting = 0;
  function plantAll() {
    if (!glass || !glass.isReady()) return;
    var next = 0, jobs = [keyPlant];
    ob.setAttribute("data-flowers", "yes");
    all(".ob-one .ob-stand", plate).forEach(function (b) { standLarge(b); });
    all("canvas[data-head]").forEach(function (c) { jobs.push(function () {
      var kind = c.getAttribute("data-head"), bud = kind === "needs_review";
      paint(c, { n: 0, levels: [], leaks: new Set(), left: false, kind: kind, seed: .5 }, { w: 56, h: 52, x: kind === "fail" ? 18 : 24, y: kind === "fail" ? 28 : kind === "flawed" ? 34 : 38, step: 1, k: bud ? 27 : kind === "good" ? 18.5 : 20 });
    }); });
    all(".ob-field button, .ob-wait span").forEach(function (box) { jobs.push(function () { stand(box); }); });
    window.clearTimeout(planting);
    ob.classList.toggle("planting", !planted);
    if (planted) { jobs.forEach(function (job) { job(); }); return; }
    planted = true;
    planting = window.setTimeout(function some() {
      for (var from = window.performance.now(); next < jobs.length && window.performance.now() - from < 10; next++) jobs[next]();
      if (next < jobs.length) planting = window.setTimeout(some, 0);
      else ob.classList.remove("planting");
    }, 0);
  }

  // where the tool opens this conversation
  function address(button) { return ob.querySelector(".cta-ink").href.split("#")[0] + "#overview?run=" + encodeURIComponent(data.runs[+button.getAttribute("data-run")].r); }
  // the same card in every row stays lit while a plant is pointed at, and the rest steps back
  var kinTimer = 0;
  function lightKin(button) {
    var card = button && data.runs[+button.getAttribute("data-run")].c;
    window.clearTimeout(kinTimer);
    kinTimer = window.setTimeout(function () { plants.forEach(function (b) { b.classList.toggle("other", !!card && data.runs[+b.getAttribute("data-run")].c !== card); }); }, button ? 150 : 120);
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  var shownAt = -1e4, resting = 0;
  function show(button, by) {
    if (button === on && by !== "language") return;
    if (on) { on.removeAttribute("aria-pressed"); on.tabIndex = -1; }
    on = button; on.setAttribute("aria-pressed", "true"); on.tabIndex = 0;
    var d = data.runs[+button.getAttribute("data-run")], say = zh() ? 1 : 0, card = el("div", "ob-big"), side = el("div"), who = el("p", "ob-who"), list = el("ol");
    card.setAttribute("data-k", d.k); card.setAttribute("data-run", button.getAttribute("data-run"));
    // large, a plant fills its place whatever its height: the box of the line drawing is cut to it
    var drawing = el("div", "ob-stand"), line = button.querySelector("svg").cloneNode(true), top = 60 - d.n * 46 / 15 - 12.6; line.setAttribute("viewBox", "0 " + top + " 20 " + (60 - top)); drawing.appendChild(line);
    who.appendChild(el("b", "", data.kind[d.k][say])); who.appendChild(document.createTextNode((say ? "\u2002" : " ") + data.card[d.c][say] + " · " + d.w.replace(" (synthetic)", "")));
    list.lang = d.l === "zh" ? "zh-CN" : "en";
    // the first `keep` messages and the last two; the line between them says how many are left out
    function tell(keep) {
      list.textContent = "";
      d.t.forEach(function (t, k) {
        if (k >= keep && k < d.t.length - 2) { if (k === keep) { var gap = el("li", "more", zh() ? "……中间还有 " + (d.t.length - keep - 2) + " 句" : "… " + (d.t.length - keep - 2) + " more messages"); gap.lang = zh() ? "zh-CN" : "en"; list.appendChild(gap); } return; }
        var turn = (k + 1) / 2, li = el("li", k % 2 ? "tutor" + (d.x.indexOf(turn) >= 0 ? " gave" : "") : "", data.texts[t]);
        li.style.setProperty("--i", Math.min(k, 8)); list.appendChild(li);
      });
    }
    var whole = el("p", "ob-whole"), link = el("a", "text-link", zh() ? "读完整段" : "Read the whole conversation"); link.href = address(button); whole.appendChild(link);
    side.appendChild(who); side.appendChild(list); side.appendChild(whole); card.appendChild(drawing); card.appendChild(side);
    // moving on quickly from plant to plant, the next one is simply there: nothing comes up from an empty page each time
    var now = window.performance.now(), grows = by && by !== "language" && now - shownAt > 700; shownAt = now;
    if (grows) card.className += " grow";
    var top0 = button.getBoundingClientRect().top;
    // on a phone the conversation opens under the row that was touched, and the specimen beside the title stays where it is
    var place = one, touched = narrow.matches && by === "touch";
    if (touched) { place = under || (under = el("div", "ob-one")); place.setAttribute("aria-live", "polite"); }
    else if (under) { under.remove(); under = null; }
    place.textContent = ""; place.appendChild(card);
    if (touched) button.closest("li").after(place);
    // the place of the conversation has one height, so that the rows under it never move: a long one is told with fewer messages
    var keep = d.t.length <= 9 ? d.t.length : 5; tell(keep);
    if (!narrow.matches) {
      while (side.offsetHeight > place.clientHeight && keep > 1) tell(keep = Math.min(keep, d.t.length - 2) - 1);
      // (with a reader's own much larger type the place grows once, and keeps that height)
      if (side.offsetHeight > place.clientHeight) place.style.height = side.offsetHeight + "px";
    }
    // it leaves one row for another: the plant that was touched stays under the finger
    else if (touched) window.scrollBy({ top: button.getBoundingClientRect().top - top0, behavior: "instant" });
    if (glass && glass.isReady()) standLarge(drawing, grows && by !== "first");
  }
  function start() { return plants.filter(function (b) { var d = data.runs[+b.getAttribute("data-run")]; return d.l === (zh() ? "zh" : "en") && d.c === "loops" && d.x.length && d.n === 2; })[0]; }
  plate.addEventListener("pointerover", function (e) { var b = e.pointerType === "mouse" && e.target.closest("[data-run]"); window.clearTimeout(resting); if (b) resting = window.setTimeout(function () { show(b, "mouse"); }, 70); if (e.pointerType === "mouse") lightKin(b || null); });
  plate.addEventListener("pointerleave", function () { window.clearTimeout(resting); lightKin(null); });
  // with a mouse the conversation has been seen by pointing: a press opens the whole of it in the tool. A finger sees it first
  plate.addEventListener("click", function (e) { var b = e.target.closest("[data-run]"); if (b && e.pointerType === "mouse" && !narrow.matches) window.location.href = address(b); else if (b) show(b, "touch"); });
  plate.addEventListener("focusin", function (e) { var b = e.target.closest("[data-run]"); if (b && b.matches(":focus-visible")) { show(b, "keys"); lightKin(b); } });
  plate.addEventListener("focusout", function () { lightKin(null); });
  plate.addEventListener("keydown", function (e) {
    var b = e.target.closest("[data-run]"), k = plants.indexOf(b), go = { ArrowRight: k + 1, ArrowLeft: k - 1 }[e.key];
    if (b && e.key === "Enter" && !narrow.matches) { e.preventDefault(); window.location.href = address(b); return; }
    if (!b || (e.key !== "ArrowUp" && e.key !== "ArrowDown" && go === undefined)) return;
    if (go === undefined) {                 // the plant of the row above or below that stands closest
      var x = b.getBoundingClientRect().left, rows = all(".ob-field", plate), next = rows[rows.indexOf(b.parentNode) + (e.key === "ArrowUp" ? -1 : 1)];
      if (!next) return;
      go = plants.indexOf(all("[data-run]", next).sort(function (p, q) { return Math.abs(p.getBoundingClientRect().left - x) - Math.abs(q.getBoundingClientRect().left - x); })[0]);
    }
    if (plants[go]) { e.preventDefault(); plants[go].focus(); }
  });
  narrow.addEventListener("change", function () { one.style.height = ""; show(on || start(), "language"); });
  document.addEventListener("langchange", function () { show(on || start(), "language"); });
  show(start(), "first");

  // the key: a word lights its part, and the part its word
  var key = document.querySelector("[data-key]"), keyBox = key.querySelector("[data-key-plant]"), keyAt = null, lit = null, litFrom = 0, litting = 0;
  function keyPlant() {
    if (!glass || !glass.isReady() || !keyBox.parentNode.offsetWidth) return;
    var raw = JSON.parse(keyBox.getAttribute("data-key-plant")), d = plant(raw), w = keyBox.parentNode.offsetWidth, h = parseFloat(getComputedStyle(keyBox.parentNode).height);
    var k = Math.min(w * .26, (h - 40) / (d.n * .5 + 1.5)), step = Math.min(k * .8, (h - 40 - k * 1.4) / d.n), u = calm.matches || !lit ? 1 : Math.min(1, (window.performance.now() - litFrom) / 240);
    paint(keyBox, d, { w: w, h: h, x: w * .44, y: h - 26, step: step, k: k, over: function (out, at) {
      keyAt = { at: at, k: k, d: d };
      out.globalAlpha = lit ? 1 - .8 * u : 1;
      glass.shade(out, sheet, w, h, k * .42, k * .16, lit ? .3 * (1 - u) : .3); out.globalAlpha = lit ? 1 - .8 * u : 1; out.drawImage(sheet, 0, 0, w, h);
      if (lit) { out.globalAlpha = 1; out.save(); out.clip(partOf(lit)); out.drawImage(sheet, 0, 0, w, h); out.restore(); }
    } });
    if (u < 1) { cancelAnimationFrame(litting); litting = requestAnimationFrame(keyPlant); }
  }
  // where a part of the key stands: the flower, the stem, the leaves, or the red one
  function leafAt(i) { var a = keyAt.at[i - 1], b = keyAt.at[i], t = glass.tip(Math.max(0, keyAt.d.levels[i - 1]), i % 2 ? "r" : "l", b); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dx: t.x * keyAt.k, dy: t.y * keyAt.k }; }
  function partOf(name) {
    var path = new Path2D(), at = keyAt.at, k = keyAt.k, top = at[at.length - 1];
    if (name === "head") path.ellipse(top.x + k * .34, top.y - k * .36, k * .95, k * .98, 0, 0, Math.PI * 2);
    else if (name === "stem") { at.forEach(function (p, i) { path[i ? "lineTo" : "moveTo"](p.x - k * .085, p.y); }); path.lineTo(top.x, top.y - k * .1); at.slice().reverse().forEach(function (p) { path.lineTo(p.x + k * .085, p.y); }); path.closePath(); }
    else at.forEach(function (p, i) {
      if (!i || keyAt.d.leaks.has(i) !== (name === "red")) return;
      var l = leafAt(i), long = Math.hypot(l.dx, l.dy), leaf = new Path2D(); leaf.ellipse(l.x + l.dx * .54, l.y + l.dy * .54, long * .62, Math.max(k * .17, long * .3), Math.atan2(l.dy, l.dx), 0, Math.PI * 2); path.addPath(leaf);
    });
    return path;
  }
  function light(name) {
    if (name === lit) return;
    lit = name; litFrom = window.performance.now();
    if (name) key.setAttribute("data-lit", name); else key.removeAttribute("data-lit");
    keyPlant();
  }
  function lightWord(e) { var at = e.target.closest("[data-for], [data-part]"); if (at || e.target !== keyBox) light(at ? at.getAttribute("data-for") || at.getAttribute("data-part") : null); }
  key.addEventListener("pointerover", lightWord); key.addEventListener("click", lightWord);
  key.addEventListener("pointerleave", function () { light(null); });
  keyBox.addEventListener("pointermove", function (e) {
    if (!keyAt) return;
    var box = keyBox.getBoundingClientRect(), g = keyBox.getContext("2d"), size = keyBox.width / box.width, x = (e.clientX - box.left) * size, y = (e.clientY - box.top) * size;
    light(["red", "head", "leaf", "stem"].filter(function (name) { return g.isPointInPath(partOf(name), x, y); })[0] || null);
  });

  // the flowers, as soon as they are there, and again when the page changes its width
  if (glass) { glass.whenReady(plantAll); window.setTimeout(function () { if (!glass.isReady()) ob.setAttribute("data-flowers", "no"); }, 6000); }
  else ob.setAttribute("data-flowers", "no");
  var width = ob.offsetWidth, again = 0;
  new ResizeObserver(function () { if (Math.abs(ob.offsetWidth - width) < 1) return; width = ob.offsetWidth; window.clearTimeout(again); again = window.setTimeout(plantAll, 120); }).observe(ob);

  // the views: one name at a time carries its line and its sheet
  var views = document.querySelector("[data-views]"), items = all("li", views);
  views.setAttribute("data-live", "");
  function open(e) { var li = e.target.closest("li"); if (li && !li.hasAttribute("data-on")) items.forEach(function (i) { i.toggleAttribute("data-on", i === li); }); }
  views.addEventListener("pointerover", function (e) { if (e.pointerType === "mouse" && e.target.closest("h3")) open(e); });
  views.addEventListener("focusin", open);
  views.addEventListener("viewer-back", open);   // full screen, the reader went on to another view (viewer.js)
})();
