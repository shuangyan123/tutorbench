/* global document, window, Image, requestAnimationFrame, matchMedia, devicePixelRatio, navigator, IntersectionObserver, URL */
/* Teachometry · a picture that moves with the page. The published still is a figure's <img>; as the reader
   scrolls, the part of it that moves is drawn over it from numbered frames of the same scene
   (render/frames.py), which come as one small file (reel.js), or one by one to a browser that cannot decode it. Frame 0 is the still itself, so without scripts, with reduced motion or on a slow
   line the picture simply stands. A page can follow along: the figure carries --t, 0 to 1.
   data-rest  the places where the picture may come to a stop: when the reader stops between two of them it goes
              on by itself to the next one in the direction they were going, so nothing is left hanging in the air
   data-scrub-l, data-l  the same frames larger, for a screen on which the picture is wider than data-l pixels
   data-plays  the picture moves by itself, once, as it comes into view, in so many seconds, and not with the page:
              for one that has scrolled away before a reader could see it to its end
   Everything moves by the clock, not by the frame: a 160 Hz screen shows the same movement, only smoother. */
(function () {
  "use strict";
  var root = document.documentElement, BASE = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches || root.getAttribute("data-motion") === "reduce" || (navigator.connection && navigator.connection.saveData);
  Array.prototype.forEach.call(document.querySelectorAll("[data-scrub]"), function (fig) {
    var img = fig.querySelector("img"), n = +fig.getAttribute("data-frames"), box = fig.getAttribute("data-box").split(" ").map(Number);
    var from = +(fig.getAttribute("data-from") || 0), over = +(fig.getAttribute("data-over") || .8);
    var track = fig.hasAttribute("data-track") ? document.querySelector(fig.getAttribute("data-track")) : fig;
    var frames = [], cv = null, cx = null, t = 0, want = 0, hold = 0, shown = -1, busy = false, near = false, asked = false, clock = 0, reel = null, idle = 0;
    var rests = (fig.getAttribute("data-rest") || "").split(" ").filter(Boolean).map(Number), rest = null, last = 0, way = 1, stopped = 0, glide = false;
    var plays = +(fig.getAttribute("data-plays") || 0), seen = false, there = 0, pace = plays ? 1 / plays : .3;

    // how far the reader is: 0 where the page opens (or data-from window heights before the track's top
    // reaches the top of the window), 1 after data-over window heights
    function place() {
      if (plays) return 0;
      var top = track.getBoundingClientRect().top + window.scrollY, h = window.innerHeight, a = Math.max(0, top - from * h);
      return Math.min(1, Math.max(0, (window.scrollY - a) / (over * h)));
    }
    function say() { fig.style.setProperty("--t", t.toFixed(4)); fig.dispatchEvent(new window.CustomEvent("scrub", { detail: t })); }
    if (still) { t = 1; say(); return; }
    say();

    // the frames lie where their part of the picture lies, also when the picture is cropped to its box
    function fit() {
      var W = img.clientWidth, H = img.clientHeight, r = img.getAttribute("width") / img.getAttribute("height"), css = window.getComputedStyle(img), k = Math.min(2, devicePixelRatio || 1);
      var w = css.objectFit === "cover" ? Math.max(W, H * r) : W, h = w / r, at = css.objectPosition.split(" ").map(parseFloat);
      var x = (W - w) * at[0] / 100 + img.offsetLeft, y = (H - h) * at[1] / 100 + img.offsetTop;
      cv.style.left = x + w * box[0] + "px"; cv.style.top = y + h * box[1] + "px"; cv.style.width = w * box[2] + "px"; cv.style.height = h * box[3] + "px";
      var cw = Math.round(w * box[2] * k), ch = Math.round(h * box[3] * k);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; shown = -1; }
    }
    function has(k) { return reel ? !!reel.frames[k] : !!(frames[k] && frames[k].ok); }
    function draw() {
      if (!cv) return;
      var i = Math.round(t * (n - 1)), k = i, d = 1;
      if (reel) reel.seek(i, Math.round(want * (n - 1)));
      while (!has(k) && d < n) { k = has(i - d) ? i - d : has(i + d) ? i + d : k; d += 1; }
      if (!has(k) || k === shown) return;
      shown = k; cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(reel ? reel.frames[k] : frames[k], 0, 0, cv.width, cv.height);
    }
    function step(now) {
      var gap = want - t, dt = clock ? Math.min(.05, (now - clock) / 1000) : 1 / 60, d = gap * (1 - Math.exp(-10.5 * dt));
      // by itself it goes at its own pace, about a second for one block
      if (glide) d = Math.max(-pace * dt, Math.min(pace * dt, d));
      clock = now;
      if (Math.abs(gap) < .0008) { t = want; busy = false; clock = 0; } else { t += d; requestAnimationFrame(step); }
      say(); draw();
    }
    // a page can hold the picture further along than the reader has come ("scrub-hold", 0 to 1)
    fig.addEventListener("scrub-hold", function (e) { hold = e.detail; glide = rests.length > 0 || plays > 0; go(); });
    function play() { if (seen && (reel ? reel.there >= reel.kept / 2 : there >= n / 2) && hold < 1) { hold = 1; glide = true; go(); } }
    function go() {
      var p = place();
      if (rest !== null) { if (way > 0 ? p >= rest : p <= rest) rest = null; else p = rest; }
      want = Math.max(hold, p);
      if (near && !busy && want !== t) { busy = true; requestAnimationFrame(step); }
    }
    function scrolled() {
      var p = place();
      if (p !== last) { var to = p > last ? 1 : -1; if (to !== way) { way = to; rest = null; } last = p; if (rest === null) glide = false; }
      go();
      if (!rests.length) return;
      window.clearTimeout(stopped); stopped = window.setTimeout(function () {
        var q = place(), next = way > 0 ? rests.filter(function (r) { return r >= q - .004; })[0] : rests.filter(function (r) { return r <= q + .004; }).pop();
        if (next === undefined || Math.abs(next - q) < .004) return;
        rest = next; glide = true; go();
      }, 140);
    }

    // the frames come once the page has loaded and the picture is near: the reel, or every fourth frame first
    function load() {
      if (asked) return; asked = true;
      cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true"); cx = cv.getContext("2d");
      cv.style.cssText = "position:absolute;pointer-events:none";
      img.parentNode.insertBefore(cv, img.nextSibling); fit();
      var large = fig.hasAttribute("data-scrub-l") && cv.offsetWidth / box[2] * (devicePixelRatio || 1) > +fig.getAttribute("data-l") * 1.1;
      var set = fig.getAttribute(large ? "data-scrub-l" : window.innerWidth <= 640 && fig.hasAttribute("data-scrub-m") ? "data-scrub-m" : "data-scrub").replace(/00\.webp$/, "");
      var folder = function () { reel = null; one(set); };
      import(BASE + "reel.js").then(function (m) {
        return m.openReel({ dir: new URL(set, document.baseURI).href, n: n, size: function () { return [cv.width, cv.height]; }, budget: 150e6, changed: function () { draw(); if (plays) play(); }, refused: folder });
      }).then(function (r) { if (!r) { folder(); return; } reel = r; r.fetch([0]); draw(); }).catch(folder);
    }
    // frame by frame, out of the folder
    function one(set) {
      var order = [], s;
      [4, 2, 1].forEach(function (gap) { for (s = 0; s < n; s += gap) if (order.indexOf(s) < 0) order.push(s); });
      (function next() {
        if (!order.length) return;
        var i = order.shift(), f = new Image();
        f.onload = function () { var ready = function () { f.ok = true; there += 1; draw(); if (plays) play(); next(); }; if (f.decode) f.decode().then(ready, ready); else ready(); };
        f.onerror = next; frames[i] = f; f.src = set + (i < 10 ? "0" : "") + i + ".webp";
      })();
    }
    function start() {
      new IntersectionObserver(function (es) { near = es[es.length - 1].isIntersecting; window.clearTimeout(idle); if (near) { load(); if (reel) draw(); go(); } else if (reel) idle = window.setTimeout(function () { reel.sleep(); }, 4000); }, { rootMargin: "60% 0px" }).observe(fig);
      if (plays) new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) { seen = true; play(); } }, { threshold: .5 }).observe(fig);
      else { last = place(); window.addEventListener("scroll", scrolled, { passive: true }); }
      window.addEventListener("resize", function () { if (cv) { fit(); if (reel) reel.resize(); draw(); } go(); });
    }
    if (document.readyState === "complete") start(); else window.addEventListener("load", start);
  });
})();
