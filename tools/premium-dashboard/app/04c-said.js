// What was said, set the way it was meant to look: bold words, lists, tables, code and formulas instead of their marks.
// said.js reads the text; here it becomes a page. A text without marks stays one piece of words, exactly as recorded, and a reader can
// always ask for the marks (st.asWritten). Formulas are MathML, which the browser sets by itself.
"use strict";
/* global el, st, t */
/* exported SAID, saidLong, plainSaid, saidBody, saidHasMarks */
const SAID = globalThis.ObservatorySaid;
const said = l => SAID.plain(String(l.text ?? "").trim(), { light: l.role === "student" });
// The words of a line in one run, for a slip, a list or a picture.
const plainSaid = l => said(l).replace(/\n{2,}/gu, "\n");
const saidHasMarks = l => typeof l.text === "string" && !SAID.read(l.text, { light: l.role === "student" }).plain;

const MATH_NS = "http://www.w3.org/1998/Math/MathML";
// Roots and tall brackets are drawn by the page (look.css): browsers draw them only with a mathematics face, which not
// every machine has.
const FENCED = { "(": "round", ")": "round", "[": "square", "]": "square", "|": "bar", "{": "curly" };
const drawnFence = ({ fence: [a, b], ...x }) => {
  const glyph = s => (s && !FENCED[s] ? [{ tag: "mo", text: s }] : []);
  return { ...x, cls: ["fenced", FENCED[a] ? "l-" + FENCED[a] : "", FENCED[b] && b !== "{" ? "r-" + FENCED[b] : ""].filter(Boolean).join(" "), kids: [...glyph(a), ...x.kids, ...glyph(b)] };
};
const drawnRoot = x => {
  const root = { tag: "mrow", cls: "root", kids: [x.kids[0]] };
  return x.tag === "msqrt" ? root : { tag: "mrow", kids: [{ tag: "mpadded", attrs: { voffset: ".55em", height: "0" }, kids: [{ tag: "mrow", cls: "root-n", kids: [x.kids[1]] }] }, root] };
};
function mathNode(node) {
  const x = node.tag === "msqrt" || node.tag === "mroot" ? drawnRoot(node) : node.fence ? drawnFence(node) : node;
  const m = document.createElementNS(MATH_NS, x.tag);
  if (x.cls) m.setAttribute("class", x.cls);
  for (const [k, v] of Object.entries(x.attrs || {})) m.setAttribute(k, v);
  if (x.text != null) m.textContent = x.text; else m.append(...x.kids.map(mathNode));
  return m;
}
// text with its marks: [{ a, b, cls }] are places in the text as it was recorded (a search hit, a judge's quote).
// A Chinese character takes the room of two letters.
const saidLong = (text, n) => text.length + (text.match(/[\u3040-\uffef]/gu) || []).length > n;
// Places that lie over one another (a word found inside words that were quoted), as places side by side.
const layered = marks => {
  const at = [...new Set(marks.flatMap(m => [m.a, m.b]))].sort((a, b) => a - b);
  return at.slice(1).flatMap((b, i) => { const on = marks.filter(m => m.a <= at[i] && m.b >= b); return on.length ? [{ a: at[i], b, cls: on.map(m => m.cls).filter(Boolean).join(" ") }] : []; });
};
// near: of a long text only what the marks touch, with "…" for the rest.
function saidBody(text, { light = false, marks: asked = [], near = false } = {}) {
  const marks = layered(asked), got = SAID.read(text, { light }), { src, tree } = got;
  const cut = (a, b) => {
    const out = [];
    let k = a;
    for (const m of marks) {
      const from = Math.max(m.a, k), to = Math.min(m.b, b);
      if (from >= to) continue;
      if (from > k) out.push(src.slice(k, from));
      out.push(el("mark", { class: m.cls || null, text: src.slice(from, to) })); k = to;
    }
    if (k < b) out.push(src.slice(k, b));
    return out;
  };
  const touched = n => (Array.isArray(n) ? n.some(touched) : n.a != null ? marks.some(m => m.a < n.b && m.b > n.a) : [n.kids, n.raw, n.lines, n.items, n.head, n.rows].some(x => !!x && touched(x)));
  const short = near && marks.length && saidLong(src, 420);
  // What stands right before it stays too where it is short (the heading, the sentence that led there); of a list and of plain
  // words, what comes right after as well.
  const size = n => (Array.isArray(n) ? n.reduce((k, x) => k + size(x), 0) : n.a != null ? n.b - n.a : [n.kids, n.raw, n.lines, n.items, n.head, n.rows].reduce((k, x) => k + (x ? size(x) : 0), 0));
  const around = (list, both, inside) => {
    const on = list.map(touched), keep = on.map((x, i) => x || (size(list[i]) < 160 && (on[i + 1] || (both && on[i - 1]))));
    return list.flatMap((b, i) => (keep[i] ? [b.items ? { ...b, items: around(b.items, true, true) } : b] : inside || (i && !keep[i - 1]) ? [] : [{ t: "skip" }]));
  };
  if (got.plain || st.asWritten) return { set: false, nodes: short ? around(SAID.sentences(src), true).flatMap(b => (b.t ? ["… "] : cut(b.a, b.b))) : cut(0, src.length) };
  const TAG = { b: "strong", i: "em", del: "del", c: "code" };
  const line = kids => kids.flatMap((k, i) => {
    if (k.t === "s") {
      // A formula on a line of its own needs no space or line end around it.
      let { a, b } = k;
      if (kids[i - 1] && kids[i - 1].display) while (a < b && /\s/u.test(src[a])) a++;
      if (kids[i + 1] && kids[i + 1].display) while (b > a && /\s/u.test(src[b - 1])) b--;
      return cut(a, b);
    }
    if (k.t === "br") return [el("br")];
    if (k.t !== "m") return [el(TAG[k.t], { class: k.t === "c" ? "said-code" : null }, line(k.kids))];
    // A formula with something in it that is not known here stays as it was written.
    if (!k.tree) return [el("span", { class: "said-tex" }, line(k.raw))];
    const m = document.createElementNS(MATH_NS, "math"), a = k.raw[0].a, b = k.raw.at(-1).b;
    if (k.display) m.setAttribute("display", "block");
    m.setAttribute("alttext", k.tex.trim());
    m.setAttribute("aria-label", SAID.texPlain(k.tree).replace(/\s+/gu, " ").trim());
    m.append(mathNode(k.tree));
    const on = marks.find(x => x.a < b && x.b > a), box = el(on ? "mark" : "span", { class: (k.display ? "said-eq" : "said-math") + (on && on.cls ? " " + on.cls : "") });
    box.append(m);
    return [box];
  });
  const lang = got.tree.length && /[\u4e00-\u9fff]/u.test(src) ? "zh" : null;
  const block = b => {
    if (b.t === "skip") return el("p", { class: "said-skip", text: "…" });
    if (b.t === "p") return el("p", null, line(b.kids));
    if (b.t === "h") return el("p", { class: "said-head h" + Math.min(4, b.n), role: "heading", "aria-level": String(Math.min(6, b.n + 3)) }, line(b.kids));
    if (b.t === "hr") return el("hr");
    if (b.t === "quote") return el("blockquote", { class: "said-quote" }, b.kids.map(block));
    if (b.t === "code") return el("pre", { class: "said-pre", "data-lang": b.lang }, el("code", null, b.lines.map((l, i) => {
      // A long line goes on two letters in from where it began: a line of code never looks like two.
      const n = /^[ \t]*/u.exec(src.slice(l.a, l.b))[0].replaceAll("\t", "    ").length;
      return el("span", { class: "said-row", style: "--n:" + Math.min(n, 16) }, cut(l.a, l.b), i < b.lines.length - 1 ? "\n" : null);
    })));
    if (b.t === "table") return el("div", { class: "said-table", tabindex: "0", role: "group", "aria-label": t("saidTable") }, el("table", null,
      el("thead", null, el("tr", null, b.head.map((c, i) => el("th", { scope: "col", class: "at-" + b.side[i] }, line(c))))),
      el("tbody", null, b.rows.map(r => el("tr", null, r.map((c, i) => el("td", { class: "at-" + b.side[i] }, line(c))))))));
    const list = el(b.t, null, b.items.map(x => (el("li", { value: x.n == null ? null : String(x.n) }, x.kids.map(block)))));
    return list;
  };
  return { set: true, lang, nodes: (short ? around(tree) : tree).map(block) };
}
