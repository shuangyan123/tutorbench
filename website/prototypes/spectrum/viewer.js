/* global document, window, requestAnimationFrame, ResizeObserver, matchMedia, URL */
// Teachometry · a figure, full screen. Pressing a picture in the text lifts it off the page and lays it
// on a clean sheet of the page's own light, as large as its file and the window allow; ← and → (or the
// buttons) go through the page's pictures, and Escape, a click beside it or Close puts it back in its
// place. Only a picture that would come out clearly larger offers this. On a phone held upright a wide
// picture fills the height and slides sideways. Loaded on pages with a picture in a figure (site-kit.mjs).
(function () {
  "use strict";
  var root = document.documentElement;
  var pictures = Array.prototype.filter.call(document.querySelectorAll("main figure img"), function (im) {
    return !im.closest("a, button, [data-loupe], [data-still]") && !/\.svg(\?|$)/.test(im.src);
  });
  if (!pictures.length || !window.HTMLDialogElement || !window.ResizeObserver || !document.body.animate) return;
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return still.matches || root.getAttribute("data-motion") === "reduce"; }
  function L(en, zh) { return root.getAttribute("data-lang") === "zh" ? zh : en; }
  var EASE = "cubic-bezier(.3, .06, .14, 1)";
  var ICON = { open: "M9.5 2.5h4v4M13.2 2.8 9 7M6.5 13.5h-4v-4M2.8 13.2 7 9", close: "m3.5 3.5 9 9M12.5 3.5l-9 9", prev: "M13 8H3M7 4 3 8l4 4", next: "M3 8h10M9 4l4 4-4 4" };

  // the largest file a picture has, and how wide it is
  function best(im) {
    var out = { src: im.currentSrc || im.src, w: im.naturalWidth || +im.getAttribute("width") || 0 }, own = +im.getAttribute("width") || out.w;
    (im.getAttribute("srcset") || "").split(",").forEach(function (part) {
      var m = /^\s*(\S+)\s+([\d.]+)([wx])/.exec(part), w = m ? m[3] === "w" ? +m[2] : own * m[2] : 0;
      if (w > out.w) out = { src: new URL(m[1], document.baseURI).href, w: w };
    });
    return out;
  }
  function ratio(im) { return im.naturalWidth ? im.naturalWidth / im.naturalHeight : (+im.getAttribute("width") || 3) / (+im.getAttribute("height") || 2); }
  // the size it is shown at: inside the window and never larger than its file is sharp
  function size(im) {
    var vw = root.clientWidth, vh = window.innerHeight, r = ratio(im), sharp = best(im).w / Math.min(window.devicePixelRatio || 1, 1.5);
    var small = vw < 700, w = Math.min(vw * (small ? 1 : 0.92), (vh - (small ? 190 : 150)) * r, sharp), pan = false;
    if (small && vh > vw && r > 1.2) { w = Math.min(vh * 0.56 * r, sharp * 1.15, vw * 2.6); pan = w > vw * 1.15; }
    return { w: w, h: w / r, pan: pan };
  }

  /* ---- which pictures offer it: decided again when a picture or the window changes size */
  var on = [];
  function button(im) {
    if (im.opener) return im.opener;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "vw-open";
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="' + ICON.open + '"/></svg>';
    b.addEventListener("click", function () { open(im); });
    im.opener = b;
    im.insertAdjacentElement("afterend", b);
    im.addEventListener("click", function () { if (on.indexOf(im) >= 0) open(im); });
    return b;
  }
  function offer() {
    var next = pictures.filter(function (im) {
      var r = im.getBoundingClientRect(), s;
      if (r.width < 60 || r.height < 60 || im.checkVisibility && !im.checkVisibility()) return false;   // nor one in a folded part
      s = size(im);
      return s.w * s.h > r.width * r.height * 1.3;
    });
    pictures.forEach(function (im) {
      var yes = next.indexOf(im) >= 0, b = yes ? button(im) : im.opener, fig = im.closest("figure");
      im.toggleAttribute("data-view", yes);
      if (!b) return;
      b.hidden = !yes;
      if (!yes) return;
      if (window.getComputedStyle(fig).position === "static") fig.style.position = "relative";
      var hold = b.offsetParent || fig, f = hold.getBoundingClientRect(), r = im.getBoundingClientRect();
      b.style.left = "calc(" + (r.right - f.left - hold.clientLeft) + "px - 2.875rem)";
      b.style.top = "calc(" + (r.top - f.top - hold.clientTop) + "px + .75rem)";
      var alt = im.getAttribute("alt") || "";
      b.setAttribute("aria-label", L("View larger", "看大图") + (alt ? L(": ", "：") + alt : ""));
    });
    on = next;
  }
  var ro = new ResizeObserver(function () { requestAnimationFrame(offer); });
  pictures.forEach(function (im) { ro.observe(im); if (!im.complete) im.addEventListener("load", offer, { once: true }); });
  window.addEventListener("resize", offer);
  document.addEventListener("langchange", offer);
  document.addEventListener("toggle", offer, true);   // a part unfolds, and its pictures with it

  /* ---- the sheet */
  var sheet = null, stage, big, cap, count, at = -1, from = null, moving = false;
  function make() {
    sheet = document.createElement("dialog");
    sheet.className = "vw";
    var btn = function (key) { return '<button type="button" class="vw-' + key + '"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="' + ICON[key] + '"/></svg></button>'; };
    sheet.innerHTML = '<div class="vw-stage"><img alt=""></div><div class="vw-foot"><p class="vw-cap"></p><div class="vw-keys"><span class="vw-n"></span>' + btn("prev") + btn("next") + "</div></div>" + btn("close");
    document.body.appendChild(sheet);
    stage = sheet.querySelector(".vw-stage"); big = stage.firstChild; cap = sheet.querySelector(".vw-cap"); count = sheet.querySelector(".vw-n");
    sheet.querySelector(".vw-close").addEventListener("click", close);
    sheet.querySelector(".vw-prev").addEventListener("click", function () { go(-1); });
    sheet.querySelector(".vw-next").addEventListener("click", function () { go(1); });
    sheet.addEventListener("click", function (e) { if (e.target === sheet || e.target === stage || e.target === big && !stage.hasAttribute("data-pan")) close(); });
    sheet.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    sheet.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      else if (/^(Page|Home|End|ArrowUp|ArrowDown)/.test(e.key) || e.key === " " && e.target.tagName !== "BUTTON") e.preventDefault();   // the page behind stays where it is
    });
    sheet.addEventListener("wheel", function (e) { if (!e.ctrlKey && !stage.hasAttribute("data-pan")) e.preventDefault(); }, { passive: false });
    window.addEventListener("resize", function () { if (sheet.open) lay(); });
  }
  function lay() {
    var im = on[at] || from, s = size(im);
    big.style.width = s.w + "px"; big.style.height = s.h + "px";
    stage.toggleAttribute("data-pan", s.pan);
    if (s.pan) stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  }
  function fill(im) {
    var b = best(im), fig = im.closest("figure"), words = fig && fig.querySelector("figcaption"), copy;
    big.src = im.currentSrc || im.src;   // here already; the larger file takes its place when it has come
    big.alt = im.alt;
    if (b.src !== big.src) { var pre = new window.Image(); pre.src = b.src; var swap = function () { if ((on[at] || from) === im) big.src = b.src; }; if (pre.decode) pre.decode().then(swap, function () {}); else pre.onload = swap; }
    cap.textContent = "";
    if (words) {
      copy = words.cloneNode(true);
      Array.prototype.forEach.call(copy.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
      Array.prototype.forEach.call(copy.querySelectorAll("button, .h-link, a"), function (n) { if (n.tagName === "A") n.replaceWith.apply(n, Array.prototype.slice.call(n.childNodes)); else n.remove(); });
      while (copy.firstChild) cap.appendChild(copy.firstChild);
      Array.prototype.forEach.call(cap.querySelectorAll("b"), function (b) { var t = b.nextSibling; if (t && t.nodeType === 3) t.textContent = t.textContent.replace(/^\s*·\s*/, " "); });
    }
    count.textContent = at + 1 + " / " + on.length;
    sheet.querySelector(".vw-keys").hidden = on.length < 2;
    sheet.querySelector(".vw-close").setAttribute("aria-label", L("Close", "关闭"));
    sheet.querySelector(".vw-prev").setAttribute("aria-label", L("Previous picture", "上一张图"));
    sheet.querySelector(".vw-next").setAttribute("aria-label", L("Next picture", "下一张图"));
    sheet.setAttribute("aria-label", L("Picture, full screen", "全屏看图"));
    lay();
  }
  // from its place on the page to its place on the sheet, and the way back
  function fly(im, back) {
    var a = im.getBoundingClientRect(), b = big.getBoundingClientRect();
    var there = { transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scale(" + a.width / b.width + "," + a.height / b.height + ")" };
    return big.animate(back ? [{ transform: "none" }, there] : [there, { transform: "none" }], { duration: back ? 380 : 520, easing: EASE, fill: back ? "forwards" : "none" });
  }
  function open(im) {
    if (!sheet) make();
    from = im; at = on.indexOf(im);
    sheet.classList.remove("out");
    sheet.showModal();
    fill(im);
    sheet.querySelector(".vw-close").focus({ preventScroll: true });
    if (reduced()) return;
    im.style.visibility = "hidden";
    fly(im, false);
  }
  function go(by) {
    if (on.length < 2) return;
    if (from) from.style.visibility = "";
    at = (at + by + on.length) % on.length;
    from = on[at];
    fill(from);
    if (!reduced()) big.animate([{ opacity: 0, transform: "translateX(" + by * 46 + "px)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: EASE });
  }
  function close() {
    if (moving || !sheet.open) return;
    from.dispatchEvent(new window.CustomEvent("viewer-back", { bubbles: true }));   // a page that shows one picture at a time brings this one forward
    var im = from, end = function () {
      moving = false;
      im.style.visibility = "";
      sheet.close();
      big.getAnimations().forEach(function (a) { a.cancel(); });
      if (im.opener) im.opener.focus({ preventScroll: true });
    };
    if (reduced()) { end(); return; }
    var r = im.getBoundingClientRect(), seen = r.bottom > 0 && r.top < window.innerHeight;
    if (!seen) { im.scrollIntoView({ block: "center", behavior: "instant" }); }   // another picture of the page: go to where it stands
    im.style.visibility = "hidden";
    moving = true;
    sheet.classList.add("out");
    fly(im, true).finished.then(end, end);
  }
  offer();
})();
