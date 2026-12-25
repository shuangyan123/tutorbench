/* global document, navigator, window, CustomEvent, IntersectionObserver */
// Teachometry · copying the email address. On Work with us a button stands beside the address; on Contact
// the address itself is the button and data-says names the line that answers. The address is always text
// on the page, because a mailto: link may do nothing in some viewers (or open the system's "choose an
// app" dialog). data-state drives the mark; only the answer is announced, not the return to idle.
(function () {
  "use strict";
  var zh = function () { return document.documentElement.getAttribute("data-lang") === "zh"; };
  var apple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
  Array.prototype.forEach.call(document.querySelectorAll("[data-copy-text]"), function (button) {
    var label = button.querySelector("[data-copy-label]") || document.getElementById(button.getAttribute("data-says"));
    var text = button.getAttribute("data-copy-text");
    var reset = null;
    var say = function (state) {
      var words = button.getAttribute("data-" + state + "-" + (zh() ? "zh" : "en")) || "";
      if (label) label.setAttribute("aria-live", state === "idle" ? "off" : "polite");
      if (label) label.textContent = apple ? words.replace("Ctrl+C", "⌘C") : words;
      button.setAttribute("data-state", state);
    };
    var selectFallback = function () {
      var target = document.getElementById(button.getAttribute("aria-controls"));
      if (!target) return false;
      var range = document.createRange(); range.selectNodeContents(target);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      return true;
    };
    button.addEventListener("click", function () {
      var done = function (ok) {
        say(ok ? "done" : "select");
        var mail = document.getElementById(button.getAttribute("aria-controls"));
        if (ok && mail && mail !== button) document.dispatchEvent(new CustomEvent("copied", { detail: mail }));   // the address beside the button lights up (spectrum.js); Contact's marks itself
        window.clearTimeout(reset);
        reset = window.setTimeout(function () { say("idle"); }, 2200);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { selectFallback(); done(false); });
      } else {
        selectFallback(); done(false);
      }
    });
    document.addEventListener("langchange", function () { say("idle"); });
  });
})();

// Teachometry · About: the film and the letter. The film never plays on its own: its first picture and the
// letter's title stand in place, and nothing but that picture loads until the visitor presses play.
// While it plays, the sentence of the letter it is saying lights up; a time after a sentence plays the film
// from there. If the reader scrolls on, the film goes on playing, small, in the corner. Subtitles are page
// text in the site language; in full screen the matching WebVTT track takes over, because page text cannot
// follow the video there. Without scripts the browser's own controls stay.
(function () {
  "use strict";
  var fig = document.querySelector("[data-film]");
  if (!fig) return;
  var one = function (what) { return fig.querySelector(what); };
  var video = one("video"), sub = one(".ab-sub"), stage = one(".ab-stage"), bar = one(".ab-ctl"), shut = one("[data-shut]");
  var seek = one("[data-seek]"), clock = one("[data-clock]");
  var toggles = Array.prototype.slice.call(fig.querySelectorAll("[data-toggle]"));
  var cues = [];
  try { cues = JSON.parse(fig.getAttribute("data-cues") || "[]"); } catch { cues = []; }
  var zh = function () { return document.documentElement.getAttribute("data-lang") === "zh"; };
  var small = window.matchMedia && window.matchMedia("(max-width: 700px)").matches;
  if (small && video.getAttribute("data-poster-m")) video.setAttribute("poster", video.getAttribute("data-poster-m"));
  // a screen with more points than the film has gets the film at 3840 x 2160, if this machine plays that with ease
  (function () {
    var net = navigator.connection, can = navigator.mediaCapabilities, src = video.getAttribute("data-film-l"), type = video.getAttribute("data-film-l-type");
    if (!src || net && net.saveData || stage.clientWidth * (window.devicePixelRatio || 1) < 2300) return;
    video.setAttribute("poster", video.getAttribute("data-poster-l"));
    if (!can || !can.decodingInfo) return;
    can.decodingInfo({ type: "file", video: { contentType: type, width: 3840, height: 2160, bitrate: 3e6, framerate: 24 } }).then(function (is) {
      if (!is.supported || !is.smooth || !is.powerEfficient || !video.paused || video.currentTime) return;
      var film = document.createElement("source"); film.src = src; film.type = type;
      video.insertBefore(film, video.firstChild); video.load();
    }, function () { /* the smaller film stays */ });
  })();
  video.controls = false;
  var shown = -1, inView = true;
  var full = function () {
    return document.fullscreenElement === video || document.webkitFullscreenElement === video || video.webkitDisplayingFullscreen === true;
  };
  function tracks() {
    var want = zh() ? "zh-CN" : "en";
    for (var i = 0; i < video.textTracks.length; i += 1) {
      var t = video.textTracks[i];
      t.mode = full() && t.language === want ? "showing" : "hidden";
    }
  }
  function light(at) {
    Array.prototype.forEach.call(document.querySelectorAll(".ab-cue"), function (said) {
      said.classList.toggle("on", at >= 0 && said.getAttribute("data-cue") === String(at));
    });
  }
  function draw(force) {
    var t = video.currentTime, at = -1;
    for (var i = 0; i < cues.length; i += 1) if (t >= cues[i][0] && t < cues[i][1]) { at = i; break; }
    var length = video.duration || Number(seek.max);
    seek.value = t; seek.style.setProperty("--at", t / length);
    clock.textContent = "0:" + ("0" + Math.floor(t)).slice(-2);
    seek.setAttribute("aria-valuetext", clock.textContent);
    if (at === shown && !force) return;
    shown = at; light(at);
    if (at < 0) { sub.classList.remove("on"); return; }
    sub.textContent = zh() ? cues[at][2] : cues[at][3];
    sub.lang = zh() ? "zh-CN" : "en";
    sub.classList.add("on");
  }
  function dock() {
    var on = !inView && !video.paused && !full();
    fig.classList.toggle("is-docked", on); shut.hidden = !on;
  }
  function label() {
    var word = (video.paused ? "data-go-" : "data-pause-") + (zh() ? "zh" : "en");
    toggles.forEach(function (b) { if (b.hasAttribute(word)) b.setAttribute("aria-label", b.getAttribute(word)); });
  }
  function start() {
    fig.classList.add("has-played"); bar.hidden = false;
    var p = video.play();
    if (p && p.catch) p.catch(function () { /* its controls are there to try again */ });
  }
  one("[data-play]").addEventListener("click", function () { start(); toggles[toggles.length - 1].focus({ preventScroll: true }); });
  toggles.forEach(function (b) { b.addEventListener("click", function () { if (video.paused) start(); else video.pause(); }); });
  seek.addEventListener("input", function () { video.currentTime = Number(seek.value); });
  shut.addEventListener("click", function () { video.pause(); });
  one("[data-full]").addEventListener("click", function () {
    var go = video.requestFullscreen || video.webkitRequestFullscreen || video.webkitEnterFullscreen;
    if (go) go.call(video);
  });
  document.addEventListener("click", function (event) {
    var from = event.target.closest && event.target.closest(".ab-at");
    if (!from) return;
    video.currentTime = Number(from.getAttribute("data-at")) + .05;
    start();
  });
  video.addEventListener("play", function () { fig.classList.add("is-playing"); label(); dock(); });
  video.addEventListener("pause", function () { fig.classList.remove("is-playing"); label(); dock(); });
  video.addEventListener("ended", function () { fig.classList.remove("has-played"); bar.hidden = true; video.load(); draw(true); });
  video.addEventListener("timeupdate", function () { draw(false); });
  video.addEventListener("seeked", function () { draw(true); });
  ["fullscreenchange", "webkitfullscreenchange"].forEach(function (ev) {
    document.addEventListener(ev, function () { video.controls = full(); tracks(); dock(); });
  });
  video.addEventListener("webkitbeginfullscreen", function () { window.setTimeout(tracks, 0); });
  video.addEventListener("webkitendfullscreen", function () { window.setTimeout(tracks, 0); });
  document.addEventListener("langchange", function () { draw(true); label(); tracks(); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (seen) { inView = seen[seen.length - 1].intersectionRatio > .15; dock(); }, { threshold: [0, .15, .3] }).observe(stage);
  }
  tracks();
})();

