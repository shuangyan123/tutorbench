// The website's copy of the Observatory: the same page and scripts, opened in demo mode on the synthetic sample.
//
// demoHtml() turns index.html into the demo page: a meta tag switches the page to demo mode (app/02-core.js), in which
// the page loads the sample by itself after its first paint (index.html loads no sample statically, and this checks it),
// the page asks not to be indexed, and its policy forbids every connection (connect-src 'none'), so a file opened there
// cannot be sent anywhere.
// writeDemoFiles() copies what that page loads into a folder: its scripts, its look (look/: the style sheet, the pictures
// and the fonts, without look/render/, which made them), the three synthetic samples and the synthetic comparison
// demonstration it loads on request, unchanged. The website build calls it for /observatory/try/
// (src/cli/website-build.ts), whose page the site makes from demoHtml() (website/prototypes/spectrum/tools/
// build-observatory.mjs); writeDemo() also writes this folder's own demo page.
// The helper, the tests and the quota sample are not copied.
// Usage: node tools/premium-dashboard/demo-page.mjs --out <dir>
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
export const DEMO_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'";
/** The samples demo mode loads after the first paint (DEMO_SAMPLE_FILES in app/02-core.js): all synthetic. */
export const DEMO_SAMPLES = ["sample/sample-data.js", "sample/instruments-sample.js", "sample/workbench-sample.js"];
/** Synthetic data the page loads only when asked: the comparison demonstration (CMP_DEMO_FILE in app/21-compare.js). */
export const DEMO_ON_REQUEST = ["sample/compare-demo.js"];
// index.html is this folder's own file, one script element per line: the sample lines are dropped as lines.
const isSampleLine = line => line.startsWith('<script src="sample/') && line.endsWith('"></script>');
const CSP_TAG = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/u;

/** This folder's index.html. */
export const pageHtml = () => readFileSync(join(here, "index.html"), "utf8");

// The scripts index.html loads, in its order, without the sample scripts: these are the files the demo needs.
export function pageScripts(html) {
  return [...html.matchAll(/\ssrc="([^"]+\.js)"/gu)].map(m => m[1]).filter(src => !src.startsWith("sample/"));
}

/** index.html with no sample script loaded statically: the sample button and demo mode add them when needed. */
export function withoutSampleScripts(html) {
  const out = html.split("\n").filter(line => !isSampleLine(line)).join("\n");
  if (out.includes('src="sample/')) throw new Error("a sample script is still loaded statically");
  return out;
}

export function demoHtml(html, { csp = DEMO_CSP } = {}) {
  if (!CSP_TAG.test(html)) throw new Error("index.html has no Content-Security-Policy meta tag");
  return withoutSampleScripts(html
    .replace(CSP_TAG, '<meta http-equiv="Content-Security-Policy" content="' + csp + '">')
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="observatory-mode" content="demo">\n<meta name="robots" content="noindex">'));
}

/** What the page wears: the style sheets, pictures and fonts in look/, and the fonts' licence. */
export function lookFiles(dir = "look") {
  return readdirSync(join(here, dir), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === "render" ? [] : lookFiles(dir + "/" + e.name))
    : /\.(?:css|webp|woff2|txt)$/u.test(e.name) ? [dir + "/" + e.name] : [])).sort();
}

/** Copies the scripts index.html loads, its look and the demo samples into outDir, unchanged; returns their paths. */
export function writeDemoFiles(outDir) {
  const files = pageScripts(pageHtml());
  if (files.length < 6 || files.some(f => !existsSync(join(here, f)))) throw new Error("index.html names scripts that are not here");
  const appFiles = readdirSync(join(here, "app")).filter(f => f.endsWith(".js")).map(f => "app/" + f);
  const missing = appFiles.filter(f => !files.includes(f));
  if (missing.length) throw new Error("app scripts index.html does not load: " + missing.join(", "));
  const all = [...files, ...lookFiles(), ...DEMO_SAMPLES, ...DEMO_ON_REQUEST];
  for (const f of all) {
    mkdirSync(dirname(join(outDir, f)), { recursive: true });
    copyFileSync(join(here, f), join(outDir, f));
  }
  return all;
}

export function writeDemo(outDir, { csp } = {}) {
  const files = writeDemoFiles(outDir);
  writeFileSync(join(outDir, "index.html"), demoHtml(pageHtml(), { csp }));
  return { files: ["index.html", ...files] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  if (!values.out) throw new Error("usage: node tools/premium-dashboard/demo-page.mjs --out <dir>");
  console.log(JSON.stringify(writeDemo(resolve(values.out))));
}
