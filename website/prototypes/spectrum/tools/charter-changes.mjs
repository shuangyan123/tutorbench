// Which sentences of today's Charter each revision wrote: tools/charter-changes.json, read by
// build-charter.mjs, so that the revision history can point into the text. A sentence belongs to the latest
// revision whose edition is the first to hold it word for word; a sentence that was there from the first
// recorded edition belongs to none. The editions are the Charter's files as they stood at each revision.
// Run it again when the Charter is revised, and add the new revision to EDITIONS.
// usage: node tools/charter-changes.mjs FOLDER      FOLDER holds <commit>-CHARTER.md and <commit>-CHARTER.zh-CN.md,
//        each from  gh api repos/teachometry/…/contents/CHARTER.md?ref=<commit>  (Accept: application/vnd.github.raw)
import { readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { join } from "node:path";
import { PROTO, REPO } from "./site-kit.mjs";

// the commit that recorded each row of the revision history, oldest first
const EDITIONS = [["0.3.0", "d08361f1f"], ["0.4.0", "77268445e"], ["0.4.1", "c1b93cce7"], ["2026-12-01", "179d8459a"]];
const FILES = { en: "CHARTER.md", zh: "CHARTER.zh-CN.md" };
const folder = process.argv[2];
if (!folder) throw new Error("give the folder that holds the editions");

/** the Charter's own text, sentence by sentence: section titles are left out, list items are sentences */
export function sentences(markdown, lang) {
  const text = markdown.slice(markdown.indexOf("<!-- charter:begin -->"), markdown.search(/^## (About this document|关于本文件)/mu));
  return text.split(/\n+/u).map((line) => line.replace(/^[-*>]\s+/u, "").trim())
    .filter((line) => line && !/^(#|<!--|\*\*|---)/u.test(line))
    .flatMap((line) => line.split(lang === "en" ? /(?<=[.!?])\s+/u : /(?<=[。！？])/u).map((s) => s.trim()).filter(Boolean));
}

const out = { note: "Written by tools/charter-changes.mjs from the Charter's own history.", revisions: [] };
const editions = EDITIONS.map(([, ref]) => Object.fromEntries(Object.entries(FILES).map(([lang, file]) => [lang, sentences(readFileSync(join(folder, `${ref}-${file}`), "utf8"), lang)])));
const now = Object.fromEntries(Object.entries(FILES).map(([lang, file]) => [lang, sentences(readFileSync(join(REPO, file), "utf8"), lang)]));
for (const lang of ["en", "zh"]) if (now[lang].join("\n") !== editions.at(-1)[lang].join("\n")) throw new Error(`the last edition is not today's ${FILES[lang]}`);
EDITIONS.forEach(([version], n) => {
  if (n === 0) return;
  const wrote = (lang) => now[lang].filter((s) => editions[n][lang].includes(s) && !editions[n - 1][lang].includes(s) && editions.slice(n).every((e) => e[lang].includes(s)));
  out.revisions.push({ version, en: wrote("en"), zh: wrote("zh") });
});
writeFileSync(join(PROTO, "tools/charter-changes.json"), `${JSON.stringify(out, null, 1)}\n`);
process.stdout.write(out.revisions.map((r) => `${r.version}: ${r.en.length} en, ${r.zh.length} zh`).join("; ") + ` of ${now.en.length} en, ${now.zh.length} zh\n`);
