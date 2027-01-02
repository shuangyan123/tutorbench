// Observatory, part 24 of 24: Buttons, folder picking, drag and drop, and the first render. Loaded last.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, closeDrawer, DEMO, deskHour, entriesToFiles, GLASS, initialHash, loadFiles, loadSample, M, markSeen, MOTION,
  neApplyHash, NOTES_KEY, notesElsewhere, openRun, openRunId, otherLanguagePath, PICKS_KEY, picksElsewhere, readAddress,
  readingAt, readOnAt, render, SEEN, SHELL, slip, spDropFile, spOwnsDrop, st, syncHash, t, tip, VIEWS, WB_TOKEN,
  workbenchConnect */

// ---------- wiring ----------
$("pick-folder").addEventListener("change", e => {
  const files = [...e.target.files];
  if (!files.length) return;
  const name = (files[0].webkitRelativePath || files[0].name).split("/")[0];
  loadFiles(files, name);
  e.target.value = "";
});
// Every button that opens a folder of one's own asks the one hidden input for it. They are buttons, not labels: a label
// is no stop for the Tab key and says nothing to a screen reader.
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-open-folder]"), plate = b && b.closest(".wb-plate");
  if (!b) return;
  // Asked for from a plate of the run: when the folder is read the page comes back to that plate, not to its top.
  SHELL.back = plate ? { view: st.view, id: plate.id } : null;
  $("pick-folder").click();
});
$("pick-folder").addEventListener("cancel", () => { SHELL.back = null; });
const shutPick = slip($("pick-more"), $("pick-menu"));
$("load-sample").addEventListener("click", () => { shutPick(false); loadSample(); });
$("rail-sample").addEventListener("click", loadSample);
$("lang-toggle").addEventListener("click", () => {
  const root = document.documentElement;
  const other = otherLanguagePath(location.pathname, root.getAttribute("data-route-lang"), Number.parseInt(root.getAttribute("data-route-depth") || "", 10));
  if (other) {
    // On the website: the other language is another address. The view and filters (the #hash) go along, and the site
    // remembers the choice for its other pages under its own key.
    try { localStorage.setItem("teachometry-lang", st.lang === "zh" ? "en" : "zh"); } catch { /* storage unavailable */ }
    try { sessionStorage.setItem("observatory-at", JSON.stringify(readingAt())); } catch { /* it opens at its top */ }
    location.href = location.origin + other + location.hash;
    return;
  }
  st.lang = st.lang === "zh" ? "en" : "zh";
  try { localStorage.setItem("premium-dashboard-lang", st.lang); } catch { /* storage unavailable */ }
  const reopen = !$("drawer").hidden ? openRunId : null, at = readingAt();
  render();
  readOnAt(at);
  if (reopen) openRun(reopen, true);
});
$("scrim").addEventListener("click", closeDrawer);
// A link pasted into the address bar, or the back button: show what it names.
window.addEventListener("hashchange", () => {
  if (!st.dataset) {
    st.pendingHash = initialHash();
    const { view: v, params } = M.decodeViewState(location.hash);
    if (VIEWS.includes(v)) st.view = v;
    if (v === "new") neApplyHash(params);
    render();
    return;
  }
  readAddress();
});
// Every click, choice or key can change what is on screen; the address catches up once the handlers have run.
const queueSync = () => setTimeout(syncHash, 0);
for (const type of ["click", "change", "keydown"]) document.addEventListener(type, queueSync);
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!tip.hidden) { tip.hidden = true; return; }
  if (!$("drawer").hidden) closeDrawer();
});
// A folder dragged over the page is carried over the desk and put down on it (look/motion.js); the desk opens onto what
// was read. #drop stays the words for a screen reader and for a browser that has no such movement.
let dragDepth = 0;
// While the new evaluation's spec way in is open (OBS-002 B5-B), a file dropped anywhere is read as the spec, and the
// sheet says so; everywhere else a drop is runs folders, as before.
document.addEventListener("dragenter", e => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) {
    dragDepth++;
    if (dragDepth === 1 || $("drop").hidden) { const sheet = spOwnsDrop(); $("drop").textContent = t(sheet ? "spDropHere" : "dropHere"); $("drop").hidden = false; MOTION.lift({ hour: deskHour(), words: t(sheet ? "dropSheet" : "dropDesk"), note: t(sheet ? "dropSheetNote" : "dropDeskNote"), sheet }); }
  }
});
document.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) { $("drop").hidden = true; MOTION.clearDesk(); } });
document.addEventListener("dragover", e => { e.preventDefault(); MOTION.carry(e.clientX, e.clientY); });
document.addEventListener("drop", async e => {
  e.preventDefault(); dragDepth = 0; $("drop").hidden = true;
  if (spOwnsDrop()) { MOTION.clearDesk(); spDropFile([...(e.dataTransfer.files || [])]); return; }
  const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean), files = [...(e.dataTransfer.files || [])];
  const down = MOTION.lower();
  try {
    if (items.length) await loadFiles(await entriesToFiles(items), items[0].name);
    else if (files.length) await loadFiles(files, files[0].name);
  } finally { const at = await down; MOTION.clearDesk(at); }
});

// Two windows on the same data: what is written in one is read again in the other, so neither writes over it.
window.addEventListener("storage", e => {
  if (!st.dataset) return;
  if (e.key === NOTES_KEY) notesElsewhere();
  else if (e.key === PICKS_KEY) picksElsewhere();
  else if (e.key === SEEN.KEY) { SEEN.again(); if (st.view === "desk") render(); else markSeen(); }
});
// A note still under the pen when the page is closed is kept with what is written so far.
window.addEventListener("pagehide", () => { const n = document.activeElement; if (n && n.matches(".note-line")) n.blur(); });

GLASS.onLost(() => { if (st.dataset) render(); });

// Every copy of the page starts with nothing loaded, on the ways in (or, served by the local helper, on the workbench,
// which then connects); the synthetic sample is one click away and is fetched only then. The website's copy draws
// itself first and asks for its sample at once.
if (WB_TOKEN) { render(); workbenchConnect(); } else if (DEMO) loadSample(); else render();
