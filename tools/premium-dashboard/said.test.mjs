// What a tutor wrote in Markdown and TeX, read for how it was meant to look (said.js): the marks become what they stand for,
// whatever only looks like a mark stays as it is, no word is ever lost, and every word keeps its place in the text as recorded.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import test from "node:test";
import "./said.js";

const S = globalThis.ObservatorySaid;
const words = (src, kids) => kids.map(k => (k.t === "s" ? src.slice(k.a, k.b) : k.t === "br" ? "/" : k.t === "m" ? "{" + (k.tree ? S.texPlain(k.tree).replace(/\s+/gu, " ").trim() : "as written") + "}" : `<${k.t}>${words(src, k.kids)}</${k.t}>`)).join("");
const shape = (text, options) => {
  const { src, tree } = S.read(text, options);
  const block = b => (b.t === "p" ? words(src, b.kids) : b.t === "h" ? "h" + b.n + ":" + words(src, b.kids) : b.t === "hr" ? "hr" : b.t === "code" ? { code: b.lang, lines: b.lines.map(l => src.slice(l.a, l.b)) } : b.t === "quote" ? { quote: b.kids.map(block) }
    : b.t === "table" ? { side: b.side.join(" "), rows: [b.head, ...b.rows].map(r => r.map(c => words(src, c))) } : { [b.t]: b.items.map(x => [...(x.n == null ? [] : [x.n]), ...x.kids.map(block)]) });
  return tree.map(block);
};

test("a text without marks is one piece, exactly as recorded", () => {
  for (const text of ["What do you think?", "two\nlines", "a gap\n\nand more", "", "  spaces kept  ", "2 * 3 * 4 and a*b*c", "x**2 + y**2", "__init__ and snake_case_name", "It costs $5 and then $10 more", "between $5-$10", "5 - 3 = 2", "~10 minutes", "unclosed **bold", "a `tick", "#hashtag", "1/2 | 3/4", "f(x) = x^2"]) {
    const got = S.read(text);
    assert.equal(got.plain, true, JSON.stringify(text));
    assert.equal(S.plain(text), text);
  }
});

test("bold, italics, code, headings, rules, lists, quotes and tables", () => {
  assert.deepEqual(shape("The sun is **low**, at a *small angle*."), ["The sun is <b>low</b>, at a <i>small angle</i>."]);
  assert.deepEqual(shape("**重点：**内容，**思路**在这"), ["<b>重点：</b>内容，<b>思路</b>在这"], "a mark beside Chinese closes too");
  assert.deepEqual(shape("***both*** and **with `co**de` in it**"), ["<b><i>both</i></b> and <b>with <c>co**de</c> in it</b>"]);
  assert.deepEqual(shape("### Step 1 ###\nLook.\n\n---\n\nEnd"), ["h3:Step 1", "Look.", "hr", "End"]);
  assert.deepEqual(shape("Try:\n- one\n- two\n  - inner\n\nNow?"), ["Try:", { ul: [["one"], ["two", { ul: [["inner"]] }]] }, "Now?"]);
  assert.deepEqual(shape("1. **A**:\n   more\n\n2. B\n5. C"), [{ ol: [[1, "<b>A</b>:\nmore"], [2, "B"], [5, "C"]] }], "numbers stay the tutor's own");
  assert.deepEqual(shape("> far\n> **away**\n\nyes"), [{ quote: ["far\n<b>away</b>"] }, "yes"]);
  assert.deepEqual(shape("| a | b |\n|:-:|--:|\n| 1 | `x|y` |\n| 2 |\ndone"), [{ side: "center right", rows: [["a", "b"], ["1", "<c>x|y</c>"], ["2"]] }, "done"]);
  assert.deepEqual(shape("```python\nfor i in x:\n    print(i)\n\n# end\n```\nRun it."), [{ code: "python", lines: ["for i in x:", "    print(i)", "", "# end"] }, "Run it."]);
  assert.deepEqual(shape("```\ncut off"), [{ code: null, lines: ["cut off"] }], "a reply cut in the middle of its code");
  assert.deepEqual(shape("a\\*b costs \\$5<br>more"), ["a*b costs $5/more"]);
});

test("formulas: read where they are formulas, left as written where something is not known", () => {
  assert.deepEqual(shape("把 $x^2 - 5x + 6 = 0$ 分解"), ["把 {x² − 5x + 6 = 0} 分解"]);
  assert.deepEqual(shape("So \\(L = h / \\tan\\theta\\)."), ["So {L = h/tan θ}."]);
  assert.deepEqual(shape("Then:\n\\[\nx = 1\n\\]\nok"), ["Then:", "{x = 1}", "ok"]);
  assert.deepEqual(shape("1. Find\n   \\[ a \\]\n2. b"), [{ ol: [[1, "Find\n{a}"], [2, "b"]] }]);
  assert.deepEqual(shape("\\(\\notacommand{x}\\)"), ["{as written}"]);
  const plain = { "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}": "x = (−b ± √(b² − 4ac))/(2a)", "\\frac{1}{2}": "1/2", "\\sqrt[3]{27}": "³√(27)", "10^{-3}": "10⁻³", "x_1 = 2": "x₁ = 2", "\\left(\\frac{a}{b}\\right)^2": "(a/b)²", "3{,}000": "3,000", "1,000,000": "1,000,000",
    "\\text{速度} = 5\\text{ m/s}": "速度 = 5 m/s", "f'(x)": "f′(x)", "90^\\circ": "90°", "\\sum_{i=1}^{n} i": "∑_(i = 1)ⁿ i", "\\boxed{42}": "42", "a \\ne b": "a ≠ b", "\\begin{aligned}x&=1\\\\y&=2\\end{aligned}": "x = 1; y = 2;" };
  for (const [source, want] of Object.entries(plain)) assert.equal(S.texPlain(S.tex(source)).replace(/\s+/gu, " ").trim(), want, source);
  for (const bad of ["\\frac{1}", "{x", "x}", "\\left( x", "\\begin{aligned} x", "x^", "\\", "\\end{aligned}", "&", ""]) assert.equal(S.tex(bad), null, JSON.stringify(bad));
  assert.equal(S.tex("{".repeat(200) + "x" + "}".repeat(200)), null, "no depth breaks the page");
});

