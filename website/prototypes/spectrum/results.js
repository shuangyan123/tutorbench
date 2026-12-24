/* global document, window, Image, requestAnimationFrame, matchMedia, setTimeout */
/* Teachometry · Results. The sealed envelope: pressing it draws the slip out from under it, and the light
   on the wax stands where the pointer is (render/frames.py wax: sixteen lamps round the seal). */
(function () {
  "use strict";
  var env = document.querySelector("[data-envelope]");
  if (!env) return;
  var btn = env.querySelector("[data-envelope-open]"), slip = env.querySelector(".rs-slip"), root = document.documentElement;
  var SAY = { false: ["Take out the slip under the envelope", "抽出信封下面的卡片"], true: ["Put the slip back under the envelope", "把卡片放回信封下面"] };
  function name(open) {
    btn.setAttribute("aria-expanded", String(open)); slip.setAttribute("aria-hidden", String(!open));
    btn.setAttribute("data-aria-label-en", SAY[open][0]); btn.setAttribute("data-aria-label-zh", SAY[open][1]);
    btn.setAttribute("aria-label", SAY[open][root.getAttribute("data-lang") === "zh" ? 1 : 0]);
    rise(); env.toggleAttribute("data-open", open);
  }
  // far enough out for its last line to be read, however long the lines have become (the envelope's own edge
  // starts 15 % down its picture, and the slip lies a little askew)
  function rise() {
    var last = slip.querySelector("li:last-child");
    env.style.setProperty("--rise", Math.max(0, Math.round(slip.offsetTop + last.offsetTop + last.offsetHeight - btn.offsetHeight * .15 + slip.offsetWidth * .025)) + "px");
  }
  name(false);
  btn.addEventListener("click", function () { name(!env.hasAttribute("data-open")); });
  slip.addEventListener("click", function () { name(!env.hasAttribute("data-open")); });
  window.addEventListener("resize", rise);
  document.addEventListener("langchange", function () { requestAnimationFrame(rise); });

  // ---- the light on the wax
  var wax = env.querySelector("[data-wax]"), N = 16, frames = [], got = 0, cv, cx, now = 0, want = 0, clock = 0, busy = false, asked = false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || root.getAttribute("data-motion") === "reduce") return;
  function draw() {
    if (got < N) return;
    var a = ((now % 1) + 1) % 1 * N, i = Math.floor(a) % N, f = a - Math.floor(a);
    cx.globalCompositeOperation = "copy"; cx.globalAlpha = 1; cx.drawImage(frames[i], 0, 0, cv.width, cv.height);
    // the next lamp fades in over this one; "lighter" on weighted copies keeps the wax's own edge
    cx.globalCompositeOperation = "source-atop"; cx.globalAlpha = f; cx.drawImage(frames[(i + 1) % N], 0, 0, cv.width, cv.height);
  }
  // by the clock, so that a fast screen does not hurry it
  function step(time) { var d = want - now, dt = clock ? Math.min(.05, (time - clock) / 1000) : 1 / 60; clock = time; if (Math.abs(d) < .001) { now = want; busy = false; clock = 0; } else { now += d * (1 - Math.exp(-7.7 * dt)); requestAnimationFrame(step); } draw(); }
  function to(a) { want = now + ((a - now) % 1 + 1.5) % 1 - .5; if (!busy) { busy = true; requestAnimationFrame(step); } }
  function load(then) {
    if (asked) return; asked = true;
    cv = document.createElement("canvas"); cx = cv.getContext("2d");
    for (var i = 0; i < N; i++) (function (i) {
      var f = new Image(); frames[i] = f;
      f.onload = function () { got += 1; if (got === N) { cv.width = f.naturalWidth; cv.height = f.naturalHeight; wax.appendChild(cv); draw(); then(); } };
      f.src = wax.getAttribute("data-wax").replace(/00\.webp$/, "") + (i < 10 ? "0" : "") + i + ".webp";
    })(i);
  }
  if (matchMedia("(hover: hover)").matches) {
    var last = null;
    var follow = function (e) { var r = wax.getBoundingClientRect(); last = Math.atan2(r.top + r.height / 2 - e.clientY, e.clientX - r.left - r.width / 2) / (2 * Math.PI); if (got === N) to(last); };
    document.querySelector(".rs-open").addEventListener("pointermove", function (e) { follow(e); load(function () { to(last); }); }, { passive: true });
  } else {
    // no pointer to follow: the lamp goes round as the page is scrolled
    window.addEventListener("load", function () {
      (window.requestIdleCallback || setTimeout)(function () { load(function () { to(.38); }); });
      window.addEventListener("scroll", function () { if (got === N && window.scrollY < window.innerHeight * 1.6) to(.38 - window.scrollY / window.innerHeight * .55); }, { passive: true });
    });
  }
})();
