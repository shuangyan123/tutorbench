// The spectral signature (signature.js) drawn without a browser, for the generators: one case's lines
// inside a page, or a spectrum as a picture file of its own.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { PROTO } from "./site-kit.mjs";

const context = { window: {} };
vm.runInNewContext(readFileSync(join(PROTO, "signature.js"), "utf8"), context);
export const Signature = context.window.Signature;

const CSS = readFileSync(join(PROTO, "spectrum.css"), "utf8");
/** the page's own spectral colors, written out: a picture file cannot read the page's custom properties */
function plainColors(markup) {
  return markup.replace(/style="stop-color:var\((--s\d)\)"/gu, (_, name) => {
    const color = new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, "u").exec(CSS)?.[1];
    if (!color) throw new Error(`signature: spectrum.css has no ${name}`);
    return `stop-color="${color}"`;
  });
}

/** each capability's share of the most-measured one, for the summed spectrum */
export function weightsOf(capabilityLists) {
  const counts = {};
  for (const list of capabilityLists) for (const cap of list) counts[cap] = (counts[cap] ?? 0) + 1;
  const most = Math.max(...Object.values(counts));
  return Object.fromEntries(Object.entries(counts).map(([cap, n]) => [cap, n / most]));
}

/** the summed spectrum of a set of cases as a stand-alone SVG file, as pale as home.css draws the inline ones */
export function summedSpectrumFile(capabilityLists, height = 62) {
  const defs = /<defs>.*<\/defs>/su.exec(Signature.defs())[0];
  const svg = Signature.svg(null, { h: height, weights: weightsOf(capabilityLists), ticks: false });
  return `${plainColors(svg.replace(/<svg class="[^"]*"/u, `<svg xmlns="http://www.w3.org/2000/svg" width="${Signature.AXIS.length * 10}" height="${height}"`).replace(/ aria-hidden="true" focusable="false"/u, "")
    .replace(">", `>${defs}<style>.sig-cont{opacity:.2}.sig-halo{opacity:.5}</style>`))}\n`;
}