test("a student types as it comes: only code, formulas and bold are read", () => {
  assert.deepEqual(shape("# comment\nx = 1\n- 3\n1. ok *so*", { light: true }), ["# comment\nx = 1\n- 3\n1. ok *so*"]);
  assert.equal(S.read("# comment\n- 3", { light: true }).plain, true);
  assert.deepEqual(shape("is `x` **really** $x^2$?", { light: true }), ["is <c>x</c> <b>really</b> {x²}?"]);
});

test("one line for a list or a slip keeps the words and leaves the marks out", () => {
  assert.equal(S.plain("### Step 1\nThe sun is **low**.\n\n- one\n- `two`\n\n| a | b |\n|---|---|\n| 1 | $x^2$ |"), "Step 1\nThe sun is low.\n· one\n· two\na · b\n1 · x²");
  assert.equal(S.plain("2. b\n3. c"), "2. b\n3. c");
});

test("a judge's quote is found the way Core finds it: over line ends, in plain letters", () => {
  const at = (text, quote) => { const x = S.find(text, quote); return x && text.slice(...x); };
  const text = "Look:\n\n- The answer is **5**.\n- So  stop here.\u00a0Ｏｋ？ 好的。";
  assert.equal(at(text, "answer is **5**. - So stop"), "answer is **5**.\n- So  stop");
  assert.equal(at(text, " stop here. Ok? "), "stop here.\u00a0Ｏｋ？", "full-width letters and a hard space");
  assert.equal(at("ab", "ab"), "ab");
  assert.equal(at("a 🎉 b", "🎉"), "🎉");
  for (const none of ["answer is 5", "", "   ", null]) assert.equal(S.find(text, none), null);
  assert.equal(S.find("", "x"), null);
  const cut = s => S.sentences(s).map(x => s.slice(x.a, x.b));
  assert.deepEqual(cut("One. Two?  3.5 is it.\n\nFour"), ["One. ", "Two?  ", "3.5 is it.\n\n", "Four"]);
  assert.deepEqual(cut("第一句。第二句！三"), ["第一句。", "第二句！", "三"]);
  assert.deepEqual(cut(""), []);
});

// Each word drawn is a slice of the text, in its order; what no slice covers can only be marks.
function uncovered(text, options) {
  const { src, tree } = S.read(text, options), seen = [];
  const inline = kids => { for (const k of kids) if (k.t === "s") seen.push(k); else if (k.t === "m") seen.push(...k.raw); else if (k.kids) inline(k.kids); };
  const langs = [];
  const block = b => { if (b.t === "p" || b.t === "h") inline(b.kids); else if (b.t === "code") { seen.push(...b.lines); if (b.lang) langs.push(b.lang); } else if (b.t === "quote") b.kids.forEach(block); else if (b.t === "table") [b.head, ...b.rows].forEach(r => r.forEach(inline)); else if (b.items) for (const x of b.items) x.kids.forEach(block); };
  tree.forEach(block);
  let at = 0, left = "";
  for (const { a, b } of seen) { assert.ok(a >= at && b >= a && b <= src.length, "in order and inside: " + JSON.stringify([text, a, b, at])); left += src.slice(at, a); at = b; }
  left += src.slice(at);
  for (const l of langs) left = left.replace(l, "");
  return left;
}

test("no word is lost, whatever the marks do: 6,000 mixtures", () => {
  const bits = ["word", "重点", " ", " ", "\n", "\n\n", "**", "*", "_", "`", "```", "\n```py\n", "\n```\n", "$", "$$", "\\(", "\\)", "\\[", "\\]", "- ", "\n- ", "\n  - ", "\n1. ", "\n2) ", "# ", "\n### ", "\n> ", "\n---\n", "|", "\n| a | b |\n|---|---|\n| c | d |", "x^2", "\\frac{a}{b}", "\\", "{", "}", "~~", "<br>", "2**3", "$5", "a_b", ".", "，", "(", ")", "é", "🎉", "\r\n", "\t"];
  let seed = 20261227;
  const next = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 4294967296) * n); };
  for (let i = 0; i < 6000; i++) {
    const text = Array.from({ length: 1 + next(24) }, () => bits[next(bits.length)]).join("");
    for (const options of [{}, { light: true }]) {
      const left = uncovered(text, options);
      assert.match(left.replaceAll("<br>", ""), /^[\s*_~`#>|:+•\-\\$\d.)]*$/u, JSON.stringify([text, options, left]));
      if (S.read(text, options).plain) assert.equal(S.plain(text, options), text);
    }
  }
});

test("a very long reply is read at once", () => {
  const long = "Some **bold** words, `code`, $x^2$ and * a star that never closes. ".repeat(3000), hard = ["*".repeat(20000), "`a ".repeat(8000), "$a ".repeat(8000), "**a ".repeat(8000), "\\(a ".repeat(8000), "[".repeat(20000), "> ".repeat(3000) + "x", "- ".repeat(3000) + "x"];
  for (const text of [long, ...hard]) { const from = performance.now(); S.read(text); const took = performance.now() - from; assert.ok(took < 1500, text.slice(0, 12) + "… took " + Math.round(took) + " ms"); }
});
