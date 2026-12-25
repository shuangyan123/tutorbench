// Shared pieces for the Spectrum section generators (build-journal.mjs, build-methodology.mjs, ...):
// the live site's zh-CN copy, bilingual markup helpers, and the page frame (head, bar, footer) taken
// from the homepage prototype so every section stays in the same magazine.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

export const PROTO = join(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = join(PROTO, "..", "..", "..");
/** import a built module by its repository path; a file URL, because Windows paths are not URLs */
export const fromRepo = (relativePath) => import(pathToFileURL(join(REPO, relativePath)).href);
const { SITE_ZH_CN_COPY } = await fromRepo("dist/src/site/locale-copy.js");

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** the live site's own Chinese for an English string; throws rather than letting a gap through */
export function Z(en) {
  const zh = SITE_ZH_CN_COPY[en];
  if (zh === undefined) {
    // ZLIST=1 lists every gap in one run instead of stopping at the first
    if (globalThis.process?.env.ZLIST) { (globalThis.__zmiss ??= new Set()).add(en); return `⟦${en}⟧`; }
    throw new Error(`No zh-CN copy for: ${en.slice(0, 80)}`);
  }
  return zh;
}
/** inline pair (already-escaped HTML) */
export const bi = (en, zh = Z(en)) => `<span class="en">${en}</span><span class="zh" lang="zh-CN">${zh}</span>`;
/** inline pair from plain text */
export const biE = (en, zh = Z(en)) => bi(esc(en), esc(zh));
/** block pair */
export const biP = (tag, cls, en, zh) => `<${tag} class="en${cls ? " " + cls : ""}">${en}</${tag}><${tag} class="zh${cls ? " " + cls : ""}" lang="zh-CN">${zh}</${tag}>`;
export const biPE = (tag, cls, en, zh = Z(en)) => biP(tag, cls, esc(en), esc(zh));
/** the live Chinese when the site has it, otherwise our own (for strings the live site leaves untranslated) */
export const Zor = (en, zh) => SITE_ZH_CN_COPY[en] ?? zh;


const INDEX = readFileSync(join(PROTO, "index.html"), "utf8");
const cut = (a, b) => { const i = INDEX.indexOf(a); const j = INDEX.indexOf(b, i); if (i < 0 || j < 0) throw new Error(`frame: ${a}`); return INDEX.slice(i, j + b.length); };
function rel(html, prefix) {
  return html.replace(/(href|src)="([^"]*)"/g, (m, attr, v) => {
    if (/^(https?:|mailto:|data:|\/)/.test(v)) return m;
    if (v.startsWith("#")) return `${attr}="${prefix}index.html${v === "#top" ? "" : v}"`;
    return `${attr}="${prefix}${v}"`;
  });
}
// homepage anchors that now have a page of their own
const PAGES = { essays: ["blog/index.html", "journal"], dispersion: ["methodology/index.html", "method"], plates: ["data/cases/index.html", "cases"], results: ["leaderboard/index.html", "results"], reproduce: ["run/index.html", "run"] };

// the section whose light a page is in (assets/light/, spectrum.css); the others are in the house light
const LIGHT = { method: "method", charter: "method", cases: "cases", results: "results", journal: "essays", micro: "micro", archive: "archive", observatory: "observatory" };

