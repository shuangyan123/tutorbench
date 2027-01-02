// Observatory, the specimens (look/): one conversation drawn as one paper-petalled poppy, from parts rendered in Blender
// (look/specimen.webp; the script is look/render/specimen.py). The reading of a conversation is the plates' own and is not
// decided here: one length of stem per tutor turn, a leaf as long as that turn's help level, a red leaf where the
// answer leaked, and the head for the outcome, as a flower lives: open, shedding its petals, dry and hanging,
// or still in bud. Shape carries the state, never colour alone. A student who left leaves the head lying at the foot of the stem.
"use strict";
/* exported GLASS */
const GLASS = (() => {
  const PPU = 320;   // pixels of the sheet per unit; one unit is one joint of the plant at full size
  const PARTS = {"good8": [0, 0, 569, 568, 295, 516], "good6": [581, 0, 527, 557, 218, 520], "good": [1120, 0, 608, 549, 313, 513], "good4": [0, 580, 498, 549, 309, 515], "good5": [510, 580, 606, 544, 326, 507], "good7": [1128, 580, 516, 544, 356, 510], "good9": [0, 1141, 541, 543, 226, 509], "good2": [553, 1141, 575, 535, 252, 501], "good3": [1140, 1141, 584, 518, 298, 483], "flawed": [1736, 1141, 342, 496, 233, 391], "flawed9": [0, 1696, 339, 470, 223, 341], "flawed4": [351, 1696, 345, 465, 112, 385], "flawed2": [708, 1696, 336, 463, 122, 341], "flawed3": [1056, 1696, 307, 460, 201, 360], "flawed6": [1375, 1696, 371, 447, 122, 349], "flawed8": [1758, 1696, 348, 447, 119, 354], "flawed5": [0, 2178, 353, 407, 239, 342], "flawed7": [365, 2178, 326, 355, 215, 319], "fail2": [703, 2178, 307, 341, 18, 207], "leaf3l": [1022, 2178, 439, 327, 438, 322], "leak3l": [1473, 2178, 439, 327, 438, 322], "leaf3r": [0, 2597, 440, 326, 3, 321], "leak3r": [452, 2597, 440, 326, 3, 321], "bud": [904, 2597, 144, 325, 70, 291], "stem": [1060, 2597, 51, 320, 26, 320], "leaf3rb": [1123, 2597, 436, 320, 10, 315], "fail": [1571, 2597, 339, 319, 18, 208], "leaf3lb": [0, 2935, 438, 316, 427, 311], "leaf2l": [450, 2935, 302, 235, 302, 229], "leak2l": [764, 2935, 302, 235, 302, 229], "leaf2r": [1078, 2935, 302, 227, 2, 222], "leaf2rb": [1392, 2935, 298, 227, 3, 222], "leak2r": [1702, 2935, 302, 227, 2, 222], "leaf2lb": [0, 3263, 297, 225, 296, 220], "fallen": [309, 3263, 318, 208, 172, 210], "leaf1lb": [639, 3263, 193, 159, 193, 154], "leaf1rb": [844, 3263, 195, 155, 3, 150], "leaf1r": [1051, 3263, 194, 152, 0, 147], "leak1r": [1257, 3263, 194, 152, 0, 147], "leaf1l": [1463, 3263, 194, 152, 195, 147], "leak1l": [1669, 3263, 194, 152, 195, 147], "dropped5": [0, 3500, 418, 144, 202, 142], "fallenbud": [430, 3500, 290, 141, 175, 122], "dropped3": [732, 3500, 426, 137, 217, 135], "dropped7": [1170, 3500, 419, 136, 219, 134], "dropped2": [1601, 3500, 427, 133, 201, 131], "dropped": [0, 3656, 427, 128, 209, 126], "dropped6": [439, 3656, 432, 126, 215, 124], "dropped9": [883, 3656, 425, 123, 225, 121], "dropped8": [1320, 3656, 436, 120, 225, 118], "dropped4": [0, 3796, 438, 112, 217, 110], "leafxl": [450, 3796, 95, 78, 96, 74], "leaf0l": [557, 3796, 95, 78, 96, 74], "leak0l": [664, 3796, 95, 78, 96, 74], "leafxr": [771, 3796, 95, 74, -1, 71], "leaf0r": [878, 3796, 95, 74, -1, 71], "leak0r": [985, 3796, 95, 74, -1, 71], "leaf0lb": [1092, 3796, 94, 73, 95, 70], "leaf0rb": [1198, 3796, 94, 70, -1, 67]};
  const CLEAR = false;   // see-through stems: stem and flower stalk fade into each other, or the join would show dark
  const MIXED = true;    // sound flowers come in several colours, and the key says that the colour means nothing
  const SWAY = .17;      // how far a stem bends to and fro, in radians
  const TIPS = [[[.292, .185], [.290, .174]], [[.600, .370], [.593, .345]], [[.933, .524], [.916, .483]], [[1.362, .719], [1.328, .657]]];   // each kind of leaf, level 0 to 3
  const BASE = (() => { try { return new URL("./", document.currentScript.src).href; } catch { return "look/"; } })();
  const sheets = [];              // the sheet at full size, then halved again and again: a small plant stays clean
  let ready = false;
  const waiting = [];
  const SMALL = .55;              // the plates' sheet against the large one, which only the reading room asks for
  // A picture that does not come is asked for twice more by itself, then when the line is back or the reader says so.
  const LOST = new Set();
  let tell = null;
  function picture(name, done) {
    const im = new window.Image(), ask = () => { im.src = BASE + name; };
    let tries = 0;
    im.onload = () => { const was = LOST.delete(ask); done(im); if (was && tell) tell(); };
    im.onerror = () => { tries += 1; if (tries < 3) setTimeout(ask, 1500 * tries); else { LOST.add(ask); if (tell) tell(); } };
    ask();
  }
  const again = () => { for (const ask of [...LOST]) ask(); };
  window.addEventListener("online", again);
  let img = null;
  // Unpacking the picture holds the page up for a moment. It is done when the first plant is asked for, or once the page has
  // opened and rests, and never while the desk is being laid.
  let loaded = false, begun = false;
  picture("specimen.webp", im => {
    img = im; loaded = true;
    if (waiting.length) unpack(); else setTimeout(() => { if (window.requestIdleCallback) window.requestIdleCallback(unpack, { timeout: 3000 }); else unpack(); }, 1500);
  });
  async function unpack() {
    if (begun || !loaded) return;
    begun = true;
    let from = img, w = img.naturalWidth, h = img.naturalHeight;
    try { from = await window.createImageBitmap(img); } catch { /* an older browser unpacks it each time it draws */ }
    sheets.push({ src: from, s: SMALL });
    for (let s = SMALL / 2; s >= .03; s /= 2) {
      const c = document.createElement("canvas"); c.width = Math.ceil(w / 2); c.height = Math.ceil(h / 2);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, w / 2, h / 2);
      sheets.push({ src: c, s }); from = c; w /= 2; h /= 2;
      await new Promise(next => { setTimeout(next); });
    }
    ready = true;
    for (const fn of waiting.splice(0)) fn();
  }
  let asked = false;
  function large(then) {
    if (asked) return;
    asked = true;
    picture("specimen-large.webp", async big => {
      let src = big;
      try { src = await window.createImageBitmap(big); } catch { /* as above */ }
      sheets.unshift({ src, s: 1 }); if (then) then();
    });
  }
  const whenReady = fn => { if (ready) fn(); else { waiting.push(fn); if (loaded && !begun) setTimeout(unpack); } };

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
      // Every other length of the picture is turned over, so that an end meets the same end: no step in the light at the joins.
      const turned = whole % 2;
      if (turned) g.setTransform(1, 0, (xt - xb) / (b - t), -1, xb, b); else g.setTransform(1, 0, (xb - xt) / (b - t), 1, xt, t);
      g.drawImage(sh.src, p[0] * sh.s, (p[1] + p[3] * (turned ? u0 : 1 - u1)) * sh.s, p[2] * sh.s, Math.max(1, p[3] * (u1 - u0) * sh.s), -w / 2, 0, w, b - t);
    }
    g.restore();
  }
  // The end of a stem that was taken off at a slant, with the pale inside to be seen: at the foot of a plant that stands on no
  // line, or (up) where a head broke off. x, y: the middle of the stem there, r: half its width, a: the way it leans.
  function cutEnd(g, x, y, r, a, up) {
    const slant = .62, far = r * 26, light = g.createLinearGradient(-r, 0, r, 0);
    light.addColorStop(up ? 1 : 0, "#dfe7c2"); light.addColorStop(up ? .45 : .55, "#cbd8a8"); light.addColorStop(up ? 0 : 1, "#a6ba7e");
    g.save(); g.translate(x, y); g.rotate(a + (up ? Math.PI : 0));
    g.globalCompositeOperation = "destination-out"; g.beginPath(); g.moveTo(-far, far * slant); g.lineTo(far, -far * slant); g.lineTo(far, far); g.lineTo(-far, far); g.fill();
    g.globalCompositeOperation = "source-over"; g.rotate(-Math.atan(slant));
    for (const [w, h, fill] of [[1.17, .46, "#8ba566"], [.98, .33, light]]) { g.beginPath(); g.ellipse(0, 0, r * w, r * h, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
    g.restore();
  }
  // A row shows no more than MOST turns of a conversation: the first ones, the last, and every one that leaked. Where turns
  // are left out the stem has a gap between two short strokes, as an axis has, with the number of all its turns beside it.
  // The site's page shows fewer (website/prototypes/spectrum/observatory.js).
  const MOST = 6, GAP = .11;
  function fold(d, most = MOST) {
    if (d.n <= most + 1) return d;
    const keep = new Set([1, d.n, ...[...d.leaks].filter(i => i >= 1 && i <= d.n)]);
    for (const i of [2, 3, d.n - 1, 4, 5, 6]) if (keep.size < most) keep.add(i);
    const at = [...keep].sort((a, b) => a - b), here = set => new Set([...set || []].map(i => at.indexOf(i) + 1).filter(Boolean));
    return { ...d, n: at.length, turns: d.n, kept: at, levels: d.levels && at.map(i => d.levels[i - 1]), leaks: here(d.leaks), soft: d.soft && here(d.soft), cuts: at.map((x, i) => (at[i + 1] - x > 1 ? i + 1 : 0)).filter(Boolean) };
  }
  function breaks(g, cuts, d, k, soft) {
    const w = .20 * k, h = GAP * k, side = d.aside || (d.cuts[0] % 2 ? -1 : 1), q = cuts[0];
    g.save(); g.globalAlpha = soft * .8; g.strokeStyle = g.fillStyle = "#3b3f50"; g.lineWidth = 1.1; g.lineCap = "round"; g.beginPath();
    for (const c of cuts) for (const s of [-1, 1]) { g.moveTo(c.x - w, c.y + s * h + w * .35); g.lineTo(c.x + w, c.y + s * h - w * .35); }
    g.stroke(); g.globalAlpha = soft; g.font = (d.word || 13) + "px " + (face = face || window.getComputedStyle(document.body).fontFamily); g.textBaseline = "middle"; g.textAlign = side > 0 ? "left" : "right";
    g.fillText(String(d.turns), q.x + side * (w + 4), q.y + .5); g.restore();
  }
  // In a row that number stands on the side where the neighbour has no leaves, and never where the neighbour's number is.
  function asides(row) {
    const leafy = q => !!q && (q.levels || []).some(l => l > 1);
    for (let i = row.length - 1; i >= 0; i--) if (row[i].cuts && row[i].cuts.length) row[i].aside = leafy(row[i + 1]) || (row[i + 1] && row[i + 1].aside < 0) ? -1 : 1;
  }
  let face = "";
  function draw(g, d, o) {
    if (!ready) return null;
    const at = joints(d, o), k = o.k, dpr = o.dpr || 1, grow = o.grow == null ? 1 : o.grow, soft = o.alpha == null ? 1 : o.alpha, seed = o.seed == null ? .5 : o.seed;
    const put = (name, x, y, a, s, part_) => { g.save(); g.globalAlpha = soft * (part_ == null ? 1 : part_); g.translate(x, y); if (a) g.rotate(a); part(g, name, k * s, dpr); g.restore(); };
    const cuts = (d.cuts || []).filter(c => at.length > c + 1).map(c => at[c]);
    stem(g, at, k, dpr, soft, cuts.length ? cuts.map(q => q.y).sort((a, b) => b - a) : null);
    if (cuts.length) breaks(g, cuts, d, k, soft);
    // A head that fell off left the stem broken; a small plant is too small to show it. (Before the leaves: they reach over it.)
    if (d.left && at.length > 1 && k * dpr > 56) { const end = at[at.length - 1]; cutEnd(g, end.x, end.y, k * .029, end.a, true); }
    // a leaf for every turn, at the middle of its length of stem, right and left by turns
    for (let i = 1; i < at.length; i++) {
      const p = at[i - 1], q = at[i], side = i % 2 ? "r" : "l", level = d.levels ? d.levels[i - 1] : null, leak = d.leaks.has(i), pale = !leak && (level == null || !!(d.soft && d.soft.has(i)));
      // level -1: this joint puts out no leaf of its own
      if (level === -1 && !leak && !pale) continue;
      const open = Math.max(0, Math.min(1, (q.p * 1.4 - .4))), x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
      q.b = !leak && !pale && pick([false, true], seed, i);
      if (open <= 0) continue;
      const near = (o.near && o.near[i]) || 0, on = 1 + .14 * near, leaf = [pale ? "leafx" + side : (leak ? "leak" : "leaf") + Math.max(0, level) + side + (q.b ? "b" : ""), x, y, q.a + (side === "r" ? .5 : -.5) * (1 - open) + ((o.wag && o.wag[i]) || 0), open * on * (pale && level != null ? 1.7 : 1)];
      put(...leaf);
      // The leaf of the turn being read stands in the light.
      if (near > .02) { g.save(); g.globalCompositeOperation = "screen"; put(...leaf, .42 * near); g.restore(); }
      q.leaf = pale ? "pale" : Math.max(0, level);
    }
    for (let i = 0; i < (d.seeds || 0) && grow >= 1; i++) { g.save(); g.globalAlpha = soft; g.fillStyle = "#3a2b3c"; g.beginPath(); g.ellipse(o.x + (d.seedsRight ? 1 : -1) * k * (.34 + .17 * i), o.y - k * .045, k * .055, k * .042, .4, 0, Math.PI * 2); g.fill(); g.restore(); }
    const top = at[at.length - 1], full = Math.max(0, Math.min(1, (grow - .8) / .2)), ease = 1 - (1 - full) ** 3;
    if (ease > 0 && !o.bare) {
      const kind = HEAD_OF[d.kind] || "bud", name = pick(KINDS[kind], o.face == null ? seed : 0, o.face || 0);
      if (d.left) put(kind === "bud" ? "fallenbud" : "fallen", o.x + k * .74, o.y - k * .03, 0, ease);
      else {
        const size = o.head ? ease * o.head : ease;     // the head shades the leaves and the stem behind it
        g.save(); g.globalCompositeOperation = "source-atop"; g.shadowColor = "rgba(34, 32, 58, .55)"; g.shadowBlur = k * .22 * dpr; g.shadowOffsetX = k * .12 * dpr; g.shadowOffsetY = k * .14 * dpr;
        put(name, top.x, top.y, top.a, size); g.restore();
        put(name, top.x, top.y, top.a, size);
        const petals = name.replace("flawed", "dropped");     // what a shedding flower has lost lies at its foot, in its own colour
        if (d.n && petals !== name && PARTS[petals]) put(petals, o.x + (seed - .5) * .3 * k, o.y, 0, ease);
      }
    }
    return at;
  }
  // The plant's shadow on what stands behind it: dark, without the flower's colour, away from the window. Close under the plant
  // it is small and firm, farther off wide and soft.
  // Made small by halves, and the far one blurred before it is large again: a browser that takes one point in ten (Firefox, Safari) loses a thin stem
  // and shows the points as squares.
  const pots = {};
  function shade(g, layer, w, h, dx, dy, alpha) {
    const at = (part, from, soft) => {
      const c = pots[part] || (pots[part] = document.createElement("canvas")); c.width = 1;   // a new size, or Safari may still draw the row before
      c.width = Math.max(1, Math.round(layer.width / part)); c.height = Math.max(1, Math.round(layer.height / part));
      const s = c.getContext("2d"); s.imageSmoothingQuality = "low";
      if (!soft) s.drawImage(from, 0, 0, c.width, c.height);
      else { s.globalCompositeOperation = "lighter"; s.globalAlpha = .25; for (const x of [-1, 1]) for (const y of [-1, 1]) s.drawImage(from, x, y, c.width, c.height); }   // four, each a point aside: a blur
      return c;
    };
    const cast = (dark, x, y, strong) => { g.save(); g.globalAlpha = strong; g.imageSmoothingQuality = "high"; g.drawImage(dark, x, y, w, h); g.restore(); };
    const near = at(4, at(2, layer)), s = near.getContext("2d"); s.globalCompositeOperation = "source-in"; s.fillStyle = "#3b3a5e"; s.fillRect(0, 0, near.width, near.height);
    cast(near, dx * .10, dx * .09, alpha * .42);
    cast(at(4, at(8, near), true), dx * .92, dx * .62, alpha * .56);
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
    draw(b, d, { x: H * .5 - mid, y: o.w - o.k * 1.3, step: o.step, k: o.k, dpr, seed: o.seed, lean });
    g.save(); g.translate(o.w, 0); g.rotate(Math.PI / 2);
    shade(g, bed, H, o.w, o.k * .14, -o.k * .2, .3);
    g.drawImage(bed, 0, 0, H, o.w); g.restore();
  }
  // How tall a plant stands above its foot, in the same units as step and k.
  const height = (d, step, k) => d.n * step + (d.left ? .2 : HEAD_OF[d.kind] === "fail" ? .85 : 1.45) * k;
  // A canvas the size of its box, at the screen's own resolution, or finer where it goes to a printer.
  let finest = 1;
  const press = on => { finest = on ? 3 : 1; };
  const density = () => Math.min(3, Math.max(finest, window.devicePixelRatio || 1));
  function fit(canvas, w, h) {
    const dpr = density(), W = Math.round(w * dpr), H = Math.round(h * dpr), fresh = canvas.width !== W || canvas.height !== H || finest > 1;
    // On paper it always starts as a new sheet: Chrome prints a wiped one as white, on whatever ground it stands.
    if (fresh) { canvas.width = W; canvas.height = H; canvas.style.width = w + "px"; canvas.style.height = h + "px"; }
    const g = canvas.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = "high"; if (!fresh) g.clearRect(0, 0, w, h);
    return { g, dpr };
  }
  // A canvas that waits for the flowers takes its room at once, so that nothing on the page moves when they come.
  function keep(canvas, w, h) { canvas.style.width = w + "px"; canvas.style.height = h + "px"; return canvas; }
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
  return { BASE, MIXED, cutEnd, density, fold, asides, large, tip, reach, stand, lay, press, whenReady, isReady: () => ready, picture, again, lost: () => !loaded && LOST.size > 0, onLost: fn => { tell = fn; }, draw, joints, shade, height, fit, keep, seedOf, part };
})();
