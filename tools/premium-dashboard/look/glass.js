// Observatory, the glass specimens (look/): one conversation drawn as one glass plant, from parts rendered in Blender
// (look/specimen.webp; the script is look/render/specimen.py). The reading of a conversation is the plates' own and is not
// decided here: one joint of the stem per tutor turn, a leaf as long as that turn's help level, a red leaf where the
// answer leaked, and the head for the outcome (open flower, half-coloured flower, hanging red head, closed clear bud).
// Shape carries the state as well as colour. A student who left leaves the head lying at the foot of the stem.
"use strict";
/* exported GLASS */
const GLASS = (() => {
  const PPU = 320;   // pixels of the sheet per unit; one unit is one joint of the plant at full size
  const PARTS = {"good": [0, 0, 608, 544, 304, 480], "flawed": [620, 0, 608, 544, 304, 480], "leaf3r": [1240, 0, 550, 512, 38, 432], "leak3r": [0, 556, 550, 512, 38, 432], "leaf3l": [562, 556, 550, 512, 512, 432], "leak3l": [1124, 556, 550, 512, 512, 432], "bud": [1686, 556, 320, 432, 160, 368], "leaf2r": [0, 1080, 406, 416, 38, 336], "leak2r": [418, 1080, 406, 416, 38, 336], "leaf2l": [836, 1080, 406, 416, 368, 336], "leak2l": [1254, 1080, 406, 416, 368, 336], "fail": [1672, 1080, 448, 384, 112, 272], "stem": [0, 1508, 90, 320, 45, 320], "leaf1r": [102, 1508, 294, 320, 38, 240], "leak1r": [408, 1508, 294, 320, 38, 240], "leaf1l": [714, 1508, 294, 320, 256, 240], "leak1l": [1020, 1508, 294, 320, 256, 240], "leaf0r": [1326, 1508, 182, 224, 38, 144], "leak0r": [1520, 1508, 182, 224, 38, 144], "leaf0l": [1714, 1508, 182, 224, 144, 144], "leak0l": [1908, 1508, 182, 224, 144, 144], "leafxr": [0, 1840, 182, 224, 38, 144], "leafxl": [194, 1840, 182, 224, 144, 144], "node": [388, 1840, 90, 90, 45, 45]};
  const BASE = (() => { try { return new URL("./", document.currentScript.src).href; } catch { return "look/"; } })();
  const sheets = [];              // the sheet at full size, then halved again and again: a small plant stays clean
  let ready = false;
  const waiting = [];
  const SMALL = .55;              // the plates' sheet against the large one, which only the reading room asks for
  const img = new window.Image();
  img.onload = () => {
    let from = img, w = img.naturalWidth, h = img.naturalHeight;
    sheets.push({ src: img, s: SMALL });
    for (let s = SMALL / 2; s >= .03; s /= 2) {
      const c = document.createElement("canvas"); c.width = Math.ceil(w / 2); c.height = Math.ceil(h / 2);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, w / 2, h / 2);
      sheets.push({ src: c, s }); from = c; w /= 2; h /= 2;
    }
    ready = true;
    for (const fn of waiting.splice(0)) fn();
  };
  img.src = BASE + "specimen.webp";
  let asked = false;
  function large(then) {
    if (asked) return;
    asked = true;
    const big = new window.Image();
    big.onload = () => { sheets.unshift({ src: big, s: 1 }); if (then) then(); };
    big.src = BASE + "specimen-large.webp";
  }
  const whenReady = fn => { if (ready) fn(); else waiting.push(fn); };

  // One part with its joint at the origin of the current transform; k is pixels per unit, dpr the canvas's own scale.
  function part(g, name, k, dpr) {
    const p = PARTS[name], want = k * dpr / PPU;
    let sh = sheets[0];
    for (const x of sheets) if (x.s >= want * .92) sh = x;
    const f = k / PPU, s = sh.s;
    g.drawImage(sh.src, p[0] * s, p[1] * s, p[2] * s, p[3] * s, -p[4] * f, -p[5] * f, p[2] * f, p[3] * f);
  }
  // A small number from a name, the same every time: each plant leans its own way.
  const seedOf = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
  const HEAD_OF = { good: "good", flawed: "flawed", fail: "fail" };

  // Where every joint stands. o: x and y of the foot, step (height of one turn), k (size of the parts), lean, grow 0–1.
  function joints(d, o) {
    const seed = o.seed == null ? .5 : o.seed, lean = (seed - .5) * .16 + (o.lean || 0), grown = d.n * Math.min(1, (o.grow == null ? 1 : o.grow) * 1.12);
    const at = [{ x: o.x, y: o.y, a: lean * .3 }];
    let x = o.x, y = o.y;
    for (let i = 1; i <= d.n; i++) {
      const part_ = Math.max(0, Math.min(1, grown - (i - 1)));
      if (part_ <= 0) break;
      const u = i / Math.max(4, d.n), a = lean * (.3 + 1.1 * u) + Math.sin(u * 3.1 + seed * 6.3) * .045;
      x += Math.sin(a) * o.step * part_; y -= Math.cos(a) * o.step * part_;
      at.push({ x, y, a, p: part_ });
    }
    return at;
  }
  function draw(g, d, o) {
    if (!ready) return null;
    const at = joints(d, o), k = o.k, dpr = o.dpr || 1, grow = o.grow == null ? 1 : o.grow, soft = o.alpha == null ? 1 : o.alpha;
    const put = (name, x, y, a, s, alpha) => { g.save(); g.globalAlpha = soft * (alpha == null ? 1 : alpha); g.translate(x, y); if (a) g.rotate(a); part(g, name, k * s, dpr); g.restore(); };
    // the stem, joint by joint
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], len = Math.hypot(q.x - p.x, q.y - p.y), a = Math.atan2(q.x - p.x, p.y - q.y);
      g.save(); g.globalAlpha = soft; g.translate(p.x, p.y); g.rotate(a); g.scale(1, (len + .6 / dpr) / k); part(g, "stem", k, dpr); g.restore();
    }
    // a leaf for every turn, at the middle of its joint, right and left by turns
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], side = i % 2 ? "r" : "l", level = d.levels ? d.levels[i - 1] : null, leak = d.leaks.has(i);
      const open = Math.max(0, Math.min(1, (q.p * 1.4 - .4))), x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      if (open <= 0) continue;
      const on = 1 + .14 * ((o.near && o.near[i]) || 0);
      put(level == null ? "leafx" + side : (leak ? "leak" : "leaf") + level + side, x, y, q.a + (side === "r" ? .5 : -.5) * (1 - open), open * on);
      put("node", x, y, q.a, 1);
    }
    const top = at[at.length - 1], full = Math.max(0, Math.min(1, (grow - .8) / .2)), ease = 1 - (1 - full) ** 3;
    if (ease > 0) {
      const name = HEAD_OF[d.kind] || "bud";
      if (d.left) { put("node", top.x, top.y, 0, 1); g.save(); g.translate(o.x + k * .92, o.y - k * .30); g.rotate(1.9); g.globalAlpha = soft; g.beginPath(); g.rect(-9 * k, -9 * k, 18 * k, 8.94 * k); g.clip(); g.translate(0, k * .2); part(g, name, k * .92 * ease, dpr); g.restore(); }
      else put(name, top.x, top.y, top.a * 1.2, o.head ? ease * o.head : ease);
    }
    return at;
  }
  // The light passes through the glass and falls on the paper behind it: the drawn layer again, small, soft, moved off.
  let small = null;
  function shade(g, layer, w, h, dx, dy, alpha, soft) {
    const q = soft || 7;
    small = small || document.createElement("canvas");
    small.width = Math.max(1, Math.round(layer.width / q)); small.height = Math.max(1, Math.round(layer.height / q));
    const s = small.getContext("2d"); s.imageSmoothingQuality = "high"; s.drawImage(layer, 0, 0, small.width, small.height);
    g.save(); g.globalAlpha = alpha; g.imageSmoothingQuality = "high"; g.drawImage(small, dx, dy, w, h); g.restore();
  }
  // How tall a plant stands above its foot, in the same units as step and k.
  const height = (d, step, k) => d.n * step + (d.left ? .2 : HEAD_OF[d.kind] === "fail" ? .85 : 1.45) * k;
  // A canvas the size of its box, at the screen's own resolution.
  function fit(canvas, w, h) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = w + "px"; canvas.style.height = h + "px"; }
    const g = canvas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = "high"; g.clearRect(0, 0, w, h);
    return { g, dpr };
  }
  // Where the tip of a leaf stands from its joint, in units of k: a line that names a leaf starts there.
  const TIPS = [[.262, .111], [.575, .303], [.878, .547], [1.256, .914]];
  const tip = (level, side, a) => { const [x, y] = TIPS[level] || TIPS[0], c = Math.cos(a), s = Math.sin(a), dx = side === "l" ? -x : x; return { x: dx * c + y * s, y: dx * s - y * c }; };
  return { BASE, large, tip, whenReady, isReady: () => ready, draw, joints, shade, height, fit, seedOf, part };
})();
