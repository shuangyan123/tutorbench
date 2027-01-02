// What was said, read for how it was meant to look: tutors answer in Markdown and TeX, and a student would see bold words,
// lists, tables, code and formulas, not their marks. The pure part: a text in, a tree out; app/04c-said.js draws it.
//
// Every piece of words in the tree is a slice of the text ([a, b)), so a search hit or a judge's quote, found in the text as it was
// recorded, can be marked in what is drawn. Where a mark could be something else (2**3 in code, $5 and $10, 2 * 3 * 4,
// snake_case) it stays as it is, and so does a formula with a command that is not known here. Nothing is ever dropped.
(function (root) {
  "use strict";

  // ---------- TeX ----------
  const GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω", ell: "ℓ", hbar: "ℏ", infty: "∞", partial: "∂", nabla: "∇", emptyset: "∅", varnothing: "∅", degree: "°", angle: "∠", triangle: "△" };
  const SIGNS = { cdot: "⋅", times: "×", div: "÷", pm: "±", mp: "∓", ast: "∗", star: "⋆", circ: "∘", bullet: "•", le: "≤", leq: "≤", leqslant: "≤", ge: "≥", geq: "≥", geqslant: "≥", lt: "<", gt: ">", ne: "≠", neq: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝", ll: "≪", gg: "≫",
    to: "→", rightarrow: "→", longrightarrow: "⟶", Rightarrow: "⇒", Longrightarrow: "⟹", implies: "⟹", leftarrow: "←", gets: "←", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔", iff: "⟺", mapsto: "↦", uparrow: "↑", downarrow: "↓",
    in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖", land: "∧", wedge: "∧", lor: "∨", vee: "∨", neg: "¬", lnot: "¬", forall: "∀", exists: "∃", therefore: "∴", because: "∵", perp: "⊥", parallel: "∥", mid: "∣",
    ldots: "…", dots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", colon: ":", prime: "′", checkmark: "✓", oplus: "⊕", otimes: "⊗" };
  const FENCES = { "{": "{", "}": "}", "|": "‖", langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", lvert: "|", rvert: "|", vert: "|", lVert: "‖", rVert: "‖", Vert: "‖", lbrace: "{", rbrace: "}" };
  const BIG = { sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮", bigcup: "⋃", bigcap: "⋂" };
  const NAMES = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "log", "ln", "lg", "exp", "lim", "max", "min", "sup", "inf", "det", "gcd", "dim", "ker", "arg", "deg", "Pr"]);
  const UNDER = new Set(["lim", "max", "min", "sup", "inf", "det", "gcd", "Pr"]);
  const SPACES = { ",": .167, ":": .222, ">": .222, ";": .278, " ": .3, quad: 1, qquad: 2, enspace: .5, thinspace: .167 };
  const IGNORED = new Set(["displaystyle", "textstyle", "scriptstyle", "limits", "nolimits", "!", "nonumber", "notag", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "Biggl", "Biggr", "mathstrut", "hfill"]);
  const FACES = { mathbf: "bold", boldsymbol: "bold", bm: "bold", mathit: "italic", mathrm: "roman", mathsf: "roman", mathtt: "mono", mathcal: "script", mathscr: "script", mathbb: "open", mathfrak: "roman" };
  const OPEN = { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ", E: "𝔼" };
  const TABLES = { matrix: ["", ""], smallmatrix: ["", ""], pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], cases: ["{", ""], array: ["", ""], aligned: ["", ""], align: ["", ""], "align*": ["", ""], split: ["", ""], gathered: ["", ""], gather: ["", ""], "gather*": ["", ""], "equation": ["", ""], "equation*": ["", ""] };
  class Unknown extends Error {}
  const n = (tag, kids, more) => ({ tag, kids: kids || [], ...more }), leaf = (tag, text, more) => ({ tag, text, ...more });

  // One formula as a tree of MathML elements ({ tag, text | kids, attrs, cls }), or null when it holds something not known here.
  function tex(source) {
    const s = String(source);
    let i = 0, deep = 0;
    const fail = why => { throw new Unknown(why); };
    const space = () => { while (i < s.length && /\s/u.test(s[i])) i++; };
    const command = () => { const m = /^\\([A-Za-z]+\*?|[^A-Za-z])/u.exec(s.slice(i, i + 40)); return m ? m[1] : null; };
    // {…} read as letters: names, text and units keep their spaces.
    const words = () => {
      space();
      if (s[i] !== "{") { const c = s[i++]; return c === undefined ? fail("end") : c; }
      let depth = 0; const from = i + 1;
      for (; i < s.length; i++) {
        if (s[i] === "\\") { i++; continue; }
        if (s[i] === "{") depth++; else if (s[i] === "}" && !--depth) { i++; return s.slice(from, i - 1).replace(/\\([%$#&_{} ])/gu, "$1").replace(/[{}$]/gu, ""); }
      }
      return fail("open brace");
    };
    const argument = () => {
      space();
      if (i >= s.length) fail("end");
      if (s[i] === "{") { i++; const r = row("}"); i++; return r; }
      if (/\d/u.test(s[i])) return leaf("mn", s[i++]);
      return atom() || fail("argument");
    };
    const fence = () => { space(); const c = command(); if (c) { i += c.length + 1; return FENCES[c] || SIGNS[c] || fail(c); } const x = s[i++]; return x === "." ? "" : /[()[\]|/<>]/u.test(x || "") ? ({ "<": "⟨", ">": "⟩" }[x] || x) : fail("fence"); };
    const mark = (text, more) => leaf("mo", text, more), stiff = { attrs: { stretchy: "false" } };
    const over = (kid, sign) => n("mover", [kid, mark(sign, stiff)], { attrs: { accent: "true" } });
    function table(name) {
      const [left, right] = TABLES[name] || fail(name), rows = [[]];
      let cols = "";
      if (name === "array") { space(); if (s[i] === "{") cols = words().replace(/[^lcr]/gu, ""); }
      for (;;) {
        rows.at(-1).push(row("cell"));
        if (s[i] === "&") { i++; continue; }
        const c = command();
        if (c === "\\") { i += 2; space(); if (s[i] === "[") { const to = s.indexOf("]", i); if (to > 0) i = to + 1; } rows.push([]); continue; }
        if (c === "end") { i += 4; if (words() !== name) fail("end of " + name); break; }
        fail("table");
      }
      if (rows.length > 1 && rows.at(-1).length === 1 && !rows.at(-1)[0].kids.length) rows.pop();
      const side = k => (cols ? { l: "left", c: "center", r: "right" }[cols[k]] || "center" : /^(?:align|split)/u.test(name) ? (k % 2 ? "left" : "right") : name === "cases" ? "left" : "center");
      const t = n("mtable", rows.map(r => n("mtr", r.map((c, k) => n("mtd", [c], { cls: "at-" + side(k) })))), { cls: "said-" + (/^(?:align|split|gather|equation)/u.test(name) ? "lines" : "grid") });
      return left || right ? n("mrow", [t], { fence: [left, right] }) : t;
    }
    // One thing: a letter, a number, a sign, a group or a command with what it takes. Null when it leaves nothing behind.
    function atom() {
      const c = s[i];
      if (c === "{") { i++; const r = row("}"); i++; return r.tag === "mo" ? { ...r, attrs: { ...r.attrs, lspace: "0", rspace: "0" } } : r; }
      const num = /^(?:\d{1,3}(?:,\d{3})+(?![\d,])|\d+(?:\.\d+)?|\.\d+)/u.exec(s.slice(i, i + 40));
      if (num) { i += num[0].length; return leaf("mn", num[0]); }
      if (c === "\\") {
        const name = command();
        if (!name) fail("backslash");
        i += name.length + 1;
        if (Object.hasOwn(GREEK, name)) return leaf("mi", GREEK[name], /^[A-Z]/u.test(name) || !/^\p{Ll}$/u.test(GREEK[name]) ? { cls: "up" } : {});
        if (Object.hasOwn(SIGNS, name)) return mark(SIGNS[name], /^[\u2190-\u21ff\u27f0-\u27ff]$/u.test(SIGNS[name]) ? stiff : {});
        if (Object.hasOwn(BIG, name)) return mark(BIG[name], { big: !/int$/u.test(name), cls: "sum", attrs: { largeop: "false", stretchy: "false" } });
        if (NAMES.has(name)) return leaf("mi", name, { cls: "up", name: true, big: UNDER.has(name) });
        if (Object.hasOwn(SPACES, name)) return n("mspace", [], { attrs: { width: SPACES[name] + "em" } });
        if (IGNORED.has(name)) return null;
        if (/^[%$#&_]$/u.test(name)) return leaf("mi", name, { cls: "up" });
        if (Object.hasOwn(FENCES, name)) return mark(FENCES[name], stiff);
        if (/^[dt]?frac$/u.test(name) || name === "cfrac") return n("mfrac", [argument(), argument()]);
        if (/^[dt]?binom$/u.test(name)) return n("mrow", [n("mfrac", [argument(), argument()], { attrs: { linethickness: "0" } })], { fence: ["(", ")"] });
        if (name === "sqrt") { space(); if (s[i] !== "[") return n("msqrt", [argument()]); i++; const k = row("]"); i++; return n("mroot", [argument(), k]); }
        if (/^(?:text|textrm|textnormal|mbox|textsf|textit|textbf|texttt)$/u.test(name)) return leaf("mtext", words(), name === "textbf" ? { cls: "bold" } : {});
        if (name === "operatorname" || name === "operatorname*") return leaf("mi", words(), { cls: "up", name: true });
        if (Object.hasOwn(FACES, name)) {
          const face = FACES[name];
          if (face === "roman" || face === "mono") return leaf("mi", words(), { cls: face === "mono" ? "mono" : "up" });
          if (face === "open") return leaf("mi", [...words()].map(x => OPEN[x] || x).join(""), { cls: "up" });
          return n("mrow", [argument()], { cls: face });
        }
        if (name === "overline" || name === "bar") return n("mrow", [argument()], { cls: "over" });
        if (name === "hat" || name === "widehat") return over(argument(), "^");
        if (name === "tilde" || name === "widetilde") return over(argument(), "~");
        if (name === "vec" || name === "overrightarrow") return over(argument(), "→");
        if (name === "dot") return over(argument(), "˙");
        if (name === "ddot") return over(argument(), "¨");
        if (name === "underline" || name === "boxed" || name === "fbox" || name === "cancel" || name === "bcancel") return n("mrow", [argument()], { cls: { underline: "under", boxed: "boxed", fbox: "boxed" }[name] || "cancel" });
        if (name === "overbrace" || name === "underbrace") return n("mrow", [argument()], { cls: name, big: true });
        if (name === "overset" || name === "stackrel") { const top = argument(); return n("mover", [argument(), top]); }
        if (name === "underset") { const low = argument(); return n("munder", [argument(), low]); }
        if (name === "xrightarrow" || name === "xleftarrow") return n("mover", [mark(name === "xrightarrow" ? "⟶" : "⟵", stiff), argument()]);
        if (name === "left") { const a = fence(), r = row("right"); i += 6; const b = fence(); return n("mrow", r.kids, { fence: [a, b] }); }
        if (name === "middle") return mark(fence());
        if (name === "color" || name === "textcolor") { words(); space(); return name === "color" && s[i] !== "{" ? null : argument(); }
        if (name === "begin") return table(words());
        if (name === "not") { space(); const x = atom(); return x && x.tag === "mo" ? mark(x.text + "\u0338") : fail("not"); }
        if (name === "pmod") return n("mrow", [mark("(", stiff), leaf("mi", "mod", { cls: "up", name: true }), n("mspace", [], { attrs: { width: ".3em" } }), argument(), mark(")", stiff)]);
        if (name === "bmod" || name === "mod") return mark("mod", { attrs: { lspace: ".25em", rspace: ".25em" } });
        return fail(name);
      }
      const ch = String.fromCodePoint(s.codePointAt(i));
      i += ch.length;
      if (/^[A-Za-z\u0370-\u03ff]$/u.test(ch)) return leaf("mi", ch);
      if (/^[-+=<>*/:;,.!?|()[\]~@\u2190-\u22ff\u00d7\u00f7\u00b1\u2026]$/u.test(ch)) return ch === "~" ? n("mspace", [], { attrs: { width: ".3em" } }) : mark(ch === "-" ? "\u2212" : ch, /[()[\]|/]/u.test(ch) ? stiff : {});
      if (/^[\u00b0%\u2032]$/u.test(ch)) return leaf("mi", ch, { cls: "up" });
      if (/^[\u0080-\u{10ffff}]$/u.test(ch)) { let t = ch; while (i < s.length && /[\u2e80-\u9fff\u3000-\u303f\uff00-\uffef]/u.test(s[i])) t += s[i++]; return leaf("mtext", t); }
      return fail(ch);
    }
    // What stands in a row up to its end; signs above and below go to what they stand by.
    function row(until) {
      if (++deep > 40) fail("depth");
      const kids = [];
      for (;;) {
        space();
        if (i >= s.length) { if (until) fail("missing " + until); break; }
        if (until === "}" && s[i] === "}") break;
        if (until === "]" && s[i] === "]") break;
        if (s[i] === "&" || s[i] === "}") { if (until === "cell" && s[i] === "&") break; fail(s[i]); }
        const c = command();
        if (until === "right" && c === "right") break;
        if (until === "cell" && (c === "\\" || c === "end")) break;
        if (c === "\\" && !until) { i += 2; kids.push(n("mspace", [], { attrs: { linebreak: "newline" }, line: true })); continue; }
        if (c === "right" || c === "end" || c === "\\") fail(c);
        if (c === "hline") { i += 6; continue; }
        let x = s[i] === "^" || s[i] === "_" || s[i] === "'" ? n("mrow") : atom();
        if (!x) continue;
        let up = null, low = null, primes = "";
        for (;;) {
          space();
          if (s[i] === "'") { primes += "′"; i++; } else if (s[i] === "^" && !up) { i++; up = argument(); } else if (s[i] === "_" && !low) { i++; low = argument(); } else if (/^\\(?:no)?limits(?![A-Za-z])/u.test(s.slice(i, i + 12))) i += command().length + 1; else break;
        }
        if (primes) { const p = leaf("mo", primes, { attrs: { lspace: ".12em", rspace: "0" } }); up = up ? n("mrow", [p, up]) : p; }
        const named = x.name;
        if (up || low) { const u = x.big; x = n((u ? ["munder", "mover", "munderover"] : ["msub", "msup", "msubsup"])[up && low ? 2 : up ? 1 : 0], [x, low, up].filter(Boolean)); }
        const before = kids.at(-1);
        // −3, = −3, (−3: a sign that belongs to what follows stands close to it.
        if (x.tag === "mo" && /^[\u2212+\u00b1]$/u.test(x.text) && (!before || (before.tag === "mo" && !/^[)\]!\u2032\u2026|}]/u.test(before.text)))) x = { ...x, attrs: { ...x.attrs, form: "prefix" } };
        // sin x, 2 sin x: a name keeps a little room from what it is taken of, and from what stands before it.
        if (before && (before.named ? !(x.tag === "mo" || x.tag === "mspace") : named && !["mo", "mspace"].includes(before.tag))) kids.push(n("mspace", [], { attrs: { width: ".167em" } }));
        kids.push(named ? { ...x, named: true } : x);
      }
      deep--;
      return kids.length === 1 && until !== "right" ? kids[0] : n("mrow", kids);
    }
    try { const r = row(null); return r.kids && !r.kids.length && r.tag === "mrow" ? null : r; } catch (e) { if (e instanceof Unknown) return null; throw e; }
  }
  // A formula in a line of plain words: h/tan θ, x², √(b² − 4ac).
  const HIGH = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", n: "ⁿ", "−": "⁻", "′": "′", "°": "°", "∘": "°" }, LOW = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉" };
  function texPlain(x) {
    if (x.attrs && x.attrs.lspace === "0") return x.text;
    if (x.text != null) return x.tag === "mo" && !(x.attrs && x.attrs.form) && /^[=<>≤≥≠≈≡→⇒⟹⇔+−±×÷∈]$/u.test(x.text) ? " " + x.text + " " : x.tag === "mo" && x.text === "," ? ", " : x.text;
    if (x.fence) return x.fence[0] + texPlain({ ...x, fence: null }).trim().replace(/;$/u, "") + x.fence[1];
    const after = x.kids[0] && x.kids[0].cls === "sum" ? " " : "";
    const k = x.kids.map(texPlain), one = (y, i) => (/^[\p{L}\p{N}.²³]*$/u.test(y.trim()) || (x.kids[i].tag === "msqrt") ? y.trim() : "(" + y.trim() + ")");
    const small = (y, set, sign) => { const z = y.trim(); return z && [...z].every(c => set[c]) ? [...z].map(c => set[c]).join("") : sign + one(z, 1); };
    if (x.tag === "mfrac") return one(k[0], 0) + "/" + (/^(?:[\d.]+|\p{L}[²³]?|√\S*)$/u.test(k[1].trim()) ? k[1].trim() : "(" + k[1].trim() + ")");
    if (x.tag === "msqrt") return "√" + (/^[\p{L}\p{N}]$/u.test(k[0].trim()) ? k[0].trim() : "(" + k.join("").trim() + ")");
    if (x.tag === "mroot") return small(k[1], HIGH, "") + "√(" + k[0].trim() + ")";
    if (x.tag === "msup" || (x.tag === "mover" && !x.attrs)) return k[0] + small(k[1], HIGH, "^");
    if (x.tag === "msub" || x.tag === "munder") return k[0] + small(k[1], LOW, "_") + after;
    if (x.tag === "msubsup" || x.tag === "munderover") return k[0] + small(k[1], LOW, "_") + small(k[2], HIGH, "^") + after;
    if (x.tag === "mover") return k[0];
    if (x.tag === "mspace") return " ";
    if (x.tag === "mtr") return k.join(" ").trim() + "; ";
    return k.join("");
  }

  // ---------- Markdown ----------
  const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/u, DEEP = 12, HEAD = /^ {0,3}(#{1,6})\s+(?=\S)/u, RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/u, QUOTE = /^ {0,3}>\s?/u;
  const ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])(\s+)(?=\S)/u, SEP = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/u;
  // light: a student types as it comes (a # may open a comment of pasted code, a dash may be a minus), so only code, formulas and bold are read.
  function read(text, { light = false } = {}) {
    const src = String(text ?? "");
    const lines = [];
    for (let a = 0; ;) { let b = src.indexOf("\n", a); if (b < 0) b = src.length; lines.push({ a, b: b > a && src[b - 1] === "\r" ? b - 1 : b }); if (b === src.length) break; a = b + 1; }
    const say = l => src.slice(l.a, l.b), blank = l => !say(l).trim(), indent = l => /^\s*/u.exec(say(l))[0].length;

    // Words of some lines, which may have lost their marks at the left: a string of their own, and where each letter of it stands in the text.
    function inline(ls) {
      const v = ls.map(say).join("\n"), starts = [];
      let at = 0;
      for (const l of ls) { starts.push(at); at += l.b - l.a + 1; }
      const slices = (x, y, tag) => {
        const out = [];
        for (let k = 0; k < ls.length; k++) {
          const from = Math.max(x, starts[k]), end = Math.min(y, starts[k] + (ls[k].b - ls[k].a) + (k < ls.length - 1 ? 1 : 0));
          if (from >= end) continue;
          const a = ls[k].a + from - starts[k], b = a + end - from, last = out.at(-1);
          // A line end (and the return before it) belongs to the line it ends.
          if (last && last.b === a) last.b = b; else out.push({ t: tag || "s", a, b });
        }
        return out;
      };
      const signs = (i, y) => { let k = i; while (k < y && v[k] === v[i]) k++; return k - i; };
      const word = c => c !== undefined && /[A-Za-z0-9_]/u.test(c);
      function part(x, y, depth = 0) {
        const out = [], dead = new Set();     // marks looked for once up to the end and not found: they are not looked for again
        let i = x, from = x;
        const flush = to => { if (to > from) out.push(...slices(from, to)); };
        const put = (node, to) => { flush(i); out.push(...(Array.isArray(node) ? node : [node])); i = from = to; };
        while (i < y) {
          const c = v[i], next = v[i + 1];
          if (c === "\\" && (next === "(" || next === "[")) {
            const to = dead.has(next) ? -1 : v.indexOf(next === "(" ? "\\)" : "\\]", i + 2);
            if (to < 0 || to >= y) dead.add(next);
            else { put({ t: "m", display: next === "[", tex: v.slice(i + 2, to), tree: tex(v.slice(i + 2, to)), raw: slices(i, to + 2) }, to + 2); continue; }
          } else if (c === "\\" && next !== undefined && /[*_`$#|~>]/u.test(next) && i + 1 < y) { flush(i); from = i + 1; i += 2; continue; }
          if (c === "`") {
            const run = signs(i, y);
            let to = dead.has("`" + run) ? y : i + run;
            for (; to < y; to++) if (v[to] === "`") { const r = signs(to, y); if (r === run) break; to += r - 1; }
            if (to < y && to > i + run) { const pad = v[i + run] === " " && v[to - 1] === " " && to - i - run > 2 ? 1 : 0; put({ t: "c", kids: slices(i + run + pad, to - pad) }, to + run); continue; }
            if (to >= y) dead.add("`" + run);
            i += run; continue;
          }
          if (c === "$" && !word(v[i - 1])) {
            const two = next === "$", k = i + (two ? 2 : 1);
            let to = v.indexOf(two ? "$$" : "$", k);
            while (!two && to > 0 && v[to - 1] === "\\") to = v.indexOf("$", to + 1);
            const body = to > k && to < y ? v.slice(k, to) : "";
            // $5 and $10 are prices: a formula begins and ends at its marks, on one line, and is not made of words.
            const formula = two ? body.trim() : body && !/^\s|\s$|\n/u.test(body) && !/\d/u.test(v[to + 1] || "") && (body.includes("\\") || !/[A-Za-z]{2,}\s+[A-Za-z]{2,}/u.test(body));
            if (formula) { put({ t: "m", display: two, tex: body, tree: tex(body), raw: slices(i, to + (two ? 2 : 1)) }, to + (two ? 2 : 1)); continue; }
            if (two) { i += 2; continue; }
          }
          if (c === "*" || c === "~" || (c === "_" && !light)) {
            const run = signs(i, y), mark = c === "*" ? { 1: "i", 2: "b", 3: "bi" }[run] : c === "~" ? { 2: "del" }[run] : { 1: "i" }[run];
            const open = mark && depth < DEEP && !(light && mark === "i") && !/\s/u.test(v[i + run] || " ") && !(v[i - 1] !== undefined && i > 0 && /[A-Za-z0-9_)\]]/u.test(v[i - 1]));
            let to = -1;
            if (open && !dead.has(c + run)) for (let j = i + run; j < y; j++) {
              if (v[j] === "`") { const r = signs(j, y), end = v.indexOf("`".repeat(r), j + r); if (end > 0 && end < y) { j = end + r - 1; continue; } }
              if (v[j] === "\n" && run === 1) break;
              if (v[j] !== c) continue;
              const r = signs(j, y);
              // **a *b*** closes both; otherwise a mark closes with as many signs as it opened.
              if ((r === run || (run === 2 && r === 3)) && !/\s/u.test(v[j - 1]) && !word(v[j + r])) { to = r === 3 && run === 2 ? j + 1 : j; break; }
              j += r - 1;
            }
            if (open && to < 0 && run > 1) dead.add(c + run);
            const inside = to > 0 ? v.slice(i + run, to) : "";
            if (inside && (run !== 1 || /\p{L}/u.test(inside))) { const kids = part(i + run, to, depth + 1); put(mark === "bi" ? { t: "b", kids: [{ t: "i", kids }] } : { t: mark, kids }, to + run); continue; }
            i += run; continue;
          }
          if (c === "<") { const br = /^<br\s*\/?>/iu.exec(v.slice(i, i + 8)); if (br) { put({ t: "br" }, i + br[0].length); continue; } }
          i++;
        }
        flush(y);
        return out;
      }
      return part(0, v.length);
    }
    // $$ or \[ alone at the start of a line opens a formula that may go over several lines.
    const opensFormula = l => { const m = /^\s*(\$\$|\\\[)/u.exec(say(l)); if (!m) return null; const end = m[1] === "$$" ? "$$" : "\\]"; return say(l).indexOf(end, m[0].length) < 0 ? end : null; };
    const cells = l => {
      const s = say(l), out = [];
      let a = /^\s*\|?/u.exec(s)[0].length, code = false;
      const end = /\|\s*$/u.test(s) && !/\\\|\s*$/u.test(s) ? s.lastIndexOf("|") : s.length;
      for (let i = a; i <= end; i++) {
        if (s[i] === "`") code = !code;
        if (i < end && (s[i] !== "|" || code || s[i - 1] === "\\")) continue;
        const cell = s.slice(a, i), lead = /^\s*/u.exec(cell)[0].length, from = l.a + a + lead;
        out.push({ a: from, b: Math.max(from, l.a + a + cell.trimEnd().length) });
        a = i + 1;
      }
      return out;
    };
    // depth: a quote in a quote in a list; past a dozen the marks are left as they are.
    function blocks(ls, depth = 0) {
      const out = [];
      let words = [];
      const done = () => { if (words.length) out.push({ t: "p", kids: inline(words) }); words = []; };
      for (let i = 0; i < ls.length; i++) {
        const l = ls[i], s = say(l);
        if (blank(l)) { done(); continue; }
        const f = FENCE.exec(s);
        if (f) {
          done();
          const body = [], shift = indent(l);
          let j = i + 1;
          for (; j < ls.length; j++) { const x = say(ls[j]).trim(); if (x.startsWith(f[1]) && !x.slice(f[1].length).replaceAll(f[1][0], "")) break; body.push({ a: ls[j].a + Math.min(shift, indent(ls[j])), b: ls[j].b }); }
          out.push({ t: "code", lang: f[2] || null, lines: body });
          i = j; continue;
        }
        const close = opensFormula(l);
        if (close) {
          const j = ls.findIndex((x, k) => k > i && say(x).includes(close));
          if (j > 0 && j - i < 40) { done(); out.push({ t: "p", kids: inline(ls.slice(i, j + 1)) }); i = j; continue; }
        }
        if (light) { words.push(l); continue; }
        const h = HEAD.exec(s);
        if (h) { done(); const tail = /\s+#+\s*$/u.exec(s); out.push({ t: "h", n: h[1].length, kids: inline([{ a: l.a + h[0].length, b: tail ? l.a + tail.index : l.b }]) }); continue; }
        if (RULE.test(s)) { done(); out.push({ t: "hr" }); continue; }
        if (s.includes("|") && ls[i + 1] && say(ls[i + 1]).includes("-") && SEP.test(say(ls[i + 1])) && cells(ls[i + 1]).length === cells(l).length && (cells(l).length > 1 || /^\s*\|/u.test(s))) {
          done();
          const head = cells(l), side = cells(ls[i + 1]).map(c => { const x = src.slice(c.a, c.b); return x.endsWith(":") ? (x.startsWith(":") ? "center" : "right") : "left"; }), rows = [];
          let j = i + 2;
          for (; j < ls.length && !blank(ls[j]) && say(ls[j]).includes("|"); j++) rows.push(cells(ls[j]).map(c => inline([c])));
          out.push({ t: "table", side, head: head.map(c => inline([c])), rows }); i = j - 1; continue;
        }
        if (depth < DEEP && QUOTE.test(s)) {
          done();
          const inner = []; let j = i;
          for (; j < ls.length && QUOTE.test(say(ls[j])); j++) inner.push({ a: ls[j].a + QUOTE.exec(say(ls[j]))[0].length, b: ls[j].b });
          out.push({ t: "quote", kids: blocks(inner, depth + 1) }); i = j - 1; continue;
        }
        const it = depth < DEEP ? ITEM.exec(s) : null;
        if (it) {
          done();
          const base = it[1].length, numbered = /\d/u.test(it[2]), items = [], same = m => m && Math.abs(m[1].length - base) <= 1 && /\d/u.test(m[2]) === numbered;
          let j = i, m = it;
          while (m) {
            const wide = m[0].length, inner = [{ a: ls[j].a + wide, b: ls[j].b }];
            let gap = false;
            for (j++; j < ls.length; j++) {
              if (blank(ls[j])) { gap = true; continue; }
              if (indent(ls[j]) < base + 2) break;
              if (gap) inner.push({ a: ls[j - 1].b, b: ls[j - 1].b });
              gap = false;
              inner.push({ a: ls[j].a + Math.min(wide, indent(ls[j])), b: ls[j].b });
            }
            items.push({ n: numbered ? Number.parseInt(m[2], 10) : null, kids: blocks(inner, depth + 1) });
            const nextItem = ls[j] ? ITEM.exec(say(ls[j])) : null;
            m = same(nextItem) && !RULE.test(say(ls[j])) ? nextItem : null;
          }
          out.push({ t: numbered ? "ol" : "ul", items }); i = j - 1; continue;
        }
        words.push(l);
      }
      done();
      return out;
    }
    const tree = blocks(lines);
    return { src, tree, plain: tree.every(b => b.t === "p" && b.kids.every(k => k.t === "s")) && !/\\[*_`$#|~>]/u.test(src) };
  }

  // The same as one string without the marks, for a line in a list, a slip or a picture.
  function plain(text, options) {
    const { src, tree, plain: as } = read(text, options);
    if (as) return src;
    const words = kids => kids.map(k => (k.t === "s" ? src.slice(k.a, k.b) : k.t === "br" ? "\n" : k.t === "m" ? (k.tree ? texPlain(k.tree).replace(/\s+/gu, " ").trim() : k.tex.trim()) : words(k.kids))).join("");
    const block = b => (b.t === "p" || b.t === "h" ? words(b.kids) : b.t === "hr" ? "" : b.t === "code" ? b.lines.map(l => src.slice(l.a, l.b)).join("\n") : b.t === "quote" ? all(b.kids)
      : b.t === "table" ? [b.head, ...b.rows].map(r => r.map(words).join(" · ")).join("\n") : b.items.map(x => (x.n == null ? "· " : x.n + ". ") + all(x.kids)).join("\n"));
    const all = list => list.map(block).filter(Boolean).join("\n");
    return all(tree);
  }

  // Where a quote stands in a text, [from, to) as recorded, or null: compared the way Core compares them (src/premium/judge.ts),
  // letters in their plain form and any run of spaces and line ends as one space. A judge writes a list or two lines as one.
  function find(text, quote) {
    const src = String(text ?? ""), want = even(String(quote ?? "")).say.trim();
    if (!want) return null;
    const { say, from, to } = even(src), at = say.indexOf(want);
    return at < 0 ? null : [from[at], to[at + want.length - 1]];
  }
  function even(s) {
    const from = [], to = [];
    let say = "", i = 0;
    for (const c of s) {
      for (const u of c.normalize("NFKC")) {
        const gap = /\s/u.test(u);
        if (gap && say.endsWith(" ")) continue;
        say += gap ? " " : u;
        for (let k = 0; k < (gap ? 1 : u.length); k++) { from.push(i); to.push(i + c.length); }
      }
      i += c.length;
    }
    return { say, from, to };
  }
  // A sentence ends at 。!? or a new line, or at .!? with a space after it. ends(s, i): one has just ended before i.
  const ends = (s, i) => /[\u3002\uff01\uff1f\n]/u.test(s[i - 1] || "") || (/[.!?\u2026]/u.test(s[i - 1] || "") && /\s/u.test(s[i] || " "));
  function sentences(s) {
    const out = [];
    let a = 0, over = false;
    for (let i = 1; i < s.length; i++) {
      if (ends(s, i)) over = true;
      if (over && !/\s/u.test(s[i])) { out.push({ a, b: i }); a = i; over = false; }
    }
    if (s.length) out.push({ a, b: s.length });
    return out;
  }

  root.ObservatorySaid = { read, plain, tex, texPlain, find, ends, sentences };
})(globalThis);
