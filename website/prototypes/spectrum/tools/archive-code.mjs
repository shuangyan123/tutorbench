// The lines of code the Archive's records link to, copied out of the repository's own history, so that a
// record can open them in place (archive.js "code") instead of sending the reader away.
//
// Each link in a record is pinned to a commit. This script reads those lines at that commit and writes them
// to assets/archive/code/<record>.json, keyed by the link's address. It needs the commits (a full clone), so
// it is run by hand when a record gains a pinned link; the files are committed, and tests/archive.test.ts
// compares them with the history.
//
// usage (from the repo root, after `npm run build`):
//   node website/prototypes/spectrum/tools/archive-code.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import { PROTO, REPO, fromRepo } from "./site-kit.mjs";

const A = await fromRepo("dist/src/site/archive.js");
const archive = A.publicArchive(await A.loadArchive(REPO));
const out = join(PROTO, "assets/archive/code");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Lines from the evaluator's side of a case stay in the repository (archiveEvaluatorSide): their links go on
// leading to GitHub, and the site's smoke test makes sure that no copy of them is published.
const files = new Map();
const linesOf = (commit, path) => {
  const key = `${commit}:${path}`;
  if (!files.has(key)) files.set(key, execFileSync("git", ["show", key], { cwd: REPO, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n"));
  return files.get(key);
};
for (const record of archive.records) {
  const pinned = {};
  let left = 0;
  for (const ref of A.archiveReferences({ ...archive, records: [record], principles: [], strata: [] })) {
    const lines = A.archivePinnedLines(ref);
    if (lines === undefined) continue;
    const copy = linesOf(ref.commit, ref.path).slice(lines[0] - 1, lines[1]);
    if (A.archiveEvaluatorSide(copy)) { left += 1; continue; }
    pinned[ref.url] = { path: ref.path, commit: ref.commit.slice(0, 7), from: lines[0], lines: copy };
  }
  if (Object.keys(pinned).length === 0) continue;
  const text = JSON.stringify(pinned);
  writeFileSync(join(out, `${record.id.toLowerCase()}.json`), `${text}\n`);
  process.stdout.write(`${record.id}: ${Object.keys(pinned).length} places, ${Object.values(pinned).reduce((n, p) => n + p.lines.length, 0)} lines, ${Math.round(text.length / 1024)} KB; ${left} left in the repository\n`);
}
