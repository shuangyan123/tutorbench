// Observatory, part 0 of 24: The rail's form, chosen before anything is drawn. Loaded at the very top of <body>, so the
// first paint already has the final layout: a full rail (names and counts) from 1200 px, a folded rail of marks from
// 720 px, a drawer below. The Observatory is a desktop tool (OBS-002 B-1R): a window shared with another app on half a
// screen keeps the folded rail beside the plates rather than turning into the phone layout. From 900 px the person may
// fold or unfold the rail, and the choice is kept; below that only the folded rail leaves the plates their room.
// app/14-shell.js keeps the form in step when the window changes.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* exported RAIL_KEY, RAIL_QUERIES, railMode */

// The person's choice, kept in this browser: "compact" (folded) or "full". Without one, the width decides.
const RAIL_KEY = "premium-dashboard-rail";
// drawer below 720 px; only the folded rail below 900 px; the width's own default below 1200 px.
const RAIL_QUERIES = ["(max-width: 719px)", "(max-width: 899px)", "(max-width: 1199px)"];
function railMode() {
  const matches = q => { try { return window.matchMedia(q).matches; } catch { return false; } };
  if (matches(RAIL_QUERIES[0])) return "drawer";
  if (matches(RAIL_QUERIES[1])) return "compact";
  let pref = null;
  try { pref = localStorage.getItem(RAIL_KEY); } catch { /* storage unavailable */ }
  if (pref === "compact" || pref === "full") return pref;
  return matches(RAIL_QUERIES[2]) ? "compact" : "full";
}
document.documentElement.setAttribute("data-rail", railMode());
document.documentElement.classList.add("bar-one"); // until there is more to say than the data's name (renderStatus, app/14)
