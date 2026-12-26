// Observatory, the movements between pages (look/): a view that gives way to the next, a dossier's cover that opens on its
// first chapter, and a runs folder that is carried over the desk and put down on it. The page itself is always drawn at once;
// what moves here is a picture over it, so nothing waits for a movement to end. With reduced motion there is none.
"use strict";
/* global GLASS */
/* exported MOTION */
const MOTION = (() => {
  const still = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof document.body.animate !== "function"; } catch { return true; } };
  const root = document.documentElement;
  const EASE = "cubic-bezier(.3, .7, .2, 1)";
  const make = (cls, tag) => { const n = document.createElement(tag || "div"); n.className = cls; n.setAttribute("aria-hidden", "true"); return n; };
  const ended = a => a.finished.catch(() => { /* cancelled: the caller goes on */ });

  // ---------- one view gives way to the next ----------
  // The browser keeps a picture of the view that leaves; the new one comes up over it from its title (look.css, .turning).
  function turn(draw) {
    if (still() || !document.startViewTransition || document.hidden) { draw(); return; }
    root.classList.add("turning");
    const last = document.startViewTransition(() => { draw(); }), start = window.performance.now();
    last.ready.catch(() => { /* cut short before it began */ });
    turning = latest = last;
    last.finished.catch(() => { /* cut short by the next one */ }).then(() => {
      if (turning === last) turning = null;
      // What rises on the new view (look.css, .turning) comes to rest by itself, also when a press has cut the picture short.
      window.setTimeout(() => { if (latest === last) root.classList.remove("turning"); }, Math.max(0, RISE - (window.performance.now() - start)));
    });
  }
  // A leaf turned from the spine, the left edge of the paper: forward the page that leaves swings up and away, back the one
  // before comes down over it (look.css, .leaf-on and .leaf-back).
  function leaf(on, draw) {
    if (still() || !document.startViewTransition || document.hidden || window.innerWidth < 900) { turn(draw); return; }
    const cls = on ? "leaf-on" : "leaf-back";
    root.classList.remove("turning", "leaf-on", "leaf-back"); root.classList.add(cls);
    root.style.setProperty("--spine", document.getElementById("paper").getBoundingClientRect().left + "px");
    const last = document.startViewTransition(() => { draw(); });
    last.ready.catch(() => { /* cut short before it began */ });
    turning = last;
    last.finished.catch(() => { /* cut short by the next one */ }).then(() => { if (turning === last) { turning = null; root.classList.remove(cls); } });
  }
  const RISE = 600;
  let latest = null;
  let turning = null;
  // While the picture stands over the page the browser gives every press to the page's root: what is pictured takes no
  // pointer. So a press ends the movement and goes to what lies under it. Only a first press does: the second one of a
  // double press was meant for the view that has just left.
  let cut = false;
  document.addEventListener("pointerdown", () => { cut = turning !== null; if (turning) turning.skipTransition(); }, true);
  document.addEventListener("click", e => {
    if (!cut || e.target !== root || e.detail !== 1) return;
    cut = false;
    e.stopImmediatePropagation(); // the press is the one below, not also one beside everything (which would close a menu)
    const { clientX, clientY, ctrlKey, metaKey, shiftKey, altKey } = e;
    const reach = tries => {
      const n = document.elementFromPoint(clientX, clientY);
      if (n && n !== root) {
        const holder = n.closest("a[href], button, input, select, textarea, summary, [tabindex]");
        if (holder) holder.focus({ preventScroll: true });
        n.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, view: window, detail: 1, clientX, clientY, ctrlKey, metaKey, shiftKey, altKey }));
      } else if (tries) window.requestAnimationFrame(() => reach(tries - 1));
    };
    reach(6);
  }, true);

  // ---------- a flat board laid onto four corners ----------
  // The matrix that takes a w x h rectangle at the origin to four points [x, y] (from the top left, clockwise).
  function onto(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, det = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
    const m = [x1 - x0 + g * x1, y1 - y0 + g * y1, 0, g, x3 - x0 + k * x3, y3 - y0 + k * y3, 0, k, 0, 0, 1, 0, x0, y0, 0, 1];
    for (let i = 0; i < 4; i++) { m[i] /= w; m[4 + i] /= h; }
    return "matrix3d(" + m.map(x => x.toFixed(8)).join(",") + ")";
  }
  const corners = r => [[r.left, r.top], [r.left + r.width, r.top], [r.left + r.width, r.top + r.height], [r.left, r.top + r.height]];
  const mix = (a, b, t) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t]);

  // ---------- a cover opens ----------
  // The board goes from where it lies (a box or four corners) to the middle of the paper, swings open on its spine, and the
  // sheet under it grows to the page. The page that is left stays as a picture until the sheet covers it (look.css,
  // .opening); the new one is drawn at once below. label: what stands on the board, moved along with it; base: the width of
  // the cover its type is set for, where the board starts from something smaller.
  const BOARD = 290 / 215;
  function openCover(o) {
    if (still()) { o.draw(); return; }
    if (!document.startViewTransition || document.hidden) { o.draw(); swing(o); return; }
    root.classList.remove("turning"); root.classList.add("opening");
    const last = document.startViewTransition(() => { o.draw(); swing(o); });
    last.ready.catch(() => { /* cut short before it began */ });
    turning = last;
    last.finished.catch(() => { /* cut short by the next one */ }).then(() => { if (turning === last) turning = null; root.classList.remove("opening"); });
  }
  function swing({ from, cloth, label, cut, base }) {
    const paper = document.getElementById("paper").getBoundingClientRect(), page = { left: paper.left, top: 0, width: paper.width, height: window.innerHeight };
    const h = Math.min(page.height * .74, page.width * .5 * BOARD, 900), w = h / BOARD, at = { left: page.left + page.width / 2 - w * .5, top: (page.height - h) / 2, width: w, height: h };
    const layer = make("mo-layer"), sheet = make("mo-sheet"), book = make("mo-book"), hinge = make("mo-hinge"), board = make("mo-board"), back = make("mo-back"), shade = make("mo-shade");
    layer.style.setProperty("--board", "url(" + GLASS.BASE + "board-" + cloth + ".webp)");
    if (label) { label.style.zoom = String(w / (base || from.width)); board.append(label); }
    hinge.append(board, back); book.append(hinge); layer.append(sheet, book, shade);
    for (const n of [hinge, sheet]) n.style.cssText += `left:0;top:0;width:${w}px;height:${h}px;transform-origin:0 0`;
    document.body.append(layer);
    const T = 980, one = Array.isArray(from) ? from : corners(from), two = corners(at), steps = 10, go = [];
    for (let i = 0; i <= steps; i++) { const t = i / steps, e = 1 - (1 - t) ** 3; go.push({ transform: onto(w, h, mix(one, two, e)), offset: t * .34 }); }
    const rest = onto(w, h, two);
    // the board
    const clip = cut ? [{ clipPath: `inset(-40px -40px ${cut}% -40px)`, offset: 0 }, { clipPath: "inset(-40px)", offset: .16 }, { clipPath: "inset(-40px)", offset: 1 }] : null;
    if (clip) board.animate(clip, { duration: T, fill: "both" });
    const turnAt = d => `translate(${at.left}px, ${at.top + h / 2}px) perspective(2600px) rotateY(${d}deg) translateY(${-h / 2}px)`;
    hinge.animate([...go, { transform: rest, offset: .34 }], { duration: T, fill: "both" });
    hinge.animate([{ transform: turnAt(0), easing: "cubic-bezier(.45, .05, .3, 1)" }, { transform: turnAt(-168) }], { delay: T * .30, duration: T * .46, fill: "forwards" });
    book.animate([{ opacity: 1 }, { opacity: 0 }], { delay: T * .62, duration: T * .2, fill: "forwards" });
    // the sheet under it: with the board, then out to the page
    const out = [];
    for (let i = 0; i <= steps; i++) { const t = i / steps, e = t * t * (3 - 2 * t); out.push({ transform: onto(w, h, mix(two, corners(page), e)), offset: .44 + t * .38 }); }
    sheet.animate([...go, { transform: rest, offset: .44 }, ...out.slice(1), { transform: onto(w, h, corners(page)), offset: 1 }], { duration: T, fill: "both" });
    sheet.animate([{ opacity: 0 }, { opacity: 0, offset: .28 }, { opacity: 1, offset: .29 }, { opacity: 1 }], { duration: T * .74, fill: "backwards" });
    const fade = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { delay: T * .74, duration: T * .26, fill: "forwards", easing: "ease-out" });
    shade.animate([{ opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .55 }, { opacity: 0, offset: .8 }, { opacity: 0 }], { duration: T, fill: "both" });
    return ended(fade).then(() => layer.remove());
  }

  // ---------- a folder carried over the desk ----------
  // The desk comes up while something is dragged over the page; the folder follows the pointer, and where it is let go it
  // comes down onto the desk. SPOT: the corners of the one dossier on the desk picture, as parts of the picture's size.
  const SPOT = [[.4977, .5417], [.7920, .5625], [.8000, .8486], [.4398, .8167]], PIC = 1760 / 1440;
  let desk = null;
  function lift({ hour, words, note, sheet }) {
    if (desk) return;
    const layer = make("mo-desk"), pic = make("mo-pic", "img"), laid = make("mo-pic mo-laid", "img"), text = make("mo-words"), thing = make(sheet ? "mo-thing mo-slip" : "mo-thing");
    const big = document.createElement("strong"), small = document.createElement("span");
    big.textContent = words; small.textContent = note || ""; text.append(big, small);
    pic.src = GLASS.BASE + "desk-" + hour + "-0.webp"; laid.src = GLASS.BASE + "desk-" + hour + "-1.webp"; pic.alt = laid.alt = "";
    if (!sheet) thing.style.backgroundImage = "url(" + GLASS.BASE + "board-desk.webp)";
    const view = make("mo-view"); view.append(pic, laid); layer.append(view, text, thing);
    document.body.append(layer);
    desk = { layer, view, laid, thing, x: 0, y: 0, tx: 0, ty: 0, vx: 0, lean: 0, on: false, last: 0, frame: 0, sheet: !!sheet };
    if (still()) { thing.remove(); layer.classList.add("still"); }
  }
  function carry(x, y) {
    if (!desk || desk.down) return;
    desk.tx = x; desk.ty = y;
    if (!desk.on) { desk.on = true; desk.x = x; desk.y = y + 40; desk.last = window.performance.now(); desk.thing.classList.add("on"); if (!desk.frame) desk.frame = window.requestAnimationFrame(follow); }
  }
  // The folder hangs a little behind the hand and leans into the way it goes; by the clock, so any screen is as smooth.
  function follow(now) {
    if (!desk || desk.down) return;
    const dt = Math.min(.05, (now - desk.last) / 1000), q = 1 - Math.exp(-dt * 16); desk.last = now;
    const dx = (desk.tx - desk.x) * q; desk.x += dx; desk.y += (desk.ty - desk.y) * q;
    desk.lean += (Math.max(-9, Math.min(9, dx * 1.1)) - 5 - desk.lean) * (1 - Math.exp(-dt * 7));
    desk.thing.style.transform = `translate(${desk.x}px, ${desk.y}px) translate(-50%, -18%) rotate(${desk.lean}deg)`;
    desk.frame = window.requestAnimationFrame(follow);
  }
  // Where the dossier lies on the screen now: the picture fills its box from the middle (object-fit: cover).
  function spot() {
    const r = desk.view.getBoundingClientRect(), s = Math.max(r.width / PIC, r.height), w = s * PIC, x = r.left + (r.width - w) / 2, y = r.top + (r.height - s) * .62;
    return SPOT.map(([a, b]) => [x + a * w, y + b * s]);
  }
  function lower() {
    if (!desk) return Promise.resolve(null);
    const d = desk; d.down = true; window.cancelAnimationFrame(d.frame);
    if (still() || !d.on) return Promise.resolve(null);
    const w = d.thing.offsetWidth, h = d.thing.offsetHeight, a = d.lean * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), ox = d.x, oy = d.y + h * .32;
    const now = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [ox + x * c - y * s, oy + x * s + y * c]), end = spot(), frames = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12, e = t * t * (2.6 - 1.6 * t); frames.push({ transform: onto(w, h, mix(now, end, e)), offset: t }); }
    d.thing.style.transformOrigin = "0 0"; d.thing.style.transform = frames[12].transform; d.thing.classList.add("down");
    const fall = d.thing.animate(frames, { duration: 420 });
    return ended(fall).then(() => { d.layer.classList.add("laid"); return end; });
  }
  // The desk goes: opened (the folder on it opens onto the page), or simply taken away.
  function clearDesk(open) {
    const d = desk; if (!d) return;
    desk = null; window.cancelAnimationFrame(d.frame);
    const gone = () => d.layer.remove();
    if (still()) { gone(); return; }
    if (open) swing({ from: open, cloth: "desk" });
    ended(d.layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: open ? 420 : 200, delay: open ? 60 : 0, fill: "both", easing: EASE })).then(gone);
  }
  return { still, turn, leaf, openCover, lift, carry, lower, clearDesk, held: () => !!desk };
})();
