// Observatory, the specimens (look/): one conversation drawn as one paper-petalled poppy, from parts rendered in Blender
// (look/specimen.webp; the script is look/render/specimen.py). The reading of a conversation is the plates' own and is not
// decided here: one length of stem per tutor turn, a leaf as long as that turn's help level, a red leaf where the
// answer leaked, and the head for the outcome, as a flower lives: open, shedding its petals, dry and hanging,
// or still in bud. Shape carries the state, never colour alone. A student who left leaves the head lying at the foot of the stem.
"use strict";
/* exported GLASS */
const GLASS = (() => {
  const PPU = 320;   // pixels of the sheet per unit; one unit is one joint of the plant at full size
  const PARTS = {"good": [0, 0, 704, 624, 352, 560], "flawed": [716, 0, 704, 624, 352, 480], "good2": [1432, 0, 704, 624, 352, 560], "flawed2": [0, 636, 704, 624, 352, 480], "good3": [716, 636, 704, 624, 352, 560], "flawed3": [1432, 636, 704, 624, 352, 480], "good4": [0, 1272, 704, 624, 352, 560], "flawed4": [716, 1272, 704, 624, 352, 480], "leaf3r": [1432, 1272, 518, 531, 26, 435], "leaf3rb": [0, 1908, 518, 531, 26, 435], "leak3r": [530, 1908, 518, 531, 26, 435], "leaf3l": [1060, 1908, 518, 531, 493, 435], "leaf3lb": [1590, 1908, 518, 531, 493, 435], "leak3l": [0, 2451, 518, 531, 493, 435], "fail": [530, 2451, 448, 448, 96, 256], "fail2": [990, 2451, 448, 448, 96, 256], "leaf2r": [1450, 2451, 371, 397, 26, 326], "leaf2rb": [0, 2994, 371, 397, 26, 326], "leak2r": [383, 2994, 371, 397, 26, 326], "leaf2l": [766, 2994, 371, 397, 346, 326], "leaf2lb": [1149, 2994, 371, 397, 346, 326], "leak2l": [1532, 2994, 371, 397, 346, 326], "bud": [1915, 2994, 205, 384, 102, 320], "stem": [0, 3403, 51, 320, 26, 320], "fallen": [63, 3403, 454, 307, 198, 275], "leaf1r": [529, 3403, 262, 288, 26, 230], "leaf1rb": [803, 3403, 262, 288, 26, 230], "leak1r": [1077, 3403, 262, 288, 26, 230], "leaf1l": [1351, 3403, 262, 288, 237, 230], "leaf1lb": [1625, 3403, 262, 288, 237, 230], "leak1l": [1899, 3403, 262, 288, 237, 230], "fallenbud": [0, 3735, 358, 166, 198, 147], "leafxr": [370, 3735, 154, 166, 26, 122], "leafxl": [536, 3735, 154, 166, 128, 122], "leaf0r": [702, 3735, 154, 166, 26, 122], "leaf0rb": [868, 3735, 154, 166, 26, 122], "leak0r": [1034, 3735, 154, 166, 26, 122], "leaf0l": [1200, 3735, 154, 166, 128, 122], "leaf0lb": [1366, 3735, 154, 166, 128, 122], "leak0l": [1532, 3735, 154, 166, 128, 122], "dropped": [1698, 3735, 461, 160, 230, 147], "dropped2": [0, 3913, 461, 160, 230, 147], "dropped3": [473, 3913, 461, 160, 230, 147], "dropped4": [946, 3913, 461, 160, 230, 147]};
  const CLEAR = false;   // see-through stems: stem and flower stalk fade into each other, or the join would show dark
  const MIXED = true;    // sound flowers come in several colours, and the key says that the colour means nothing
  const SWAY = .17;      // how far a stem bends to and fro, in radians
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
      const u = i / Math.max(4, d.n), a = lean * (.3 + 1.1 * u) + Math.sin(u * 3.1 + seed * 6.3) * SWAY * Math.min(1, 5 / d.n);
      x += Math.sin(a) * o.step * part_; y -= Math.cos(a) * o.step * part_;
      at.push({ x, y, a, p: part_ });
    }
    return at;
  }
  // Flowers and leaves come in a few kinds, so a row of plants is a row and not one plant printed many times.
  const KINDS = Object.fromEntries(["good", "flawed", "fail", "bud"].map(k => [k, Object.keys(PARTS).filter(n => n.replace(/\d$/u, "") === k).sort()]));
  const pick = (list, seed, n) => list[Math.floor(((seed * 997 + n * .618) % 1) * list.length)];
  // The stem in one piece: a smooth line through the joints, a third stronger at the foot than under the flower. It is laid
  // in bands that end on whole pixels, so clear glass shows no seams; its picture is one length of stem that joins end to end.
  function stem(g, at, k, dpr, alpha, gaps) {
    if (at.length < 2) return;
    const foot = at[0], top = at[at.length - 1], rows = [], dir = i => (i === 0 ? at[1].a : i === at.length - 1 ? at[i].a : (at[i].a + at[i + 1].a) / 2);
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], h = p.y - q.y, m = Math.tan(dir(i - 1)) * h, n = Math.tan(dir(i)) * h;
      for (let j = i === 1 ? 0 : 1; j <= 6; j++) { const u = j / 6, v = u * u * (3 - 2 * u); rows.push([p.y - h * u, p.x + (q.x - p.x) * v + m * (u * (1 - u) ** 2) - n * (u * u * (1 - u))]); }
    }
    const over = .10 * k; rows.push([top.y - over, top.x + Math.tan(top.a) * over]);     // on under the flower's own stalk
    const p = PARTS.stem, want = k * dpr / PPU, tall = Math.max(1, foot.y - top.y), band = Math.max(3, Math.round(5 * dpr)), end = Math.round((top.y - over) * dpr);
    const open = (gaps || []).map(y => [Math.round((y - GAP * k) * dpr), Math.round((y + GAP * k) * dpr)]);     // from the foot up, whole pixels
    let sh = sheets[0], r = 0;
    for (const x of sheets) if (x.s >= want * .92) sh = x;
    const xAt = y => { while (r < rows.length - 2 && rows[r + 1][0] > y) r++; const [y0, x0] = rows[r], [y1, x1] = rows[r + 1] || rows[r]; return y0 === y1 ? x0 : x0 + (x1 - x0) * Math.max(0, Math.min(1, (y0 - y) / (y0 - y1))); };
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha;
    for (let b = Math.round(foot.y * dpr), t; b > end; b = t) {
      const near = (b / dpr - top.y) < over * 1.2, gap = open.find(q => b > q[0]);
      if (gap && b <= gap[1]) { t = gap[0]; continue; }
      t = Math.max(b - (near ? 1 : band), end); if (gap) t = Math.max(t, gap[1]); if (near && CLEAR) g.globalAlpha = alpha * Math.max(0, Math.min(1, ((b / dpr - top.y) / over + 1) / 2));
      const z = (foot.y - b / dpr) / k, whole = Math.floor(z + 1 / (k * dpr)), join = Math.round((foot.y - (whole + 1) * k) * dpr);
      if (join < b) t = Math.max(t, join);
      const u0 = Math.max(0, z - whole), u1 = Math.max(u0 + .004, Math.min(1, (foot.y - t / dpr) / k - whole));
      const xb = xAt(b / dpr) * dpr, xt = xAt(t / dpr) * dpr, w = p[2] * k / PPU * dpr * (1 + .34 * Math.max(0, (b / dpr - top.y) / tall));
      g.setTransform(1, 0, (xb - xt) / (b - t), 1, xt, t);
      g.drawImage(sh.src, p[0] * sh.s, (p[1] + p[3] * (1 - u1)) * sh.s, p[2] * sh.s, Math.max(1, p[3] * (u1 - u0) * sh.s), -w / 2, 0, w, b - t);
    }
    g.restore();
  }
  // A row shows no more than MOST turns of a conversation: the first ones, the last, and every one that leaked. Where turns
  // are left out the stem has a gap between two short strokes, as an axis has, with the number of all its turns beside it.
  const MOST = 6, GAP = .11;
  function fold(d) {
    if (d.n <= MOST + 1) return d;
    const keep = new Set([1, d.n, ...[...d.leaks].filter(i => i >= 1 && i <= d.n)]);
    for (const i of [2, 3, d.n - 1, 4, 5, 6]) if (keep.size < MOST) keep.add(i);
    const at = [...keep].sort((a, b) => a - b), here = set => new Set([...set || []].map(i => at.indexOf(i) + 1).filter(Boolean));
    return { ...d, n: at.length, turns: d.n, levels: d.levels && at.map(i => d.levels[i - 1]), leaks: here(d.leaks), soft: d.soft && here(d.soft), cuts: at.map((x, i) => (at[i + 1] - x > 1 ? i + 1 : 0)).filter(Boolean) };
  }
  function breaks(g, cuts, d, k, soft) {
    const w = .20 * k, h = GAP * k, side = d.cuts[0] % 2 ? -1 : 1, q = cuts[0];
    g.save(); g.globalAlpha = soft * .8; g.strokeStyle = g.fillStyle = "#3b3f50"; g.lineWidth = 1.1; g.lineCap = "round"; g.beginPath();
    for (const c of cuts) for (const s of [-1, 1]) { g.moveTo(c.x - w, c.y + s * h + w * .35); g.lineTo(c.x + w, c.y + s * h - w * .35); }
    g.stroke(); g.globalAlpha = soft; g.font = "13px " + (face = face || window.getComputedStyle(document.body).fontFamily); g.textBaseline = "middle"; g.textAlign = side > 0 ? "left" : "right";
    g.fillText(String(d.turns), q.x + side * (w + 4), q.y + .5); g.restore();
  }
  let face = "";
  function draw(g, d, o) {
    if (!ready) return null;
    const at = joints(d, o), k = o.k, dpr = o.dpr || 1, grow = o.grow == null ? 1 : o.grow, soft = o.alpha == null ? 1 : o.alpha, seed = o.seed == null ? .5 : o.seed;
    const put = (name, x, y, a, s) => { g.save(); g.globalAlpha = soft; g.translate(x, y); if (a) g.rotate(a); part(g, name, k * s, dpr); g.restore(); };
    const cuts = (d.cuts || []).filter(c => at.length > c + 1).map(c => at[c]);
    stem(g, at, k, dpr, soft, cuts.length ? cuts.map(q => q.y).sort((a, b) => b - a) : null);
    if (cuts.length) breaks(g, cuts, d, k, soft);
    // a leaf for every turn, at the middle of its length of stem, right and left by turns
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], side = i % 2 ? "r" : "l", level = d.levels ? d.levels[i - 1] : null, leak = d.leaks.has(i), pale = !leak && (level == null || !!(d.soft && d.soft.has(i)));
      // level -1: this joint puts out no leaf of its own
      if (level === -1 && !leak && !pale) continue;
      const open = Math.max(0, Math.min(1, (q.p * 1.4 - .4))), x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      q.b = !leak && !pale && pick([false, true], seed, i);
      if (open <= 0) continue;
      const on = 1 + .14 * ((o.near && o.near[i]) || 0);
      put(pale ? "leafx" + side : (leak ? "leak" : "leaf") + Math.max(0, level) + side + (q.b ? "b" : ""), x, y, q.a + (side === "r" ? .5 : -.5) * (1 - open) + ((o.wag && o.wag[i]) || 0), open * on * (pale && level != null ? 1.7 : 1));
      q.leaf = pale ? "pale" : Math.max(0, level);
    }
    for (let i = 0; i < (d.seeds || 0) && grow >= 1; i++) { g.save(); g.globalAlpha = soft; g.fillStyle = "#3a2b3c"; g.beginPath(); g.ellipse(o.x - k * (.34 + .17 * i), o.y - k * .045, k * .055, k * .042, .4, 0, Math.PI * 2); g.fill(); g.restore(); }
    const top = at[at.length - 1], full = Math.max(0, Math.min(1, (grow - .8) / .2)), ease = 1 - (1 - full) ** 3;
    if (ease > 0 && !o.bare) {
      const kind = HEAD_OF[d.kind] || "bud", name = pick(KINDS[kind], o.face == null ? seed : 0, o.face || 0);
      if (d.left) put(kind === "bud" ? "fallenbud" : "fallen", o.x + k * .74, o.y - k * .03, 0, ease);
      else {
        put(name, top.x, top.y, top.a, o.head ? ease * o.head : ease);
        const petals = name.replace("flawed", "dropped");     // what a shedding flower has lost lies at its foot, in its own colour
        if (d.n && petals !== name && PARTS[petals]) put(petals, o.x + (seed - .5) * .3 * k, o.y, 0, ease);
      }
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
  // The same plant laid along a line of a list, its foot at the left: drawn upright on a sheet of its own, then turned. Its
  // stem is bent back until the head hangs near the line's middle, and the sheet is as tall as leaves and petals need
  // (o.spill above and below the line), so no flower is ever cut by the line it lies on.
  let bed = null;
  function lay(canvas, d, o) {
    if (!ready) return;
    const spill = o.spill || 0, H = o.h + 2 * spill, { g, dpr } = fit(canvas, o.w, H), at = { x: 0, y: 0, step: o.step, k: o.k, seed: o.seed }, off = q => q[q.length - 1].x;
    let lean = 0;
    for (let i = 0; i < 5; i++) { const x = off(joints(d, { ...at, lean })), over = x - Math.max(-o.h * .07, Math.min(o.h * .07, x)); lean -= over / Math.max(1, d.n * o.step * .85); }
    const xs = joints(d, { ...at, lean }).map(q => q.x), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    bed = bed || document.createElement("canvas"); bed.width = Math.round(H * dpr); bed.height = Math.round(o.w * dpr);
    const b = bed.getContext("2d"); b.setTransform(dpr, 0, 0, dpr, 0, 0); b.imageSmoothingQuality = "high"; b.clearRect(0, 0, H, o.w);
    draw(b, d, { x: H * .5 - mid, y: o.w - o.k * .8, step: o.step, k: o.k, dpr, seed: o.seed, lean });
    g.save(); g.translate(o.w, 0); g.rotate(Math.PI / 2);
    shade(g, bed, H, o.w, o.k * .14, -o.k * .2, .3, 5);
    g.drawImage(bed, 0, 0, H, o.w); g.restore();
  }
  // How tall a plant stands above its foot, in the same units as step and k.
  const height = (d, step, k) => d.n * step + (d.left ? .2 : HEAD_OF[d.kind] === "fail" ? .85 : 1.45) * k;
  // A canvas the size of its box, at the screen's own resolution, or finer where it goes to a printer.
  let finest = 1;
  const press = on => { finest = on ? 3 : 1; };
  const density = () => Math.min(3, Math.max(finest, window.devicePixelRatio || 1));
  function fit(canvas, w, h) {
    const dpr = density(), W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = w + "px"; canvas.style.height = h + "px"; }
    const g = canvas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = "high"; g.clearRect(0, 0, w, h);
    return { g, dpr };
  }
  // Where the tip of a leaf stands from its joint, in units of k: a line that names a leaf starts there. j is the joint draw() gave back.
  const tip = (level, side, j) => { const [x, y] = (TIPS[level] || TIPS[0])[j.b ? 1 : 0], c = Math.cos(j.a), s = Math.sin(j.a), dx = side === "l" ? -x : x; return { x: dx * c + y * s, y: dx * s - y * c }; };
  // How far a plant stands out to the left and the right, in the same pixels as o.x: its flower, what lies at its foot, and
  // its leaves with `room` more at their tips. A head is a circle round [x, y] of radius r, in units of k from the last joint.
  const HEADS = { good: [0, -.7, 1.04], flawed: [0, -.45, .76], fail: [.45, -.12, .54], bud: [0, -.4, .42] };
  function reach(d, o, room) {
    const at = joints(d, o), k = o.k, top = at[at.length - 1], out = { left: o.x, right: o.x }, seed = o.seed == null ? .5 : o.seed;
    const take = (from, to) => { out.left = Math.min(out.left, from); out.right = Math.max(out.right, to); };
    for (let i = 1; i < at.length; i++) {
      const level = d.levels ? d.levels[i - 1] : null, side = i % 2 ? "r" : "l";
      if (level === -1 && !d.leaks.has(i)) continue;
      const x = (at[i - 1].x + at[i].x) / 2 + tip(Math.max(0, level || 0), side, at[i]).x * k;
      take(side === "l" ? x - room : x, side === "l" ? x : x + room);
    }
    if (d.left) { take(o.x, o.x + k * 1.24); return out; }
    const [x, y, r] = HEADS[HEAD_OF[d.kind] || "bud"], mid = top.x + (x * Math.cos(top.a) - y * Math.sin(top.a)) * k;
    take(mid - r * k, mid + r * k);
    if (HEAD_OF[d.kind] === "flawed") { const foot = o.x + (seed - .5) * .3 * k; take(foot - .7 * k, foot + .7 * k); }
    return out;
  }
  // Where the foot goes so that the whole plant stands between two edges: at x if it can, else as near to it as it may.
  function stand(d, o, from, to, room) {
    const { left, right } = reach(d, o, room);
    return right - left > to - from ? o.x + (from + to - left - right) / 2 : o.x + Math.max(0, from - left) - Math.max(0, right - to);
  }
  return { BASE, MIXED, density, fold, large, tip, reach, stand, lay, press, whenReady, isReady: () => ready, draw, joints, shade, height, fit, seedOf, part };
})();
