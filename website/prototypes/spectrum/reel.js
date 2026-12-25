/* global window, Worker, URL */
/* Teachometry · a reel: the frames of a moving picture as one small video, handed out one by one (cover.js, scrub.js).
   The frames of a moving picture are nearly alike, and a folder of them carries everything they share again and again:
   the cover's weighed 17 MB. A reel (tools/build-reels.py) is about a tenth of that and one request. It is decoded in a
   worker (reel-worker.js), so a frame costs the page nothing but the drawing.
   A browser that cannot decode it says so at once (openReel gives null) or on the way (the refused callback), and the
   caller goes on with the folder of frames, which is still there.
   How much stays decoded: every frame if they fit the budget; if not, every second, third … for good, so a fast
   scroll always has one close by, and all of them around the reader's place. */
var HERE = new URL(".", import.meta.url).href;
var CONFIG = { codec: "av01.0.12M.08", hardwareAcceleration: "prefer-software", optimizeForLatency: true };
var able = null;
function canDecode() {
  if (!able) able = !window.VideoDecoder || !window.OffscreenCanvas || !window.createImageBitmap || !window.Worker ? Promise.resolve(false)
    : window.VideoDecoder.isConfigSupported(CONFIG).then(function (r) { return !!r.supported; }, function () { return false; });
  return able;
}

/* dir      the folder, with its closing slash
   n        how many frames there are
   size     () => [width, height] in pixels the frames are drawn at, never larger than they are
   budget   bytes of decoded frames that may stay for good
   gap      the widest spacing of those (8 unless it says otherwise)
   whole    keep the files that hold the two places given to seek and all between them, instead of so many frames
            around each: a picture that plays by itself then decodes every file once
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
  var sizes = new Array(n), w = 0, h = 0, W = 0, H = 0, per = 0, here = [], asked = [], queue = [], later = null, coming = 0, busy = false, dead = false, asleep = false;
  var at = [0, 0], R = 8, worker = new Worker(HERE + "reel-worker.js");

  function drop(k) { if (self.frames[k]) { self.frames[k].close(); self.frames[k] = undefined; self.there -= 1; } }
  function file(k) { return Math.floor(k / per); }
  function near(k) { return opts.whole ? file(k) >= file(Math.min(at[0], at[1])) && file(k) <= file(Math.max(at[0], at[1])) : Math.abs(k - at[0]) <= R || Math.abs(k - at[1]) <= R; }
  function wanted(k) { return !asleep && (k % self.step === 0 || k === n - 1 || near(k)); }
  function lacking(k) { return wanted(k) && (!self.frames[k] || sizes[k] !== w); }
  function over() { dead = true; worker.terminate(); for (var k = 0; k < n; k++) drop(k); }
  function refused() { if (dead) return; over(); opts.refused(); }
  // the file that holds the frame most needed: the one nearest to where the reader is heading
  function next() {
    if (busy || dead || !W) return;
    var best = -1, far = 1e9, k, f, list = [];
    for (k = 0; k < n; k++) if (Math.abs(k - at[1]) < far && here[file(k)] && lacking(k)) { best = k; far = Math.abs(k - at[1]); }
    if (best < 0) return;
    f = file(best);
    for (k = f * per; k < Math.min(n, (f + 1) * per); k++) if (lacking(k)) list.push(k);
    busy = true;
    worker.postMessage({ file: f, list: list, w: w, h: h, config: CONFIG });
  }
  function pump() {
    while (queue.length && coming < 3) { var i = queue.shift(); coming += 1; worker.postMessage({ fetch: i, url: opts.dir + "reel-" + (i < 10 ? "0" : "") + i + ".ivf" }); }
  }
  worker.onerror = refused;
  worker.onmessage = function (e) {
    var m = e.data, k = m.frame;
    if (dead) { if (m.bitmap) m.bitmap.close(); return; }
    if (m.refused !== undefined) { refused(); return; }
    if (m.here !== undefined) { per = m.per; W = m.width; H = m.height; here[m.here] = true; self.packed = Math.min(n, self.packed + per); coming -= 1; self.resize(); if (later) { self.fetch(later); later = null; } pump(); next(); }
    else if (m.done !== undefined) { busy = false; if (asleep) worker.postMessage({ rest: true }); next(); }
    else if (!wanted(k) || m.w !== w) m.bitmap.close();
    else { drop(k); self.frames[k] = m.bitmap; sizes[k] = m.w; self.there += 1; opts.changed(k); }
  };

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
    R = Math.max(5, Math.min(12, Math.floor(64e6 / (bytes * 2))));
    self.step = 1;
    while (self.step < (opts.gap || 8) && Math.ceil(n / self.step) * bytes > opts.budget) self.step += 1;
    self.kept = Math.ceil(n / self.step);
    next();
  };
  // where the picture stands, and where it is going
  self.seek = function (from, to) {
    if (dead || !asleep && from === at[0] && to === at[1]) return;
    asleep = false; at = [from, to];
    if (self.step > 1) for (var k = 0; k < n; k++) if (self.frames[k] && !wanted(k)) drop(k);
    next();
  };
  // out of sight: the frames go, the files stay, and coming back takes only the decoding
  self.sleep = function () { if (dead) return; asleep = true; for (var k = 0; k < n; k++) drop(k); if (!busy) worker.postMessage({ rest: true }); };
  return self;
}
