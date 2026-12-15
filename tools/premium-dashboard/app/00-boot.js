// Observatory, part 0 of 15: The rail's form, chosen before anything is drawn. Loaded at the very top of <body>, so the
// first paint already has the final layout: a full rail from 1280 px, a folded rail of marks and full names from 720 px,
// a drawer below. From 1024 px the person may fold or unfold it, and the choice is kept; below that only the folded rail
// leaves the plates their room. app/14-shell.js keeps the form in step when the window changes.
// index.html loads app/00 to app/15 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* exported RAIL_KEY, railMode */

// The person's choice, kept in this browser: "compact" (folded) or "full". Without one, the width decides.
const RAIL_KEY = "premium-dashboard-rail";
function railMode() {
  const matches = q => { try { return window.matchMedia(q).matches; } catch { return false; } };
  if (matches("(max-width: 719px)")) return "drawer";
  if (matches("(max-width: 1023px)")) return "compact";
  let pref = null;
  try { pref = localStorage.getItem(RAIL_KEY); } catch { /* storage unavailable */ }
  if (pref === "compact" || pref === "full") return pref;
  return matches("(max-width: 1279px)") ? "compact" : "full";
}
document.documentElement.setAttribute("data-rail", railMode());
