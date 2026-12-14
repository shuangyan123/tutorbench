// OBS-002 prototype: a windowed list. Only the rows on screen (plus a margin) are in the DOM, whatever the count.
// It follows the document's scroll (the recommended layout) or the sheet's own scroll (the comparison mode).
/* global window, document, requestAnimationFrame, cancelAnimationFrame, performance */
"use strict";
(function (root) {
  function VList(opts) {
    const { host, count, rowH = 44, overscan = 8, render, scroller, onRange, label } = opts;
    const box = document.createElement("div");
    box.className = "vlist";
    box.setAttribute("role", "list");
    if (label) box.setAttribute("aria-label", label);
    box.style.height = count * rowH + "px";
    host.append(box);
    const live = new Map();
    let raf = 0, first = -1, last = -1;
    const sc = () => (scroller ? scroller() : window);
    function viewport() {
      const s = sc();
      if (s === window) return { top: 0, height: window.innerHeight };
      const r = s.getBoundingClientRect();
      return { top: r.top, height: r.height };
    }
    function draw() {
      raf = 0;
      const t0 = performance.now();
      const vp = viewport(), r = box.getBoundingClientRect();
      const from = Math.max(0, Math.floor((vp.top - r.top) / rowH) - overscan);
      const to = Math.min(count - 1, Math.ceil((vp.top + vp.height - r.top) / rowH) + overscan);
      if (from === first && to === last) return;
      first = from; last = to;
      for (const [i, n] of live) if (i < from || i > to) { n.remove(); live.delete(i); }
      for (let i = from; i <= to; i++) {
        if (live.has(i)) continue;
        const n = render(i);
        n.style.top = i * rowH + "px";
        n.setAttribute("role", "listitem");
        n.setAttribute("aria-setsize", String(count));
        n.setAttribute("aria-posinset", String(i + 1));
        n.dataset.i = String(i);
        box.append(n);
        live.set(i, n);
      }
      if (onRange) onRange(from, to, performance.now() - t0, live.size);
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const target = sc();
    target.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Arrow keys move between rows; the list renders ahead so the next row exists before it gets focus.
    box.addEventListener("keydown", e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const cur = e.target.closest("[data-i]");
      if (!cur) return;
      const i = Number(cur.dataset.i) + (e.key === "ArrowDown" ? 1 : -1);
      if (i < 0 || i >= count) return;
      e.preventDefault();
      api.reveal(i, true);
    });
    const api = {
      box,
      redraw() { first = last = -1; for (const n of live.values()) n.remove(); live.clear(); draw(); },
      reveal(i, focus) {
        const s = sc(), r = box.getBoundingClientRect(), vp = viewport(), y = r.top + i * rowH;
        const head = 140;
        if (y < vp.top + head || y + rowH > vp.top + vp.height - 20) {
          const delta = y - (vp.top + vp.height / 2);
          if (s === window) window.scrollBy(0, delta); else s.scrollTop += delta;
        }
        draw();
        if (focus) { const n = live.get(i); if (n) n.focus({ preventScroll: true }); }
      },
      destroy() { target.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); if (raf) cancelAnimationFrame(raf); },
      get size() { return live.size; },
    };
    draw();
    return api;
  }
  root.ObsVList = VList;
})(globalThis);
