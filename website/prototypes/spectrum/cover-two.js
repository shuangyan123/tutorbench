/* Teachometry · the cover of issue 2 (scope.js draws the glass, cover-two.css sets the page).
   One number runs it all: how wide the fan of clear glass stands open. The title's two nouns set it (a
   hint: three wedges of twelve; the answer: all of it), turning the glass by hand opens it as far as the hand
   has gone, and the scroll opens it hint by hint while an equation is worked beside it. The last wedge
   clears when the reader finds x. Nothing moves unless the reader does something. */
/* global window, document, requestAnimationFrame, Image */
(function () {
  "use strict";
  var hero = document.querySelector("[data-k2]");
  if (!hero || !window.kaleidoscope) return;
  var q = function (s) { return hero.querySelector(s); }, all = function (s) { return [].slice.call(hero.querySelectorAll(s)); };
  var stage = q(".k2-stage"), lens = q(".k2-lens"), canvas = lens.querySelector("canvas"), cast = q(".k2-cast"), root = document.documentElement;
  var steps = all(".k2-steps li"), form = q("[data-try]"), field = form.querySelector("input"), said = q("[data-said]");
  var next = hero.nextElementSibling;     // the first page: it slides up over the end of the cover, so the turn is done before it comes
  var base = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");
  var small = Math.min(window.innerWidth, window.innerHeight) <= 700;
  var tall = window.matchMedia("(max-aspect-ratio: 9/10)"), still = window.matchMedia("(prefers-reduced-motion: reduce)");
  function zh() { return root.getAttribute("data-lang") === "zh"; }
  var TAU = Math.PI * 2, WEDGE = TAU / 12, HINT = 3 * WEDGE, FULL = TAU + .06;
  function reduced() { return still.matches || root.getAttribute("data-motion") === "reduce"; }
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function ease(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  var most = small ? 1400 : 2400;         // the widest picture this machine turns smoothly (measured once, below)
  var scope = null, p = 0, D0 = 0, D = 0, X = 0, Y = 0, dpr = 1;
  var number = 1, hand = 0, turned = 0, held = null, mine = false, solved = false;
  var look = "hint";                      // hint | turn | own | answer: how the cover's glass stands open
  var now = { fan: 0, turn: -.5 }, vel = 0, light = [-.55, .8], aim = [-.55, .8], raf = 0, last = 0, sharp = 0, intro = 0;

  // ---------------------------------------------------------------- where the glass is
  // on the cover it rises from under the nameplate; as the reader scrolls it comes up whole and moves over
  function place() {
    var w = stage.clientWidth, h = Math.min(stage.clientHeight, window.innerHeight), m = q(".k2-mast img").getBoundingClientRect(), s = stage.getBoundingClientRect(), under = m.bottom - s.top;
    var a, b, t = ease(.02, .20, p);
    if (tall.matches) { var d = Math.min(w * 1.26, h * .84); a = [d, w / 2, under + 44 + d / 2]; d = Math.min(w * .9, h * .47); b = [d, w / 2, 70 + d / 2]; }
    else { var D1 = Math.min(h * 1.16, w * (.60 - Math.max(0, 1280 - w) / 2560)); a = [D1, w / 2, under - h * .012 + D1 / 2]; var D2 = Math.min(h * .86, w * .46); b = [D2, Math.max(w * .29, D2 / 2 + w * .04), h / 2 + 22]; }
    if (!D0) { D0 = a[0]; lens.style.setProperty("--d0", D0.toFixed(1) + "px"); }
    D = a[0] + (b[0] - a[0]) * t; X = a[1] + (b[1] - a[1]) * t; Y = a[2] + (b[2] - a[2]) * t;
    lens.style.transform = "translate(" + (X - D / 2).toFixed(1) + "px," + (Y - D / 2).toFixed(1) + "px) scale(" + (D / D0).toFixed(4) + ")";
    if (reduced()) stage.style.setProperty("--lens-end", (Y + D / 2).toFixed(0) + "px");   // the page goes on under the glass
    var c = D * 1.75; cast.style.transform = "translate(" + (X - c / 2).toFixed(1) + "px," + (Y - c / 2).toFixed(1) + "px) scale(" + (c / 100).toFixed(4) + ")";
  }
  // the picture is as fine as the screen; while it is being scaled it keeps its size, and is redrawn sharp once it rests
  function pixels() { return Math.round(clamp(D * dpr, 200, most)); }
  function sharpen() { sharp = 0; var w = pixels(); if (Math.abs(canvas.width - w) > 1) { canvas.width = w; canvas.height = w; } paint(); }
  var cctx = cast.getContext("2d");
  function paint() {
    if (!scope) return;
    scope.draw({ n: number, turn: now.turn + hand + p * 1.5, fan: now.fan, light: light });
    cctx.clearRect(0, 0, 100, 100); cctx.drawImage(canvas, 14, 14, 72, 72);
  }

  // ---------------------------------------------------------------- how wide the fan stands
  function cover() { return look === "answer" || look === "own" ? FULL : Math.min(FULL, HINT + turned); }
  function work() {                       // three wedges, then six, nine, eleven; the twelfth is the reader's
    return solved ? FULL : WEDGE * (3 + 3 * ease(.30, .36, p) + 3 * ease(.50, .56, p) + 2 * ease(.70, .76, p));
  }
  function target() { var t = ease(.05, .17, p); return t <= 0 ? cover() : t >= 1 ? work() : cover() * (1 - t) + work() * t; }
  function setLook(l) {
    if (look === l) return; look = l; hero.setAttribute("data-look", l);
    all("[data-pick]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-pick") === (l === "answer" ? "answer" : "hint"))); });
  }
  function frame(t) {
    raf = 0; var dt = last ? Math.min(.05, (t - last) / 1000) : .016; last = t;
    var goal = target(), k = 1 - Math.exp(-dt * (held ? 14 : 5.2)), busy = false;
    if (intro > 0) {                      // the first look: the whole pattern for a moment, then the breath
      intro = Math.max(0, intro - dt); goal = intro > 1.1 ? FULL : goal; k = 1 - Math.exp(-dt * 3.2); busy = true;
      now.turn += dt * .22 * Math.min(1, intro);
    }
    if (Math.abs(goal - now.fan) > .002) { now.fan += (goal - now.fan) * k; busy = true; } else now.fan = goal;
    if (!held && Math.abs(vel) > .004) { hand += vel * dt; opened(Math.abs(vel) * dt); vel *= Math.exp(-dt * 2.6); busy = true; } else if (!held) vel = 0;
    for (var i = 0; i < 2; i++) { var d = aim[i] - light[i]; if (Math.abs(d) > .004) { light[i] += d * (1 - Math.exp(-dt * 6)); busy = true; } }
    place(); paint();
    if (busy || held) raf = requestAnimationFrame(frame); else last = 0;
    if (Math.abs(canvas.width - pixels()) > 1) { window.clearTimeout(sharp); sharp = window.setTimeout(sharpen, 160); }
  }
  function kick() { if (!scope) stand(); else if (!raf) raf = requestAnimationFrame(frame); }     // a still picture moves with the page too
  function stand() { place(); hero.toggleAttribute("data-whole", solved || (p < .1 && (look === "answer" || look === "own"))); }
  function rest() { if (!scope) { stand(); return; } now.fan = target(); place(); sharpen(); }     // without motion: straight to where it ends

  // ---------------------------------------------------------------- the scroll
  function onScroll() {
    var r = hero.getBoundingClientRect(), over = -parseFloat(window.getComputedStyle(next).marginTop) || 0, span = Math.max(1, r.height - window.innerHeight - over);
    p = reduced() ? 0 : clamp(-r.top / span, 0, 1);
    hero.style.setProperty("--p", p.toFixed(4)); hero.toggleAttribute("data-gone", p > .12); root.toggleAttribute("data-on-cover", p < .06 && !reduced());
    var on = p > .74 ? 2 : p > .54 ? 1 : p > .34 ? 0 : -1;
    if (p < .3) on = -1; else if (on < 0) on = 0;
    if (p >= .5 && on < 1) on = 1; if (p >= .7) on = 2;
    steps.forEach(function (li, i) { li.toggleAttribute("data-in", i <= on); li.toggleAttribute("data-past", i < on); li.inert = i > on && !reduced(); });
    kick();
  }

  // ---------------------------------------------------------------- the reader's hand
  function opened(d) {                    // turning opens the fan: what one hint shows, the hand completes
    if (!mine || p > .1 || look === "answer" || look === "own") return;
    turned += d * 1.5; if (turned > .02) setLook("turn"); if (HINT + turned >= FULL) setLook("own");
  }
  function angle(e) { var r = canvas.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); }
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button || !scope) return; held = { id: e.pointerId, a: angle(e), x: e.clientX, t: e.timeStamp }; vel = 0; intro = 0; mine = true;
    canvas.setPointerCapture(e.pointerId); hero.setAttribute("data-held", ""); kick();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!held || held.id !== e.pointerId) return;
    var a = angle(e), d = e.pointerType === "touch" ? (e.clientX - held.x) / Math.max(1, D) * 2.6 : Math.atan2(Math.sin(a - held.a), Math.cos(a - held.a));
    var dt = Math.max(1, e.timeStamp - held.t) / 1000;
    hand += d; opened(Math.abs(d)); vel = .6 * vel + .4 * clamp(d / dt, -5, 5); held.a = a; held.x = e.clientX; held.t = e.timeStamp;
    if (reduced()) rest(); else kick();
  });
  function drop(e) { if (!held || held.id !== e.pointerId) return; if (e.timeStamp - held.t > 90 || reduced()) vel = 0; held = null; hero.removeAttribute("data-held"); kick(); }
  canvas.addEventListener("pointerup", drop); canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("keydown", function (e) {
    var d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return;
    e.preventDefault(); mine = true; if (reduced()) { hand += d * .16; opened(.16); rest(); } else { vel = clamp(vel + d * .55, -3, 3); kick(); }
  });
  if (window.matchMedia("(hover: hover)").matches) stage.addEventListener("pointermove", function (e) {
    if (reduced()) return; var x = (e.clientX - X) / D, y = (Y - e.clientY) / D, l = Math.max(.25, Math.hypot(x, y)); aim = [x / l * .95, y / l * .95]; kick();
  }, { passive: true });

  // ---------------------------------------------------------------- the title's two nouns, and another throw of the glass
  function go() { if (reduced()) rest(); else kick(); }
  all("[data-pick]").forEach(function (b) { b.addEventListener("click", function () { intro = 0; turned = 0; mine = false; setLook(b.getAttribute("data-pick")); if (!reduced()) vel += look === "answer" ? .5 : -.35; go(); }); });
  function label() { all("[data-number]").forEach(function (b) { b.textContent = ("00000" + number).slice(-6); }); }
  q("[data-again]").addEventListener("click", function () {
    if (!scope) return; number = scope.best(5); label(); hand = 0; vel = reduced() ? 0 : 1.1; turned = 0; mine = false; if (look !== "answer") setLook("hint"); if (!reduced() && canvas.animate) canvas.animate([{ opacity: .25 }, { opacity: 1 }], { duration: 700, easing: "ease-out" }); go();
  });
  // the reader's own cover, to keep: the pattern as it stands, with the nameplate over it
  q("[data-keep]").addEventListener("click", function () {
    if (!scope) return; var W = 1600, H = 2000, c = document.createElement("canvas"); c.width = W; c.height = H; var x = c.getContext("2d"), w = canvas.width, f = now.fan;
    canvas.width = canvas.height = 1440; paint(); var g = x.createLinearGradient(0, 0, W * .5, H); g.addColorStop(0, "#d7e0f2"); g.addColorStop(.55, "#c9d9ec"); g.addColorStop(1, "#cfe6e6"); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalAlpha = .45; x.globalCompositeOperation = "multiply"; x.filter = "blur(70px) saturate(1.7)"; x.drawImage(canvas, -240, 260, 2080, 2080); x.restore();
    x.save(); x.shadowColor = "rgba(28,60,100,.45)"; x.shadowBlur = 90; x.shadowOffsetY = 50; x.drawImage(canvas, 80, 420, 1440, 1440); x.restore();
    canvas.width = canvas.height = w; now.fan = f; paint();
    var name = new Image(); name.onload = function () {
      x.drawImage(name, 110, 90, 1380, 1380 * 254 / 1340); x.fillStyle = "#14151a"; x.font = "500 30px " + window.getComputedStyle(hero).getPropertyValue("--f-ui"); x.textBaseline = "alphabetic";
      x.fillText(zh() ? "第 0 卷第 2 期　给提示，还是给答案？" : "Vol. 0, No. 2   A hint, or the answer?", 80, 1944); x.textAlign = "right"; x.fillText("No. " + ("00000" + number).slice(-6), W - 80, 1944);
      c.toBlob(function (b) { var a = document.createElement("a"), u = window.URL.createObjectURL(b); a.href = u; a.download = "teachometry-0-2-" + ("00000" + number).slice(-6) + ".png"; a.click(); window.setTimeout(function () { window.URL.revokeObjectURL(u); }, 4000); }, "image/png");
    }; name.src = q(".k2-mast img").currentSrc || q(".k2-mast img").src;
  });

  // ---------------------------------------------------------------- x: a hint for a wrong number, never the answer
  function say(key, x) { var t = said.getAttribute("data-" + key + (zh() ? "-zh" : "-en")) || ""; said.textContent = t.replace(/\{x\}/g, x).replace(/\{y\}/g, String(Math.round((+x + 2) * 100) / 100)); }
  form.addEventListener("submit", function (e) {
    e.preventDefault(); var v = field.value.trim().replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); }).replace(/^[−－]/, "-"), n = Number(v);
    if (v === "" || !isFinite(n)) { say("none", ""); return; }
    if (n === 5) { solved = true; say("right", v); if (reduced()) setLook("own"); else { mine = false; vel = 1.5; } } else { solved = false; say("wrong", v); }
    go();
  });
  q("[data-tell]").addEventListener("click", function () { solved = true; field.value = "5"; say("told", "5"); if (reduced()) setLook("answer"); go(); });

  // ---------------------------------------------------------------- start
  function resize() { dpr = Math.min(window.devicePixelRatio || 1, 2); D0 = 0; place(); if (scope) { sharpen(); onScroll(); } }
  window.addEventListener("resize", resize); window.addEventListener("scroll", onScroll, { passive: true });
  place(); onScroll();
  // the glass cannot turn here: two pictures of one pattern, three pieces of it clear and all of it clear
  function flat() {
    var i = q("[data-mist]"), whole = new Image(), large = D * Math.min(window.devicePixelRatio || 1, 2) > 1700; i.src = base + (large ? "assets/scope/still-4k.webp" : "assets/scope/still.webp"); whole.alt = ""; whole.className = "k2-whole"; whole.src = base + (large ? "assets/scope/whole-4k.webp" : "assets/scope/whole.webp"); i.after(whole); hero.setAttribute("data-flat", ""); go();
  }
  // named in full, so that the build can give each file its version (src/cli/site-cache.ts)
  var GLASS = small
    ? ["assets/scope-m/back.webp", "assets/scope-m/mid.webp", "assets/scope-m/front.webp", "assets/scope-m/mid-bend.webp", "assets/scope-m/front-bend.webp"]
    : ["assets/scope/back.webp", "assets/scope/mid.webp", "assets/scope/front.webp", "assets/scope/mid-bend.webp", "assets/scope/front-bend.webp"];
  window.kaleidoscope(canvas, {
    files: GLASS.map(function (name) { return base + name; }), again: function () { paint(); },
    failed: flat,
    ready: function (s) {
      var m = /[?&]k=(\d{1,6})\b/.exec(window.location.search);
      if (!m) {                           // no graphics card: the picture stands still. A slow one: a smaller picture, turned smoothly
        if (canvas.width = canvas.height = 300, s.cost(300) > 12) { flat(); return; }
        var w = pixels(); canvas.width = canvas.height = w; var ms = s.cost(w); if (ms > 14) most = Math.max(700, Math.round(w * Math.sqrt(12 / ms)));
      }
      scope = s; number = m ? Math.max(1, +m[1]) : s.best(7); label();
      resize(); now.fan = reduced() ? target() : FULL; if (!reduced() && p < .02) intro = 2.6; paint(); hero.setAttribute("data-on", ""); go();
    }
  });
})();
