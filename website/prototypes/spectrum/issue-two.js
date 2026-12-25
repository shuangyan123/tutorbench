/* global document, window, requestAnimationFrame */
/* Teachometry · issue 2 under its cover (issue-two.css).
   The contents ask, and the answers stand upside down until the reader turns the slip.
   The arch: four amounts of help are four states of one model (render/arch.py). Each state is a full-size
   picture; between two of them the blocks travel in numbered frames, played by the clock. The frames come as a
   reel (reel.js), or one by one where the browser cannot decode it or the screen is 4K. Without frames
   (reduced motion, saved data, a slow line) one picture simply takes the other's place. */
(function () {
  "use strict";
  var root = document.documentElement, me = document.currentScript, base = me ? me.src.replace(/issue-two\.js.*$/, "") : "";
  function reduced() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches || root.getAttribute("data-motion") === "reduce"; }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  // ---------------------------------------------------------------- the slip with the answers
  var key = document.querySelector("[data-key]");
  if (key) {
    var slip = key.querySelector(".key-slip"), turn = key.querySelector("[data-key-turn]");
    turn.addEventListener("click", function () {
      var on = !key.hasAttribute("data-turned"), a = on ? 180 : 0, b = on ? 0 : 180;
      key.toggleAttribute("data-turned", on); turn.setAttribute("aria-pressed", String(on));
      if (!reduced() && slip.animate) slip.animate([
        { transform: "perspective(1100px) rotateX(0deg) rotate(" + a + "deg)", easing: "cubic-bezier(.5,0,.9,.5)" },
        { transform: "perspective(1100px) rotateX(-90deg) rotate(" + a + "deg)", offset: .46 },
        { transform: "perspective(1100px) rotateX(90deg) rotate(" + b + "deg)", offset: .46, easing: "cubic-bezier(.1,.5,.3,1)" },
        { transform: "perspective(1100px) rotateX(0deg) rotate(" + b + "deg)" }], { duration: 820 });
    });
  }

  // ---------------------------------------------------------------- the arch
  var fig = document.querySelector("[data-arch]");
  if (fig) (function () {
    var SEG = [28, 72, 44], SEC = [.95, 2.3, 1.45], TOTAL = 144;       // frames and seconds between two states
    var stage = fig.querySelector("[data-arch-stage]"), img = stage.querySelector("img"), dial = fig.querySelector("[data-dial]");
    var inputs = dial.querySelectorAll("input"), says = fig.querySelectorAll("[data-say]"), cols = fig.querySelectorAll("[data-col]");
    var at = 1, T = 1, want = 1, cv = null, cx = null, frames = [], ready = 0, asked = false, raf = 0, last = 0, speed = 1, seen = false, stills = {};
    var reel = null, cur = SEG[0], way = 1, busy = 0, close = true, begin = null, hands = 3, wide = 1920, ahead = 7;    // the frame shown, where it is going, frames being decoded, and how far ahead of it a reel is ready
    var lean = (window.navigator.connection && window.navigator.connection.saveData) || !window.createImageBitmap || !window.fetch;
    function set(i) { return base + "assets/arch/arch-" + i; }
    function put(i) { img.srcset = set(i) + "-960.webp 960w, " + set(i) + ".webp 1920w, " + set(i) + "-4k.webp 3840w"; img.src = set(i) + ".webp"; }
    function index(t) { var i = Math.min(2, Math.floor(t)), n = 0; for (var k = 0; k < i; k++) n += SEG[k]; return Math.round(n + (t - i) * SEG[i]); }
    function measure() { dial.style.setProperty("--dial-w", dial.clientWidth + "px"); if (cv) { var k = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.min(wide, Math.round(stage.clientWidth * k)); cv.height = Math.round(cv.width * stage.clientHeight / stage.clientWidth); } }
    // a whole move unpacked would fill a gigabyte: the files wait packed, and only the frames just ahead of the
    // one on show are decoded, off the main thread, so a 160 Hz screen never waits for one
    function clamp(i) { return Math.max(0, Math.min(TOTAL, i)); }
    function wanted() {
      var l = [], k; if (!close) return l;
      if (raf || begin) { for (k = 0; k < 11; k++) l.push(cur + way * k); l.push(cur - way); } else for (l.push(cur), k = 1; k < 6; k++) l.push(cur + k, cur - k);
      return l.filter(function (i) { return i >= 0 && i <= TOTAL; });
    }
    function pump() {
      if (reel) { if (close) reel.seek(clamp(cur - (raf || begin ? way : ahead >> 1)), clamp(cur + (raf || begin ? way * ahead : ahead >> 1))); else reel.sleep(); return; }
      var l = wanted(); each(frames, function (f, i) { if (f && f.bmp && l.indexOf(i) < 0) { f.bmp.close(); f.bmp = null; } });
      each(l, function (i) {
        var f = frames[i]; if (busy >= hands || !f || !f.blob || f.bmp || f.busy) return; busy++; f.busy = true;
        var done = function (b) { busy--; f.busy = false; if (b) { if (wanted().indexOf(i) < 0) b.close(); else f.bmp = b; } if (begin) begin(); pump(); };
        window.createImageBitmap(f.blob).then(done, function () { f.blob = null; done(); });
      });
    }
    function pic(i) { return reel ? reel.frames[i] : frames[i] && frames[i].bmp; }
    function here() { return (reel ? reel.packed : ready) >= TOTAL * .55; }
    // the canvas shows the same part of the picture as the <img> under it (object-fit: cover at the same place)
    function draw(i) {
      var b = pic(i); for (var d = 1; !b && d < 12; d++) b = pic(i - d) || pic(i + d);
      if (!b) return false;
      var W = cv.width, H = cv.height, r = b.width / b.height, w = Math.max(W, H * r), h = w / r, o = window.getComputedStyle(img).objectPosition.split(" ").map(parseFloat);
      cx.drawImage(b, (W - w) * o[0] / 100, (H - h) * o[1] / 100, w, h); return true;
    }
    function load() {
      if (asked || lean || reduced()) return; asked = true;
      cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true"); stage.appendChild(cv); cx = cv.getContext("2d"); measure();
      // three sizes: phones, most screens, and 4K screens on a computer with enough cores to unpack them in time
      var cores = window.navigator.hardwareConcurrency || 4, four = stage.clientWidth * (window.devicePixelRatio || 1) > 2600 && cores > 7;
      var dir = base + "assets/arch/" + (stage.clientWidth <= 760 ? "m/" : four ? "u/" : "f/"), next = 0; hands = four ? 6 : 3; wide = four ? 3840 : 1920; if (stage.clientWidth <= 760) ahead = 20; measure();
      function one() { reel = null; for (var k = 0; k < 6; k++) more(); }
      function more() {
        if (next > TOTAL) return; var i = next++, f = frames[i] = {};
        window.fetch(dir + ("00" + i).slice(-3) + ".webp").then(function (r) { if (!r.ok) throw new Error("frame"); return r.blob(); }).then(function (b) { f.blob = b; ready++; if (Math.abs(i - cur) < 12) pump(); more(); }).catch(more);
      }
      if (four) one(); else import(base + "reel.js").then(function (m) {
        return m.openReel({ dir: dir, n: TOTAL + 1, budget: 16e6, gap: 16, whole: true, size: function () { return [1920, 912]; }, changed: function () { if (begin) begin(); }, refused: one });
      }).then(function (r) { if (!r) { one(); return; } reel = r; r.fetch(Array.from({ length: TOTAL + 1 }, function (_, i) { return i; })); pump(); }).catch(one);
      each([0, 1, 2, 3], function (i) { if (i !== at) { stills[i] = new window.Image(); stills[i].sizes = img.sizes; stills[i].srcset = set(i) + "-960.webp 960w, " + set(i) + ".webp 1920w, " + set(i) + "-4k.webp 3840w"; } });
      if ("IntersectionObserver" in window) new window.IntersectionObserver(function (s) { close = s[0].isIntersecting; pump(); }, { rootMargin: "60% 0px" }).observe(stage);
    }
    function rest() {                       // the full-size picture is in place before the moving one leaves
      put(at); var done = function () { if (T === want && !raf) fig.removeAttribute("data-moving"); };
      if (img.decode) img.decode().then(done, done); else img.onload = done;
    }
    function step(now) {
      way = want > T ? 1 : -1;
      var dt = last ? Math.min(.05, (now - last) / 1000) : 1 / 60, s = Math.min(2, Math.max(0, way > 0 ? Math.floor(T + 1e-6) : Math.ceil(T - 1e-6) - 1)); last = now;
      T += way * dt * speed / SEC[s]; if ((want - T) * way <= 0) T = want;
      var n = index(T); if (n !== cur) { cur = n; draw(n); pump(); }
      if (T !== want) raf = requestAnimationFrame(step); else { raf = 0; last = 0; rest(); pump(); }
    }
    function go(i) {
      want = i; var far = Math.abs(want - T);
      if (!cv || !here() || reduced()) { T = want; cur = index(T); begin = null; pump(); put(i); fig.removeAttribute("data-moving"); return; }
      speed = far > 1.2 ? 1 + (far - 1) * .55 : 1;
      if (T === want || raf) return; way = want > T ? 1 : -1;
      begin = function () { if (!pic(cur) || !draw(cur)) return; begin = null; fig.setAttribute("data-moving", ""); raf = requestAnimationFrame(step); };
      begin(); pump();
    }
    function choose(i, quiet) {
      at = i; fig.setAttribute("data-at", i); dial.style.setProperty("--at", i); inputs[i].checked = true;
      each(says, function (e, k) { e.hidden = k !== i; }); each(cols, function (e, k) { e.toggleAttribute("data-on", k === i); });
      if (!quiet) go(i);
    }
    dial.addEventListener("change", function (e) { choose(+e.target.value); });
    // the keystone on the rail can also be pulled along it
    var held = null;
    function near(x) { var r = dial.getBoundingClientRect(); return Math.max(0, Math.min(3, (x - r.left - 25) / ((r.width + parseFloat(window.getComputedStyle(dial).columnGap)) / 4))); }
    dial.addEventListener("pointerdown", function (e) { var r = dial.getBoundingClientRect(); if (e.button || e.clientY - r.top > 78) return; held = e.pointerId; dial.setPointerCapture(held); dial.setAttribute("data-held", ""); dial.style.setProperty("--at", near(e.clientX)); e.preventDefault(); });
    dial.addEventListener("pointermove", function (e) { if (held !== e.pointerId) return; var x = near(e.clientX), i = Math.round(x); if (i !== at) choose(i); dial.style.setProperty("--at", x); });
    function drop(e) { if (held !== e.pointerId) return; held = null; dial.removeAttribute("data-held"); choose(Math.round(near(e.clientX))); }
    dial.addEventListener("pointerup", drop); dial.addEventListener("pointercancel", drop);
    window.addEventListener("resize", measure); measure();
    if ("IntersectionObserver" in window) {
      var a = new window.IntersectionObserver(function (s) { if (s[0].isIntersecting) { a.disconnect(); load(); } }, { rootMargin: "140% 0px" }); a.observe(stage);
      // the first time it is seen, the frame the hint stands for is set up before the reader's eyes
      var b = new window.IntersectionObserver(function (s) { if (!s[0].isIntersecting || seen) return; seen = true; b.disconnect(); if (!cv || at !== 1 || raf || !here()) return; T = 0; cur = 0; way = 1; begin = function () { if (!draw(0)) return; begin = null; fig.setAttribute("data-moving", ""); window.setTimeout(function () { if (!raf) go(at); }, 260); }; pump(); }, { threshold: .45 }); b.observe(stage);
    } else load();
  })();

  // ---------------------------------------------------------------- the strokes stand up as they come into view
  var tally = document.querySelector("[data-tally]");
  if (tally && "IntersectionObserver" in window && !reduced()) {
    each(tally.querySelectorAll(".tally-row i"), function (i, k) { i.style.setProperty("--k", k); }); tally.setAttribute("data-wait", "");
    var io = new window.IntersectionObserver(function (s) { if (s[0].isIntersecting) { io.disconnect(); tally.removeAttribute("data-wait"); } }, { threshold: .4 }); io.observe(tally.querySelector(".tally-row"));
  }
})();