export function frame({ prefix, title, titleZh, description, body, current, css = [], scripts = [], skips = "" }) {
  let head = INDEX.slice(0, INDEX.indexOf("</head>"));
  // home.css, the cover's and the issue's sheets hold the homepage's own sections; inner pages never load them
  head = head.replace(/\n<link rel="stylesheet" href="(?:home|cover-two|issue-two)\.css">/g, "").replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
    .replace('<link rel="stylesheet" href="spectrum.css">', ['<link rel="stylesheet" href="spectrum.css">', ...css.map((c) => `<link rel="stylesheet" href="${c}">`)].join("\n"));
  head = rel(head, prefix);
  let bar = rel(cut('<header class="bar"', "</header>"), prefix);
  // "Back to top" goes to the top of this page ("#top" names the document's top where no element has that id)
  let foot = rel(cut('<footer class="foot"', "</footer>"), prefix).replace(`<a class="foot-top" href="${prefix}index.html">`, '<a class="foot-top" href="#top">');
  for (const [anchor, [page, key]] of Object.entries(PAGES)) {
    bar = bar.replace(`<a href="${prefix}index.html#${anchor}">`, `<a href="${prefix}${page}"${current === key ? ' aria-current="page"' : ""}>`);
    foot = foot.replace(`<a href="${prefix}index.html#${anchor}">`, `<a href="${prefix}${page}">`);
  }
  // the homepage's bar links straight to the sections that have a page: say which one this is
  for (const [page, key] of Object.values(PAGES)) if (key === current && !bar.includes(`<a href="${prefix}${page}" aria-current="page">`)) bar = bar.replace(`<a href="${prefix}${page}">`, `<a href="${prefix}${page}" aria-current="page">`);
  if (current === "work") bar = bar.replace(`<a href="${prefix}work-with-us/index.html" class="nav-work"`, `<a href="${prefix}work-with-us/index.html" class="nav-work" aria-current="page"`);
  // the menu's "In this issue" is the issue's (the home page's) table on every page, never this page's contents
  bar = bar.replace(`<a class="m-run" href="${prefix}index.html#reproduce"`, `<a class="m-run" href="${prefix}run/index.html"${current === "run" ? ' aria-current="page"' : ""}`);
  return `${head}</head>
<body${LIGHT[current] ? ` data-light="${LIGHT[current]}"` : ""}>
<a class="skip" href="#main">${bi("Skip to content", "跳到正文")}</a>${skips}

${bar}

${body}

${foot}

<script src="${prefix}spectrum.js"></script>
<script src="${prefix}search.js"></script>
${/<figure[^>]*>(?:(?!<\/figure>)[\s\S])*?<img/.test(body) ? `<script src="${prefix}viewer.js"></script>\n` : ""}${scripts.map((js) => `<script src="${prefix}${js}"></script>\n`).join("")}<script>
  // bilingual alt text and tab title follow the language toggle
  (function () {
    var T = { en: ${JSON.stringify(title)}, zh: ${JSON.stringify(titleZh)} };
    function apply() {
      var zh = document.documentElement.getAttribute("data-lang") === "zh";
      if (!document.documentElement.hasAttribute("data-route-lang")) document.title = zh ? T.zh : T.en;
      Array.prototype.forEach.call(document.querySelectorAll("img[data-alt-en]"), function (im) { im.alt = im.getAttribute(zh ? "data-alt-zh" : "data-alt-en"); });
    }
    apply(); document.addEventListener("langchange", apply);
  })();
</script>
</body>
</html>
`;
}

const COPY = `<span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>复制</span>`;
/** commands as an operation sheet (spectrum.css, .ops): steps of [what to do, the lines to type] */
export const ops = (id, steps) => `<div class="ops"><ol>${steps.map(([say, lines], i) => `<li><div><p>${say}</p><pre tabindex="0"><code id="${id}-${i + 1}">${lines.map(esc).join("\n")}</code></pre></div><button type="button" data-copy-from="${id}-${i + 1}" aria-label="Copy step ${i + 1}" data-aria-label-en="Copy step ${i + 1}" data-aria-label-zh="复制第 ${i + 1} 步">${COPY}</button></li>`).join("")}</ol></div>`;

/** the four pages that hold public results, one row under the bar on each of them: the same place on every
    page, so going from one to the next only moves the line under the name (journal.css, .ev-tabs) */
export function evidenceTabs(prefix, current, counts) {
  const tabs = [
    ["results", "leaderboard/index.html", "Results", "结果", bi("not yet published", "尚未发布")],
    ["models", "models/index.html", "Models", "模型", String(counts.models)],
    ["trials", "data/trials/index.html", "Trials", "评测记录", String(counts.trials)],
    ["matrix", "data/heatmap/index.html", "Evidence Matrix", "证据矩阵", bi(`${counts.cases} cases`, `${counts.cases} 个案例`)],
  ];
  if (counts.models + counts.trials > 0) throw new Error("public results exist: the first tab may no longer say “not yet published”");
  return `<nav class="ev-tabs" aria-label="Results and evidence" data-aria-label-en="Results and evidence" data-aria-label-zh="结果与证据"><ul class="wrap">${tabs.map(([key, href, en, zh, note]) => `<li><a href="${prefix}${href}"${key === current ? ' aria-current="page"' : ""}><b>${bi(en, zh)}</b> <span>${note}</span></a></li>`).join("")}</ul></nav>`;
}