// Teachometry · Work with us: the first email. Four sentences are begun; what the reader adds goes into the
// email the button opens, in the reader's own mail app. Nothing is sent or kept by the page.
(function () {
  "use strict";
  var letter = document.querySelector("[data-letter]");
  if (!letter) return;
  var fields = Array.prototype.slice.call(letter.querySelectorAll("textarea"));
  var go = Array.prototype.slice.call(document.querySelectorAll("[data-letter-go]"));
  var copy = document.querySelector("[data-letter-copy]");
  var zh = function () { return document.documentElement.getAttribute("data-lang") === "zh"; };
  var grows = window.CSS && window.CSS.supports && window.CSS.supports("field-sizing", "content");
  function body(lang) {
    return fields.filter(function (f) { return f.value.trim(); }).map(function (f) {
      var begun = f.labels[0].querySelector("." + lang).textContent.trim();
      return begun + (lang === "zh" && !/：$/.test(begun) ? "：" : lang === "zh" ? "" : " ") + f.value.trim().replace(/\s*\n\s*/g, "\n");
    }).join("\n\n");
  }
  function fit(f) { if (!grows) { f.style.height = "auto"; f.style.height = f.scrollHeight + "px"; } }
  var bare = go.map(function (link) { return link.getAttribute("href"); });   // the address and the subject
  function write() {
    go.forEach(function (link, n) {
      var text = body(link.classList.contains("zh") ? "zh" : "en");
      link.setAttribute("href", bare[n] + (text ? "&body=" + encodeURIComponent(text) : ""));
    });
  }
  function hints() { fields.forEach(function (f) { f.setAttribute("placeholder", f.getAttribute(zh() ? "data-ph-zh" : "data-ph-en")); }); }
  fields.forEach(function (f) { f.addEventListener("input", function () { fit(f); write(); }); fit(f); });
  copy.addEventListener("click", function () {
    var text = letter.getAttribute("data-to") + "\n\n" + body(zh() ? "zh" : "en");
    var says = copy.querySelector(zh() ? ".zh" : ".en"), was = says.textContent;
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      copy.setAttribute("aria-live", "polite"); says.textContent = copy.getAttribute(zh() ? "data-done-zh" : "data-done-en");
      window.setTimeout(function () { says.textContent = was; }, 2200);
    }, function () { /* the address stands beside the button as text */ });
  });
  document.addEventListener("langchange", hints);
  hints(); write();
})();
