/* global document, window, Image, requestAnimationFrame, matchMedia, devicePixelRatio, navigator, IntersectionObserver */
/* Teachometry · a picture that moves with the page. The published still is a figure's <img>; as the reader
   scrolls, the part of it that moves is drawn over it from numbered frames of the same scene
   (render/frames.py). Frame 0 is the still itself, so without scripts, with reduced motion or on a slow
   line the picture simply stands. A page can follow along: the figure carries --t, 0 to 1. */
(function () {
  "use strict";
  var root = document.documentElement;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches || root.getAttribute("data-motion") === "reduce" || (navigator.connection && navigator.connection.saveData);
  Array.prototype.forEach.call(document.querySelectorAll("[data-scrub]"), function (fig) {
    var img = fig.querySelector("img"), n = +fig.getAttribute("data-frames"), box = fig.getAttribute("data-box").split(" ").map(Number);
    var from = +(fig.getAttribute("data-from") || 0), over = +(fig.getAttribute("data-over") || .8);
    var track = fig.hasAttribute("data-track") ? document.querySelector(fig.getAttribute("data-track")) : fig;
    var frames = [], cv = null, cx = null, t = 0, want = 0, hold = 0, shown = -1, busy = false, near = false, asked = false;

    // how far the reader is: 0 where the page opens (or data-from window heights before the track's top
    // reaches the top of the window), 1 after data-over window heights
    function place() {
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
    function draw() {
      if (!cv) return;
      var i = Math.round(t * (n - 1)), k = i, d = 1;
      while (!(frames[k] && frames[k].ok) && d < n) { k = frames[i - d] && frames[i - d].ok ? i - d : frames[i + d] && frames[i + d].ok ? i + d : k; d += 1; }
      if (!(frames[k] && frames[k].ok) || k === shown) return;
      shown = k; cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(frames[k], 0, 0, cv.width, cv.height);
    }
    function step() {
      var gap = want - t;
      if (Math.abs(gap) < .0008) { t = want; busy = false; } else { t += gap * .16; requestAnimationFrame(step); }
      say(); draw();
    }
    // a page can hold the picture further along than the reader has come ("scrub-hold", 0 to 1)
    fig.addEventListener("scrub-hold", function (e) { hold = e.detail; go(); });
    function go() { want = Math.max(hold, place()); if (near && !busy && want !== t) { busy = true; requestAnimationFrame(step); } }

    // the frames come once the page has loaded and the picture is near, every fourth first
    function load() {
      if (asked) return; asked = true;
      cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true"); cx = cv.getContext("2d");
      cv.style.cssText = "position:absolute;pointer-events:none";
      img.parentNode.insertBefore(cv, img.nextSibling); fit();
      var set = fig.getAttribute(window.innerWidth <= 640 && fig.hasAttribute("data-scrub-m") ? "data-scrub-m" : "data-scrub").replace(/00\.webp$/, ""), order = [], s;
      [4, 2, 1].forEach(function (gap) { for (s = 0; s < n; s += gap) if (order.indexOf(s) < 0) order.push(s); });
      (function next() {
        if (!order.length) return;
        var i = order.shift(), f = new Image();
        f.onload = function () { var ready = function () { f.ok = true; draw(); next(); }; if (f.decode) f.decode().then(ready, ready); else ready(); };
        f.onerror = next; frames[i] = f; f.src = set + (i < 10 ? "0" : "") + i + ".webp";
      })();
    }
    function start() {
      new IntersectionObserver(function (es) { near = es[es.length - 1].isIntersecting; if (near) { load(); go(); } }, { rootMargin: "60% 0px" }).observe(fig);
      window.addEventListener("scroll", go, { passive: true });
      window.addEventListener("resize", function () { if (cv) { fit(); draw(); } go(); });
    }
    if (document.readyState === "complete") start(); else window.addEventListener("load", start);
  });
})();
