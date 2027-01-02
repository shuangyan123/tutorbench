// A press in the browser tests, made as a person makes it: on what is seen on the screen and has come to rest. A paper still
// sliding open, or a plate that an answer draws again, is waited for; on a busy machine that takes longer than any fixed pause,
// and a press at a place measured too early lands on whatever still stands there.
/* global document, setTimeout, WB_WAY, window */
import assert from "node:assert/strict";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// A run's end as the page shows it. The page learns first that the run has ended, then reads the rest of the progress file and the
// stop marker, and only then draws: on a busy machine there is time to look in between, at a page that still says the run is going.
export const RUN_SHOWN = `![...document.querySelectorAll(".wb-stop, .wb-attr-running")].some(n => n.getClientRects().length)`;

// what: a selector, or { scope, re } for the button inside scope whose words match re.
export async function pressOn(page, what, { after = 200 } = {}) {
  const byWords = typeof what !== "string";
  const place = () => page.call((q, src) => {
    const n = src === null ? document.querySelector(q) : [...document.querySelectorAll(q + " button")].find(b => new RegExp(src, "u").test(b.textContent.trim()));
    if (!n) return null;
    // Only what is off screen or behind the bar is scrolled to; the rail and the bar are always on screen.
    const bar = document.getElementById("bar"), top = !bar || n.closest("#rail, #bar") ? 0 : bar.getBoundingClientRect().bottom;
    let b = n.getBoundingClientRect();
    // The page on its own way to the next plate (wbGoOn) gets there first, as anyone watching would let it.
    if (typeof WB_WAY === "object" && WB_WAY.id && window.performance.now() < WB_WAY.until) return { x: b.left, y: b.top, seen: false };
    if (b.top < top || b.bottom > window.innerHeight) { n.scrollIntoView({ block: "center" }); b = n.getBoundingClientRect(); }
    const x = b.left + b.width / 2, y = b.top + b.height / 2, there = document.elementFromPoint(x, y);
    return { x, y, seen: !!there && n.contains(there) };
  }, byWords ? what.scope : what, byWords ? what.re.source : null);
  let at = await place();
  for (let i = 0; i < 50; i++) {
    await sleep(60);
    // At rest means the same place after frames have been drawn: a busy machine can measure a moving page twice in one frame.
    await page.drawn();
    const was = at;
    at = await place();
    if (was && at && at.seen && Math.abs(was.x - at.x) < 1 && Math.abs(was.y - at.y) < 1) break;
  }
  assert.ok(at, byWords ? `a button ${what.re} in ${what.scope}` : "on the page: " + what);
  await page.click(at.x, at.y);
  await page.drawn();
  await sleep(after);
}
