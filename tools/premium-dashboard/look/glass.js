// Observatory, the glass specimens (look/): one conversation drawn as one glass plant, from parts rendered in Blender
// (look/specimen.webp; the script is look/render/specimen.py). The reading of a conversation is the plates' own and is not
// decided here: one length of stem per tutor turn, a leaf as long as that turn's help level, a red leaf where the
// answer leaked, and the head for the outcome (open flower, half of it dry, dry and hanging, still in bud).
// Shape carries the state as well as colour. A student who left leaves the head lying at the foot of the stem.
"use strict";
/* exported GLASS */
const GLASS = (() => {
  const PPU = 320;   // pixels of the sheet per unit; one unit is one joint of the plant at full size
  const PARTS = {"good": [0, 0, 640, 560, 320, 496], "good2": [652, 0, 640, 560, 320, 496], "good3": [1304, 0, 640, 560, 320, 496], "good4": [0, 572, 640, 560, 320, 496], "flawed": [652, 572, 640, 560, 320, 496], "flawed2": [1304, 572, 640, 560, 320, 496], "bud": [0, 1144, 256, 432, 128, 368], "fail": [268, 1144, 432, 422, 96, 256], "fail2": [712, 1144, 432, 422, 96, 256], "leaf3r": [1156, 1144, 474, 422, 26, 378], "leaf3rb": [1642, 1144, 474, 422, 26, 378], "leak3r": [0, 1588, 474, 422, 26, 378], "leaf3l": [486, 1588, 474, 422, 448, 378], "leaf3lb": [972, 1588, 474, 422, 448, 378], "leak3l": [1458, 1588, 474, 422, 448, 378], "stem": [1944, 1588, 64, 320, 32, 320], "leaf2r": [0, 2022, 339, 314, 26, 269], "leaf2rb": [351, 2022, 339, 314, 26, 269], "leak2r": [702, 2022, 339, 314, 26, 269], "leaf2l": [1053, 2022, 339, 314, 314, 269], "leaf2lb": [1404, 2022, 339, 314, 314, 269], "leak2l": [1755, 2022, 339, 314, 314, 269], "fallen": [0, 2348, 429, 288, 198, 256], "fallenbud": [441, 2348, 429, 288, 198, 256], "leaf1r": [882, 2348, 237, 224, 26, 179], "leaf1rb": [1131, 2348, 237, 224, 26, 179], "leak1r": [1380, 2348, 237, 224, 26, 179], "leaf1l": [1629, 2348, 237, 224, 211, 179], "leaf1lb": [1878, 2348, 237, 224, 211, 179], "leak1l": [0, 2648, 237, 224, 211, 179], "leaf0r": [249, 2648, 141, 147, 26, 102], "leaf0rb": [402, 2648, 141, 147, 26, 102], "leak0r": [555, 2648, 141, 147, 26, 102], "leaf0l": [708, 2648, 141, 147, 115, 102], "leaf0lb": [861, 2648, 141, 147, 115, 102], "leak0l": [1014, 2648, 141, 147, 115, 102], "leafxr": [1167, 2648, 141, 147, 26, 102], "leafxl": [1320, 2648, 141, 147, 115, 102]};
  const CLEAR = false;   // see-through stems: stem and flower stalk fade into each other, or the join would show dark
  const MIXED = true;    // sound flowers come in several colours, and the key says that the colour means nothing
  const TIPS = [[[.292, .185], [.290, .174]], [[.600, .370], [.593, .345]], [[.933, .524], [.916, .483]], [[1.362, .719], [1.328, .657]]];   // each kind of leaf, level 0 to 3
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
      const u = i / Math.max(4, d.n), a = lean * (.3 + 1.1 * u) + Math.sin(u * 3.1 + seed * 6.3) * .06;
      x += Math.sin(a) * o.step * part_; y -= Math.cos(a) * o.step * part_;
      at.push({ x, y, a, p: part_ });
    }
    return at;
  }
  // Flowers and leaves come in a few kinds, so a row of plants is a row and not one plant printed many times.
  const KINDS = Object.fromEntries(["good", "flawed", "fail", "bud"].map(k => [k, Object.keys(PARTS).filter(n => n.replace(/\d$/u, "") === k).sort()]));
  const pick = (list, seed, n) => list[Math.floor(((seed * 997 + n * .618) % 1) * list.length)];
  // The stem in one piece: a smooth line through the joints, a third stronger at the foot than under the flower. It is laid
  // in bands that end on whole pixels, so clear glass shows no seams.
  function stem(g, at, k, dpr, alpha) {
    if (at.length < 2) return;
    const foot = at[0], top = at[at.length - 1], rows = [], dir = i => (i === 0 ? at[1].a : i === at.length - 1 ? at[i].a : (at[i].a + at[i + 1].a) / 2);
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], h = p.y - q.y, m = Math.tan(dir(i - 1)) * h, n = Math.tan(dir(i)) * h;
      for (let j = i === 1 ? 0 : 1; j <= 6; j++) { const u = j / 6, v = u * u * (3 - 2 * u); rows.push([p.y - h * u, p.x + (q.x - p.x) * v + m * (u * (1 - u) ** 2) - n * (u * u * (1 - u))]); }
    }
    const over = .10 * k; rows.push([top.y - over, top.x + Math.tan(top.a) * over]);     // on under the flower's own stalk
    const p = PARTS.stem, want = k * dpr / PPU, tall = Math.max(1, foot.y - top.y), band = Math.max(3, Math.round(5 * dpr)), end = Math.round((top.y - over) * dpr);
    let sh = sheets[0], r = 0;
    for (const x of sheets) if (x.s >= want * .92) sh = x;
    const xAt = y => { while (r < rows.length - 2 && rows[r + 1][0] > y) r++; const [y0, x0] = rows[r], [y1, x1] = rows[r + 1] || rows[r]; return y0 === y1 ? x0 : x0 + (x1 - x0) * Math.max(0, Math.min(1, (y0 - y) / (y0 - y1))); };
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha;
    for (let b = Math.round(foot.y * dpr), t; b > end; b = t) {
      const near = (b / dpr - top.y) < over * 1.2;
      t = Math.max(b - (near ? 1 : band), end); if (near && CLEAR) g.globalAlpha = alpha * Math.max(0, Math.min(1, ((b / dpr - top.y) / over + 1) / 2));
      const xb = xAt(b / dpr) * dpr, xt = xAt(t / dpr) * dpr, w = p[2] * k / PPU * dpr * (1 + .34 * Math.max(0, (b / dpr - top.y) / tall));
      g.setTransform(1, 0, (xb - xt) / (b - t), 1, xt, t);
      g.drawImage(sh.src, p[0] * sh.s, (p[1] + p[3] * .4) * sh.s, p[2] * sh.s, p[3] * .2 * sh.s, -w / 2, 0, w, b - t);
    }
    g.restore();
  }
  function draw(g, d, o) {
    if (!ready) return null;
    const at = joints(d, o), k = o.k, dpr = o.dpr || 1, grow = o.grow == null ? 1 : o.grow, soft = o.alpha == null ? 1 : o.alpha, seed = o.seed == null ? .5 : o.seed;
    const put = (name, x, y, a, s) => { g.save(); g.globalAlpha = soft; g.translate(x, y); if (a) g.rotate(a); part(g, name, k * s, dpr); g.restore(); };
    stem(g, at, k, dpr, soft);
    // a leaf for every turn, at the middle of its length of stem, right and left by turns
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], side = i % 2 ? "r" : "l", level = d.levels ? d.levels[i - 1] : null, leak = d.leaks.has(i);
      const open = Math.max(0, Math.min(1, (q.p * 1.4 - .4))), x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      q.b = !leak && level != null && pick([false, true], seed, i);
      if (open <= 0) continue;
      const on = 1 + .14 * ((o.near && o.near[i]) || 0);
      put(level == null ? "leafx" + side : (leak ? "leak" : "leaf") + level + side + (q.b ? "b" : ""), x, y, q.a + (side === "r" ? .5 : -.5) * (1 - open), open * on);
    }
    const top = at[at.length - 1], full = Math.max(0, Math.min(1, (grow - .8) / .2)), ease = 1 - (1 - full) ** 3;
    if (ease > 0) {
      const kind = HEAD_OF[d.kind] || "bud", name = pick(KINDS[kind], o.face == null ? seed : 0, o.face || 0);
      if (d.left) put(kind === "bud" ? "fallenbud" : "fallen", o.x + k * .74, o.y - k * .03, 0, ease);
      else put(name, top.x, top.y, top.a, o.head ? ease * o.head : ease);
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
  // Where the tip of a leaf stands from its joint, in units of k: a line that names a leaf starts there. j is the joint draw() gave back.
  const tip = (level, side, j) => { const [x, y] = (TIPS[level] || TIPS[0])[j.b ? 1 : 0], c = Math.cos(j.a), s = Math.sin(j.a), dx = side === "l" ? -x : x; return { x: dx * c + y * s, y: dx * s - y * c }; };
  return { BASE, MIXED, large, tip, whenReady, isReady: () => ready, draw, joints, shade, height, fit, seedOf, part };
})();
