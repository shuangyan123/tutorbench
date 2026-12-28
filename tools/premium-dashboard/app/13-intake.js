// Observatory, part 13 of 24: The import summary. After a folder is opened, one line says how many files the browser
// handed over and what became of them: read, not applicable, invalid, duplicate or in conflict, each file in exactly one
// class (locate.js). Details list the files read per evaluation system (never added across systems), the reasons the
// others were not read, and every file by name. It opens by itself when nothing was read, or a file was invalid or in
// conflict. The sample has no files, so it has no summary.
// index.html loads app/00 to app/24 in order as classic scripts (file:// pages cannot load modules).
"use strict";
/* global $, clear, el, st, t */
/* exported intakeWhy, renderIntake */

const INTAKE_CLASSES = ["read", "skipped", "invalid", "duplicate", "conflict"];
const INTAKE_LIST = 200;
const intakeTrouble = x => !x.tally.byClass.read || x.tally.byClass.invalid > 0 || x.tally.byClass.conflict > 0;
const nOf = (n, what) => (st.lang === "zh" ? n + " 个" + (/^[A-Za-z.]/u.test(what) ? " " : "") + what : n + " " + what);
// Why one file is in its class, in a few words.
function intakeWhy(f) {
  if (f.cls === "read") return t("inSys_" + f.system) + " · " + t("inWhat_" + f.what);
  if (f.cls === "skipped") return t("inWhy_" + f.reason);
  if (f.cls === "invalid") return t("inBad_" + (f.reason || "shape")) + (f.detail ? " · " + f.detail : "");
  return t("inCls_" + f.cls) + (f.detail ? " · " + f.detail : "");
}
function intakeFiles(files) {
  const ul = el("ul", { class: "in-files-list" }, files.slice(0, INTAKE_LIST).map(f => el("li", null, el("span", { class: "mono", text: f.path }),
    el("span", { class: "faint", text: " · " + intakeWhy(f) }))));
  if (files.length > INTAKE_LIST) ul.append(el("li", { class: "faint", text: t("inMore", { n: files.length - INTAKE_LIST }) }));
  return el("details", { class: "in-files" }, el("summary", { text: t("inList") }), ul);
}
function renderIntake() {
  const box = clear($("intake"));
  const x = st.intake;
  box.hidden = !x || (!st.dataset && !!x.tally.byClass.read);
  if (box.hidden) return;
  const n = x.tally.byClass, open = st.intakeOpen ?? intakeTrouble(x);
  box.classList.toggle("trouble", intakeTrouble(x));
  const counts = INTAKE_CLASSES.map((c, i) => [i ? " · " : "", el("span", { class: "in-n" + (n[c] ? "" : " zero") + (n[c] && (c === "invalid" || c === "conflict") ? " bad" : ""),
    "data-tip": t("inClsTip_" + c), tabindex: "0" }, el("span", { class: "hint", text: t("inCls_" + c) }), " ", el("b", { text: String(n[c] || 0) }))]);
  box.append(el("div", { class: "in-line" }, el("strong", { text: t("inTitle") }),
    el("span", { class: "hint in-picked", "data-tip": t("inPickedTip"), tabindex: "0", text: t("inPicked", { n: x.tally.total }) }),
    el("span", { class: "in-counts" }, counts.flat()),
    el("button", { type: "button", class: "btn-quiet in-toggle", "aria-expanded": open ? "true" : "false", onclick: () => { st.intakeOpen = !open; renderIntake(); } },
      open ? t("inHide") : t("inDetails"))));
  if (!open) return;
  const rows = el("div", { class: "in-rows" });
  const row = (cls, body) => rows.append(el("div", { class: "in-k" }, t("inCls_" + cls), el("span", { class: "count", text: String(n[cls] || 0) })), el("div", { class: "in-v" }, body));
  const of = cls => x.files.filter(f => f.cls === cls);
  if (!n.read) box.append(el("p", { class: "in-nothing", text: t("inNothing") }));
  if (n.read) {
    const d = st.dataset;
    row("read", [...x.tally.systems.map(s => el("p", { class: "in-sys" }, el("span", { class: "in-sys-name", text: t("inSys_" + s.system) }),
      el("span", null, s.what.map(w => nOf(w.n, t("inWhat_" + w.what))).join(st.lang === "zh" ? "、" : ", "),
        s.system === "premium" ? el("span", { class: "faint", text: " → " + t("inBecomes", { runs: d.runs.length, batches: d.batches.length }) }) : null))),
    intakeFiles(of("read"))]);
  }
  if (n.skipped) {
    row("skipped", [el("p", null, x.tally.reasons.map((r, i) => [i ? (st.lang === "zh" ? "；" : "; ") : "", t("inWhy_" + r.reason) + " " + r.n,
      r.reason === "not-json" && x.tally.extensions.length ? el("span", { class: "faint", text: (st.lang === "zh" ? "（" : " (") + x.tally.extensions.slice(0, 6).map(e => e.ext + " " + e.n).join(" · ")
        + (x.tally.extensions.length > 6 ? " …" : "") + (st.lang === "zh" ? "）" : ")") }) : null]).flat()), intakeFiles(of("skipped"))]);
  }
  for (const cls of ["invalid", "duplicate", "conflict"]) if (n[cls]) row(cls, [el("p", { class: "small muted", text: t("inClsTip_" + cls) }), intakeFiles(of(cls))]);
  box.append(rows);
}
