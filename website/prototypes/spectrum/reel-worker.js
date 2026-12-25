/* global self, VideoDecoder, EncodedVideoChunk, OffscreenCanvas, createImageBitmap, fetch, setTimeout, clearTimeout */
/* Teachometry · the reel's hands (reel.js). Fetches the files of a reel, decodes the frames it is asked for at the
   size they are drawn, and passes them on, all away from the page's own thread, so nothing it does can hold up a
   scroll. The files are written by tools/build-reels.py, which also says what stands in their headers. */
"use strict";
var files = [], per = 0, width = 0, height = 0, decoder = null, job = null, checked = false;

function refuse(why) {
  self.postMessage({ refused: String(why && why.message || why) });
  self.close();
}
// an IVF file: its header, then every frame's bytes behind their length and time
function open(buffer) {
  var view = new DataView(buffer), at = view.getUint16(6, true), n = view.getUint32(24, true), frames = [];
  if (view.getUint32(0, false) !== 0x444B4946) throw new Error("not a reel");
  width = view.getUint16(12, true); height = view.getUint16(14, true);
  while (at + 12 <= buffer.byteLength) { var size = view.getUint32(at, true); frames.push(new Uint8Array(buffer, at + 12, size)); at += 12 + size; }
  if (frames.length !== n) throw new Error("a reel that ends early");
  return { first: view.getUint32(28, true), frames: frames, means: new Uint8Array(buffer, 32, 48) };
}
// The first frame decoded is held against the colors the file says it has: a browser that reads the range or the
// matrix of the video in its own way would show the picture too pale or too dark, and is better served by the frames.
function rightColors(frame, means) {
  var box = new OffscreenCanvas(64, 64), cx = box.getContext("2d", { willReadFrequently: true });
  cx.imageSmoothingQuality = "high";
  cx.drawImage(frame, 0, 0, width, height, 0, 0, 64, 64);
  var px = cx.getImageData(0, 0, 64, 64).data, off = 0;
  for (var i = 0; i < 16; i++) for (var c = 0; c < 3; c++) {
    var sum = 0;
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) sum += px[(((i >> 2) * 16 + y) * 64 + (i & 3) * 16 + x) * 4 + c];
    off = Math.max(off, Math.abs(sum / 256 - means[i * 3 + c]));
  }
  return off < 10;
}
function shown(frame) {
  var now = job, k = frame.timestamp;
  if (!checked && now) {
    checked = true;
    if (!rightColors(frame, files[now.file].means)) { frame.close(); refuse("other colors"); return; }
  }
  if (!now || now.list.indexOf(k) < 0) { frame.close(); return; }
  now.open += 1;
  createImageBitmap(frame, 0, 0, width, height, now.w < width ? { resizeWidth: now.w, resizeHeight: now.h, resizeQuality: "high" } : {}).then(function (bitmap) {
    frame.close();
    self.postMessage({ frame: k, w: now.w, bitmap: bitmap }, [bitmap]);
    now.open -= 1; finish(now);
  }, refuse);
}
function finish(now) {
  if (now.fed && !now.open && job === now) { clearTimeout(now.late); job = null; self.postMessage({ done: now.file }); }
}
// a file starts with its only key frame: decode from there to the last frame that is wanted
function decode(ask) {
  var file = files[ask.file], last = Math.max.apply(null, ask.list) - file.first;
  job = { file: ask.file, list: ask.list, w: ask.w, h: ask.h, open: 0, fed: false, late: setTimeout(function () { refuse("too slow"); }, 8000) };
  var now = job;
  if (!decoder) { decoder = new VideoDecoder({ output: shown, error: refuse }); decoder.configure(ask.config); }
  for (var i = 0; i <= last; i++) decoder.decode(new EncodedVideoChunk({ type: i ? "delta" : "key", timestamp: file.first + i, data: file.frames[i] }));
  decoder.flush().then(function () { now.fed = true; finish(now); }, refuse);
}
// a single picture, at the size it is drawn (picture() in reel.js); one that fails says so and the worker goes on
function picture(ask) {
  fetch(ask.picture).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
    .then(function (blob) { return createImageBitmap(blob, ask.w ? { resizeWidth: ask.w, resizeHeight: ask.w, resizeQuality: "high" } : {}); })
    .then(function (bitmap) { self.postMessage({ id: ask.id, bitmap: bitmap }, [bitmap]); }, function () { self.postMessage({ id: ask.id }); });
}
self.onmessage = function (e) {
  var ask = e.data;
  if (ask.picture) { picture(ask); return; }
  if (ask.url) fetch(ask.url, { priority: "low" }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then(function (buffer) {
    var file = files[ask.fetch] = open(buffer);
    per = per || file.frames.length;
    self.postMessage({ here: ask.fetch, bytes: buffer.byteLength, per: per, width: width, height: height });
  }).catch(refuse);
  else if (ask.list) { try { decode(ask); } catch (error) { refuse(error); } }
  else if (ask.rest && decoder && !job) { decoder.close(); decoder = null; }
};
