/* global document, window, localStorage, MutationObserver, requestAnimationFrame */
/* Teachometry · Observatory, the sample page: three small notes for a first visit. Which plant to open, what
   to read in it, and how to get back. Each one goes on when the reader has done what it says, any of them can
   be put away, and they come once. The tool itself (tools/premium-dashboard) knows nothing of them. */
(function () {
  "use strict";
  var KEY = "teachometry-observatory-guide", zh = document.documentElement.lang.indexOf("zh") === 0;
  try { if (localStorage.getItem(KEY)) return; } catch { return; }
  var at = window.location.hash.slice(1);
  if (at && at !== "overview" && at !== "desk") return;        // a link to one view or one conversation: no tour
  var drawer = document.getElementById("drawer"), step = 0, note = null, ring = null, lead = null, raf = 0;
  var STEPS = [
    { find: function () { var s = document.querySelectorAll("#board svg.sp.fail"); for (var i = 0; i < s.length; i += 1) if (s[i].querySelector(".leak") && i > 2) return s[i]; return s[0]; },
      say: ["Every plant is one conversation.", "Open this one."], zh: ["每一株是一段对话。", "点开这一株。"], round: true },
    { find: function () { return drawer.querySelector(".quote, blockquote, .ev, .evidence") || drawer.querySelectorAll("section, .section")[1]; },
      say: ["This is why it failed.", "The turn that gave the answer away is quoted, and red wherever it is drawn."], zh: ["它不合格的原因在这里。", "泄露答案的那一轮会原话引出来，画到哪里都是红的。"], next: true },
    { find: function () { var b = drawer.querySelectorAll(".drawer-head button"); return b[b.length - 1]; },
      say: ["Close it to go back to the plate.", "Esc does the same."], zh: ["关掉就回到图版。", "按 Esc 也可以。"] },
  ];
  // the tool opens on its desk: the plate is one door further
  var DOOR = { find: function () { var a = document.querySelector('.rail-item[href$="#overview"], .rail-item[data-view="overview"]'); return a && a.offsetParent ? a : document.querySelector(".bar-menu"); },
    say: ["Start with the overview.", "It draws every conversation of the sample on one plate."], zh: ["先看概览。", "示例里的每段对话都画在那张图版上。"], go: true };
  function el(tag, cls, text) { var e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; }
  function end() { step = 9; clear(); try { localStorage.setItem(KEY, "1"); } catch { /* it will simply come again */ } }
  function clear() { window.cancelAnimationFrame(raf); [note, ring, lead].forEach(function (n) { if (n) n.remove(); }); note = ring = lead = null; }
  function show(i) {
    clear(); step = i;
    var s = i < 0 ? DOOR : STEPS[i], target = s.find(), host = i > 0 ? drawer : document.body;
    if (!target) return end();
    note = el("div", "gd-note"); note.setAttribute("role", "note"); ring = el("i", "gd-ring" + (s.round ? " gd-round" : "")); lead = el("i", "gd-lead");
    var words = zh ? s.zh : s.say, p = el("p", "", ""), b = el("button", "", s.next ? (zh ? "知道了" : "Next") : (zh ? "不用带我看" : "Skip the tour"));
    if (s.go) b.textContent = zh ? "带我去" : "Take me there";
    p.appendChild(el("b", "", words[0])); p.appendChild(document.createTextNode(" " + words[1])); b.type = "button";
    b.addEventListener("click", function () { if (s.go) window.location.hash = "#overview"; else if (s.next) show(i + 1); else end(); });
    note.appendChild(p); note.appendChild(b); [ring, lead, note].forEach(function (n) { host.appendChild(n); });
    var from = target.getBoundingClientRect();
    if (from.top < 80 || from.bottom > window.innerHeight - 170) target.scrollIntoView({ block: "center" });
    (function place() {
      if (!note) return;
      var r = target.getBoundingClientRect(), W = note.offsetWidth, H = note.offsetHeight, w = window.innerWidth, h = window.innerHeight, pad = s.round ? 9 : 5;
      // a plant is drawn on the foot of its box: the ring goes around the drawing
      var top = s.round ? r.bottom - r.width - 4 : r.top, x = r.left + (s.round ? r.width / 2 : Math.min(40, r.width / 2)), below = r.bottom + 40 + H < h, y = below ? r.bottom + 34 : top - 34 - H;
      ring.style.cssText = "left:" + (r.left - pad) + "px;top:" + (top - pad) + "px;width:" + (r.width + pad * 2) + "px;height:" + (r.bottom - top + pad * 2) + "px";
      note.style.left = Math.max(12, Math.min(w - W - 12, x - 34)) + "px"; note.style.top = y + "px";
      lead.style.cssText = "left:" + x + "px;top:" + (below ? r.bottom + pad : y + H) + "px;height:" + Math.max(0, below ? y - r.bottom - pad : top - pad - y - H) + "px";
      var gone = r.bottom < 60 || r.top > h; [note, ring, lead].forEach(function (n) { n.style.visibility = gone ? "hidden" : ""; });
      raf = requestAnimationFrame(place);
    })();
  }
  new MutationObserver(function () {
    if (!drawer.hidden && step === 0) window.setTimeout(function () { if (step === 0) show(1); }, 260);
    else if (drawer.hidden && step > 0 && step < 9) end();
  }).observe(drawer, { attributes: true, attributeFilter: ["hidden"] });
  function plate() { return document.querySelector("#board svg.sp.fail"); }
  // the tool draws a view after its address changes
  function begin(tries) {
    var here = window.location.hash.slice(1).split("?")[0];
    if (step > 0) return;
    if (here !== "overview" && here !== "desk") { clear(); return; }
    if (here === "overview" ? plate() : DOOR.find()) show(here === "overview" ? 0 : -1); else if (tries) window.setTimeout(function () { begin(tries - 1); }, 150);
  }
  window.addEventListener("hashchange", function () { if (step < 1 && window.location.hash.indexOf("run=") < 0) window.setTimeout(function () { begin(20); }, 60); });
  if (document.readyState === "complete") begin(60); else window.addEventListener("load", function () { begin(60); });
})();
