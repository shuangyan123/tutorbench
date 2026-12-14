// OBS-002 Phase A: make a copy of the prototype that opens on its own, outside a checkout.
// node design/obs-002/tools/make-package.mjs <outDir>
// Copies prototype/ to <outDir>/prototype/, copies the eight Observatory files the prototype reads into
// <outDir>/prototype/vendor/ byte for byte, and points the page at vendor/ instead of ../../../tools/premium-dashboard/.
// It reads the product files and never writes to them. Prints the SHA-256 of every vendored file and its source.
/* global console, process */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const design = path.resolve(here, "..");
const repo = path.resolve(design, "..", "..");
const product = path.join(repo, "tools", "premium-dashboard");
const FILES = ["model.js", "instruments.js", "workbench.js", "quota.js", "sample/sample-data.js", "sample/instruments-sample.js", "sample/workbench-sample.js", "sample/quota-sample.js"];

const out = process.argv[2];
if (!out) { console.error("usage: node design/obs-002/tools/make-package.mjs <outDir>"); process.exit(2); }
const dest = path.resolve(out, "prototype");
if (fs.existsSync(dest)) { console.error("refusing to overwrite " + dest); process.exit(2); }

const sha = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
fs.mkdirSync(dest, { recursive: true });
for (const name of fs.readdirSync(path.join(design, "prototype"))) fs.copyFileSync(path.join(design, "prototype", name), path.join(dest, name));

const page = path.join(dest, "index.html");
const html = fs.readFileSync(page, "utf8");
const meta = '<meta name="obs-base" content="../../../tools/premium-dashboard/">';
if (!html.includes(meta)) { console.error("index.html no longer carries the expected obs-base meta"); process.exit(1); }
fs.writeFileSync(page, html.replace(meta, '<meta name="obs-base" content="vendor/">'));

for (const f of FILES) {
  const from = path.join(product, f), to = path.join(dest, "vendor", f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  const a = sha(from), b = sha(to);
  if (a !== b) { console.error("copy differs: " + f); process.exit(1); }
  console.log(b + "  vendor/" + f);
}
console.log("prototype copied to " + dest);
