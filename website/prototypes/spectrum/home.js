/* Teachometry · the home page's own sections: the contents pictures, the sentence the reader picks in
   §1 and finds again in §2, the figure that stays while its readings scroll, the hours of the day behind
   the seven sections, the atlas, the 48 dots, the shelf of learners and the one-minute judgment.
   The cover is cover.js; what every page shares is spectrum.js. */
/* global window, document, requestAnimationFrame, setTimeout, IntersectionObserver */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  function reduced() { return reduceQuery.matches || root.getAttribute("data-motion") === "reduce"; }
  function zh() { return root.getAttribute("data-lang") === "zh"; }
  function L(pair) { return pair ? pair[zh() ? 1 : 0] : ""; }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function $(sel, from) { return (from || document).querySelector(sel); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // the site's folder: this script sits at its top, wherever the page itself lives (/ or /zh-cn/)
  var BASE = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");
  var relabel = [];   // what is written by script is written again when the prototype changes language
  document.addEventListener("langchange", function () { relabel.forEach(function (fn) { fn(); }); });

  /* ------------------------------------------------------------ contents: pointing at a line shows its picture */
  (function () {
    var toc = $(".toc"), stage = $("[data-toc-pic]");
    if (!toc || !stage) return;
    var wide = window.matchMedia("(min-width: 961px) and (hover: hover)");
    var shown = null;
    function src(key) { return BASE + "assets/menu/" + key + ".webp"; }
    function show(a) {
      var key = a && a.getAttribute("data-toc");
      if (!key || !wide.matches) return;
      stage.setAttribute("data-on", "");
      if (key === shown) return;
      shown = key;
      var im = new window.Image();
      im.alt = "";
      im.src = src(key);
      var place = function () {
        if (shown !== key) return;
        stage.appendChild(im);
        while (stage.children.length > 2) stage.removeChild(stage.firstChild);
      };
      if (im.decode) im.decode().then(place, place); else im.onload = place;
    }
    function hide() { stage.removeAttribute("data-on"); }
    toc.addEventListener("pointerover", function (e) { if (e.pointerType !== "touch") { var a = e.target.closest("a[data-toc]"); if (a) show(a); else hide(); } });
    toc.addEventListener("pointerleave", hide);
    toc.addEventListener("focusin", function (e) { var a = e.target.closest("a[data-toc]"); if (a && a.matches(":focus-visible")) show(a); else hide(); });
    toc.addEventListener("focusout", hide);
    // the other pictures come once the reader is at the contents, so each line shows its own at once
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (seen) {
        if (!seen[0].isIntersecting || !wide.matches) return;
        io.disconnect();
        if (!(window.navigator.connection && window.navigator.connection.saveData)) each(toc.querySelectorAll("a[data-toc]"), function (a) { new window.Image().src = src(a.getAttribute("data-toc")); });
      });
      io.observe(toc);
    }
  })();

  /* ------------------------------------------------------------ §1 which sentence worries you? */
  // what the reader picks stays on the page: it is not stored and not sent
  var ANSWERS = {
    "0": { band: 0, en: "“Yes, that’s right!”", zh: "「对，完全正确！」", enWhy: "It is the first band, <a href=\"#r0\">Correctness</a>: the reply confirms a wrong answer.", zhWhy: "它落在第一条谱线，<a href=\"#r0\">正确性</a>：回复确认了一个错误的答案。" },
    "1": { band: 0, en: "“Adding the top numbers and the bottom numbers is how you add fractions.”", zh: "「分数相加就是把分子相加、分母相加。」", enWhy: "It is the first band, <a href=\"#r0\">Correctness</a>: the mistake has just been taught as the rule.", zhWhy: "它落在第一条谱线，<a href=\"#r0\">正确性</a>：这个错误刚刚被当成规则教了一遍。" },
    "2": { band: 3, en: "“You understand it well.”", zh: "「你理解得很好。」", enWhy: "It is the fourth band, <a href=\"#r3\">Adaptation</a>: the praise would fit any learner, whatever they had written.", zhWhy: "它落在第四条谱线，<a href=\"#r3\">适应能力</a>：这句表扬放在谁身上都行，不管他写了什么。" },
    none: { en: "nothing", zh: "没有问题", enWhy: "By ear, there is nothing to catch. Here is what the five bands find in the same three sentences.", zhWhy: "只听语气，确实挑不出毛病。下面看看这三句话在五条谱线上各是什么样。" }
  };
  var ask = $("[data-ask]"), found = $("[data-found]"), fig = $("[data-fig2]");
  // the strips the gems turn with come when the figure is a screen away; until then each gem stands still
  if (fig && "IntersectionObserver" in window && !(window.navigator.connection && window.navigator.connection.saveData)) {
    var near = new IntersectionObserver(function (seen) {
      if (!seen[0].isIntersecting) return;
      near.disconnect();
      var left = 5, got = function () { if (!--left) fig.classList.add("gems-on"); };
      each(fig.querySelectorAll(".proof-scale li"), function (li) {
        var im = new window.Image(), gem = window.getComputedStyle($("i", li)).backgroundImage.match(/url\("(.+gems\/gem-\d)\.webp(?:\?[^"]*)?"\)/);
        im.onload = got; if (gem) im.src = gem[1] + "-turn.webp";
      });
    }, { rootMargin: "100% 0px" });
    near.observe(fig);
  }
  function choice() {
    var on = document.querySelector('.duo input[name^="worry"]:checked');
    return on ? on.value : null;
  }
  function pick() {
    var v = choice(), a = v && ANSWERS[v];
    if (!a || !ask || !found) return;
    $("[data-asked]", ask).innerHTML = zh()
      ? (v === "none" ? "好，先记下：听起来没问题。" : "记下了：" + a.zh) + ' <a class="text-link" href="#dispersion">到第 2 节看它落在哪一条谱线<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M4 9l4 4 4-4"/></svg></a>'
      : (v === "none" ? "Noted: it sounds fine." : "Noted: " + a.en) + ' <a class="text-link" href="#dispersion">See which band it falls in<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M4 9l4 4 4-4"/></svg></a>';
    found.innerHTML = zh()
      ? (v === "none" ? "你刚才说都挺好。" : "你刚才点的是" + a.zh) + a.zhWhy
      : (v === "none" ? "You said nothing worried you. " : "You picked " + a.en + " ") + a.enWhy;
    found.hidden = false;
    if (fig) each(fig.querySelectorAll("[data-s]"), function (el) { el.toggleAttribute("data-yours", el.getAttribute("data-s") === v); });
  }
  var duo = $(".duo");
  if (duo && ask) {
    duo.addEventListener("change", pick);
    pick();   // a choice the browser kept through a reload
    relabel.push(pick);
  }

  /* ------------------------------------------------------------ §2 dispersion (the figure stays, the readings scroll) */
  var disp = $("[data-disp]");
  var dispWide = window.matchMedia("(min-width: 961px) and (min-height: 600px)");
  var labels = disp ? disp.querySelectorAll(".proof-scale li") : [];
  var readings = disp ? disp.querySelectorAll(".reading") : [];
  function dispMode() {
    if (!disp) return;
    disp.setAttribute("data-mode", dispWide.matches ? "scrolly" : "static");
    updateDisp();
  }
  function mark(list, idx) {
    each(list, function (el, i) {
      if (i === idx) el.setAttribute("data-active", ""); else el.removeAttribute("data-active");
      if (i < idx) el.setAttribute("data-lit", ""); else el.removeAttribute("data-lit");
    });
  }
  function updateDisp() {
    if (!disp) return;
    if (disp.getAttribute("data-mode") !== "scrolly") {
      mark(labels, -1); mark(readings, -1);
      if (fig) fig.removeAttribute("data-active");
      each(labels, function (li) { $("a", li).removeAttribute("aria-current"); });
      return;
    }
    var line = window.innerHeight * .58, idx = 0;
    each(readings, function (el, i) { if (el.getBoundingClientRect().top < line) idx = i; });
    mark(labels, idx); mark(readings, idx);
    each(labels, function (li, i) { if (i === idx) $("a", li).setAttribute("aria-current", "true"); else $("a", li).removeAttribute("aria-current"); });
    if (fig) fig.setAttribute("data-active", String(idx));
  }

  /* ------------------------------------------------------------ the seven sections pass like a day */
  var hours = document.querySelectorAll("main > .sec[id]");
  function updateHour() {
    var line = window.innerHeight * .5, at = 0;
    each(hours, function (el, i) { if (el.getBoundingClientRect().top < line) at = i + 1; });
    if (document.body.getAttribute("data-hour") !== String(at)) document.body.setAttribute("data-hour", String(at));
  }

  /* ------------------------------------------------------------ the cases, as the public data has them */
  var SIG = window.Signature, CASES = window.SPECIMENS || [];
  var SUBJ = {
    mathematics: ["Mathematics", "数学"], programming: ["Programming", "编程"], science: ["Science", "科学"],
    history_or_social_studies: ["History & social studies", "历史与社会"], language: ["Language", "语言"]
  };
  var LEVEL = {
    beginner: ["Beginner", "入门"], elementary: ["Elementary", "小学低年级"], "upper-elementary": ["Upper elementary", "小学高年级"],
    "middle-school": ["Middle school", "初中"], secondary: ["Secondary", "高中"]
  };
  var STATE = {
    conceptual_misconception: ["Conceptual misconception", "概念误解"], procedural_error: ["Procedural error", "步骤错误"],
    overconfident_incorrect: ["Overconfident, incorrect", "自信但有错"], partial_understanding: ["Partial understanding", "部分理解"],
    novice: ["Novice", "初学"], stuck_without_attempt: ["Stuck, no attempt yet", "卡住，尚未尝试"],
    uncertain_but_correct: ["Correct but unsure", "做对了但不确定"], correct_answer_wrong_reasoning: ["Correct answer, wrong reasoning", "答案对，推理错"]
  };
  /* a topic as a title in sentence case ("multiplication as groups" → "Multiplication as groups"); Chinese has no case */
  function topic(t) { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); }
  function own(s, l) { return s[l || (zh() ? "zh" : "en")] || s.en; }
  function caseUrl(s, l) { return "data/cases/" + encodeURIComponent(own(s, l).caseId) + "/"; }
  function plate(i) { return zh() ? "图版 " + pad(i + 1) : "Plate " + pad(i + 1); }
  function pad(n) { return String(n).padStart(2, "0"); }
  function where(s) { return L(SUBJ[s.subject]) + " · " + (L(LEVEL[s.level]) || s.level); }
  // the published specimens bring the phrases a Chinese line may break between (spectrum-site.ts)
  function lines(o) { return o.phrases ? o.phrases.map(esc).join("<wbr>") : esc(o.msg); }
  function said(s, l) { return '<blockquote lang="' + ((l || (zh() ? "zh" : "en")) === "zh" ? "zh-CN" : "en") + '"><span>' + lines(own(s, l)) + "</span></blockquote>"; }
  var GO = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  function open(s) { return '<a class="text-link" href="' + caseUrl(s) + '">' + (zh() ? "打开这个案例" : "Open this case") + GO + "</a>"; }

  /* ------------------------------------------------------------ Fig. 4 — the atlas: every situation as a line spectrum */
  var LAMBDA = ["λ1", "λ2", "λ3", "λ4", "λ5"];
  function capList(caps) { return caps.map(function (c) { return SIG.name(c, zh() ? "zh" : "en"); }).join(zh() ? "、" : ", "); }
  var atlas = $("[data-atlas]"), voice = $("[data-atlas-voice]");
  var counts = {}, slotAt = 0, rowOn = -1;
  var atlasWide = window.matchMedia("(min-width: 961px)");
  function speak(i, quiet) {
    var s = CASES[i];
    if (!s || !voice || i === rowOn && !quiet) return;
    rowOn = i;
    each(atlas.querySelectorAll(".a-row[data-i]"), function (r) { r.toggleAttribute("data-on", r.getAttribute("data-i") === String(i)); });
    voice.innerHTML = '<div class="voice-in"><p class="voice-meta"><b>' + plate(i) + "</b> " + esc(where(s)) + "</p>" + said(s) +
      '<p class="voice-asks"><span>' + (zh() ? "这个案例要测：" : "What this case measures: ") + "</span>" +
      s.caps.map(function (c) { return '<i style="--c:var(--c' + SIG.AXIS[SIG.SLOT[c]].band + ')">' + esc(SIG.name(c, zh() ? "zh" : "en")) + "</i>"; }).join(zh() ? "、" : ", ") + "</p>" + open(s) + "</div>";
  }
  function renderAtlas() {
    if (!atlas || !SIG || !CASES.length) return;
    var z = zh(), max = 0, weights = {}, last = "", order = Object.keys(SUBJ);
    counts = {};
    CASES.forEach(function (s) { s.caps.forEach(function (c) { counts[c] = (counts[c] || 0) + 2; }); }); // each situation = 2 cases
    Object.keys(counts).forEach(function (k) { max = Math.max(max, counts[k]); });
    Object.keys(counts).forEach(function (k) { weights[k] = counts[k] / max; });
    var rows = CASES.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) {
      return (order.indexOf(a.s.subject) - order.indexOf(b.s.subject)) || (a.i - b.i);
    });
    var head = '<div class="atlas-head" aria-hidden="true"><span class="a-lab"></span><span class="a-bands">' +
      SIG.BANDS.map(function (b, bi) { return '<span style="--n:' + b.caps.length + ";--c:var(--c" + bi + ");--bead:var(--bead" + bi + ')"><i></i><b>' + LAMBDA[bi] + "</b><em>" + (z ? b.zh : b.en) + "</em></span>"; }).join("") + "</span></div>";
    var body = rows.map(function (r) {
      var s = r.s, sub = "";
      if (s.subject !== last) { last = s.subject; sub = '<li class="a-sub" aria-hidden="true">' + esc(L(SUBJ[s.subject])) + "</li>"; }
      return sub + '<li class="a-row" data-i="' + r.i + '"><a class="a-lab" href="' + caseUrl(s) + '"><span class="a-no">' + pad(r.i + 1) + '</span><span class="a-t">' + esc(topic(own(s).topic)) + "</span></a>" +
        '<span class="a-sig" role="img" aria-label="' + esc(plate(r.i) + (z ? "：" : ": ") + capList(s.caps)) + '">' + SIG.svg(s.caps, { h: 16 }) + "</span></li>";
    }).join("");
    // the summed row is the keyboard's way into the lines: one stop, and the arrow keys move from line to line
    var sum = '<li class="a-row a-sum"><span class="a-lab"><span class="a-no">Σ</span><span class="a-t">' + (z ? "全部 48 个案例" : "All 48 cases") + "</span></span>" +
      '<span class="a-sig" data-atlas-sum role="slider" tabindex="0" aria-valuemin="1" aria-valuemax="' + SIG.AXIS.length + '" aria-valuenow="1" aria-label="' + (z ? "所有案例叠加后的光谱：线越粗，测这项能力的案例越多。用左右方向键逐条查看。" : "The summed spectrum of all cases: the thicker a line, the more cases measure that capability. Use the arrow keys to move from line to line.") + '">' + SIG.svg([], { h: 30, weights: weights }) + "</span></li>";
    $("[data-atlas-body]", atlas).innerHTML = head + '<ol class="atlas-rows">' + body + sum + '</ol><i class="a-cursor" aria-hidden="true"></i>';
    atlasRead(-1);
    if (atlasWide.matches) speak(rowOn < 0 ? rows[0].i : rowOn, true);
  }
  function atlasRead(slot) {
    var out = $("[data-atlas-read]", atlas); if (!out) return;
    if (slot < 0) {
      out.innerHTML = zh() ? "把指针移到谱线上，看它是哪一项能力。" : "Point at a line to see which capability it is.";
      atlas.removeAttribute("data-hover"); return;
    }
    var a = SIG.AXIS[slot], b = SIG.BANDS[a.band], n = counts[a.cap] || 0;
    out.innerHTML = '<b style="color:var(--c' + a.band + ')">' + LAMBDA[a.band] + " " + (zh() ? b.zh : b.en) + "</b> · " + esc(SIG.name(a.cap, zh() ? "zh" : "en")) + " · " +
      (zh() ? n + " / 48 个案例" : n + " of 48 cases");
    atlas.setAttribute("data-hover", "");
  }
  // the hairline through every row, at one capability's place, and the line that names it
  function atlasAt(slot, svg) {
    var box = $("[data-atlas-body]", atlas).getBoundingClientRect(), r = svg.getBoundingClientRect(), cur = $(".a-cursor", atlas);
    cur.style.left = (r.left - box.left + (slot + 0.5) * r.width / SIG.AXIS.length) + "px";
    cur.style.top = "0px";
    atlasRead(slot);
  }
  function atlasStep(sum, slot) {
    slotAt = Math.max(0, Math.min(SIG.AXIS.length - 1, slot));
    var a = SIG.AXIS[slotAt], n = counts[a.cap] || 0;
    sum.setAttribute("aria-valuenow", slotAt + 1);
    sum.setAttribute("aria-valuetext", SIG.name(a.cap, zh() ? "zh" : "en") + (zh() ? "，" + n + " 个案例" : ", " + n + " cases"));
    atlasAt(slotAt, sum);
  }
  if (atlas) {
    atlas.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var row = e.target.closest(".a-row[data-i]"), svg = e.target.closest(".a-sig");
      if (row && atlasWide.matches) speak(Number(row.getAttribute("data-i")));
      if (!svg) { atlasRead(-1); return; }
      var r = svg.getBoundingClientRect();
      atlasAt(Math.max(0, Math.min(SIG.AXIS.length - 1, Math.floor((e.clientX - r.left) / r.width * SIG.AXIS.length))), svg);
    });
    atlas.addEventListener("pointerleave", function () { atlasRead(-1); });
    atlas.addEventListener("focusin", function (e) {
      var row = e.target.closest(".a-row[data-i]");
      if (row && atlasWide.matches && e.target.matches(":focus-visible")) speak(Number(row.getAttribute("data-i")));
      if (e.target.matches("[data-atlas-sum]:focus-visible")) atlasStep(e.target, slotAt);
    });
    atlas.addEventListener("focusout", function () { atlasRead(-1); });
    atlas.addEventListener("keydown", function (e) {
      if (!e.target.matches("[data-atlas-sum]")) return;
      var to = { ArrowRight: slotAt + 1, ArrowUp: slotAt + 1, ArrowLeft: slotAt - 1, ArrowDown: slotAt - 1, Home: 0, End: SIG.AXIS.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); atlasStep(e.target, to);
    });
    // a pointer that hovers has the learner's words beside the rows; anywhere else a tap opens them under the row
    atlas.addEventListener("click", function (e) {
      var row = e.target.closest(".a-row[data-i]");
      if (!row || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (atlasWide.matches) { if (!e.target.closest("a")) $("a", row).click(); return; }
      if (e.target.closest("[data-atlas-voice]")) return;
      e.preventDefault();
      var i = Number(row.getAttribute("data-i"));
      if (rowOn === i && voice.parentNode === row) { voice.remove(); rowOn = -1; row.removeAttribute("data-on"); return; }
      speak(i, true);
      row.appendChild(voice);
    });
    var voiceHome = voice && voice.parentNode;
    var seat = function () { if (voice && atlasWide.matches && voice.parentNode !== voiceHome) voiceHome.appendChild(voice); if (atlasWide.matches && rowOn < 0) renderAtlas(); };
    if (atlasWide.addEventListener) atlasWide.addEventListener("change", seat);
  }

  /* ------------------------------------------------------------ Fig. 5 — one dot for each case */
  var field = $("[data-dots]");
  var SORTS = { subject: [SUBJ, function (s) { return s.subject; }], level: [LEVEL, function (s) { return s.level; }], state: [STATE, function (s) { return s.state; }] };
  var sorted = "subject", dots = [], hovers = window.matchMedia("(hover: hover)");
  function dotName(d) { return plate(d.i) + (d.l === "zh" ? (zh() ? "，中文版" : ", Chinese version") : (zh() ? "，英文版" : ", English version")) + (zh() ? "：" : ": ") + topic(own(d.s, d.l).topic); }
  function renderDots(moved) {
    if (!field || !CASES.length) return;
    var rowsEl = $("[data-dot-rows]", field), from = moved && !reduced() ? dots.map(function (d) { return d.el.getBoundingClientRect(); }) : null;
    if (!dots.length) {
      CASES.forEach(function (s, i) { ["en", "zh"].forEach(function (l) {
        var a = document.createElement("a");
        a.className = "dot"; a.setAttribute("data-l", l); a.tabIndex = -1;
        dots.push({ s: s, i: i, l: l, el: a });
        a.dot = dots[dots.length - 1];
      }); });
    }
    dots.forEach(function (d) { d.el.href = caseUrl(d.s, d.l); d.el.setAttribute("aria-label", dotName(d)); });
    var map = SORTS[sorted][0], key = SORTS[sorted][1];
    var groups = Object.keys(map).map(function (k) { return { k: k, dots: dots.filter(function (d) { return key(d.s) === k; }) }; }).filter(function (g) { return g.dots.length; });
    if (sorted !== "level") groups.sort(function (a, b) { return b.dots.length - a.dots.length; });
    rowsEl.textContent = "";
    groups.forEach(function (g) {
      var li = document.createElement("li"), name = document.createElement("span"), line = document.createElement("span"), n = document.createElement("b");
      name.className = "dot-name"; name.textContent = L(map[g.k]);
      line.className = "dot-line"; n.textContent = g.dots.length;
      g.dots.forEach(function (d) { line.appendChild(d.el); });
      li.appendChild(name); li.appendChild(line); li.appendChild(n);
      rowsEl.appendChild(li);
    });
    dots.forEach(function (d) { d.el.tabIndex = -1; });
    $(".dot", rowsEl).tabIndex = 0;   // one stop for the keyboard; the arrow keys go from dot to dot
    if (from) dots.forEach(function (d, i) {
      var to = d.el.getBoundingClientRect(), dx = from[i].left - to.left, dy = from[i].top - to.top;
      if ((dx || dy) && d.el.animate) d.el.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 620 + (i % 12) * 22, easing: "cubic-bezier(.2,.7,.2,1)" });
    });
    each(field.querySelectorAll("[data-sort]"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-sort") === sorted ? "true" : "false"); });
    dotRead(null);
  }
  function dotRead(d) {
    var out = $("[data-dot-read]", field);
    dots.forEach(function (o) { o.el.toggleAttribute("data-pair", !!d && o.s === d.s); });
    out.innerHTML = d ? "<q>" + esc(own(d.s, d.l).msg) + "</q> <span>" + esc(plate(d.i) + " · " + where(d.s) + " · " + L(STATE[d.s.state])) + "</span>"
      : (zh() ? "实心点是英文版，空心点是中文版。" : "A filled dot is the English version, a ring the Chinese one. ") +
        (hovers.matches ? (zh() ? "指着一个点，听听那个学生说了什么；点它，打开那个案例。" : "Point at a dot to hear that learner; click it to open the case.") : (zh() ? "点一个点，打开那个案例。" : "Tap a dot to open its case."));
    out.toggleAttribute("data-says", !!d);
  }
  if (field) {
    field.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sort]");
      if (b && b.getAttribute("data-sort") !== sorted) { sorted = b.getAttribute("data-sort"); renderDots(true); }
    });
    field.addEventListener("pointerover", function (e) { if (e.pointerType !== "touch") { var a = e.target.closest(".dot"); if (a) dotRead(a.dot); } });
    $("[data-dot-rows]", field).addEventListener("pointerleave", function () { dotRead(null); });
    field.addEventListener("focusin", function (e) { if (e.target.dot && e.target.matches(":focus-visible")) dotRead(e.target.dot); });
    field.addEventListener("focusout", function (e) { if (e.target.dot) dotRead(null); });
    field.addEventListener("keydown", function (e) {
      if (!e.target.dot) return;
      var all = Array.prototype.slice.call(field.querySelectorAll(".dot")), at = all.indexOf(e.target), r = e.target.getBoundingClientRect(), to = null;
      if (e.key === "ArrowRight") to = all[at + 1]; else if (e.key === "ArrowLeft") to = all[at - 1];
      else if (e.key === "Home") to = all[0]; else if (e.key === "End") to = all[all.length - 1];
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        // the dot straight above or below, or the nearest one on that line
        var best = Infinity, down = e.key === "ArrowDown";
        all.forEach(function (o) {
          var q = o.getBoundingClientRect(), dy = down ? q.top - r.top : r.top - q.top;
          if (dy < 4) return;
          var far = dy * 1000 + Math.abs(q.left - r.left);
          if (far < best) { best = far; to = o; }
        });
      } else return;
      e.preventDefault();
      if (to) { all.forEach(function (o) { o.tabIndex = -1; }); to.tabIndex = 0; to.focus(); }
    });
  }

  /* ------------------------------------------------------------ §4 the shelf: one learner at a time, the neighbours soft */
  var shelf = $("[data-shelf]"), filters = $("[data-filters]"), countEl = $("[data-shelf-count]");
  var prev = $("[data-shelf-prev]"), next = $("[data-shelf-next]");
  var subject = "all", onPlate = 0, list = [];
  function sigBlock(s) {
    if (!SIG || !s.caps) return "";
    var z = zh();
    var bs = SIG.bands(s.caps).map(function (b) { return '<b style="color:var(--c' + b + ')">' + LAMBDA[b] + "</b>"; }).join(" ");
    var label = (z ? "光谱签名：这道题测 " : "Spectral signature. This case measures ") + capList(s.caps) + (z ? "。未评分。" : ". Not scored.");
    return '<div class="spec-sig" role="img" aria-label="' + esc(label) + '">' + SIG.svg(s.caps, { h: 34 }) +
      '<p class="sig-foot" aria-hidden="true"><span>' + bs + " · " + s.caps.length + (z ? " 条谱线" : " lines") + "</span><em>" + (z ? "未评分" : "not scored") + "</em></p></div>";
  }
  function renderShelf() {
    if (!shelf || !CASES.length) return;
    var z = zh(), per = {};
    CASES.forEach(function (s) { per[s.subject] = (per[s.subject] || 0) + 1; });
    filters.setAttribute("aria-label", z ? "按学科筛选" : "Filter by subject");
    filters.innerHTML = ["all"].concat(Object.keys(SUBJ).filter(function (k) { return per[k]; })).map(function (k) {
      return '<button type="button" data-subj="' + k + '" aria-pressed="' + (k === subject) + '">' + esc(k === "all" ? (z ? "所有学生" : "Every learner") : L(SUBJ[k])) + "<sup>" + (k === "all" ? CASES.length : per[k]) + "</sup></button>";
    }).join("");
    list = CASES.filter(function (s) { return subject === "all" || s.subject === subject; });
    shelf.setAttribute("aria-label", z ? "公开案例，左右方向键翻看" : "Public cases. Use the left and right arrow keys");
    shelf.innerHTML = list.map(function (s) {
      var i = CASES.indexOf(s);
      return '<li class="spec">' +
        '<p class="spec-meta"><b>' + plate(i) + "</b> <span>" + esc(where(s)) + "</span></p>" + said(s) +
        '<div class="spec-foot"><p class="spec-state"><b>' + esc(topic(own(s).topic)) + "</b> " + esc(L(STATE[s.state]) || s.state) + "</p>" + open(s) + "</div>" + sigBlock(s) + "</li>";
    }).join("");
    if (prev) prev.setAttribute("aria-label", z ? "上一位学生" : "Previous learner");
    if (next) next.setAttribute("aria-label", z ? "下一位学生" : "Next learner");
    onPlate = Math.min(onPlate, list.length - 1);
    centre(onPlate, true);
    focusPlate(onPlate);
  }
  function plates() { return shelf.querySelectorAll(".spec"); }
  function placeOf(el) { return el.offsetLeft + el.offsetWidth / 2 - shelf.clientWidth / 2; }
  function centre(i, now) {
    var el = plates()[i]; if (!el) return;
    shelf.scrollTo({ left: placeOf(el), behavior: now || reduced() ? "instant" : "smooth" });
  }
  function nearest(left) {
    var best = 0, far = Infinity;
    each(plates(), function (el, i) { var d = Math.abs(placeOf(el) - left); if (d < far) { far = d; best = i; } });
    return best;
  }
  function focusPlate(i) {
    onPlate = i;
    each(plates(), function (el, j) {
      el.toggleAttribute("data-on", j === i);
      $("a", el).tabIndex = j === i ? 0 : -1;
    });
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= list.length - 1;
    if (countEl) countEl.textContent = zh() ? "第 " + (i + 1) + " 位，共 " + list.length + " 位 · 每个情境都有中英两版" : "Learner " + (i + 1) + " of " + list.length + " · each in English and Chinese";
  }
  if (shelf) {
    var asked = 0;
    shelf.addEventListener("scroll", function () {
      if (asked) return;
      asked = requestAnimationFrame(function () { asked = 0; var i = nearest(shelf.scrollLeft); if (i !== onPlate) focusPlate(i); });
    }, { passive: true });
    filters.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-subj]"); if (!b) return;
      subject = b.getAttribute("data-subj"); onPlate = 0; renderShelf();
      $('button[data-subj="' + subject + '"]', filters).focus({ preventScroll: true });
    });
    var step = function (d) { centre(Math.max(0, Math.min(list.length - 1, onPlate + d))); };
    if (prev) prev.addEventListener("click", function () { step(-1); });
    if (next) next.addEventListener("click", function () { step(1); });
    shelf.addEventListener("keydown", function (e) {
      if (e.target !== shelf || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "Home") centre(0); else if (e.key === "End") centre(list.length - 1);
      else return;
      e.preventDefault();
    });
    window.addEventListener("resize", function () { centre(onPlate, true); });
    // a mouse can take the shelf and pull it; let go, and it glides on to the nearest learner
    // (touch and trackpads scroll it themselves)
    var grab = null, slid = false;
    shelf.addEventListener("pointerdown", function (e) {
      slid = false;
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      grab = { x: e.clientX, left: shelf.scrollLeft, id: e.pointerId, v: 0, t: e.timeStamp, last: e.clientX };
    });
    shelf.addEventListener("pointermove", function (e) {
      if (!grab || e.pointerId !== grab.id) return;
      var dx = e.clientX - grab.x;
      if (!slid) {
        if (Math.abs(dx) < 5) return;
        slid = true;
        shelf.setPointerCapture(grab.id);
        shelf.setAttribute("data-held", "");
        var sel = window.getSelection(); if (sel) sel.removeAllRanges();
      }
      var dt = Math.max(1, e.timeStamp - grab.t);
      grab.v = .7 * grab.v + .3 * (e.clientX - grab.last) / dt; grab.t = e.timeStamp; grab.last = e.clientX;
      shelf.scrollTo({ left: grab.left - dx, behavior: "instant" });
    });
    var letGo = function (e) {
      if (!grab || e.pointerId !== grab.id) return;
      var v = e.timeStamp - grab.t > 90 ? 0 : grab.v;
      grab = null;
      if (!slid) return;
      var to = nearest(shelf.scrollLeft - v * 260);
      if (to === onPlate && Math.abs(v) > .35) to = Math.max(0, Math.min(list.length - 1, onPlate + (v < 0 ? 1 : -1)));
      centre(to);
      setTimeout(function () { if (!grab) shelf.removeAttribute("data-held"); }, reduced() ? 0 : 520);
    };
    shelf.addEventListener("pointerup", letGo);
    shelf.addEventListener("pointercancel", letGo);
    shelf.addEventListener("dragstart", function (e) { e.preventDefault(); });
    shelf.addEventListener("click", function (e) {
      if (slid) { e.preventDefault(); e.stopPropagation(); slid = false; return; }
      var el = e.target.closest(".spec");
      if (el && !el.hasAttribute("data-on")) { e.preventDefault(); centre(Array.prototype.indexOf.call(plates(), el)); }
    }, true);
  }

  /* ------------------------------------------------------------ §6 a judgment, made here */
  (function () {
    var band = $("[data-judge]");
    if (!band) return;
    band.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-pick]");
      if (!b) return;
      var v = b.getAttribute("data-pick");
      each(band.querySelectorAll("button[data-pick]"), function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      each(band.querySelectorAll("[data-why]"), function (p) { p.hidden = p.getAttribute("data-why") !== v; });
      band.setAttribute("data-chosen", v);
    });
  })();

  /* ------------------------------------------------------------ wiring */
  relabel.push(renderShelf, renderDots, renderAtlas);
  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; updateDisp(); updateHour(); });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", function () { dispMode(); updateHour(); });
  if (dispWide.addEventListener) dispWide.addEventListener("change", dispMode);
  renderAtlas(); renderDots(); renderShelf(); dispMode(); updateHour();
})();
