// Observatory, part 23 of 23: Buttons, folder picking, drag and drop, and the first render. Loaded last.
// index.html loads app/00 to app/23 in order as classic scripts (file:// pages cannot load modules).
// Their top-level names share the page's global scope, as they did inside the single app.js.
"use strict";
/* global $, DEMO, M, VIEWS, WB_TOKEN, applyHash, closeDrawer, entriesToFiles, initialHash, loadFiles, loadSample, neApplyHash, openRun, openRunId,
  otherLanguagePath, render, resetNav, scopeReset, spDropFile, spOwnsDrop, st, syncHash, t, tip, workbenchConnect */

// ---------- wiring ----------
$("pick-folder").addEventListener("change", e => {
  const files = [...e.target.files];
  if (!files.length) return;
  const name = (files[0].webkitRelativePath || files[0].name).split("/")[0];
  loadFiles(files, name);
  e.target.value = "";
});
$("load-sample").addEventListener("click", loadSample);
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
let dragDepth = 0;
// While the new evaluation's spec way in is open (OBS-002 B5-B), a file dropped anywhere is read as the spec, and the
// sheet says so; everywhere else a drop is runs folders, as before.
document.addEventListener("dragenter", e => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { dragDepth++; $("drop").textContent = t(spOwnsDrop() ? "spDropHere" : "dropHere"); $("drop").hidden = false; }
});
document.addEventListener("dragleave", () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("drop").hidden = true; });
document.addEventListener("dragover", e => e.preventDefault());
document.addEventListener("drop", async e => {
  e.preventDefault(); dragDepth = 0; $("drop").hidden = true;
  if (spOwnsDrop()) { spDropFile([...(e.dataTransfer.files || [])]); return; }
  const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (items.length) { const files = await entriesToFiles(items); loadFiles(files, items[0].name); }
  else if (e.dataTransfer.files.length) loadFiles([...e.dataTransfer.files], e.dataTransfer.files[0].name);
});

// Every copy of the page starts with nothing loaded, on the ways in (or, served by the local helper, on the workbench,
// which then connects); the synthetic sample is one click away and is fetched only then. The website's copy draws
// itself first and asks for its sample at once.
if (WB_TOKEN) { render(); workbenchConnect(); } else if (DEMO) loadSample(); else render();
