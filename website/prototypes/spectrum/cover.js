/* Teachometry · cover — a real kaleidoscope, rendered in Blender (Cycles).
   Two mirrors at 30° over a chamber of cathedral and dichroic glass, millefiori slices, cut
   crystal and air bubbles in oil. The page opens on a still rosette; scrolling turns the chamber
   by 15°, so the pattern slowly re-forms. The picture itself never spins, and nothing moves unless
   the reader scrolls; with reduced motion the still rosette stays.
   Frames: assets/cover/K_000–K_119.webp (1400×1400, transparent outside the eyepiece; a 1000px copy
   in assets/cover-m/ for small screens, an 1800px set in assets/cover-l/ for 4K screens at rest), rendered by
   render/render_k.sh and render/cover4k.py (mandala.py, one wedge per frame, folded by render/fold.py). The first is the still
   the page opens on; the others come as a reel (reel.js), a seventh of their weight, and one by one only
   to a browser that cannot decode it. */
/* global window, document, requestAnimationFrame, Image, setTimeout, URL */
(function () {
  "use strict";

  var hero = document.querySelector("[data-hero]");
  var canvas = document.querySelector("[data-seq]");
  if (!hero || !canvas || !canvas.getContext) return;
  var stage = canvas.parentElement;
  var ctx = canvas.getContext("2d");
  var readF = hero.querySelector("[data-seq-frame]");
  var root = document.documentElement;
  // the eyepiece is at most ~520 CSS px wide on phones and small tablets: there a 1000px set
  // looks the same and weighs about half as much
  var small = Math.min(window.innerWidth, window.innerHeight * 1.25) <= 700;
  // frames sit next to this script, wherever the page itself lives (/ or /zh-cn/)
  var BASE = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");
  // on a 4K screen the eyepiece is up to 1728 pixels wide (80% of the window's height)
  var large = !small && Math.min(window.innerHeight * 0.8, window.innerWidth * 0.6) * Math.min(window.devicePixelRatio || 1, 2) > 1460;
  var DIR = BASE + (small ? "assets/cover-m/" : "assets/cover/");   // the pictures in motion
  var FINE = large ? BASE + "assets/cover-l/" : DIR;                // the first picture, and those at rest

  function reduced() {
    return root.getAttribute("data-motion") === "reduce" ||
      (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function pad(n) { return ("00" + n).slice(-3); }
  function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  var N = 120, SEQ = "K_", BUDGET = small ? 100e6 : 150e6;
  // Each frame is fetched once and kept compressed (about 13 MB for the phone set, 17 MB for the
  // large one). Decoding all 120 would take half a gigabyte or more, so the browser used to drop
  // decoded frames and decode them again in the middle of a scroll, which made the cover stutter.
  // Instead frames are decoded off the main thread, at the size they are drawn, into two sets:
  // - every STEP-th frame across the whole turn, kept for good: a fast scroll (a mouse wheel moves
  //   about ten frames a notch, faster than frames can be decoded) always has a frame close by,
  //   and the frames in between are blended;
  // - every frame near the reader's place, decoded as the scroll arrives there.
  var blobs = new Array(N), bmps = new Array(N), bmpSize = new Array(N), pending = new Array(N);
  var SRC = small ? 1000 : 1400, FINEST = large ? 1800 : SRC;   // the frames' own pixel size, in motion and at rest
  var size = 0;                   // the pixel size frames are decoded at: the eyepiece on screen
  var R = 8;                      // frames kept decoded on each side of the reader's place
  var STEP = 4;                   // the spacing of the frames kept for good
  var at = [0, 0];                // the frame shown, and the frame the scroll is heading to
  var decoding = 0;
  var WORKERS = Math.max(2, Math.min(4, ((window.navigator && window.navigator.hardwareConcurrency) || 4) - 1));
  var reel = null, way = 0;       // where the frames after the first come from: 0 not settled yet, 1 the reel, 2 the folder
  function pic(k) { return k && reel ? reel.frames[k] : bmps[k]; }
  function ready(k) { return !!pic(k); }
  function kept(k) { return k % STEP === 0 || k === N - 1; }
  function near(k) { return kept(k) || Math.abs(k - at[0]) <= R || Math.abs(k - at[1]) <= R; }
  function drop(bm) { if (bm && bm.close) bm.close(); }
  function toBitmap(blob, px, whole) {
    if (window.createImageBitmap) {
      var opts = px && px < whole ? { resizeWidth: px, resizeHeight: px, resizeQuality: "high" } : undefined;
      return window.createImageBitmap(blob, opts).catch(function () { return window.createImageBitmap(blob); });
    }
    return new Promise(function (resolve, reject) {
      var i = new Image();
      i.onload = function () { resolve(i); };
      i.onerror = reject;
      i.src = URL.createObjectURL(blob);
    });
  }
  // the size a frame is decoded at: the first is also the picture the page opens on, as fine as the screen shows it
  function pixels(k) { return k ? size : Math.min(FINEST, canvas.width); }
  function start(k) {
    var px = pixels(k);
    pending[k] = true; decoding++;
    toBitmap(blobs[k], px, k ? SRC : FINEST).then(function (bm) {
      pending[k] = false; decoding--;
      if (!near(k)) drop(bm);
      else {
        if (bmps[k] !== bm) drop(bmps[k]);
        bmps[k] = bm; bmpSize[k] = px;
        if (k === 0) hero.setAttribute("data-cover", "on");
        kick();
      }
      settle();
    }, function () {
      pending[k] = false; decoding--;
      if (k === 0) hero.setAttribute("data-cover", "off");
      settle();
    });
  }
  // free the frames out of reach, then decode: the frames near the reader closest first, then the
  // frames kept for good, closest first
  function settle() {
    if (!size) return;
    for (var k = 1; k < N; k++) if (bmps[k] && !near(k)) { drop(bmps[k]); bmps[k] = null; }
    var order = [0], d, j;
    function add(n) { if (n > 0 && n < N && order.indexOf(n) < 0) order.push(n); }
    for (d = 0; d <= R; d++) { add(at[1] + d); add(at[1] - d); add(at[0] + d); add(at[0] - d); }
    for (d = 0; d < N; d++) { if (kept(at[1] + d)) add(at[1] + d); if (kept(at[1] - d)) add(at[1] - d); }
    for (var i = 0; i < order.length && decoding < WORKERS; i++) {
      j = order[i];
      if (blobs[j] && !pending[j] && (!bmps[j] || bmpSize[j] !== pixels(j))) start(j);
    }
  }
  var got = 0;   // bytes of cover frames received so far
  function load(k) {
    return window.fetch((k ? DIR : FINE) + SEQ + pad(k) + ".webp", { priority: "low" })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
      .then(function (b) { blobs[k] = b; got += b.size; settle(); });
  }

  load(0).catch(function () { hero.setAttribute("data-cover", "off"); });
  // Only the still frame loads with the page. The rest of the sequence waits until the reader shows
  // they will scroll: a light warm-up of the first few frames after the page settles, then every
  // 4th frame so the whole scroll is covered early, then the frames in between. With reduced motion
  // or Save-Data nothing more is fetched.
  // On a slow connection the sequence stops after every 4th frame (a quarter of the weight): those
  // are the frames kept decoded for the whole turn, and the cover blends between them as it does
  // while the others are still on their way. "Slow" is what the browser reports (2g/3g) or what
  // the frames themselves measured: under 500 KB a second while they were being fetched.
  var queue = [];
  [4, 2, 1].forEach(function (step) {
    for (var j = 0; j < N; j += step) if (queue.indexOf(j) < 0 && j !== 0) queue.push(j);
  });
  var FILL = queue.length - Math.ceil(N / STEP) + 1;   // what is left once every 4th frame is in
  var conn = window.navigator && window.navigator.connection;
  var saveData = !!(conn && conn.saveData);
  var limit = 0, inflight = 0, busy = 0, busyFrom = 0;
  function slow() {
    if (conn && /(^|-)[23]g$/.test(conn.effectiveType || "")) return true;
    var ms = busy + (inflight ? Date.now() - busyFrom : 0);
    return ms > 0 && got / ms < 500;
  }
  var decided = false;
  function pump() {
    // the frames in between are asked for only once the first pass is in, and only if it was quick
    if (!decided && queue.length <= FILL) {
      if (inflight) return;
      decided = true;
      if (slow()) queue.length = 0;
    }
    while (queue.length && inflight < 4 && limit > 0) {
      if (!decided && queue.length <= FILL) break;
      var k = queue.shift(); limit--;
      if (!inflight++) busyFrom = Date.now();
      var next = function () { if (!--inflight) busy += Date.now() - busyFrom; setTimeout(pump, 0); };
      load(k).then(next, next);
    }
  }
  // The reel, if this browser can decode one. The page only needs it once the reader turns the glass, so it is asked
  // for with the first frames, not with the page.
  function choose() {
    if (way) return;
    way = 1;
    var folder = function () { reel = null; way = 2; STEP = stepFor(size); settle(); pump(); };
    import(BASE + "reel.js").then(function (m) {
      if (window.Worker && window.createImageBitmap) picture = m.picture;
      return m.openReel({ dir: DIR, n: N, size: function () { return [size, size]; }, budget: BUDGET, changed: kick, refused: folder });
    }).then(function (r) { if (!r) { folder(); return; } reel = r; ask(); }).catch(folder);
  }
  // the reel's first file for a start, all of them once the reader moves, those near the place first
  function ask() {
    if (!reel) return;
    var list = [0], d;
    if (limit === Infinity) for (d = 0; d < N; d++) { if (at[1] + d < N) list.push(at[1] + d); if (at[1] - d >= 0) list.push(at[1] - d); }
    reel.seek(at[0], at[1]);
    reel.fetch(list);
  }
  // In motion the reel's frames are pressed hard, and a 4K screen gets the 1400px ones. Nobody sees that while the
  // glass turns; once the reader has stopped, the finest frames of the place it comes to rest at are fetched while it
  // still eases there, and they take over when it stands still.
  var place = "", goal = -1, soon = 0, sharp = 0, fine = {}, called = {}, picture = null;
  function fetchFine(k) {
    var px = pixels(0);
    if (!k || called[k] || fine[k] && fine[k].px === px) return;
    called[k] = true;
    var url = FINE + SEQ + pad(k) + ".webp";
    (picture ? picture(url, px < FINEST ? px : 0) : window.fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
      .then(function (blob) { return toBitmap(blob, px, FINEST); }))
      .then(function (bm) { called[k] = false; if (fine[k]) drop(fine[k].bm); fine[k] = { bm: bm, px: px }; kick(); }, function () { called[k] = false; });
  }
  function finest(k) { return k ? fine[k] && fine[k].bm : bmps[0]; }
  function rest(x) {
    var lo = Math.floor(x), hi = x - lo > 0.02 ? lo + 1 : lo, now = (reel || large && way === 2) && hi ? lo + "-" + hi + "-" + pixels(0) : "";
    if (now === place && x === goal) return;
    place = now; goal = x; window.clearTimeout(soon);
    Object.keys(fine).forEach(function (k) { if (+k !== lo && +k !== hi) { drop(fine[k].bm); delete fine[k]; } });
    if (now) soon = window.setTimeout(function () { fetchFine(lo); if (hi !== lo) fetchFine(hi); }, 120);
  }
  function allow(n) { if (reduced() || saveData) return; limit = Math.max(limit, n); choose(); if (way === 2) pump(); else ask(); }
  var INTENT = ["wheel", "touchmove", "keydown", "scroll"];
  function intent() {
    if (reduced() || saveData) return;
    INTENT.forEach(function (t) { window.removeEventListener(t, intent); });
    allow(Infinity);
  }
  INTENT.forEach(function (t) { window.addEventListener(t, intent, { passive: true }); });
  window.addEventListener("load", function () {
    var warm = function () { setTimeout(function () { allow(6); }, 1200); };
    // a page opened ahead of a click (speculation rules) waits for the click
    if (document.prerendering) document.addEventListener("prerenderingchange", warm, { once: true }); else warm();
  });

  // the nearest decoded frames on each side of a float index, looking no further than the spacing
  // of the frames kept for good: a frame from elsewhere in the turn is never shown in its place
  // (null: nothing close is decoded yet, so the picture already drawn stays)
  function around(x) {
    var lo = Math.floor(x), hi = Math.ceil(x), a = lo, b = hi, reach = reel ? reel.step : STEP;
    while (a >= 0 && lo - a <= reach && !ready(a)) a--;
    while (b < N && b - hi <= reach && !ready(b)) b++;
    var okA = a >= 0 && lo - a <= reach && ready(a), okB = b < N && b - hi <= reach && ready(b);
    if (!okA && !okB) return null;
    if (!okA) a = b;
    if (!okB) b = a;
    return { a: pic(a), b: pic(b), f: b === a ? 0 : (x - a) / (b - a), solid: !!reel && b > 0 };
  }

  // the frames kept for good: about 100 MB on phones, 150 MB on larger screens
  // (every 3rd frame for a phone eyepiece, every 4th for a laptop, every 7th at the full 1400px)
  function stepFor(px) {
    var step = 2;
    while (step < 8 && Math.ceil(N / step) * px * px * 4 > BUDGET) step++;
    return step;
  }

  var dpr = 1, CX = 0, CY = 0, D = 0;
  var tall = window.matchMedia("(max-aspect-ratio: 9/10)");   // the same question home.css asks for the copy's place and size
  var copy = hero.querySelector(".hero-copy");
  // Place the eyepiece: right of the cover copy on wide screens, above it on narrow ones.
  function layout() {
    var w = stage.clientWidth, h = stage.clientHeight, rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize) / 16 || 1, bar = 60 * rem, g = Math.max(16, Math.min(56 * rem, w * 0.04));   // --bar-h and --gutter
    if (tall.matches) {
      D = Math.min(w - 2 * g, h * 0.5); CX = w / 2; CY = bar + 12 + D / 2;
    } else {
      var cr = copy ? copy.getBoundingClientRect().right - stage.getBoundingClientRect().left : w * 0.38;
      D = Math.min(h * 0.8, w * 0.6);
      CX = Math.max(w * 0.62, cr + D * 0.36);
      if (CX + D / 2 > w - g) { D = Math.max(h * 0.5, 2 * (w - g - Math.max(w * 0.6, cr + 24)) / 1.36); CX = Math.min(w - g - D / 2, Math.max(w * 0.6, cr + D * 0.36)); }
      CY = bar / 2 + h / 2 + 8;
    }
    stage.style.setProperty("--cx", CX.toFixed(1) + "px");
    stage.style.setProperty("--cy", CY.toFixed(1) + "px");
    stage.style.setProperty("--d", D.toFixed(1) + "px");
  }
  // the canvas covers only the eyepiece (placed by CSS from --cx, --cy and --d, like its rim)
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    layout();
    var px = Math.max(1, Math.round(D * dpr));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    var want = Math.min(SRC, px);
    if (want !== size) {
      size = want;
      var mb = size * size * 4;
      // the frames near the reader: about 64 MB, 6–12 on each side
      R = Math.max(6, Math.min(12, Math.floor(64e6 / (mb * 2))));
      STEP = stepFor(size);
      settle();
      if (reel) reel.resize();
    } else settle();
    kick();
  }

  // the frames are square, transparent outside the eyepiece circle; the reel's have no transparency, so the first
  // frame, which has, cuts what is drawn from them to the circle
  function draw1(im, alpha) {
    if (!im || alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
  }

  // the shown position eases towards the scroll position, and neighbouring frames are blended,
  // so a fast flick still plays through the frames instead of jumping. The easing is slow on
  // purpose: when the reader stops, the chamber keeps turning for about a second, like a real one
  // let go of.
  var p = 0, shown = 0, last = 0, raf = 0;
  // the hand's part of the turn, in frames: added to the scroll's, and turning back at either end
  var hand = 0, held = null;
  function fold(x) { var m = 2 * (N - 1); x = ((x % m) + m) % m; return x > N - 1 ? m - x : x; }
  function frame(now) {
    raf = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    var target = fold(smooth(0, 0.86, p) * (N - 1) + hand);
    shown = reduced() ? target : shown + (target - shown) * Math.min(1, dt * (held ? 14 : 3.2));
    if (Math.abs(target - shown) < 0.002) shown = target;
    var to = Math.round(target), from = Math.round(shown);
    if (to !== at[1] || from !== at[0]) { at = [from, to]; if (reel) reel.seek(from, to); else settle(); }
    rest(target);
    var lo = Math.floor(shown), f = shown - lo, hi = f > 0.02 ? lo + 1 : lo, own = place && shown === target && finest(lo) && finest(hi);
    sharp = own ? Math.min(1, sharp + dt / 0.25) : 0;
    var s = sharp < 1 ? around(shown) : null;
    if (own && !s) sharp = 1;
    if (s || sharp) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (s) {
        draw1(s.a, 1);
        if (s.f > 0.02) draw1(s.b, s.f);
        if (s.solid && bmps[0]) { ctx.globalCompositeOperation = "destination-in"; draw1(bmps[0], 1); ctx.globalCompositeOperation = "source-over"; }
      }
      if (sharp) { draw1(finest(lo), sharp); if (hi !== lo) draw1(finest(hi), sharp * f); }
    }
    if (readF) readF.textContent = pad(Math.round(shown) + 1);
    if (shown !== target || (sharp && sharp < 1)) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  function onScroll() {
    var r = hero.getBoundingClientRect();
    var span = Math.max(1, r.height - stage.clientHeight);
    p = reduced() ? 0 : Math.min(1, Math.max(0, -r.top / span));
    hero.style.setProperty("--p", p.toFixed(3));
    hero.toggleAttribute("data-turned", p > 0.1);
    kick();
  }
  // Taking the glass: a drag across it turns the chamber as far as the hand goes, and letting go lets it
  // run on a little. A finger moving up or down still scrolls the page (touch-action in home.css).
  if (window.PointerEvent && !reduced() && !saveData) {
    hero.setAttribute("data-hand", "");
    canvas.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || reduced()) return;
      intent();
      held = { x: e.clientX, from: hand, v: 0, t: e.timeStamp, id: e.pointerId };
      canvas.setPointerCapture(e.pointerId);
      hero.setAttribute("data-hand", "held");
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!held || e.pointerId !== held.id) return;
      var next = held.from + (e.clientX - held.x) / Math.max(1, D) * 110, dt = Math.max(1, e.timeStamp - held.t);
      held.v = 0.7 * held.v + 0.3 * (next - hand) / dt; held.t = e.timeStamp;
      hand = next; kick();
    });
    var letGo = function (e) {
      if (!held || e.pointerId !== held.id) return;
      if (e.timeStamp - held.t < 90) hand += Math.max(-26, Math.min(26, held.v * 320));
      held = null; hero.setAttribute("data-hand", ""); kick();
    };
    canvas.addEventListener("pointerup", letGo);
    canvas.addEventListener("pointercancel", letGo);
    // the light on the glass stands where the pointer is, as it does on a lens held in the hand
    if (window.matchMedia("(hover: hover)").matches) stage.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      stage.style.setProperty("--gx", Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)).toFixed(1) + "%");
      stage.style.setProperty("--gy", Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100)).toFixed(1) + "%");
    }, { passive: true });
  }

  window.addEventListener("resize", resize);
  window.addEventListener("scroll", onScroll, { passive: true });
  resize();
  onScroll();
})();
