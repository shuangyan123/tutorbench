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

  // A wide window sets the whole page larger, by the size of the root's type: a length written here counts in it too.
  function unit() { return parseFloat(getComputedStyle(root).fontSize) / 16 || 1; }

  /* The plants are drawn by the tool's own script (observatory/try/look/glass.js) from the tool's own flowers; the line
     drawings in the page stand in for them where that cannot be loaded. */
  var ob = document.querySelector(".ob"), glass = typeof GLASS === "undefined" ? null : GLASS, calm = matchMedia("(prefers-reduced-motion: reduce)"), sheet = document.createElement("canvas");
  // a row shows a long conversation with its middle left out, as many turns as tools/build-observatory.mjs says (SHOWN); the
  // buds at the foot of the page, which are all one size, show fewer
  function plantOf(box) {
    var folded = function (b) { return glass.fold(plant(data.runs[+b.getAttribute("data-run")]), box.tagName === "BUTTON" ? 4 : 3); };
    // the number at a cut stem keeps clear of the plants beside it, so the whole row is asked
    var row = all("[data-run]", box.parentNode), shown = row.map(folded); glass.asides(shown);
    var own = shown[row.indexOf(box)]; own.word = 13 * unit();
    return own;
  }
  // the length of a turn: in the rows as in the tool, and among the buds what makes them all as tall as their place
  function stepOf(box, d, k) { return box.tagName === "BUTTON" ? k * .66 : (box.offsetHeight * (.9 + .1 * d.seed) - k * glass.height({ n: 0, kind: d.kind, left: d.left }, 0, 1)) / d.n; }
  /* Each stem leans its own way, but is brought back so far that its head stays over its foot, and heads stand at even distances:
     the tool's own rule (upright in app/04-overview.js) */
  function upright(d, k, step, place) {
    var off = function (lean) { var j = glass.joints(d, { x: 0, y: 0, step: step, k: k, seed: d.seed, lean: lean }), t = j[j.length - 1]; return t.x + Math.sin(t.a) * k * .72; };
    var most = place * .05, own = off(0), want = Math.max(-most, Math.min(most, own)), lean = 0, i;
    if (d.n && own !== want) for (i = 0; i < 4; i += 1) lean -= (off(lean) - want) / Math.max(1, d.n * step + k);
    return lean;
  }
  function plant(d) { return { n: d.n, kind: d.k, levels: d.h, leaks: new Set(d.x), left: !!d.left, seed: d.s }; }
  /* one plant on one canvas of w by h: its foot at x, y; k is the size of its parts, step the length of one turn.
     A plant that stands on no line was cut (o.cut): it shows the cut, and its shadow falls on below its foot. */
  function paint(canvas, d, o) {
    var h = o.h + (o.cut ? Math.ceil(o.k * .4) : 0), size = Math.min(3, window.devicePixelRatio || 1) * (o.sharp || 1), W = Math.round(o.w * size), H = Math.round(h * size), out = canvas.getContext("2d"), g = sheet.getContext("2d");
    canvas.width = sheet.width = W; canvas.height = sheet.height = H; canvas.style.width = o.w + "px"; canvas.style.height = h + "px";
    g.setTransform(size, 0, 0, size, 0, 0); g.imageSmoothingQuality = "high";
    var at = glass.draw(g, d, { x: o.x, y: o.y, step: o.step, k: o.k, dpr: size, seed: d.seed, lean: o.lean || 0, grow: o.grow, alpha: d.kind === "needs_review" ? .8 : 1 });
    if (o.cut && at && at[1]) cutStem(g, at, o.k);
    out.setTransform(size, 0, 0, size, 0, 0);
    if (o.over) o.over(out, at, h);
    else { glass.shade(out, sheet, o.w, h, o.k * .42, o.k * .16, .3); out.drawImage(sheet, 0, 0, o.w, h); }
  }
  // the end of a cut stem: taken off at a slant, as scissors do it, with the pale inside to be seen
  function cutStem(g, at, k) {
    var x = at[0].x, y = at[0].y, r = k * .0385, slant = .62, light;
    g.save(); g.translate(x, y - r * 1.1); g.rotate(at[1].a);
    g.globalCompositeOperation = "destination-out"; g.beginPath(); g.moveTo(-k, k * slant); g.lineTo(k, -k * slant); g.lineTo(k, k); g.lineTo(-k, k); g.fill();
    g.globalCompositeOperation = "source-over"; g.rotate(-Math.atan(slant));
    light = g.createLinearGradient(-r, 0, r, 0); light.addColorStop(0, "#dfe7c2"); light.addColorStop(.55, "#cbd8a8"); light.addColorStop(1, "#a6ba7e");
    g.beginPath(); g.ellipse(0, 0, r * 1.17, r * .46, 0, 0, Math.PI * 2); g.fillStyle = "#8ba566"; g.fill();
    g.beginPath(); g.ellipse(0, 0, r * .98, r * .33, 0, 0, Math.PI * 2); g.fillStyle = light; g.fill();
    g.restore();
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
    var d = plantOf(box), step = stepOf(box, d, k);
    paint(c, d, { w: w, h: h, x: w / 2, y: h - k * .5, step: step, k: k, lean: upright(d, k, step, box.offsetWidth), sharp: box.tagName === "BUTTON" ? 1.4 : 1 });
  }
  /* The large one beside the title is as large as its place allows, in height and in width, and grows up into it. The finer
     sheet of flowers is fetched once the page has arrived, where the screen can show it. */
  var finer = false;
  function standLarge(box, grow) {
    var d = plant(data.runs[+box.parentNode.getAttribute("data-run")]), w = box.offsetWidth, h = box.offsetHeight, from = 0, foot = 14 * unit(), x = w * .46, k, step, n;
    if (!w || !h) return;
    if (narrow.matches && one.contains(box)) {
      h = roomFor(box, d, w);
      k = Math.min(w * .3, (h - 28) / (d.n * .5 + 1.6)); step = Math.min(k * 3.4, (h - 28 - k * 1.6) / d.n);
    } else {
      var head = glass.height({ n: 0, kind: d.kind, left: d.left }, 0, 1) + .12;   // a hanging head takes less height than an open one
      k = (h - 2 * foot) / (d.n * .5 + head);
      for (n = 0; n < 4; n += 1) {
        step = Math.min(k * 2, (h - 2 * foot - k * head) / d.n);
        var at = { x: x, y: 0, step: step, k: k, seed: d.seed }, far = glass.reach(d, at, k * .1);
        if (far.right - far.left <= w) break;
        k *= w / (far.right - far.left);
      }
      x = glass.stand(d, at, 0, w, k * .1);
    }
    var c = canvasOf(box), wide = Math.round(k * .7);   // a shadow reaches past the place
    c.style.left = -wide + "px"; c.place = { x: x + wide, y: h - foot, k: k, step: step };
    if (!finer && k * (window.devicePixelRatio || 1) > 190) { finer = true; if (document.readyState === "complete") fetchFiner(); else window.addEventListener("load", fetchFiner); }
    cancelAnimationFrame(c.growing);
    (function frame(now) {
      from = from || now || 0;
      var u = grow && !calm.matches ? Math.min(1, ((now || from) - from) / 760) : 1;
      paint(c, d, { w: w + 2 * wide, h: h, x: x + wide, y: h - foot, step: step, k: k, cut: true, grow: u === 1 ? 1 : 1 - Math.pow(1 - u, 2) });
      if (u < 1) c.growing = requestAnimationFrame(frame);
    })(grow ? window.performance.now() : 0);
  }
  function fetchFiner() { glass.large(function () { var box = one.querySelector(".ob-stand"); if (box && !room) standLarge(box); }); }
  /* On a phone the plant of the first screen stands at the right edge, from the foot of its conversation up to the middle of
     the screen, and the words go round it: a float before them takes its outline (.ob-float). */
  var float = plate.querySelector(".ob-float");
  function roomFor(box, d, w) {
    var h = 0, out = 60, above = 116, n;   // a long leaf reaches past the plant's place, up to this far; the flower stands above the words
    box.style.height = "0";
    for (n = 0; n < 5; n += 1) {
      var was = h, at = float.getBoundingClientRect();
      h = Math.max(300, Math.min(640, Math.round(one.getBoundingClientRect().bottom - at.top)));
      if (Math.abs(h - was) < 2) break;
      float.style.height = h + "px"; float.style.shapeOutside = outline(d, w, h + above, out, above);
    }
    float.style.height = h + "px"; box.style.height = h + above + "px";
    return h + above;
  }
  // the left edge of the plant, line by line, as a shape for the words
  function outline(d, w, h, out, above) {
    var c = document.createElement("canvas"), k = Math.min(w * .3, (h - 28) / (d.n * .5 + 1.6)), W = w + out, points = [], y, x, i;
    paint(c, d, { w: W, h: h, x: w * .46 + out, y: h - 14, k: k, step: Math.min(k * 3.4, (h - 28 - k * 1.6) / d.n), sharp: 1 / Math.min(3, window.devicePixelRatio || 1), over: function (g) { g.drawImage(sheet, 0, 0, W, h); } });
    try { var px = c.getContext("2d").getImageData(0, 0, W, h).data; } catch { return ""; }
    for (y = above; y < h; y += 6) {
      var left = W;
      for (i = y; i < Math.min(h, y + 6); i += 1) for (x = 0; x < left; x += 1) if (px[(i * W + x) * 4 + 3] > 90) { left = x; break; }
      points.push(left + "px " + (y - above) + "px", left + "px " + (Math.min(h, y + 6) - above) + "px");
    }
    return "polygon(" + points.join(",") + "," + W + "px " + (h - above) + "px," + W + "px 0px)";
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
      var kind = c.getAttribute("data-head"), bud = kind === "needs_review", U = unit();
      paint(c, { n: 0, levels: [], leaks: new Set(), left: false, kind: kind, seed: .5 }, { w: 56 * U, h: 52 * U, x: (kind === "fail" ? 18 : 24) * U, y: (kind === "fail" ? 28 : kind === "flawed" ? 34 : 38) * U, step: 1, k: (bud ? 27 : kind === "good" ? 18.5 : 20) * U });
    }); });
    jobs.push(dry, paintWindow);
    all(".ob-field button, .ob-wait a").forEach(function (box) { jobs.push(function () { stand(box); }); });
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
  function addressOf(index) { return ob.querySelector(".cta-ink").href.split("#")[0] + "#overview?run=" + encodeURIComponent(data.runs[index].r); }
  function address(button) { return addressOf(+button.getAttribute("data-run")); }
  // the same card in every row stays lit while a plant is pointed at, and the rest steps back
  var kinTimer = 0;
  var kinds = all("[data-kind]", plate), held = null;       // an ending that was pressed stays lit
  function lightKin(button, kind) {
    var card = button && data.runs[+button.getAttribute("data-run")].c, way = kind || (button ? null : held);
    window.clearTimeout(kinTimer);
    kinTimer = window.setTimeout(function () { plants.forEach(function (b) { var d = data.runs[+b.getAttribute("data-run")]; b.classList.toggle("other", way ? d.k !== way : !!card && d.c !== card); }); }, kind ? 60 : button ? 150 : 120);
  }
  kinds.forEach(function (b) {
    var kind = b.getAttribute("data-kind");
    b.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") lightKin(null, kind); });
    b.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") lightKin(null); });
    b.addEventListener("focus", function () { if (b.matches(":focus-visible")) lightKin(null, kind); });
    b.addEventListener("click", function () { held = held === kind ? null : kind; kinds.forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-kind") === held ? "true" : "false"); }); lightKin(null); });
  });
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  var shownAt = -1e4, resting = 0;
  function show(button, by) {
    if (button === on && by !== "language") return;
    if (on) { on.removeAttribute("aria-pressed"); on.tabIndex = -1; }
    on = button; on.setAttribute("aria-pressed", "true"); on.tabIndex = 0;
    var d = data.runs[+button.getAttribute("data-run")], say = zh() ? 1 : 0, card = el("div", "ob-big"), side = el("div"), who = el("p", "ob-who"), list = el("ol");
    card.setAttribute("data-k", d.k); card.setAttribute("data-run", button.getAttribute("data-run"));
    var drawing = el("div", "ob-stand"); drawing.appendChild(button.querySelector("svg").cloneNode(true));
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
    link.addEventListener("click", function (e) {
      var c = drawing.querySelector("canvas"), r = c && c.getBoundingClientRect(), p = c && c.place;
      if (plain(e) || !p) return;
      e.preventDefault(); enterRun(link.href, +button.getAttribute("data-run"), { x: r.left + p.x, y: r.top + p.y, k: p.k, step: p.step }, c);
    });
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
      if (side.offsetHeight > place.clientHeight) place.style.minHeight = side.offsetHeight + "px";
    }
    // it leaves one row for another: the plant that was touched stays under the finger
    else if (touched) window.scrollBy({ top: button.getBoundingClientRect().top - top0, behavior: "instant" });
    if (glass && glass.isReady()) standLarge(drawing, grows && by !== "first");
  }
  function start() { return plants.filter(function (b) { var d = data.runs[+b.getAttribute("data-run")]; return d.l === (zh() ? "zh" : "en") && d.c === "loops" && d.x.length && d.n === 2; })[0]; }
  plate.addEventListener("pointerover", function (e) { var b = e.pointerType === "mouse" && e.target.closest("[data-run]"); window.clearTimeout(resting); if (b) resting = window.setTimeout(function () { show(b, "mouse"); }, 70); if (e.pointerType === "mouse" && !e.target.closest("[data-kind]")) lightKin(b || null); });
  plate.addEventListener("pointerleave", function () { window.clearTimeout(resting); lightKin(null); });
  // with a mouse the conversation has been seen by pointing: a press opens the whole of it in the tool. A finger sees it first
  plate.addEventListener("click", function (e) { var b = e.target.closest("[data-run]"); if (b && e.pointerType === "mouse" && !narrow.matches) enterRun(address(b), +b.getAttribute("data-run"), spotOf(b), b.querySelector("canvas")); else if (b) show(b, "touch"); });
  // a plant of a row, half as large again under the pointer (observatory.css); on its way it unfolds to all its turns
  function spotOf(b) { var r = b.getBoundingClientRect(), k = parseFloat(getComputedStyle(b).fontSize) * 1.42; return { x: r.left + r.width / 2, y: r.bottom, k: k, step: k * .66 * plantOf(b).n / data.runs[+b.getAttribute("data-run")].n }; }
  plate.addEventListener("focusin", function (e) { var b = e.target.closest("[data-run]"); if (b && b.matches(":focus-visible")) { show(b, "keys"); lightKin(b); } });
  plate.addEventListener("focusout", function () { lightKin(null); });
  plate.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;      // Alt and an arrow is the browser's Back
    var b = e.target.closest("[data-run]"), k = plants.indexOf(b), go = { ArrowRight: k + 1, ArrowLeft: k - 1 }[e.key];
    if (b && e.key === "Enter" && !narrow.matches) { e.preventDefault(); enterRun(address(b), +b.getAttribute("data-run"), spotOf(b), b.querySelector("canvas")); return; }
    if (!b || (e.key !== "ArrowUp" && e.key !== "ArrowDown" && go === undefined)) return;
    if (go === undefined) {                 // the plant of the row above or below that stands closest
      var x = b.getBoundingClientRect().left, rows = all(".ob-field", plate), next = rows[rows.indexOf(b.parentNode) + (e.key === "ArrowUp" ? -1 : 1)];
      if (!next) return;
      go = plants.indexOf(all("[data-run]", next).sort(function (p, q) { return Math.abs(p.getBoundingClientRect().left - x) - Math.abs(q.getBoundingClientRect().left - x); })[0]);
    }
    if (plants[go]) { e.preventDefault(); plants[go].focus(); }
  });
  narrow.addEventListener("change", function () { one.style.minHeight = ""; show(on || start(), "language"); });
  document.addEventListener("langchange", function () { show(on || start(), "language"); });
  show(start(), "first");

  // the key: a word lights its part, and the part its word
  var key = document.querySelector("[data-key]"), keyBox = key.querySelector("[data-key-plant]"), keyAt = null, lit = null, litFrom = 0, litting = 0;
  // it grows turn by turn once it is on the screen; what has grown lights its word, and a line runs from the part to the word
  var grown = 1, lines = key.querySelector(".ob-lines"), ROWS = { stem: .05, leaf: .2, red: .44, head: .9 }, LINES = { stem: .8, leaf: .68, red: .46, head: .92 };
  function keyPlant() {
    if (!glass || !glass.isReady() || !keyBox.parentNode.offsetWidth) return;
    var raw = JSON.parse(keyBox.getAttribute("data-key-plant")), d = plant(raw), w = keyBox.parentNode.offsetWidth, h = parseFloat(getComputedStyle(keyBox.parentNode).height), U = unit(), room4 = h - 40 * U, foot = h - 26 * U;
    var k = Math.min(w * .26, room4 / (d.n * .5 + 1.5)), step = Math.min(k * .8, (room4 - k * 1.4) / d.n), u = calm.matches || !lit ? 1 : Math.min(1, (window.performance.now() - litFrom) / 240);
    paint(keyBox, d, { w: w, h: h, x: w * .44, y: foot, step: step, k: k, cut: true, grow: grown, over: function (out, at, h) {
      keyAt = { at: at, k: k, d: d };
      out.globalAlpha = lit ? 1 - .66 * u : 1;
      glass.shade(out, sheet, w, h, k * .42, k * .16, lit ? .3 * (1 - u) : .3); out.globalAlpha = lit ? 1 - .66 * u : 1; out.drawImage(sheet, 0, 0, w, h);
      if (lit) { out.globalAlpha = 1; out.save(); out.clip(partOf(lit)); out.drawImage(sheet, 0, 0, w, h); out.restore(); }
    } });
    if (u < 1) { cancelAnimationFrame(litting); litting = requestAnimationFrame(keyPlant); }
    name4(d, { x: w * .44, y: foot, step: step, k: k, seed: d.seed });
  }
  /* The lines of the key, as on a botanical plate: each starts at its part and ends at its word. On one column the words of
     the drawing stand beside it. */
  var linesAt = "";
  function name4(d, o) {
    var at = glass.joints(d, o), k = o.k, top = at[d.n], g = lines.parentNode.getBoundingClientRect(), box = keyBox.getBoundingClientRect(), dx = box.left - g.left, dy = box.top - g.top, beside = window.innerWidth > 960, U = unit();
    var leaf = function (i, far) { var a = at[i - 1], b = at[i], t = glass.tip(d.levels[i - 1], i % 2 ? "r" : "l", b); return [(a.x + b.x) / 2 + t.x * k * far, (a.y + b.y) / 2 + t.y * k * far]; };
    var from = { head: [top.x + k * .6, top.y - k * .28], stem: [(at[5].x + at[6].x) / 2 + k * .02, (at[5].y + at[6].y) / 2], leaf: leaf(5, .8), red: leaf(3, .97) };
    var rows = beside ? null : { head: 0, stem: 1, leaf: 2, red: 3 }, made = [], ends = [];
    ["head", "stem", "leaf", "red"].forEach(function (name) {
      var row = key.querySelector("[data-for=" + name + "] dt"), r = row.getBoundingClientRect(), x = from[name][0] + dx, y = from[name][1] + dy, tx, ty;
      if (beside) { tx = r.left - g.left - 16 * U; ty = r.top - g.top + r.height / 2; } else { tx = dx + box.width * .8; ty = Math.max(y, rows[name] ? ends[rows[name] - 1] + 30 : 0); }
      ends.push(ty);
      // a line that would cross the red leaf goes past its tip first
      var turn = tx - (beside ? 54 * U : 22), tip = [from.red[0] + dx, from.red[1] + dy], over = beside && (name === "stem" || name === "leaf") && y + (ty - y) * (tip[0] - x) / (turn - x) > tip[1] - k * .42;
      made.push({ name: name, dot: [x.toFixed(1), y.toFixed(1)], line: "M" + x.toFixed(1) + " " + y.toFixed(1) + (over ? "H" + (tip[0] + 6).toFixed(1) : "") + "L" + turn.toFixed(1) + " " + ty.toFixed(1) + "H" + tx.toFixed(1),
        word: beside ? null : [(tx + 8).toFixed(1), (ty + 6).toFixed(1), row.querySelector(zh() ? ".zh" : ".en").textContent] });
    });
    if (JSON.stringify(made) !== linesAt) { linesAt = JSON.stringify(made); lines.textContent = ""; made.forEach(drawLine); }
    reach();
  }
  function drawLine(m) {
    var g = lines.appendChild(shape("g", { "data-l": m.name }));
    g.appendChild(shape("circle", { cx: m.dot[0], cy: m.dot[1], r: 2.3 * unit() }));
    g.appendChild(shape("path", { pathLength: 1, d: m.line }));
    if (m.word) g.appendChild(shape("text", { x: m.word[0], y: m.word[1] })).textContent = m.word[2];
  }
  function shape(tag, at) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(at).forEach(function (k) { s.setAttribute(k, at[k]); });
    return s;
  }
  function reach() { Object.keys(ROWS).forEach(function (name) { key.querySelector("[data-for=" + name + "]").classList.toggle("there", grown >= ROWS[name]); lines.querySelector("[data-l=" + name + "]").classList.toggle("there", grown >= LINES[name]); }); }
  document.addEventListener("langchange", keyPlant);
  if (glass && !calm.matches && "IntersectionObserver" in window) {
    grown = 0; key.setAttribute("data-growing", "");
    new window.IntersectionObserver(function (seen, watch) {
      if (!seen[seen.length - 1].isIntersecting) return;
      watch.disconnect();
      glass.whenReady(function () {
        var from = window.performance.now(), last = 0;
        requestAnimationFrame(function step(now) {
          var u = Math.max(0, Math.min(1, (now - from) / 3400));
          if (u < 1 && now - last < 15) { requestAnimationFrame(step); return; }
          last = now; grown = u < .5 ? 1.5 * u - u * u : u; keyPlant();
          if (u < 1) requestAnimationFrame(step); else window.setTimeout(function () { key.removeAttribute("data-growing"); }, 500);
        });
      });
    }, { threshold: .45 }).observe(key.querySelector(".ob-read-d"));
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
    if (name === lit || grown < 1) return;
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

  /* The plants that wait: each says which conversation it is, on one line under them; a press opens it in the tool */
  var wait = ob.querySelector(".ob-wait"), say = ob.querySelector("[data-wait-say]"), quiet = say.innerHTML, said = null;
  function tellWait(a) {
    if (a === said) return;
    said = a;
    all("a", wait).forEach(function (x) { x.classList.toggle("other", !!a && x !== a); });
    if (!a) { say.innerHTML = quiet; return; }
    var d = data.runs[+a.getAttribute("data-run")], quote = el("q", "", data.texts[d.t[0]].replace(/\s+/g, " ")), what = el("span", "", a.getAttribute("aria-label")), link = el("a", "text-link by-hand", zh() ? "读完整段" : "Read the whole conversation");
    quote.lang = d.l === "zh" ? "zh-CN" : "en"; link.href = a.href;
    say.textContent = ""; say.appendChild(quote); say.appendChild(what); say.appendChild(link);
  }
  wait.addEventListener("pointerover", function (e) { var a = e.pointerType === "mouse" && e.target.closest("a"); if (a) tellWait(a); });
  wait.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") tellWait(null); });
  wait.addEventListener("focusin", function (e) { if (e.target.matches(":focus-visible")) tellWait(e.target); });
  wait.addEventListener("focusout", function () { if (!touching) tellWait(null); });
  var touching = false;
  wait.addEventListener("click", function (e) {
    var a = e.target.closest("a");
    if (!a || plain(e)) return;
    // a finger sees first which one it is; its second touch opens it
    if (e.pointerType === "touch" && said !== a) { e.preventDefault(); touching = true; tellWait(a); return; }
    if (e.pointerType === "mouse") { e.preventDefault(); enterRun(a.href, +a.getAttribute("data-run"), standOf(a), a.querySelector("canvas")); }
  });
  function standOf(a) { var r = a.getBoundingClientRect(), k = parseFloat(getComputedStyle(a).fontSize), d = plantOf(a); return { x: r.left + r.width / 2, y: r.bottom, k: k, step: stepOf(a, d, k) * d.n / data.runs[+a.getAttribute("data-run")].n }; }
  document.addEventListener("langchange", function () { said = null; say.innerHTML = quiet; });

  /* The herbarium sheet: a dried flower lies across it beside its label, held by two strips of paper */
  function dry() {
    var c = ob.querySelector("[data-dry]"), box = c.parentNode, W = box.offsetWidth, H = box.offsetHeight;
    if (!glass || !W) return;
    // as long as the place allows, for a plant that lies at this slope
    var U = unit(), long = Math.min(W / .92, H / .56, 760 * U), k = Math.min(long * .16, 104 * U);
    paint(c, { n: 5, levels: [2, 3, 1, 2, 0], leaks: new Set(), left: false, kind: "fail", seed: .72 }, { w: long * .74, h: long, x: long * .37, y: long - 12, step: (long - 12 - k * 1.7) / 5, k: k });
  }

  /* Your files: the folder goes down into the window, and what comes out of it is flowers, no more. The plants at the back
     stand behind the folder, the others before it; the window's own front lies over all of them. */
  var pane = ob.querySelector("[data-window]"), beds = all("canvas", pane), grownFrom = 0, growingPane = 0, WINDOW = [
    // canvas, place, height, turns, outcome, help of each turn, the turn that leaked, seed (places and heights in parts of the picture)
    [0, .375, .66, 5, "good", [1, 2, 2, 1, 2], 0, .31], [0, .49, .73, 5, "good", [2, 1, 2, 2, 1], 0, .83], [0, .615, .63, 5, "good", [1, 2, 1, 2, 2], 0, .07],
    [1, .165, .50, 4, "good", [1, 2, 2, 1], 0, .58], [1, .232, .69, 5, "good", [2, 1, 2, 1, 2], 0, .44], [1, .288, .27, 2, "flawed", [2, 1], 0, .2],
    [1, .725, .30, 3, "needs_review", [1, 2, 1], 0, .5], [1, .772, .71, 5, "good", [1, 2, 1, 2, 1], 0, .69], [1, .842, .47, 4, "good", [2, 1, 2, 1], 0, .95],
  ].map(function (w) { return { bed: w[0], x: w[1], tall: w[2], d: { n: w[3], kind: w[4], levels: w[5], leaks: new Set(w[6] ? [w[6]] : []), left: false, seed: w[7] } }; });
  function paintWindow() {
    if (!glass || !glass.isReady() || !pane.offsetWidth) return;
    var W = pane.offsetWidth, size = Math.min(2.5, window.devicePixelRatio || 1), k = W * .066, now = window.performance.now(), more = false;
    beds.forEach(function (c, bed) {
      var g = sheet.getContext("2d"), out = c.getContext("2d");
      c.width = c.height = sheet.width = sheet.height = Math.round(W * size); g.setTransform(size, 0, 0, size, 0, 0); g.imageSmoothingQuality = "high";
      WINDOW.forEach(function (p, i) {
        var u = calm.matches ? 1 : grownFrom ? Math.max(0, Math.min(1, (now - grownFrom - i * 90) / 1300)) : 0, head = glass.height({ n: 0, kind: p.d.kind, left: false }, 0, k), small = p.d.kind === "good" ? 1 : .86;
        if (grownFrom && u < 1) more = true;
        if (p.bed === bed && u > 0) glass.draw(g, p.d, { x: p.x * W, y: .875 * W, step: (p.tall * W - head) / p.d.n, k: k * small, dpr: size, seed: p.d.seed, grow: 1 - Math.pow(1 - u, 2.2), lean: upright(p.d, k, (p.tall * W - head) / p.d.n, W * .1) });
      });
      out.setTransform(size, 0, 0, size, 0, 0); glass.shade(out, sheet, W, W, k * .42, k * .16, .3); out.drawImage(sheet, 0, 0, W, W);
    });
    cancelAnimationFrame(growingPane); if (more) growingPane = requestAnimationFrame(paintWindow);
  }
  if (glass && !calm.matches && "IntersectionObserver" in window) {
    pane.setAttribute("data-await", "");
    new window.IntersectionObserver(function (seen, watch) {
      if (!seen[seen.length - 1].isIntersecting) return;
      watch.disconnect(); pane.classList.add("in");
      var down = function () { pane.removeAttribute("data-await"); glass.whenReady(function () { grownFrom = window.performance.now() + 820; paintWindow(); }); }, folder = pane.querySelector(".ob-folder");
      if (folder.complete) requestAnimationFrame(down); else { folder.addEventListener("load", down, { once: true }); folder.addEventListener("error", down, { once: true }); }
    }, { threshold: .5 }).observe(pane);
  } else grownFrom = 1;

  /* The steps: one that was done is ticked and stays ticked on the next visit; a line says where to go on */
  var KEPT = "teachometry-observatory-steps", done = [], ticks = all("[data-step]", ob), kept = ob.querySelector("[data-kept]");
  try { done = JSON.parse(window.localStorage.getItem(KEPT)) || []; } catch { /* storage is optional */ }
  if (!Array.isArray(done)) done = [];
  // the step to do next is open, the others are one line each; pressing a line opens it
  var ops = ob.querySelector(".ob-local .ops"), lines3 = all("li", ops), openers = lines3.map(function (li, i) {
    var p = li.querySelector("p"), b = el("button", "ob-step"); b.type = "button";
    while (p.firstChild) b.appendChild(p.firstChild);
    p.appendChild(b); b.addEventListener("click", function () { openStep(li.classList.contains("open") ? -1 : i); });
    return b;
  });
  // a step that is folded still shows, faintly and on one line, what it would have you type
  lines3.forEach(function (li) {
    var say = el("code", "ob-peek"); say.setAttribute("aria-hidden", "true");
    say.textContent = li.querySelector("pre").textContent.trim().split("\n").join(" · "); li.querySelector("p").appendChild(say);
  });
  ops.setAttribute("data-live", "");
  function openStep(i) { lines3.forEach(function (li, n) { li.classList.toggle("open", n === i); openers[n].setAttribute("aria-expanded", n === i ? "true" : "false"); }); }
  function tick(back) {
    var next = ticks.findIndex(function (b, i) { return done.indexOf(i + 1) < 0; });
    ticks.forEach(function (b, i) { var is = done.indexOf(i + 1) >= 0; b.setAttribute("aria-pressed", is ? "true" : "false"); b.closest("li").classList.toggle("done", is); b.closest("li").classList.toggle("next", done.length > 0 && i === next); });
    openStep(next);
    kept.hidden = !back || !done.length;
    if (!kept.hidden) kept.textContent = next < 0 ? (zh() ? "三步都做完了。" : "All three steps are done.") : zh() ? "上次做到第 " + next + " 步，从第 " + (next + 1) + " 步接着来。" : "Last time you did step " + next + ". Go on with step " + (next + 1) + ".";
  }
  ticks.forEach(function (b, i) { b.addEventListener("click", function () {
    var n = i + 1, on = done.indexOf(n) < 0;
    // a later step stands on the earlier ones
    done = ticks.map(function (x, k) { return k + 1; }).filter(function (k) { return on ? k <= n || done.indexOf(k) >= 0 : k < n; });
    try { if (done.length) window.localStorage.setItem(KEPT, JSON.stringify(done)); else window.localStorage.removeItem(KEPT); } catch { /* storage is optional */ }
    tick(false);
  }); });
  tick(true);
  document.addEventListener("langchange", function () { tick(!kept.hidden); });

  /* The views: a name lights at once, and the page turns to its sheet when the pointer stays on it. A leaf is twelve narrow
     strips, each hinged on the one before; its free edge goes first, so that the paper bends. Towards the front of the list
     the same leaf comes back. */
  var views = document.querySelector("[data-views]"), items = all("li", views), page = 0, staying = 0, back = null;
  function sheetOf(i) { return all("figure img", items[i]).filter(function (m) { return m.offsetWidth; })[0]; }
  function name(i) { items.forEach(function (li, n) { li.toggleAttribute("data-on", n === i); }); beside(i); }
  // the sheet stands next to the name that is chosen, as far as the list is longer than the sheet with its line
  function beside(i) {
    var first = items[0].getBoundingClientRect(), last = items[items.length - 1].getBoundingClientRect(), says = items[i].querySelector(".ob-says"), own = sheetOf(i), over = own ? last.bottom - first.top - own.offsetHeight - says.offsetHeight - 26 : 0;
    views.style.setProperty("--down", (narrow.matches ? 0 : Math.max(0, Math.min(over, items[i].getBoundingClientRect().top - first.top))).toFixed(1) + "px");
  }
  function settle() { if (back) { var end = back; back = null; end(); } }
  function turnTo(i) {
    window.clearTimeout(staying);
    if (i === page) return;
    settle();
    var from = page, on = Math.max(from, i) === i, under = sheetOf(from), over = sheetOf(i), leafOf = on ? under : over;
    page = i;
    leaveSpot();
    if (calm.matches || narrow.matches || !leafOf || !under || !over || !over.complete || !over.naturalWidth || !leafOf.animate) return;
    var box = leafOf.getBoundingClientRect(), leaf = el("li", "ob-leaf"), cast = el("span", "ob-cast"), N = 12, T = 780, at = leaf, w = box.width / N, k, f;
    leaf.setAttribute("aria-hidden", "true"); leaf.appendChild(cast);
    var ease = function (u) { u = Math.max(0, Math.min(1, u)); return u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2; };
    // how far the strip k has turned at the moment u: the free edge is ahead of the spine
    var angle = function (k, u) { return k < 0 ? 0 : -91 * ease(u * 1.34 - .34 * (1 - Math.pow(k / (N - 1), 1.3))); };
    for (k = 0; k < N; k += 1) {
      var strip = el("i"), front = el("b"), turns = [], dark = [];
      strip.style.cssText = "width:" + w + "px;left:" + (k ? w : 0) + "px";
      front.style.cssText = "background-image:url(\"" + leafOf.currentSrc + "\");background-size:" + box.width + "px " + box.height + "px;background-position:" + -k * w + "px 0";
      for (f = 0; f <= 16; f += 1) { var u = f / 16, a = angle(k, u); turns.push({ transform: "rotateY(" + (a - angle(k - 1, u)) + "deg)" }); dark.push({ opacity: Math.min(.42, Math.abs(a) / 91 * .42) }); }
      strip.appendChild(front); strip.appendChild(el("b")); at.appendChild(strip); at = strip;
      var shade = el("span", "ob-shade"); front.appendChild(shade);
      strip.animate(turns, { duration: T, direction: on ? "normal" : "reverse", fill: "both" });
      shade.animate(dark, { duration: T, direction: on ? "normal" : "reverse", fill: "both" });
    }
    var fall = cast.animate([{ opacity: 0, transform: "scaleX(1)" }, { opacity: 1, transform: "scaleX(.9)", offset: .3 }, { opacity: .8, transform: "scaleX(.3)", offset: .8 }, { opacity: 0, transform: "scaleX(.05)" }], { duration: T, direction: on ? "normal" : "reverse", fill: "both" });
    at = leaf.firstChild.nextSibling; at.animate([{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0, offset: .86 }, { opacity: 0 }], { duration: T, direction: on ? "normal" : "reverse", fill: "both" });
    if (!on) { items[from].setAttribute("data-under", ""); items[i].setAttribute("data-wait", ""); }
    views.appendChild(leaf);
    function end() { leaf.remove(); if (!on) { items[from].removeAttribute("data-under"); items[i].removeAttribute("data-wait"); } }
    if (!on) back = end;
    fall.onfinish = function () { if (back === end) back = null; end(); };
  }
  views.setAttribute("data-live", "");
  function open(e) { var i = items.indexOf(e.target.closest("li")); if (i >= 0) { name(i); turnTo(i); } }
  views.addEventListener("pointerover", function (e) {
    var i = e.pointerType === "mouse" && e.target.closest("h3") ? items.indexOf(e.target.closest("li")) : -1;
    if (i < 0) return;
    name(i); window.clearTimeout(staying); staying = window.setTimeout(function () { turnTo(i); }, 90);
  });
  views.addEventListener("focusin", open);

  /* The plants on a sheet are the conversations themselves: the one pointed at stands out of the sheet and says which it is,
     and a press goes to it. Where they stand was noted when the sheets were taken (tools/capture-observatory.mjs). */
  var SPOTS = JSON.parse(ob.querySelector("[data-spots]").textContent), VIEW = items.map(function (li) { return li.querySelector("h3 a").hash.slice(1); }), spot = null;
  function leaveSpot() {
    if (!spot) return;
    spot.link.href = spot.href; spot.figure.classList.remove("on-plant"); spot.made.forEach(function (n) { n.remove(); }); spot = null;
  }
  function spotUnder(figure, e) {
    var i = items.indexOf(figure.closest("li")), r = figure.getBoundingClientRect(), list = (SPOTS[VIEW[i]] || {})[zh() ? "zh" : "en"] || [], x = (e.clientX - r.left) / r.width * 1000, y = (e.clientY - r.top) / r.width * 1000, near = null;
    if (i !== page || views.querySelector(".ob-leaf")) return null;
    list.forEach(function (s) {
      if (s.length === 5 ? x >= s[1] && x <= s[1] + s[3] && y <= s[2] && y > s[2] - s[4] : Math.abs(x - s[1]) <= s[3] / 2 + 1 && y <= s[2] + 5 && y >= s[2] - s[4] - 6) if (!near || Math.abs(x - s[1]) < Math.abs(x - near[1])) near = s;
    });
    return near;
  }
  function pointAt(figure, s) {
    var d = data.runs[s[0]], link = figure.querySelector("a"), W = figure.offsetWidth / 1000, row = s.length === 5, slip = el("div", "ob-slip " + d.k), say = zh() ? 1 : 0, top;
    leaveSpot();
    spot = { s: s, figure: figure, link: link, href: link.href, made: [slip] };
    link.href = addressOf(s[0]); figure.classList.add("on-plant");
    slip.appendChild(el("b", "", data.kind[d.k][say])); slip.appendChild(document.createTextNode((say ? "\u2002" : " ") + data.card[d.c][say] + " · " + d.w.replace(" (synthetic)", "")));
    slip.appendChild(el("small", "", say ? d.n + " 轮，点开读原话" : d.n + (d.n === 1 ? " turn" : " turns") + ", press to read it"));
    if (row) {
      var band = el("div", "ob-spot-row"); band.style.cssText = "left:" + s[1] * W + "px;top:" + (s[2] - s[4]) * W + "px;width:" + s[3] * W + "px;height:" + s[4] * W + "px";
      figure.appendChild(band); spot.made.push(band); spot.at = { x: (s[1] + s[3] * .25) * W, y: s[2] * W, k: s[4] * W * .4, step: s[4] * W * .3 }; top = s[2] - s[4];
    } else if (glass && glass.isReady()) {
      var shown = glass.fold(plant(d)), k = s[5] * W * 1.5, step = s[6] * W * 1.5, w = k * 6, h = glass.height(shown, step, k) + k * 1.2, c = el("canvas", "ob-spot");
      figure.appendChild(c); spot.made.push(c); c.style.left = s[1] * W - w / 2 + "px"; c.style.top = s[2] * W - h + k * .5 + "px";
      paint(c, shown, { w: w, h: h, x: w / 2, y: h - k * .5, step: step, k: k, lean: upright(shown, k, step, s[3] * W), sharp: 1.2 });
      spot.at = { x: s[1] * W, y: s[2] * W, k: k, step: step * shown.n / d.n }; spot.own = c; top = s[2] - (h - k) / W;
    }
    figure.appendChild(slip);
    slip.style.left = Math.max(8, Math.min(figure.offsetWidth - slip.offsetWidth - 8, s[1] * W - (row ? -s[3] * W * .5 : 0) - slip.offsetWidth / 2)) + "px";
    slip.style.top = (top * W - slip.offsetHeight - 8 > 6 ? top * W - slip.offsetHeight - 8 : s[2] * W + 12) + "px";
  }
  views.addEventListener("pointermove", function (e) {
    var figure = e.pointerType === "mouse" && !narrow.matches && e.target.closest("figure"), s = figure && spotUnder(figure, e);
    if (!s) leaveSpot(); else if (!spot || spot.s !== s) pointAt(figure, s);
  });
  views.addEventListener("pointerleave", leaveSpot);
  // the sheet keeps its place beside its name when the page or its language changes
  document.addEventListener("langchange", function () { leaveSpot(); beside(page); });
  new ResizeObserver(function () { leaveSpot(); beside(page); }).observe(views);

  /* Into the tool. The plant that was pressed grows from its place to the one it has beside its conversation there, over the
     tool's own paper; a sheet opens out to the window. The tool's page starts on the same picture (tools/build-observatory.mjs,
     "arrive") and goes on from it. Coming back, the plant returns to its row. */
  var ARRIVAL = "teachometry-arrival", room = null, fetched = false;
  function ahead() { if (fetched) return; fetched = true; var l = el("link"); l.rel = "prefetch"; l.href = ob.querySelector(".cta-ink").href.split("#")[0]; document.head.appendChild(l); }
  plate.addEventListener("pointerover", ahead, { once: true }); views.addEventListener("pointerover", ahead, { once: true });
  if (glass) plate.addEventListener("pointerover", function () { if (!finer) { finer = true; fetchFiner(); } }, { once: true });
  // the tool's rail: folded where the reader folded it, or where the window is narrow
  function rail() { var kept = null; try { kept = window.localStorage.getItem("premium-dashboard-rail"); } catch { /* storage is optional */ } return kept === "compact" || (kept !== "full" && window.innerWidth <= 1199) ? 52 : 232; }
  function placeThere(d) {
    var W = Math.max(300, Math.min(640, window.innerWidth * .25)), H = window.innerHeight - 68, step = Math.max(12, Math.min(190, W * .36, (H - 114) / (d.n + 1.7)));
    return { x: rail() + W * .46, y: window.innerHeight - 74, step: step, k: Math.min(step * .92, W * .29, 176) };
  }
  function eased(u) { return u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2; }
  function through(ms, draw, done) {
    var t0 = window.performance.now();
    requestAnimationFrame(function step(now) { var u = Math.max(0, Math.min(1, (now - t0) / ms)); draw(eased(u), u); if (u < 1) requestAnimationFrame(step); else done(); });
  }
  function go(href, kept) { try { kept.t = Date.now(); window.sessionStorage.setItem(ARRIVAL, JSON.stringify(kept)); } catch { /* the tool opens as it always did */ } window.location.href = href; }
  // from: where the plant stands now; own: its canvas on the page
  function enterRun(href, index, from, own) {
    var d = plant(data.runs[index]);
    if (room) return;
    if (calm.matches || window.innerWidth < 900 || !glass || !glass.isReady() || !from) { window.location.href = href; return; }
    var to = placeThere(d), c = el("canvas"), W = root.clientWidth, H = window.innerHeight, size = Math.min(2, window.devicePixelRatio || 1);
    room = el("div", "ob-room"); room.setAttribute("aria-hidden", "true"); room.style.background = "none"; room.appendChild(c); document.body.appendChild(room);
    c.width = W * size; c.height = H * size; c.style.width = W + "px"; c.style.height = H + "px";
    var g = c.getContext("2d");
    function draw(e, u) {
      room.style.background = "rgba(249, 250, 253, " + Math.min(1, u * 1.7) + ")";
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(size, 0, 0, size, 0, 0); g.imageSmoothingQuality = "high";
      glass.draw(g, d, { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, step: from.step * Math.pow(to.step / from.step, e), k: from.k * Math.pow(to.k / from.k, e), dpr: size, seed: d.seed, lean: Math.sin(u * Math.PI) * .1 * (from.x > to.x ? 1 : -1) });
    }
    if (own) own.style.visibility = "hidden";
    room.undo = function () { through(420, function (e, u) { draw(1 - e, 1 - u); }, function () { room.remove(); room = null; if (own) own.style.visibility = ""; }); };
    through(560, draw, function () {
      var cut = el("canvas"), x = Math.max(0, Math.floor(to.x - to.k * 2.3)), y = Math.max(0, Math.floor(to.y - to.step * (d.n + 1) - to.k * 1.5)), w = Math.min(W - x, Math.ceil(to.k * 4.6)), h = Math.ceil(to.y + to.k * .4) - y;
      cut.width = w * size; cut.height = h * size; cut.getContext("2d").drawImage(c, -x * size, -y * size);
      to.seed = d.seed;
      go(href, { run: data.runs[index].r, at: to, src: cut.toDataURL("image/webp", .92), x: x, y: y, w: w, h: h });
    });
  }
  function enterView(link) {
    var picture = link && all("img", link).filter(function (m) { return m.offsetWidth; })[0], from = picture && picture.getBoundingClientRect(), copy;
    if (room || !from || calm.matches || window.innerWidth < 900) return false;
    var W = root.clientWidth, H = window.innerHeight, to = { x: rail(), y: 172, w: W - rail() }, ratio = from.height / from.width;
    room = el("div", "ob-room"); room.setAttribute("aria-hidden", "true"); copy = el("img"); copy.src = picture.currentSrc; copy.style.cssText = "display:block;transform-origin:0 0;width:" + from.width + "px;height:" + from.height + "px;max-width:none"; room.appendChild(copy); document.body.appendChild(room);
    function draw(e) {
      var x = from.left + (to.x - from.left) * e, y = from.top + (to.y - from.top) * e, w = from.width + (to.w - from.width) * e, left = from.left * (1 - e), top = from.top * (1 - e), right = (W - from.right) * (1 - e), bottom = (H - from.bottom) * (1 - e);
      copy.style.transform = "translate(" + x + "px," + y + "px) scale(" + w / from.width + ")"; room.style.clipPath = "inset(" + top + "px " + right + "px " + bottom + "px " + left + "px)";
    }
    room.style.visibility = "hidden"; draw(0);
    room.undo = function () { through(420, function (e) { draw(1 - e); }, function () { room.remove(); room = null; }); };
    function start() { room.style.visibility = ""; through(480, draw, function () { go(link.href, { src: picture.currentSrc, x: to.x, y: to.y, w: to.w, h: to.w * ratio }); }); }
    copy.decode().then(start, start);
    return true;
  }
  /* "Open the sample": the bed itself goes over into the tool. Its rows stay where they are while the page round them turns to
     the tool's paper; there each row goes to its own place among the tutors (tools/build-observatory.mjs, "arrive"). */
  function enterBed(link) {
    var rows = all(".ob-field", plate), size = Math.min(1.5, window.devicePixelRatio || 1), kept = [], H = window.innerHeight;
    if (room || calm.matches || window.innerWidth < 900 || !glass || !glass.isReady() || ob.classList.contains("planting") || rows[0].getBoundingClientRect().top > H * .92) return false;
    room = el("div", "ob-room"); room.setAttribute("aria-hidden", "true"); room.style.background = "transparent"; document.body.appendChild(room);
    rows.forEach(function (row) {
      var own = all("button", row), r = row.getBoundingClientRect(), last = own[own.length - 1].getBoundingClientRect(), out = 46, w = Math.ceil(last.right - r.left) + 2 * out, h = Math.ceil(r.height) + 60, c = el("canvas"), g, a = own[0].getBoundingClientRect();
      c.width = w * size; c.height = h * size; g = c.getContext("2d"); g.setTransform(size, 0, 0, size, 0, 0); g.imageSmoothingQuality = "high";
      own.forEach(function (b) { var p = b.querySelector("canvas"), q = p && p.getBoundingClientRect(); if (q && p.width) g.drawImage(p, q.left - r.left + out, q.top - r.top + 48, q.width, q.height); });
      c.style.cssText = "width:" + w + "px;height:" + h + "px;left:" + (r.left - out) + "px;top:" + (r.top - 48) + "px"; room.appendChild(c);
      kept.push({ src: "", x: r.left - out, y: r.top - 48, w: w, h: h, n: own.length, a: a.left + a.width / 2, b: last.left + last.width / 2, foot: r.bottom });
    });
    room.undo = function () { through(360, function (e) { room.style.background = "rgba(249, 250, 253, " + (1 - e) + ")"; }, function () { room.remove(); room = null; plate.classList.remove("gone-over"); }); };
    plate.classList.add("gone-over");
    through(420, function (e) { room.style.background = "rgba(249, 250, 253, " + e + ")"; }, function () {
      all("canvas", room).forEach(function (c, i) { kept[i].src = c.toDataURL("image/webp", .9); });
      go(link.href, { rows: kept });
    });
    return true;
  }
  ob.querySelector(".cx-actions .cta-ink").addEventListener("click", function (e) { if (!plain(e) && enterBed(this)) e.preventDefault(); });
  function plain(e) { return e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey; }
  views.addEventListener("click", function (e) {
    var link = e.target.closest("a"); if (!link || plain(e)) return;
    if (spot && spot.at && link === spot.link) {
      var r = spot.figure.getBoundingClientRect(), at = spot.at, own = spot.own;
      e.preventDefault(); enterRun(link.href, spot.s[0], { x: r.left + at.x, y: r.top + at.y, k: at.k, step: at.step }, own); return;
    } if (enterView(all("figure a", link.closest("li"))[0])) e.preventDefault(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && room) { try { window.sessionStorage.removeItem(ARRIVAL); } catch { /* nothing was kept */ } room.undo(); } });
})();
