/* global window, Worker, URL */
/* Teachometry · a reel: the frames of a moving picture as one small video, handed out one by one (cover.js, scrub.js).
   The frames of a moving picture are nearly alike, and a folder of them carries everything they share again and again:
   the cover's weighed 17 MB. A reel (tools/build-reels.py) is a fifth to a tenth of that and a few requests. It is decoded in
   workers (reel-worker.js), so a frame costs the page nothing but the drawing: one takes the files with an even number,
   one the odd ones, so the next file is on its way while this one is shown, also on a busy processor.
   A browser that cannot decode it says so at once (openReel gives null) or on the way (the refused callback), and the
   caller goes on with the folder of frames, which is still there.
   How much stays decoded: every frame if they fit the budget; if not, every second, third … for good, so a fast
   scroll always has one close by, and whole files around the reader's place. Whole ones, because a file can only be
   decoded from its first frame: kept in parts, it would be decoded again for each frame of a slow turn. */
var HERE = new URL(".", import.meta.url).href;
var CONFIG = { codec: "av01.0.12M.08", hardwareAcceleration: "prefer-software", optimizeForLatency: true };
var able = null;
function canDecode() {
  if (!able) able = !window.VideoDecoder || !window.OffscreenCanvas || !window.createImageBitmap || !window.Worker ? Promise.resolve(false)
    : window.VideoDecoder.isConfigSupported(CONFIG).then(function (r) { return !!r.supported; }, function () { return false; });
  return able;
}

// One picture, fetched, decoded and brought to size (w pixels wide and high, or its own size without w) in a worker of
// its own: on the page's thread the sizing of a large one holds everything up for 30 ms, in the middle of a turn.
var painter = null, waiting = {}, asks = 0;
export function picture(url, w) {
  return new Promise(function (resolve, reject) {
    if (!painter) {
      painter = new Worker(HERE + "reel-worker.js");
      painter.onmessage = function (e) { var one = waiting[e.data.id]; delete waiting[e.data.id]; if (e.data.bitmap) one.resolve(e.data.bitmap); else one.reject(new Error("no picture")); };
      painter.onerror = function () { painter = null; Object.keys(waiting).forEach(function (id) { waiting[id].reject(new Error("no worker")); }); waiting = {}; };
    }
    waiting[asks += 1] = { resolve: resolve, reject: reject };
    painter.postMessage({ id: asks, picture: url, w: w });
  });
}

/* dir      the folder, with its closing slash
   n        how many frames there are
   size     () => [width, height] in pixels the frames are drawn at, never larger than they are
   budget   bytes of decoded frames that may stay for good
   gap      the widest spacing of those (8 unless it says otherwise)
   whole    keep the files that hold the two places given to seek and all between them: a picture that plays by
            itself then decodes every file once
   changed  (k) => a frame has arrived; refused () => use the folder instead */
