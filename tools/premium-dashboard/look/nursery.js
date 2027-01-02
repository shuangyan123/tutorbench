// Observatory, the nursery (look/): every conversation of a plan as one place in a bed. Nothing sown yet is loose earth; a
// place that is running puts out leaves; one that has ended opens its flower where it stands. A flower half open says only
// that the conversation has ended and was scored: how well the tutor did is told by the conversation's own flower, once
// its record is read. Drawn from look/nursery.webp (look/render/nursery.py) and the plants' own parts (look/glass.js).
"use strict";
/* global GLASS */
/* exported NURSERY */
const NURSERY = (() => {
  const PPU = 200, PARTS = { soil0: [0, 0, 248, 92, 124, 60], soil1: [256, 0, 248, 92, 124, 60], soil2: [512, 0, 248, 92, 124, 60],
    half0: [768, 0, 288, 324, 144, 284], half1: [1064, 0, 288, 324, 144, 284], half2: [1360, 0, 288, 324, 144, 284], half3: [1656, 0, 288, 324, 144, 284] };
  const DAY = 700, WAKE = 420, still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // What stands on the earth in each state: the plant, and a sign for what is not a plant.
  const none = new Set(), plant = (n, kind, more) => ({ n, levels: Array.from({ length: n }, (_, i) => (i % 2 ? 1 : 0)), leaks: none, left: false, kind, ...more });
  const STATES = {
    empty: {}, sown: { d: plant(1, "bud") }, growing: { d: plant(3, "none") }, open: { d: plant(2, "half") }, wait: { d: plant(2, "bud") },
    left: { d: plant(2, "bud", { left: true }) }, stop: { sign: "✕" }, again: { sign: "↻" }, unknown: { sign: "?" },
  };
  const waiting = [];
  let sheet = null;
  let ready = false, asked = false;
  const whenReady = fn => {
    if (ready) { fn(); return; }
    waiting.push(fn);
    if (asked) return;
    asked = true;
    GLASS.picture("nursery.webp", im => { sheet = im; GLASS.whenReady(() => { ready = true; for (const f of waiting.splice(0)) f(); }); });
  };
  const part = (g, name, x, y, a, k, flip) => {
    const p = PARTS[name], f = k / PPU;
    g.save(); g.translate(x, y); if (a) g.rotate(a); if (flip) g.scale(-1, 1);
    g.drawImage(sheet, p[0], p[1], p[2], p[3], -p[4] * f, -p[5] * f, p[2] * f, p[3] * f); g.restore();
  };
  // One place: x and y where the stem leaves the earth, k the size of the plant, wide that of the heap.
  function place(g, state, o) {
    const s = STATES[state] || STATES.empty, { x, y, k, dpr, seed } = o, grow = o.grow == null ? 1 : o.grow, soil = o.wide / 1.24;
    if (o.earth !== 0) { g.save(); g.globalAlpha = (o.alpha == null ? 1 : o.alpha) * (o.earth == null ? 1 : o.earth); part(g, "soil" + Math.floor(seed * 2.999), x, y + soil * .07, 0, soil, seed * 10 % 1 > .5); g.restore(); }
    if (s.d && grow > 0) {
      const half = s.d.kind === "half", size = state === "sown" ? 1.3 : half || s.d.kind === "bud" ? 1 : .9;
      const at = GLASS.draw(g, half ? { ...s.d, kind: "none" } : s.d, { x, y: y - soil * .05, step: k * .92, k: k * size, dpr, seed, lean: o.lean || 0, grow: half ? Math.min(1, grow * 1.25) : grow, alpha: o.alpha, bare: s.d.kind === "none" || half });
      if (half && at) { const top = at[at.length - 1], open = Math.max(0, Math.min(1, (grow - .55) / .45)), e = 1 - (1 - open) ** 3; if (e > 0) { g.save(); g.globalAlpha = o.alpha == null ? 1 : o.alpha; part(g, "half" + Math.floor(seed * 97 % 4), top.x, top.y, top.a * .6, k * e, false); g.restore(); } }
    }
    if (s.sign) { g.save(); g.globalAlpha = (o.alpha == null ? 1 : o.alpha) * grow; g.fillStyle = "#1c1d2a"; g.font = `${Math.max(13, Math.round(k * .62))}px Geist, sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText(s.sign, x, y - soil * .2); g.restore(); }
  }
  // ---------- a bed ----------
  // The page draws its places anew whenever a file or the helper says something new; the bed remembers what stood where, so
  // only what changed moves: a new place comes up, one that goes sinks back, the others walk to where they now belong.
  const beds = new Map(), sizes = new Map();
  const spaced = (box, w, h) => { box.style.setProperty("--bw", w + "px"); box.style.setProperty("--bh", h + "px"); };
  const seen = typeof window.ResizeObserver === "function" ? new window.ResizeObserver(es => { for (const e of es) lay(e.target); }) : null;
  function bed(box, id) {
    const c = document.createElement("canvas"); c.className = "bed-glass"; c.width = c.height = 0; c.setAttribute("aria-hidden", "true"); box.prepend(c);
    box.classList.add("nursery"); box.bed = { id, c, hand: null };
    box.addEventListener("pointermove", e => { if (e.pointerType === "touch") return; const b = e.target.closest(".bp"); if (b !== box.bed.hand) { box.bed.hand = b; run(box); } });
    box.addEventListener("pointerleave", () => { if (box.bed.hand) { box.bed.hand = null; run(box); } });
    // As tall as the bed it takes the place of, from the start: a redraw never moves what stands under it.
    if (sizes.has(id)) { const [w, h, tall] = sizes.get(id); spaced(box, w, h); low(box, w, h, tall); }
    if (seen) seen.observe(box); else window.setTimeout(() => lay(box), 0);
    return box;
  }
  // The rows of a bed that is a table, each with its cells: one where nothing has come up yet needs no room above the earth.
  const lines = box => [...box.querySelectorAll("tbody tr")].map(tr => [...tr.querySelectorAll(".bed-row")]);
  function low(box, w, h, tall) { if (tall) lines(box).forEach((row, i) => row.forEach(n => { if (tall[i] || h < w) n.style.removeProperty("--bh"); else n.style.setProperty("--bh", Math.round(w * .82) + "px"); })); }
  function lay(box) {
    const b = box.bed, spots = [...box.querySelectorAll(".bp")];
    if (!box.clientWidth || !spots.length) { b.c.width = 0; return; }
    const css = window.getComputedStyle(box), rows = [...box.querySelectorAll(".bed-row")], few = Number(css.getPropertyValue("--bed-least")) || 26, wide = Number(css.getPropertyValue("--bed-most")) || 62;
    const w = Math.max(few, Math.min(wide, ...rows.map(r => Math.floor((r.getBoundingClientRect().width - .5) / Math.max(1, r.children.length)))));
    const h = Math.round(w * (spots.some(s => ["open", "wait", "growing", "left"].includes(s.dataset.s)) ? 1.98 : spots.some(s => s.dataset.s === "sown") ? 1.55 : .82));
    const tall = lines(box).map(r => r.some(n => n.querySelector('[data-s="open"], [data-s="wait"], [data-s="growing"], [data-s="left"]')));
    if (b.w !== w || b.h !== h || String(b.tall) !== String(tall)) { b.w = w; b.h = h; b.tall = tall; sizes.set(b.id, [w, h, tall]); spaced(box, w, h); low(box, w, h, tall); }
    // A name stands at its bed's first row, however many rows the bed has.
    for (const tr of box.querySelectorAll("tbody tr")) { const th = tr.querySelector("th"), ps = tr.querySelectorAll("td:first-of-type .bp"); if (th && ps.length) { const up = Math.round(ps[ps.length - 1].getBoundingClientRect().bottom - ps[0].getBoundingClientRect().bottom) + "px"; if (th.style.getPropertyValue("--up") !== up) th.style.setProperty("--up", up); } }
    const o = box.getBoundingClientRect(), was = beds.get(b.id), now = window.performance.now(), kept = new Map(), first = !was;
    let late = 0;
    b.at = spots.map((s, i) => {
      const r = s.getBoundingClientRect(), key = s.dataset.k, state = s.dataset.s, old = was && was.get(key), x = r.left - o.left + r.width / 2, y = r.bottom - o.top - w * .16;
      const p = old || { seed: GLASS.seedOf(key), lift: 0, x, y, fresh: true };
      if (!old || old.state !== state) { p.from = old && old.state === "growing" ? .72 : 0; p.t0 = now + (first ? i * Math.min(16, 700 / spots.length) : old ? 0 : late++ * Math.min(34, 500 / spots.length)); p.state = state; }
      if (old && (Math.abs(p.x1 - x) > .5 || Math.abs(p.y1 - y) > .5)) { p.x0 = p.x; p.y0 = p.y; p.walk = now; }
      p.x1 = x; p.y1 = y; if (!old || !p.walk) { p.x = x; p.y = y; }
      p.s = s; p.gone = 0; kept.set(key, p); return p;
    });
    b.leave = was ? [...was.entries()].filter(([key, p]) => !kept.has(key) && !p.gone).map(([, p]) => ({ ...p, gone: now })) : [];
    beds.set(b.id, kept); b.size = [box.clientWidth, box.clientHeight];
    whenReady(() => run(box));
  }
  function run(box) {
    const b = box.bed;
    if (b.on || !b.at) return;
    b.on = true; let last = window.performance.now();
    const tick = now => {
      if (!box.isConnected) { b.on = false; return; }
      const more = paint(box, now, Math.min(.05, (now - last) / 1000)); last = now;
      if (more === "slow") { b.on = false; window.setTimeout(() => run(box), 60); } else if (more) window.requestAnimationFrame(tick); else b.on = false;
    };
    tick(last);
  }
  const layers = document.createElement("canvas");
  function paint(box, now, dt) {
    const b = box.bed, [W, H] = b.size, calm = still(), up = Math.round(b.w * .5), k = b.w * .46;
    let more = false, slow = false;
    const L = GLASS.fit(layers, W + 40, H + up), soft = u => 1 - (1 - u) ** 3;
    b.c.style.left = "-20px"; b.c.style.top = -up + "px";
    b.leave = b.leave.filter(p => !calm && now - p.gone < 300);
    for (const p of b.leave) { const u = (now - p.gone) / 300; more = true; place(L.g, p.state, { x: p.x + 20, y: p.y + up, k, wide: b.w * 1.04, dpr: L.dpr, seed: p.seed, grow: 1 - u, earth: 1 - u, alpha: 1 - u * .6 }); }
    const one = p => {
      if (p.walk) { const u = calm ? 1 : Math.min(1, (now - p.walk) / WAKE), e = soft(u); p.x = p.x0 + (p.x1 - p.x0) * e; p.y = p.y0 + (p.y1 - p.y0) * e; if (u < 1) more = true; else p.walk = 0; }
      const want = b.hand && b.hand === p.s ? 1 : 0, d = want - p.lift; if (Math.abs(d) > .004) { p.lift += d * (calm ? 1 : 1 - Math.exp(-dt * 14)); more = true; } else p.lift = want;
      let grow, lean = 0;
      if (p.state === "growing") { const s = Math.max(0, now - p.t0) / 1000; grow = calm ? .6 : .72 * (1 - Math.exp(-(s + 1.2) / 7)); if (!calm) { lean = Math.sin(s * 1.5 + p.seed * 9) * .07; slow = true; } }
      else { const u = calm ? 1 : Math.max(0, Math.min(1, (now - p.t0) / (STATES[p.state].d ? DAY * 1.5 : DAY * .5))); grow = p.from + (1 - p.from) * soft(u); if (u < 1) more = true; }
      const s = 1 + p.lift * .16;
      place(L.g, p.state, { x: p.x + 20, y: p.y + up, k: k * s, wide: b.w * 1.04, dpr: L.dpr, seed: p.seed, grow, lean, earth: p.fresh ? Math.min(1, grow * 2) : 1 });
      if (grow >= 1) p.fresh = false;
    };
    for (const p of b.at) if (!p.lift) one(p);
    for (const p of b.at) if (p.lift) one(p);
    const O = GLASS.fit(b.c, W + 40, H + up);
    GLASS.shade(O.g, layers, W + 40, H + up, b.w * .16, b.w * .05, .32); O.g.drawImage(layers, 0, 0, W + 40, H + up);
    return more || (slow && "slow");
  }
  // A place of its own beside a word, for the list of what the bed shows.
  function mark(state) {
    const c = document.createElement("canvas"); c.className = "bed-mark"; c.setAttribute("aria-hidden", "true"); GLASS.keep(c, 32, 60);
    whenReady(() => { const { g, dpr } = GLASS.fit(c, 32, 60); place(g, state, { x: 15, y: 55, k: 14, wide: 27, dpr, seed: .32, grow: state === "growing" ? .6 : 1 }); });
    return c;
  }
  // ---------- a folder being read ----------
  // A row of earth across the page: what has been read stands in it as flowers, and once all of them are open the reading
  // is done. to(u) says how far it is, 0 to 1; the plants follow by the clock.
  function filling(box, parts) {
    const c = document.createElement("canvas"); c.className = "bed-filling"; c.setAttribute("aria-hidden", "true"); box.append(c);
    let want = 0, have = 0, last = 0, on = false;
    const H = 132, paintRow = () => {
      const W = box.clientWidth; if (!W) return;
      const n = Math.max(6, Math.min(parts, Math.floor(W / 34), 60)), w = W / n, k = Math.min(30, w * .62), { g, dpr } = GLASS.fit(c, W, H);
      for (let i = 0; i < n; i++) place(g, "open", { x: (i + .5) * w, y: H - 20, k, wide: Math.min(w * 1.04, 52), dpr, seed: GLASS.seedOf("part" + i), grow: Math.max(0, Math.min(1, (have * (n + 2) - i) / 2)) });
    };
    const tick = now => {
      if (!c.isConnected) { on = false; return; }
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      have = still() ? want : Math.min(want, have + Math.max((want - have) * (1 - Math.exp(-dt * 7)), dt * .05));
      paintRow();
      if (have < want) window.requestAnimationFrame(tick); else on = false;
    };
    whenReady(paintRow);
    return { to: u => { want = Math.max(want, Math.min(1, u)); if (on) return; on = true; last = window.performance.now(); whenReady(() => window.requestAnimationFrame(tick)); } };
  }
  const redraw = () => { for (const box of document.querySelectorAll(".nursery")) if (box.bed && box.bed.at) whenReady(() => paint(box, window.performance.now() + 9e6, .05)); };
  // On paper, and on the screen again after it: every bed finds its places anew and stands there at once, since no frame is drawn while a page prints.
  const relay = () => { for (const box of document.querySelectorAll(".nursery")) if (box.bed) { lay(box); if (box.bed.at) whenReady(() => paint(box, window.performance.now() + 9e6, .05)); } };
  return { bed, mark, redraw, relay, filling, STATES };
})();
