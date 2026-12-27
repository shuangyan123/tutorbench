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
  var drawer = document.getElementById("drawer"), step = 0, note = null, ring = null, lead = null, raf = 0, shown = false;
  // How far the page, and on a phone a tutor's row, must move for a thing to stand clear of the bar, with room for a note under it.
  function away(r) {
    var x = r.left < 20 ? r.left - 20 : Math.max(0, r.right - document.documentElement.clientWidth + 20);
    return { x: x, y: r.top < 80 ? r.top - 80 : Math.max(0, r.bottom - window.innerHeight + 170) };
  }
  // Of the plants that failed, one that gave the answer away and that the reader sees already, or the nearest one.
  function plant() {
    var best = null, least = Infinity;
    document.querySelectorAll("#board button.sp.fail").forEach(function (s) {
      var d = away(s.getBoundingClientRect()), far = Math.abs(d.x) + Math.abs(d.y) + (/leak|泄露/i.test(s.getAttribute("aria-label")) ? 0 : 1e6);
      if (far < least) { least = far; best = s; }
    });
    return best;
  }
  // What the second note says goes by the verdict of the conversation that was opened: it need not be the one pointed at.
  var READ = {
    leak: { say: ["This is why it failed.", "The turn that gave the answer away is quoted, and red wherever it is drawn."], zh: ["它不合格的原因在这里。", "泄露答案的那一轮会原话引出来，画到哪里都是红的。"] },
    fail: { say: ["This is why it failed.", "The box holds what decided it; a turn named above it is one press away."], zh: ["它不合格的原因在这里。", "框里是判它不合格的事实；上面写着第几轮的，点一下就到那一轮。"] },
    flawed: { say: ["What went wrong is named here.", "In the conversation a cross marks the turn."], zh: ["它有问题的地方写在这里。", "对话里打叉的那一轮，就是出问题的那一轮。"] },
    good: { say: ["Its verdict stands here.", "Had it failed, the turn that failed it would be quoted here."], zh: ["它的结论在这里。", "要是不合格，这里会原话引出错在哪一轮。"] },
    none: { say: ["No verdict yet.", "The reason is written here."], zh: ["它还没有结论。", "原因写在这里。"] },
  };
  function read() {
    var is = function (kind) { return drawer.querySelector(".room-side .verdict-box.v-" + kind); };
    return drawer.querySelector(".room-side .evidence.red") ? READ.leak : is("fail") ? READ.fail : is("flawed") ? READ.flawed : is("good") ? READ.good : READ.none;
  }
  var STEPS = [
    { find: plant,
      say: ["Every plant is one conversation.", "Open this one."], zh: ["每一株是一段对话。", "点开这一株。"], round: true },
    { find: function () {
      var why = drawer.querySelector(".room-side .evidence"), fold = why && why.closest("details");
      if (fold) fold.open = true;                               // folded where the conversation has one column: a note cannot point at what is not seen
      return why || drawer.querySelector(".room-side .section");
    }, words: read, next: true },
    { find: function () { return drawer.querySelector("#drawer-close"); }, bar: true,
      say: ["Back to the plate from here.", "Esc does the same, and ← → leaf through the others."], zh: ["从这里回到图版。", "按 Esc 也可以；← → 翻看别的对话。"] },
  ];
  // The tool opens on its desk: the plate is one door further. The doors stand only once the sample is read, which can be after
  // the page has loaded; where the rail is away, the button that opens it is the door.
  var DOOR = { find: function () { return [document.querySelector('.rail-item[href$="#overview"], .rail-item[data-view="overview"]'), document.querySelector(".bar-menu")].filter(function (n, i, all) { return all[0] && n && n.offsetParent; })[0]; },
    say: ["Start with the overview.", "It draws every conversation of the sample on one plate."], zh: ["先看概览。", "示例里的每段对话都画在那张图版上。"], go: true, side: true };
  function el(tag, cls, text) { var e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; }
  function end() { step = 9; clear(); try { localStorage.setItem(KEY, "1"); } catch { /* it will simply come again */ } }
  function clear() { window.cancelAnimationFrame(raf); [note, ring, lead].forEach(function (n) { if (n) n.remove(); }); note = ring = lead = null; }
  function show(i) {
    clear(); step = i;
    var s = i < 0 ? DOOR : STEPS[i], target = s.find(), host = i > 0 ? drawer : document.body;
    if (!target) return end();
    note = el("div", "gd-note"); note.setAttribute("role", "note"); ring = el("i", "gd-ring" + (s.round ? " gd-round" : "")); lead = el("i", "gd-lead");
    var told = s.words ? s.words() : s, words = zh ? told.zh : told.say, p = el("p", "", ""), b = el("button", "", s.next ? (zh ? "知道了" : "Next") : s.bar ? (zh ? "好了" : "Got it") : (zh ? "不用带我看" : "Skip the tour"));
    if (s.go) b.textContent = zh ? "带我去" : "Take me there";
    p.appendChild(el("b", "", words[0])); p.appendChild(document.createTextNode(" " + words[1])); b.type = "button";
    b.addEventListener("click", function () { if (s.go) window.location.hash = "#overview"; else if (s.next) show(i + 1); else end(); });
    note.appendChild(p); note.appendChild(b);
    if (s.go) { var no = el("button", "gd-no", zh ? "不用带我看" : "Skip the tour"); no.type = "button"; no.addEventListener("click", end); note.appendChild(no); }
    [ring, lead, note].forEach(function (n) { host.appendChild(n); });
    // The page moves no further than the thing needs, so what was being read stays in sight. On a phone a tutor's row slides sideways.
    // It moves once: a reader who comes back to the plate, with Back or from the rail, stays where they were reading.
    var far = away(target.getBoundingClientRect()), stay = s.round && shown && far.y !== 0;
    if (s.round) shown = true;
    if (stay) far = { x: 0, y: 0 };
    if (!s.bar && far.x) target.scrollIntoView({ block: "nearest", inline: "center" });
    if (!stay && s.round) window.scrollBy(0, away(target.getBoundingClientRect()).y);
    else if (!s.round && !s.bar && !s.side) {                  // with room for the note under it, so that it does not lie over the verdict
      target.style.scrollMargin = "80px 0 " + (note.offsetHeight + 46) + "px";
      target.scrollIntoView({ block: "nearest", inline: "nearest" }); target.style.scrollMargin = "";
    } else if (!s.bar && far.y) target.scrollIntoView({ block: "center", inline: "nearest" });
    (function place() {
      if (!note) return;
      if (!note.isConnected) return end();                     // another conversation was leafed to: the reader knows the way
      if (!target.isConnected) target = s.find() || target;   // drawn anew, at another width for one
      var r = target.getBoundingClientRect(), W = note.offsetWidth, H = note.offsetHeight, w = document.documentElement.clientWidth, h = window.innerHeight, pad = s.round ? 7 : 5;
      // a plant stands on the foot of its place: the ring goes around the plant, not around the air over it
      if (s.round) r = { left: r.left, right: r.right, width: r.width, bottom: r.bottom, top: Math.max(r.top, r.bottom - r.width * 1.9), height: Math.min(r.height, r.width * 1.9) };
      ring.style.cssText = "left:" + (r.left - pad) + "px;top:" + (r.top - pad) + "px;width:" + (r.width + pad * 2) + "px;height:" + (r.height + pad * 2) + "px";
      // beside a door of the rail, so the other doors stay in sight; under or over anything else
      if (s.side && r.right + 44 + W < w) {
        note.style.left = r.right + 40 + "px"; note.style.top = Math.max(12, Math.min(h - H - 12, r.top - 14)) + "px";
        lead.style.cssText = "left:" + (r.right + pad) + "px;top:" + (r.top + r.height / 2) + "px;width:" + (40 - pad) + "px;height:1px";
      } else {
        var x = r.left + (s.round ? r.width / 2 : Math.min(40, r.width / 2)), below = r.bottom + 40 + H < h, y = below ? r.bottom + 34 : r.top - 34 - H;
        note.style.left = Math.max(12, Math.min(w - W - 24, x - 34)) + "px"; note.style.top = y + "px";
        // under a plant stands the count of its group: no line through those words
        lead.style.cssText = "left:" + x + "px;top:" + (below ? r.bottom + pad : y + H) + "px;height:" + Math.max(0, below ? s.round ? 0 : y - r.bottom - pad : r.top - pad - y - H) + "px";
      }
      var gone = !s.bar && r.bottom < 60 || r.top > h; [note, ring, lead].forEach(function (n) { n.style.visibility = gone ? "hidden" : ""; });
      raf = requestAnimationFrame(place);
    })();
  }
  new MutationObserver(function () {
    if (!drawer.hidden && step < 0) clear();                   // found another way in: the door is not pointed at over it
    if (!drawer.hidden && step === 0) {                        // a fold opens first; the note comes when it stands still
      window.setTimeout(function () { if (step === 0) STEPS[1].find(); }, 480);
      window.setTimeout(function () { if (step === 0) show(1); }, 900);
    }
    else if (drawer.hidden && step > 0 && step < 9) end();
  }).observe(drawer, { attributes: true, attributeFilter: ["hidden"] });
  function plate() { return document.querySelector("#board button.sp.fail"); }
  // the tool draws a view after its address changes
  function begin(tries) {
    var here = page.getAttribute("data-view");
    if (step > 0 || !drawer.hidden) return;
    if (here !== "overview" && here !== "desk") { clear(); return; }
    if (here === "overview" ? plate() : DOOR.find()) show(here === "overview" ? 0 : -1); else if (tries) window.setTimeout(function () { begin(tries - 1); }, 150);
  }
  // Which view is open stands on the page itself. The address says it too, but a press in the rail changes it without a hashchange.
  var page = document.documentElement, view = page.getAttribute("data-view");
  new MutationObserver(function () {
    var now = page.getAttribute("data-view");
    if (now === view) return;
    view = now;
    if (step < 1) { clear(); window.setTimeout(function () { begin(20); }, 60); }
  }).observe(page, { attributes: true, attributeFilter: ["data-view"] });
  if (document.readyState === "complete") begin(200); else window.addEventListener("load", function () { begin(200); });
})();
