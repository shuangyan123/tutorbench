/* global document, window, ResizeObserver */
/* Teachometry · three reviewers, one reply (Community). The cover shows three pairs of glasses on a review card.
   Each can be picked up: its lenses stay clear while the rest of the picture goes soft, and the words beside it
   show what that reviewer marks in the same reply. Without this script the picture and its text stand as they are. */
(function () {
  "use strict";
  var open = document.querySelector("[data-glasses]"), pic = open && open.querySelector(".cm-pic"), img = pic && pic.querySelector("img");
  var read = open && open.querySelector("[data-gl-read]"), hint = open && open.querySelector("[data-gl-hint]");
  if (!img || !read) return;
  var names = JSON.parse(open.getAttribute("data-glasses"));
  // where each pair lies, in a picture 1200 by 675: its two lenses (centre x, y, radius x, y) and the box that takes the click
  var W = 1200, H = 675, PAIRS = [
    { lens: [[525, 136, 66, 46], [653, 173, 66, 48]], box: [415, 84, 355, 150] },
    { lens: [[704, 285, 78, 66], [873, 305, 80, 68]], box: [628, 170, 330, 200] },
    { lens: [[915, 552, 88, 84], [1081, 505, 88, 80]], box: [768, 430, 425, 200] }
  ];
  var layer = document.createElement("div"), veil = document.createElement("div"), up = -1, tried = {};
  layer.className = "gl-pairs"; veil.className = "gl-veil"; pic.after(veil, layer);
  hint.hidden = false;
  var zh = function () { return document.documentElement.getAttribute("data-lang") === "zh"; };
  var buttons = PAIRS.map(function (pair, i) {
    var b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", function () { pick(up === i ? -1 : i); });
    layer.append(b); return b;
  });
  function label() { buttons.forEach(function (b, i) { b.setAttribute("aria-label", names[i][zh() ? 1 : 0]); }); }
  label(); document.addEventListener("langchange", label);

  // the picture is cropped to its box: the same arithmetic as object-fit: cover
  function place() {
    var w = pic.clientWidth, h = pic.clientHeight, s = Math.max(w / W, h / H), at = window.getComputedStyle(img).objectPosition.split(" ").map(parseFloat);
    var x = (w - W * s) * at[0] / 100, y = (h - H * s) * at[1] / 100;
    [veil, layer].forEach(function (el) { el.style.top = pic.offsetTop + "px"; el.style.height = h + "px"; });
    PAIRS.forEach(function (pair, i) {
      var b = pair.box, left = Math.max(0, x + b[0] * s), right = Math.min(w, x + (b[0] + b[2]) * s);
      Object.assign(buttons[i].style, { left: left + "px", top: y + b[1] * s + "px", width: Math.max(0, right - left) + "px", height: b[3] * s + "px" });
    });
    if (up < 0) return;
    var holes = PAIRS[up].lens.map(function (l) { return "radial-gradient(" + (l[2] + 13) * s + "px " + (l[3] + 13) * s + "px at " + (x + l[0] * s) + "px " + (y + l[1] * s) + "px, transparent 93%, #000 100%)"; }).join(",");
    veil.style.webkitMaskImage = veil.style.maskImage = holes;
  }
  function pick(i) {
    up = i; if (i >= 0) tried[i] = true;
    buttons.forEach(function (b, k) { b.setAttribute("aria-pressed", String(k === i)); });
    Array.prototype.forEach.call(read.querySelectorAll("[data-gl]"), function (el) { el.hidden = el.getAttribute("data-gl") !== String(i); });
    Array.prototype.forEach.call(read.querySelectorAll("[data-by]"), function (el) { el.toggleAttribute("data-on", el.getAttribute("data-by") === String(i)); });
    read.querySelector("[data-gl-end]").hidden = Object.keys(tried).length < PAIRS.length;   // said once all three have been worn
    read.hidden = i < 0;
    if (i < 0) open.removeAttribute("data-worn"); else open.setAttribute("data-worn", i);
    place();
  }
  read.querySelector("[data-gl-next]").addEventListener("click", function () { pick((up + 1) % PAIRS.length); });
  read.querySelector("[data-gl-down]").addEventListener("click", function () { var was = up; pick(-1); buttons[was].focus({ preventScroll: true }); });
  open.addEventListener("keydown", function (e) { if (e.key === "Escape" && up >= 0) { var was = up; pick(-1); buttons[was].focus({ preventScroll: true }); } });
  new ResizeObserver(place).observe(pic);
  place();
})();
