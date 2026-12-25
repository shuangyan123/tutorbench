// Observatory, part 24 of 24: Buttons, folder picking, drag and drop, and the first render. Loaded last.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DEMO, M, MOTION, VIEWS, WB_TOKEN, applyHash, closeDrawer, deskHour, entriesToFiles, initialHash, loadFiles, loadSample, neApplyHash, openRun, openRunId,
  otherLanguagePath, render, resetNav, scopeReset, slip, spDropFile, spOwnsDrop, st, syncHash, t, tip, workbenchConnect */

// ---------- wiring ----------
$("pick-folder").addEventListener("change", e => {
  const files = [...e.target.files];
  if (!files.length) return;
  const name = (files[0].webkitRelativePath || files[0].name).split("/")[0];
  loadFiles(files, name);
  e.target.value = "";
});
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
    location.href = location.origin + other + location.hash;
    return;
  }
  st.lang = st.lang === "zh" ? "en" : "zh";
  try { localStorage.setItem("premium-dashboard-lang", st.lang); } catch { /* storage unavailable */ }
  const reopen = !$("drawer").hidden ? openRunId : null;
  render();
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
  st.pendingHash = null;
  // A link names the whole state: the filters kept for each dossier and for the other views start again from it.
  scopeReset();
  resetNav();
  const res = applyHash(location.hash);
  if (!res.complete && st.source.kind === "sample") st.pendingHash = location.hash;
  render();
  if (res.open) openRun(res.open.runId, false, res.open.focus);
  else if (!$("drawer").hidden) closeDrawer();
  syncHash();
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

// Every copy of the page starts with nothing loaded, on the ways in (or, served by the local helper, on the workbench,
// which then connects); the synthetic sample is one click away and is fetched only then. The website's copy draws
// itself first and asks for its sample at once.
if (WB_TOKEN) { render(); workbenchConnect(); } else if (DEMO) loadSample(); else render();