export function openReel(opts) {
  return canDecode().then(function (yes) { return yes ? reel(opts) : null; });
}
function reel(opts) {
  var n = opts.n, self = {
    frames: new Array(n),   // the decoded frames, an ImageBitmap each
    step: 1,                // the spacing of the frames that are kept for good
    kept: n,                // how many of those there are
    there: 0,               // how many frames are decoded now
    packed: 0               // how many frames are in the files that have come
  };
  var sizes = new Array(n), w = 0, h = 0, W = 0, H = 0, per = 0, here = [], asked = [], queue = [], later = null, coming = 0, dead = false, asleep = false;
  var at = [0, 0], way = 1, AHEAD = 6, hands = [], HANDS = ((window.navigator && window.navigator.hardwareConcurrency) || 4) > 2 ? 2 : 1;

  function drop(k) { if (self.frames[k]) { self.frames[k].close(); self.frames[k] = undefined; self.there -= 1; } }
  function file(k) { return Math.floor(k / per); }
  function between(k, a, b) { return file(k) >= file(Math.max(0, a)) && file(k) <= file(Math.min(n - 1, b)); }
  function near(k) { return opts.whole ? between(k, Math.min(at[0], at[1]), Math.max(at[0], at[1])) : between(k, at[0] - (way > 0 ? 1 : AHEAD), at[0] + (way > 0 ? AHEAD : 1)) || between(k, at[1], at[1]); }
  function wanted(k) { return !asleep && (k % self.step === 0 || k === n - 1 || near(k)); }
  function lacking(k) { return wanted(k) && (!self.frames[k] || sizes[k] !== w); }
  function over() { dead = true; hands.forEach(function (hand) { hand.worker.terminate(); }); for (var k = 0; k < n; k++) drop(k); }
  function refused() { if (dead) return; over(); opts.refused(); }
  // the worker that has this file, or will have it
  function handOf(i) {
    var hand = hands[i % HANDS];
    if (!hand) {
      hand = hands[i % HANDS] = { worker: new Worker(HERE + "reel-worker.js"), busy: false };
      hand.worker.onerror = refused;
      hand.worker.onmessage = function (e) { heard(hand, e.data); };
    }
    return hand;
  }
  // each free worker takes, of its files, the one that holds the frame most needed: the nearest to where the reader is heading
  function next() {
    if (dead || !W) return;
    hands.forEach(function (hand, h0) {
      if (hand.busy) return;
      var best = -1, far = 1e9, k, f, list = [];
      for (k = 0; k < n; k++) if (file(k) % HANDS === h0 && Math.abs(k - at[1]) < far && here[file(k)] && lacking(k)) { best = k; far = Math.abs(k - at[1]); }
      if (best < 0) return;
      f = file(best);
      for (k = f * per; k < Math.min(n, (f + 1) * per); k++) if (lacking(k)) list.push(k);
      hand.busy = true;
      hand.worker.postMessage({ file: f, list: list, w: w, h: h, config: CONFIG });
    });
  }
  function pump() {
    while (queue.length && coming < 3) { var i = queue.shift(); coming += 1; handOf(i).worker.postMessage({ fetch: i, url: opts.dir + "reel-" + (i < 10 ? "0" : "") + i + ".ivf" }); }
  }
  function heard(hand, m) {
    var k = m.frame;
    if (dead) { if (m.bitmap) m.bitmap.close(); return; }
    if (m.refused !== undefined) { refused(); return; }
    if (m.here !== undefined) { per = per || m.per; W = m.width; H = m.height; here[m.here] = true; self.packed = Math.min(n, self.packed + per); coming -= 1; self.resize(); if (later) { self.fetch(later); later = null; } pump(); next(); }
    else if (m.done !== undefined) { hand.busy = false; if (asleep) hand.worker.postMessage({ rest: true }); next(); }
    else if (!wanted(k) || m.w !== w) m.bitmap.close();
    else { drop(k); self.frames[k] = m.bitmap; sizes[k] = m.w; self.there += 1; opts.changed(k); }
  }

  // ask for the files that hold these frames, in this order
  self.fetch = function (list) {
    if (dead) return;
    if (!per) later = list;   // until the first file is here nobody knows how many frames one holds
    (per ? list : [0]).forEach(function (k) {
      var i = per ? file(k) : 0;
      if (!asked[i]) { asked[i] = true; queue.push(i); }
    });
    pump();
  };
  self.resize = function () {
    if (!W || dead) return;
    var to = opts.size(), nw = Math.max(1, Math.min(W, Math.round(to[0]))), nh = nw === W ? H : Math.max(1, Math.round(nw * H / W)), bytes = nw * nh * 4;
    if (nw === w) return;
    w = nw; h = nh;
    self.step = 1;
    while (self.step < (opts.gap || 8) && Math.ceil(n / self.step) * bytes > opts.budget) self.step += 1;
    self.kept = Math.ceil(n / self.step);
    next();
  };
  // where the picture stands, and where it is going
  self.seek = function (from, to) {
    if (dead || !asleep && from === at[0] && to === at[1]) return;
    asleep = false; if (to !== from || from !== at[0]) way = to - from || from - at[0]; at = [from, to];
    if (self.step > 1) for (var k = 0; k < n; k++) if (self.frames[k] && !wanted(k)) drop(k);
    next();
  };
  // out of sight: the frames go, the files stay, and coming back takes only the decoding
  self.sleep = function () { if (dead) return; asleep = true; for (var k = 0; k < n; k++) drop(k); hands.forEach(function (hand) { if (!hand.busy) hand.worker.postMessage({ rest: true }); }); };
  return self;
}
