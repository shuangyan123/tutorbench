// Builds the Teachometry Archive (/archive/): the home page, the register of every record (/archive/all/),
// the open questions, the principles crosswalk, and one page for each research or thought record.
//
// The records are never typed here. They are read from archive/records/*.json, archive/principles.json
// and archive/strata.json through the same parser and checks the generated site uses
// (src/site/archive.ts). Only the pages' own labels are written below, in both languages.
//
// Only records the founder has approved are built into the site (`publication.public` with an
// `approved` date in the record). With --preview, every record is built, each one not yet approved
// marked as such, into a separate folder for the founder's review; a preview is never committed.
//
// The look is direction A of the design review (5 December 2026), "the core store": a cover, a
// featured record, four shelves, strata. The register (/archive/all/) is direction B: the whole
// catalogue first, filterable, with the statuses in columns.
//
// usage (from the repo root, after `npm run build`):
//   node website/prototypes/spectrum/tools/build-archive.mjs                  the site's archive/ folder
//   node website/prototypes/spectrum/tools/build-archive.mjs --preview <dir>  every record, for review
//   ... --preview <dir> --public-only                                            the public records only, built as a preview
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import process from "node:process";
import { join, posix } from "node:path";
import { PROTO, REPO, esc, bi, biP, frame, fromRepo } from "./site-kit.mjs";

const A = await fromRepo("dist/src/site/archive.js");
const { ARCHIVE_PAGE_COPY, archiveRecordCopy } = await fromRepo("dist/src/site/pages/archive.js");

const args = process.argv.slice(2);
const PREVIEW = args[0] === "--preview" ? args[1] : undefined;
if (args[0] === "--preview" && !PREVIEW) throw new Error("--preview needs a folder");
const CHECK = args[0] === "--check";   // compare the committed pages with what this script writes; change nothing
// --preview <dir> --public-only: a preview of the public records alone, for a review that may be shown to others
const PUBLIC_ONLY = args.includes("--public-only");
// --preview <dir> --entry <ID>: the preview opens on that record's page (the Archive's home moves to home/)
const ENTRY = args.includes("--entry") ? args[args.indexOf("--entry") + 1] : undefined;
const LIVE = "https://teachometry.com/";

const everything = await A.loadArchive(REPO);
const archive = PREVIEW && !PUBLIC_ONLY ? everything : A.publicArchive(everything);
const shown = new Map(archive.records.map((r) => [r.id, r]));
const records = archive.records;
const byType = (type) => records.filter((r) => r.type === type);

// ---------------------------------------------------------------------------------------------
// small helpers
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dateEn = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const dateZh = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${y} 年 ${m} 月 ${d} 日`; };
const NUM_EN = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const NUM_ZH = ["零", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
const numEn = (n) => NUM_EN[n] ?? String(n);
const numZh = (n) => NUM_ZH[n] ?? String(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lastRevised = (r) => r.revisions.at(-1).date;
// revisions that changed what a record says, not the archive's bookkeeping (drafting, publication)
const worked = (r) => r.revisions.filter((v) => v.event !== "drafted" && v.event !== "published");
const pad = (n) => String(n).padStart(2, "0");
const label = (vocab, key) => vocab[key].label;
const plain = (t) => A.archivePlainText(t);

/** the file a site path names: "archive/questions/#question-001" → ["archive/questions/index.html", "#question-001"] */
function fileOf(path) {
  const hash = path.indexOf("#");
  const [p, h] = hash < 0 ? [path, ""] : [path.slice(0, hash), path.slice(hash)];
  return [p === "" || p.endsWith("/") ? `${p}index.html` : p, h];
}
/** a relative link from one site file to a site path */
function link(from, to) {
  const [file, hash] = fileOf(to);
  if (file === from) return hash || "#top";
  return `${posix.relative(posix.dirname(from), file)}${hash}`;
}
const recordHref = (from, id) => link(from, A.archiveRecordPath(id));

/** the renderers for one page: links are relative to the page, and a record that is not shown is never linked */
function kit(from) {
  const href = (ref) => {
    switch (ref.kind) {
      case "repo": case "pr": case "issue": case "external": return ref.url;
      case "site": return link(from, `${ref.path}${ref.anchor}`);
      case "record": return shown.has(ref.id) ? recordHref(from, ref.id) : undefined;
      default: return undefined;
    }
  };
  // a link pinned to a commit says on hover which file and lines it opens, at which commit
  const pinTitle = (lang) => (ref) => {
    const lines = A.archivePinnedLines(ref);
    if (lines === undefined) return undefined;
    const span = lines[0] === lines[1] ? String(lines[0]) : `${lines[0]}–${lines[1]}`;
    return lang === "zh" ? `${ref.path} · 第 ${span} 行 · 提交 ${ref.commit.slice(0, 7)}` : `${ref.path} · line${lines[0] === lines[1] ? "" : "s"} ${span} · commit ${ref.commit.slice(0, 7)}`;
  };
  // a date written as 2026-12-04 never breaks at its hyphens
  const keepDates = (html) => html.split(/(<[^>]+>)/u).map((part, i) => (i % 2 === 1 ? part : part.replace(/\b\d{4}-\d{2}-\d{2}\b/gu, '<span class="ax-nw">$&</span>'))).join("");
  const R = (text, lang = "en") => keepDates(A.renderArchiveInline(text, href, pinTitle(lang)));
  const I = (t) => bi(R(t.en, "en"), R(t.zh, "zh"));
  const P = (tag, cls, t) => biP(tag, cls, R(t.en, "en"), R(t.zh, "zh"));
  const V = (t) => bi(esc(t.en), esc(t.zh));
  return { href, R, I, P, V, root: link(from, "") .replace(/index\.html$/u, "") };
}

const stamp = (r) => (PREVIEW && !A.isArchivePublic(r) ? ` <span class="ax-stamp">${bi("Awaiting approval", "待批准")}</span>` : "");
const PREVIEW_BANNER = !PREVIEW ? "" : PUBLIC_ONLY
  ? `<p class="ax-preview wrap" role="note"><b>${bi("Preview", "预览")}</b>${bi("Built for review: the public records only, as the website would show them after this change.", "供审阅：只含已公开的档案，即改动后网站将显示的样子。")}</p>`
  : `<p class="ax-preview wrap" role="note"><b>${bi("Preview", "预览")}</b>${bi("Built for the founder’s review. Every record is shown here; a record marked “awaiting approval” is not public, and the website shows it only after the founder approves it.", "供创始人审阅。这里显示全部档案；标有“待批准”的档案尚未公开，经创始人批准后才会出现在网站上。")}</p>`;

const region = (en, zh, inner) => `<div class="ax-scroll" role="region" tabindex="0" data-aria-label-en="${esc(en)}" data-aria-label-zh="${esc(zh)}" aria-label="${esc(en)}">${inner}</div>`;

/** a section head: label in the margin, title, an optional standfirst */
const sh = (id, n, title, stand) => `<div class="ax-sh"><span class="n">${n}</span><div><h2 id="${id}">${title}</h2></div>${stand ?? ""}</div>`;

// ---------------------------------------------------------------------------------------------
// statuses: four words, kept apart; each axis says what it asks only on hover
const AXIS_HINTS = {
  research: ["Is the question being worked on?", "这个问题有人在研究吗？"],
  evidence: ["What can the evidence establish?", "证据能支持到哪一步？"],
  engineering: ["Did it change the software?", "它改动了软件吗？"],
  standing: ["Does it bind us?", "它对我们有约束力吗？"],
};
/** the axis's name; pressed, it says what the axis asks (a mouse resting on it shows the same) */
const why = (axis, name, more = "") => `<details class="ax-why"><summary${hint(axis)}>${name}</summary><p>${bi(...AXIS_HINTS[axis].map(esc))}${more}</p></details>`;
const hint = (axis) => {
  const [en, zh] = AXIS_HINTS[axis];
  return ` class="ax-hint" title="${esc(en)}" data-title-en="${esc(en)}" data-title-zh="${esc(zh)}"`;
};
function statusDl(r, k, { compact = false, from } = {}) {
  const s = r.status;
  const small = (parts) => (parts.length === 0 ? "" : `<small>${parts.join(" · ")}</small>`);
  // a date in a status note is prose ("merged December 4, 2026"); only table columns keep 2026-12-04
  const prose = (text, lang) => text.replace(/(\d{4}-\d{2}-\d{2})(?: (?=[\u4e00-\u9fff]))?/gu, (_all, iso) => (lang === "zh" ? dateZh(iso) : dateEn(iso).replaceAll(" ", "\u00a0")));
  const note = (v) => (v.note === undefined ? [] : [bi(k.R(prose(v.note.en, "en"), "en"), k.R(prose(v.note.zh, "zh"), "zh"))]);
  const basis = s.evidence.basis.length === 0 ? [] : [bi(esc(s.evidence.basis.map((b) => A.EVIDENCE_BASIS[b].label.en).join(", ")), esc(s.evidence.basis.map((b) => A.EVIDENCE_BASIS[b].label.zh).join("、")))];
  const cells = [
    ["research", bi("Research", "研究进度"), `${s.research.value === "open" || s.research.value === "active" ? `<span class="open">${k.V(label(A.RESEARCH_PROGRESS, s.research.value))}</span>` : k.V(label(A.RESEARCH_PROGRESS, s.research.value))}${compact ? "" : small(note(s.research))}`],
    ["evidence", bi("Evidence", "证据状态"), `${k.V(label(A.EVIDENCE_STATUS, s.evidence.value))}${small([...basis, ...(compact ? [] : note(s.evidence))])}`],
    ["engineering", bi("Engineering", "工程状态"), `${k.V(label(A.ENGINEERING_STATUS, s.engineering.value))}${compact ? "" : small(note(s.engineering))}`],
    ["standing", bi("Standing", "规范地位"), `${k.V(label(A.STANDING, s.standing.value))}${compact ? "" : small(note(s.standing))}`],
  ];
  return `<dl class="ax-status">${cells.map(([axis, t, d]) => `<div><dt>${why(axis, t, axis === "standing" ? ` <a href="${link(from, A.ARCHIVE_PAGES.principles)}">${bi("Every principle, and where it is written", "看看有哪些原则，写在哪里")}</a>` : "")}</dt><dd>${d}</dd></div>`).join("")}</dl>`;
}
const evidenceShort = (r) => {
  const s = r.status.evidence;
  const b = s.basis.map((x) => A.EVIDENCE_BASIS[x].label);
  return bi(esc([s.value === "unrecorded" ? "Not yet recorded" : label(A.EVIDENCE_STATUS, s.value).en, ...b.map((x) => x.en)].join(" · ")), esc([label(A.EVIDENCE_STATUS, s.value).zh, ...b.map((x) => x.zh)].join(" · ")));
};

// ---------------------------------------------------------------------------------------------
// the blocks a record's sections are made of
function figure(b, n, k, from, { id = "", eager = false, detail, narrow } = {}) {
  const src = (lang) => link(from, `assets/archive/${b.image.src.replace("{lang}", lang)}`);
  const load = eager ? "" : ' loading="lazy"';
  // a copy at twice the pixels, captured again from the same screen (name-2x.webp beside the file the
  // record names), is offered to dense screens, where a detail is drawn larger than the file holds
  const sharp = (lang) => {
    const file = `assets/archive/${b.image.src.replace("{lang}", lang).replace(/\.(webp|jpg|png)$/u, "-2x.$1")}`;
    return existsSync(join(PROTO, file)) ? ` srcset="${link(from, file)} 2x"` : "";
  };
  // a detail shows one rectangle of the picture: the image is scaled and shifted inside a frame of that
  // shape (archive.css .frame.crop); a phone may show a smaller rectangle of it
  const pct = (x) => `${Number(x.toFixed(3))}%`;
  const box = (p, [l, t, r, bt]) => `--${p}w:${pct(100 / (r - l))};--${p}h:${pct(100 / (bt - t))};--${p}l:${pct(-100 * l / (r - l))};--${p}t:${pct(-100 * t / (bt - t))};--${p}ar:${Math.round(b.image.width * (r - l))} / ${Math.round(b.image.height * (bt - t))}`;
  const img = b.image.src.includes("{lang}")
    ? `<img class="en" src="${src("en")}"${sharp("en")} width="${b.image.width}" height="${b.image.height}"${load} alt="${esc(plain(b.image.alt.en))}"><img class="zh" lang="zh-CN" src="${src("zh")}"${sharp("zh")} width="${b.image.width}" height="${b.image.height}"${load} alt="${esc(plain(b.image.alt.zh))}">`
    : `<img src="${src("en")}"${sharp("en")} width="${b.image.width}" height="${b.image.height}"${load} alt="${esc(plain(b.image.alt.en))}" data-alt-en="${esc(plain(b.image.alt.en))}" data-alt-zh="${esc(plain(b.image.alt.zh))}">`;
  const frame = detail
    ? `<div class="frame crop" style="${box("", detail)};${box("n", narrow ?? detail)}">${img}</div>`
    : `<div class="frame">${img}</div>`;
  const tag = detail ? `<a href="#fig-${n}">${bi(`Fig. ${n}, detail`, `图 ${n}（局部）`)}</a>` : bi(`Fig. ${n}`, `图 ${n}`);
  return `<figure class="ax-fig${detail ? " detail" : ""}"${id ? ` id="${id}"` : ""}>${frame}<figcaption><b>${tag}</b>${k.I(b.caption)}</figcaption></figure>`;
}

function blocks(list, k, counter, from) {
  return list.map((b) => {
    switch (b.kind) {
      case "p": return k.P("p", b.style ?? "", b.text);
      case "list": return `<ul class="plain">${b.items.map((t) => k.P("li", "", t)).join("")}</ul>`;
      case "route": return `<ol class="ax-route">${b.steps.map((s) => `<li><span class="k">${k.V(A.ROUTE_STEPS[s.step])}</span><span class="v">${s.text ? k.I(s.text) : ""}${s.gap ? `${s.text ? " " : ""}<span class="ax-gap">${k.I(s.gap)}</span>` : ""}</span></li>`).join("")}</ol>`;
      case "table": {
        const n = ++counter.table;
        const num = (i) => (b.numeric.includes(i) ? ' class="r"' : "");
        // a cell of two or three Chinese characters is one word: on a phone it never stands in a column one character wide
        const cell = (c) => (/^\p{Script=Han}{2,3}$/u.test(c.zh) ? k.I(c).replace('class="zh"', 'class="zh ax-nw"') : k.I(c));
        return region(`Table ${n}`, `表 ${n}`, `<table class="ax-num"><caption><b>${bi(`TABLE ${n}`, `表 ${n}`)}</b>${k.I(b.caption)}</caption><thead><tr>${b.head.map((h, i) => `<th scope="col"${num(i)}>${cell(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((row) => `<tr>${row.map((c, i) => `<td${num(i)}>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      }
      case "figure": {
        const n = ++counter.figure;
        // the figure a record's surface shows whole is drawn there, once; its section points up to it
        const top = counter.surface;
        if (top && b.image.src === top.src && !top.detail) return `<p class="ax-figref"><a href="#fig-${n}">${bi(`Fig. ${n}`, `图 ${n}`)}</a> ${bi("is shown at the top of this record, with its caption.", "显示在本档案开头，附图注。")}</p>`;
        return figure(b, n, k, from, top ? { id: `fig-${n}` } : {});
      }
      case "bounds": return `<div class="ax-bound"><div><h3>${bi("This record supports", "这条档案能支持")}</h3><ul>${b.supports.map((t) => k.P("li", "", t)).join("")}</ul></div><div><h3>${bi("It does not support", "它不能支持")}</h3><ul>${b.doesNot.map((t) => k.P("li", "", t)).join("")}</ul></div></div>`;
      case "lineage": return `<ol class="ax-lineage">${b.entries.map((e) => `<li><time datetime="${e.date}">${e.date}<span class="kind">${k.I(e.kind)}</span></time><div><p class="what">${k.I(e.what)}</p>${e.quote ? `<p class="q">${k.I(e.quote)}</p>` : ""}</div></li>`).join("")}</ol>`;
      case "quote": return `<blockquote class="ax-pull">${k.I(b.text)}<cite>${k.I(b.cite)}</cite></blockquote>`;
      case "readings": return `<ul class="plain">${b.items.map((it) => biP("li", "", `<b>${k.R(it.name.en, "en")}</b> ${k.R(it.text.en, "en")}`, `<b>${k.R(it.name.zh, "zh")}</b>${k.R(it.text.zh, "zh")}`)).join("")}</ul>`;
      default: throw new Error(`unknown block ${b.kind}`);
    }
  }).join("\n    ");
}

// ---------------------------------------------------------------------------------------------
// pages
const pages = [];
function addPage(path, { copy, body, current = "archive" }) {
  const prefix = link(path, "").replace(/index\.html$/u, "");
  let html = frame({ prefix, title: copy.title.en, titleZh: copy.title.zh, description: copy.description.en, body, current, css: ["journal.css", "archive.css"], scripts: ["archive.js"] });
  // the primary navigation marks the section, as the Journal does (the first Archive link is the bar's)
  const nav = `<a href="${prefix}archive/index.html">`;
  if (!html.includes(nav)) throw new Error("the navigation has no Archive link");
  html = html.replace(nav, `<a href="${prefix}archive/index.html" aria-current="page">`);
  // an empty optional part leaves its indented line behind: drop such lines and any trailing spaces
  html = html.replace(/^[ \t]+\n/gmu, "").replace(/[ \t]+$/gmu, "");
  pages.push({ path, html });
}

// every record has its own picture: one of 24 drill cores (render/archive_parts.py `specimen`), chosen
// from the record's own number so it never changes as records are added, and so that the first records
// of each kind all differ
const PICTURES = 24;
const PIC_FROM = { research: 0, question: 8, thought: 18 };
const postcardOf = (r) => pad((Number(r.id.slice(-3)) * 7 + PIC_FROM[r.type]) % PICTURES);

/** the record's postcard, small: beside its row in the register, and in the graph of related records */
const thumb = (from, r) => link(from, `assets/archive/parts/card-pic-${postcardOf(r)}-s.webp`);

/** the records related to this one, as a small graph: its own card in the middle, theirs around it, a thread to each */
function related(from, r, rel, k) {
  const right = Math.ceil(rel.length / 2), left = rel.length - right;
  // the rows are counted in halves, so that a side with one card fewer stands level with the gaps of the other
  const seat = (i) => { const side = i % 2 === 0 ? "r" : "l"; const n = i >> 1; const half = 2 * n + (side === "l" ? right - left : 0); return { side, half, y: Number((((half + 1) / (2 * right)) * 100).toFixed(2)) }; };
  const threads = rel.map((_x, i) => { const { side, y } = seat(i); const end = side === "r" ? 100 : 0; const bend = side === "r" ? 78 : 22; return `<path d="M50 50C${bend} 50 ${bend} ${y} ${end} ${y}"/>`; }).join("");
  return `<div class="ax-net" style="--rows:${2 * right}">
      <div class="ax-net-me" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${threads}</svg><span class="ax-net-card p-${postcardOf(r)}"></span></div>
      <ul class="ax-rel">${rel.map((x, i) => { const { side, half } = seat(i); return `<li class="${side}" style="--row:${half + 1}"><a href="${recordHref(from, x.id)}"><img src="${thumb(from, x)}" width="72" height="101" alt="" loading="lazy" decoding="async"${x.type === "question" ? "" : " data-cover"}><span><span class="id">${x.id}</span><span class="t">${k.I(x.title)}</span></span></a></li>`; }).join("")}</ul>
    </div>`;
}

const kicker = (issue, ...rest) => `<p class="ax-kick"><span class="issue">${issue}</span><span class="rule" aria-hidden="true"></span>${rest.map((x) => `<span>${x}</span>`).join("")}</p>`;
const EMPTY = () => `<p class="ax-empty">${bi("No record is public yet. Each record appears here once the founder approves it.", "目前还没有公开的档案。每条档案经创始人批准后才会出现在这里。")}</p>`;
const updated = [...records.flatMap((r) => r.revisions.map((v) => v.date)), ...archive.strata.flatMap((s) => s.events.map((e) => e.date))].sort().at(-1);

// ================================================================ home
{
  const from = "archive/index.html";
  const k = kit(from);
  // the featured record: the research record revised most recently
  // the newest research by what happened in it: drafting and publication are archive bookkeeping
  const lastWorked = (r) => worked(r).map((v) => v.date).sort().at(-1) ?? r.since ?? r.issued;
  const feature = byType("research").slice().sort((a, b) => lastWorked(b).localeCompare(lastWorked(a)) || a.id.localeCompare(b.id))[0];
  // the shelves as a carousel: every record is a picture postcard, and the cards stand in a ring that
  // turns, the picture sides facing out and the written sides (kind and shelf on the address lines, the
  // date it was issued inside the postmark) facing in, so the far side of the ring shows the backs. The
  // card in front is the one chosen; its details are printed below. Beside it the shelves are listed in
  // large type. Cards and stamps are renders (render/archive_parts.py); the page prints the words.
  // Without the script the ring stands still and every card is a plain link.
  const TYPES = Object.keys(A.ARCHIVE_RECORD_TYPES);
  const bays = Object.entries(A.ARCHIVE_SHELVES).map(([key, s]) => ({ key, s, on: records.filter((r) => r.shelves[0] === key).sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || a.id.localeCompare(b.id)) })).filter((b) => b.on.length > 0);
  const onShelf = bays.flatMap((b) => b.on.map((r) => ({ r, s: b.s })));
  const postcard = (r, s, i) => {
    const [y, m, d] = r.issued.split("-");
    return `<li class="ax-pc k-${r.type} p-${postcardOf(r)}" style="--i:${i}"><a href="${recordHref(from, r.id)}" data-id="${r.id}"><span class="ax-pc-name">${r.id} ${k.I(r.title)}</span><span class="ax-pc-back" aria-hidden="true"><span class="ax-pc-msg"><span class="ax-pc-id">${r.id}</span><span class="ax-pc-t">${k.I(r.title)}</span></span><span class="ax-pc-to"><span>${k.V(A.ARCHIVE_RECORD_TYPES[r.type].label)}</span><span>${k.V(s.label)}</span></span><span class="ax-pc-pm">${y}<br>${m}·${d}</span></span></a></li>`;
  };
  const card = ({ r, s }) => `<article class="ax-card" data-for="${r.id}" hidden><p class="k"><span class="id">${r.id}</span><span>${k.V(A.ARCHIVE_RECORD_TYPES[r.type].label)}</span><span>${k.V(s.label)}</span>${stamp(r)}</p><h3><a href="${recordHref(from, r.id)}">${k.I(r.title)}</a></h3><p class="w">${k.I(r.line)}</p><a class="ax-more" href="${recordHref(from, r.id)}">${bi("Read the record", "阅读这条档案")} →</a></article>`;
  // the shelves as an index in large type beside the ring: the shelf of the card in front is marked
  // with an arrow, the others recede; choosing one turns the ring to that shelf's first card
  let first = 0;
  const index = bays.map(({ s, on }) => {
    const li = `<li><button type="button" data-first="${first}" aria-pressed="false"><span class="ar" aria-hidden="true">→</span><span class="nm">${k.V(s.label)}</span><span class="n">${on.length}</span></button></li>`;
    first += on.length;
    return li;
  }).join("");
  const step = (dir, en, zh, glyph) => `<button type="button" data-step="${dir}" aria-label="${en}" data-aria-label-en="${en}" data-aria-label-zh="${zh}">${glyph}</button>`;
  const ring = `<div class="ax-ring" style="--n:${onShelf.length}"><div class="ax-cam"><div class="ax-spin"><ul class="ax-pcs">${onShelf.map(({ r, s }, i) => postcard(r, s, i)).join("")}</ul></div></div></div>`;
  const steps = `<div class="ax-steps">${step(-1, "Previous card", "上一张", "←")}<span class="ax-pos" aria-hidden="true"></span>${step(1, "Next card", "下一张", "→")}<button type="button" class="ax-play" aria-label="Stop turning" data-aria-label-en="Stop turning" data-aria-label-zh="停止转动"><span aria-hidden="true"></span></button></div>`;
  const shelf = onShelf.length === 0 ? `<p class="ax-empty">${bi("Nothing public on the shelves yet.", "书架上还没有公开的档案。")}</p>` : `<div class="ax-pin"><div class="ax-carousel"><div class="ax-side" hidden><ol class="ax-idx" aria-label="Shelves" data-aria-label-en="Shelves" data-aria-label-zh="书架">${index}</ol></div>${ring}<div class="ax-pick" hidden><div class="ax-scale" data-scale></div>${steps}<div class="ax-cards" aria-live="off">${onShelf.map(card).join("")}</div></div></div></div>`;
  // the strata: one layer of rock a month, newest on top, as in the ground, each running the full width
  // of the page. What happened that month is written on a paper label pinned in its layer, as a core is
  // labeled in its box; pointed at, a layer is drawn out of the face like a core. A month keeps its
  // rock: the oldest month is rock 0, and twelve rocks make a year without a repeat
  // (render/archive_parts.py). Older years lie a shade darker, pressed under the ones above.
  const ROCKS = 12;
  const STRATA = archive.strata.map((s, i) => ({ s, rock: i % ROCKS })).reverse();
  const newest = Number(STRATA[0]?.s.month.slice(0, 4) ?? 0);
  const strata = `<ol class="ax-dig">${STRATA.map(({ s, rock }) => `<li class="ax-month" style="--yr:${newest - Number(s.month.slice(0, 4))}"><img class="rock" src="${link(from, `assets/archive/parts/layer-${rock}-wide.webp`)}" srcset="${link(from, `assets/archive/parts/layer-${rock}-wide.webp`)} 1920w, ${link(from, `assets/archive/parts/layer-${rock}-wide-4k.webp`)} 3840w" sizes="106vw" width="1920" height="606" alt="" loading="lazy" decoding="async"><div class="wrap">
    <p class="ax-when"><span class="y">${s.month.slice(0, 4)}</span><span class="m">${s.month.slice(5)}</span></p>
    <div class="lay"><h3>${k.I(s.title)}</h3><ol>${s.events.map((e) => {
    const ref = e.ref ? A.parseArchiveRef(e.ref) : undefined;
    const target = ref ? k.href(ref) : undefined;
    const tag = ref && "number" in ref ? `#${ref.number}` : "";
    return `<li><time datetime="${e.date}">${e.date.slice(5)}</time><span>${k.I(e.text)}${target ? ` <a class="src" href="${esc(target)}"${/^https?:/u.test(target) ? ' rel="noopener"' : ""}>${tag || "↗"}</a>` : ""}</span></li>`;
  }).join("")}</ol></div></div></li>`).join("\n  ")}</ol>`;
  const questions = byType("question");
  const counts = Object.keys(A.ARCHIVE_RECORD_TYPES).map((t) => [t, byType(t).length]).filter(([, n]) => n > 0);
  const countEn = counts.map(([t, n]) => `${n} ${n === 1 ? A.ARCHIVE_RECORD_TYPES[t].label.en.toLowerCase() : A.ARCHIVE_RECORD_TYPES[t].plural.en.toLowerCase()}`).join(", ");
  const countZh = counts.map(([t, n]) => `${A.ARCHIVE_RECORD_TYPES[t].plural.zh} ${n} 条`).join("、");
  // one row per change: records that changed together (same day, event and note) share a row
  const events = [];
  for (const { r, v } of records.flatMap((r) => r.revisions.filter((v) => v.event !== "drafted").map((v) => ({ r, v }))).sort((a, b) => b.v.date.localeCompare(a.v.date) || a.r.id.localeCompare(b.r.id))) {
    const key = `${v.date}|${v.event}|${v.note.en}`;
    const same = events.find((e) => e.key === key);
    if (same) same.rs.push(r); else events.push({ key, v, rs: [r] });
  }
  events.splice(6);
  // the first sentence of a revision's note, and whatever follows it
  const firstOf = (text, end) => { const m = end.exec(text); return m ? [text.slice(0, m.index + m[0].trimEnd().length), text.slice(m.index + m[0].length)] : [text, ""]; };
  const change = ({ rs, v }) => {
    const en = firstOf(v.note.en, /(?<=[a-z0-9)”’`\]])\.\s+(?=[A-Z“])/u);
    const zh = firstOf(v.note.zh, /。(?=.)/u);
    const who = rs.length <= 3 ? rs.map((r) => `<a class="id" href="${recordHref(from, r.id)}">${r.id}</a>`).join(" ") : `<a href="${link(from, A.ARCHIVE_PAGES.all)}">${bi(`${rs.length} records`, `${rs.length} 条档案`)}</a>`;
    const say = `<span class="say">${bi(k.R(en[0], "en"), k.R(zh[0], "zh"))}</span>`;
    const more = en[1] || zh[1] ? `<details><summary>${bi("The rest of the note", "说明的其余部分")}</summary>${biP("p", "", k.R(en[1] || en[0], "en"), k.R(zh[1] || zh[0], "zh"))}</details>` : "";
    return `<li><time datetime="${v.date}">${bi(esc(dateEn(v.date).replace(/, \d{4}$/u, "")), esc(dateZh(v.date).replace(/^\d{4} 年 /u, "")))}</time><div><p class="what">${say}</p><p class="who">${k.V(label(A.REVISION_EVENTS, v.event))} · ${who}</p>${more}</div></li>`;
  };
  const COVER = ["Three wooden core boxes of drilled rock on a pale floor; the near one is marked BOX 1, and its paper label reads 0.00–4.18 m, 2026 · 08 · 12", "浅色地面上放着三只木制岩芯箱，里面排着钻取的岩芯；近处一箱写着 BOX 1，纸标签上是 0.00–4.18 m 和 2026 · 08 · 12"];
  const at = (name) => link(from, `assets/archive/${name}.webp`);
  const body = `<main id="main" class="ax">
${PREVIEW_BANNER}
<header class="ax-cv" data-loupe="${at("cores-wide-2x")}">
  <picture><source media="(max-aspect-ratio: 9/10)" srcset="${at("cores-tall")}" width="1290" height="2150"><img class="ax-cv-pic" fetchpriority="high" src="${at("cores-wide")}" srcset="${at("cores-wide")} 1x, ${at("cores-wide-2x")} 2x" width="1920" height="1080" alt="${esc(COVER[0])}" data-alt-en="${esc(COVER[0])}" data-alt-zh="${esc(COVER[1])}"></picture>
  <div class="ax-cv-in wrap"><div class="ax-cv-copy">
    ${kicker(bi("Archive", "档案馆"), bi(`Updated ${esc(dateEn(updated))}`, `更新于 ${esc(dateZh(updated))}`))}
    <h1 class="ax-title">${bi("What we know, what we don’t, and how we check.", "已知、未知，<br>以及我们<br>如何检验。")}</h1>
    ${biP("p", "ax-stand", "Our research, open questions, methods and ideas in one place: where each came from, what evidence it rests on, what it changed, and what we revised along the way.", "Teachometry 的研究、开放问题、方法与思想集中在这里：每一条从哪里来，依据什么证据，改变了什么，以及后来我们修正了什么。")}
  </div></div>
</header>
<p class="ax-cap ax-cv-cap wrap">${bi("Cores are drilled once and kept. Later readings add labels; nobody repaints the rock.", "岩芯只钻一次，永久保存。后来的判读只添标签，没有人重新粉刷岩石。")}</p>

${feature === undefined ? "" : `
<section class="ax-sec ax-now wrap" aria-labelledby="bench">
  <h2 class="ax-now-h" id="bench">${bi("On the bench", "正在研读")}<span>${bi("The latest research record", "最近的研究档案")}</span></h2>
  <a class="ax-now-a" href="${recordHref(from, feature.id)}">
    ${feature.surface ? k.P("p", "ax-now-say", feature.surface.finding) : k.P("p", "ax-now-say", feature.line)}
    <span class="ax-now-of"><span class="id">${feature.id}</span>${stamp(feature)}<span class="t">${k.I(feature.title)}</span><span class="go">${bi("Read the record", "阅读这条档案")} <i aria-hidden="true">→</i></span></span>
  </a>
</section>`}

<section class="ax-sec wrap" aria-labelledby="shelves">
  ${sh("shelves", bi("Shelves", "书架"), records.length === 0 ? bi("Four shelves", "四个书架") : bi(`Four shelves, ${records.length} ${records.length === 1 ? "record" : "records"}`, `四个书架，${records.length} 条档案`), records.length === 0 ? biP("p", "", "Research records, open questions and thought records, each on the shelf of its main subject. A record is listed once the founder approves it.", "研究档案、开放问题与思想档案，各按主要主题放在一个书架上。档案经创始人批准后才会列出。") : biP("p", "", `${cap(esc(countEn))}.`, `${esc(countZh)}。`))}
  ${shelf}
  <p class="ax-links"><a class="ax-more" href="${link(from, A.ARCHIVE_PAGES.all)}">${bi("Every record on one page", "一页看全部档案")} →</a><a class="ax-more" href="${link(from, A.ARCHIVE_PAGES.principles)}">${bi("Principles, and where they are written", "原则及其出处")} →</a></p>
</section>
${questions.length === 0 ? "" : `
<section class="ax-sec wrap" aria-labelledby="open">
  ${sh("open", bi("Open questions", "开放问题"), bi("Questions, not a roadmap", "是问题，不是路线图"), biP("p", "", "Listing a question promises nothing.", "列出一个问题，不代表承诺交付。"))}
  <ol class="ax-ask">
  ${questions.slice(0, 6).map((q) => `<li><a href="${recordHref(from, q.id)}"><span class="id">${q.id.slice(-3)}</span><span class="t">${k.I(q.title)}</span><span class="st">${k.I(q.line)}</span></a>${stamp(q)}</li>`).join("\n  ")}
  </ol>
  <p style="margin-top:18px"><a class="ax-more" href="${link(from, A.ARCHIVE_PAGES.questions)}">${bi(`All ${questions.length === 1 ? "open questions" : `${numEn(questions.length)} questions`}`, `全部${numZh(questions.length)}个问题`)} →</a></p>
</section>`}

<section class="ax-sec" aria-labelledby="strata">
  <div class="wrap">${sh("strata", bi("Strata", "地层"), bi(`${cap(numEn(archive.strata.length))} months, newest at the top`, `${numZh(archive.strata.length)}个月，最新的在上`), biP("p", "", "Dated from merged pull requests.", "日期取自已合并的 PR。"))}</div>
  ${strata}
</section>
${events.length === 0 ? "" : `
<section class="ax-sec wrap" aria-labelledby="changes">
  ${sh("changes", bi("Latest entries", "最近变更"), bi("What changed, and why", "改了什么，为什么改"))}
  <ol class="ax-log">${events.slice(0, 3).map(change).join("\n  ")}</ol>
  ${events.length <= 3 ? "" : `<details class="ax-log-more"><summary><span class="o">${bi(`${cap(numEn(events.length - 3))} earlier ${events.length === 4 ? "entry" : "entries"}`, `再看更早的${numZh(events.length - 3)}条`)}</span></summary><ol class="ax-log">${events.slice(3).map(change).join("\n  ")}</ol></details>`}
</section>`}
<section class="wrap end end-r" aria-labelledby="archive-end">
  <h2 id="archive-end">${bi("When a record is wrong, we add a dated revision and keep the old reading.", "档案出错时，我们追加一条带日期的修订，并保留原来的说法。")}</h2>
  <div>
    ${biP("p", "", "This is not a roadmap, a list of results or a ranking of models.", "这里不是路线图、成果清单，也不是模型排行。")}
    <p class="cx-actions"><a class="cta cta-ink" href="all/index.html">${bi(`All ${records.length} records, on one page`, `${records.length} 条档案，一页看完`)} <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a></p>
  </div>
</section>
</main>`;
  addPage(from, { copy: ARCHIVE_PAGE_COPY.home, body });
}

// ================================================================ the register (direction B)
{
  const from = "archive/all/index.html";
  const k = kit(from);
  const G = Object.fromEntries(Object.entries(A.ARCHIVE_RECORD_TYPES).map(([t, v]) => [t, k.V(v.plural)]));
  let last = "";
  const rows = Object.keys(A.ARCHIVE_RECORD_TYPES).flatMap((t) => byType(t)).map((r) => {
    let g = "";
    if (r.type !== last) { last = r.type; g = `<tr class="grp" data-grp="${r.type}"><th colspan="6" scope="rowgroup">${G[r.type]}</th></tr>`; }
    const text = [r.id, r.title.en, r.title.zh, r.line.en, r.line.zh, ...(r.abstract ? [r.abstract.en, r.abstract.zh] : []), ...r.sources.flatMap((s) => [s.label.en, s.label.zh])].map(plain).join(" ").toLowerCase();
    return `${g}<tr data-type="${r.type}" data-shelves="${r.shelves.join(" ")}" data-date="${lastRevised(r)}" data-text="${esc(text)}"><td class="id"><span><a href="${recordHref(from, r.id)}" tabindex="-1" aria-hidden="true"><img src="${thumb(from, r)}" width="72" height="101" alt="" loading="lazy" decoding="async" data-cover></a>${r.id}</span></td><td class="t"><a href="${recordHref(from, r.id)}">${k.I(r.title)}</a>${stamp(r)}<small>${k.I(r.line)}</small></td><td class="st">${k.V(label(A.RESEARCH_PROGRESS, r.status.research.value))}</td><td class="st">${evidenceShort(r)}</td><td class="st">${k.V(label(A.ENGINEERING_STATUS, r.status.engineering.value))}</td><td class="d">${lastRevised(r)}</td></tr>`;
  }).join("\n  ");
  const option = (value, en, zh) => `<option value="${value}" data-text-en="${esc(en)}" data-text-zh="${esc(zh)}">${esc(en)}</option>`;
  const n = records.length;
  const body = `<main id="main" class="ax">
${PREVIEW_BANNER}
<header class="wrap b-head">
  <div>
    ${kicker(`<a href="${link(from, A.ARCHIVE_PAGES.home)}">${bi("Archive", "档案馆")}</a>`, bi(`The register · ${n} ${n === 1 ? "record" : "records"}`, `总目 · ${n} 条`))}
    <h1 class="ax-title">${bi("Every record, on one page.", "所有档案，一页看完。")}</h1>
  </div>
  ${biP("p", "ax-stand", "The whole catalog, with the statuses in columns. Search it, or narrow it by type and shelf. Each record keeps its number for good.", "完整目录，状态分栏列出。可以搜索，也可以按类型与书架筛选。每条档案的编号永久不变。")}
</header>
<section class="wrap">
  <div class="b-key">
    <div><b>${bi("Research", "研究")}</b>${bi("not started → concluded", "未开始 → 已结题")}</div>
    <div><b>${bi("Evidence", "证据")}</b>${bi("hypothesis → supported for a use", "假设 → 在限定用途内获得支持")}</div>
    <div><b>${bi("Engineering", "工程")}</b>${bi("no change → canonical", "无改动 → 正式规范")}</div>
    <div><b>${bi("Updated", "更新")}</b>${bi("the date of the latest revision", "最近一次修订的日期")}</div>
  </div>
  ${n === 0 ? EMPTY() : `<div class="b-tools"><div class="row">
    <div><label for="ax-q">${bi("Search", "搜索")}</label><input id="ax-q" type="search" autocomplete="off" data-placeholder-en="Title, ID or source" data-placeholder-zh="标题、编号或来源" placeholder="Title, ID or source"></div>
    <div><label for="ax-shelf">${bi("Shelf", "书架")}</label><select id="ax-shelf">${option("", "All shelves", "全部书架")}${Object.entries(A.ARCHIVE_SHELVES).map(([s, v]) => option(s, v.label.en, v.label.zh)).join("")}</select></div>
    <div><label for="ax-type">${bi("Type", "类型")}</label><select id="ax-type">${option("", "All types", "全部类型")}${Object.entries(A.ARCHIVE_RECORD_TYPES).map(([t, v]) => option(t, v.plural.en, v.plural.zh)).join("")}</select></div>
    <div><label for="ax-order">${bi("Order", "排序")}</label><select id="ax-order">${option("type", "By type", "按类型")}${option("date", "Latest revision first", "最近修订在前")}</select></div>
  </div><p class="count" aria-live="polite">${bi(`<span data-n>${n}</span> of ${n} ${n === 1 ? "record" : "records"}`, `共 ${n} 条，显示 <span data-n>${n}</span> 条`)}</p></div>
  ${region("All records", "全部档案", `<table class="b-reg"><thead><tr><th scope="col">${bi("ID", "编号")}</th><th scope="col">${bi("Record", "档案")}</th><th scope="col"><span${hint("research")}>${bi("Research", "研究")}</span></th><th scope="col"><span${hint("evidence")}>${bi("Evidence", "证据")}</span></th><th scope="col"><span${hint("engineering")}>${bi("Engineering", "工程")}</span></th><th scope="col">${bi("Updated", "更新")}</th></tr></thead><tbody>
  ${rows}
  </tbody></table>`)}
  <div class="ax-empty b-none" hidden>${biP("p", "", "No record matches.", "没有符合条件的档案。")}<button type="button" class="text-link" data-ax-reset></button></div>`}
  <div class="ax-note"><h2>${bi("Numbers", "编号")}</h2><div>
    ${biP("p", "", "RESEARCH, QUESTION and THOUGHT records are numbered in the order they were opened. A number is never reused: a record that is superseded or withdrawn keeps its number and says so.", "研究档案、开放问题与思想档案按开设顺序编号。编号永不复用：被取代或撤回的档案保留原编号，并写明原因。")}
  </div></div>
</section>
<div class="ax-end"></div>
</main>`;
  addPage(from, { copy: ARCHIVE_PAGE_COPY.all, body });
}

// ================================================================ open questions
{
  const from = "archive/questions/index.html";
  const k = kit(from);
  const qs = byType("question");
  const field = (v) => (Array.isArray(v) ? `<ul>${v.map((t) => k.P("li", "", t)).join("")}</ul>` : k.I(v));
  const entry = (q) => {
    const fields = Object.entries(A.QUESTION_FIELDS).filter(([key]) => q.question?.[key] !== undefined);
    const rel = q.related.filter((id) => shown.has(id));
    return `<details class="ax-q" id="${q.id.toLowerCase()}" data-shelves="${q.shelves.join(" ")}"><summary><span class="id">${q.id}</span><span class="t">${k.I(q.title)}${stamp(q)}</span><span class="stage">${k.I(q.line)}</span><span class="pm" aria-hidden="true">+</span></summary><div class="body"><div>${[
      q.abstract ? k.P("p", "short", q.abstract) : "",
      fields.length === 0 ? "" : `<dl>${fields.map(([key, t]) => `<dt>${k.V(t)}</dt><dd>${field(q.question[key])}</dd>`).join("")}</dl>`,
    ].filter(Boolean).map((part) => `\n    ${part}`).join("")}
    <p class="rel">${bi(`Research: ${esc(label(A.RESEARCH_PROGRESS, q.status.research.value).en)} · evidence: ${esc(label(A.EVIDENCE_STATUS, q.status.evidence.value).en.toLowerCase())} · opened ${esc(dateEn(q.issued))}${worked(q).length > 0 ? ` · revised ${esc(dateEn(worked(q).at(-1).date))}` : ""}`, `研究进度：${esc(label(A.RESEARCH_PROGRESS, q.status.research.value).zh)} · 证据：${esc(label(A.EVIDENCE_STATUS, q.status.evidence.value).zh)} · ${esc(dateZh(q.issued))}开设${worked(q).length > 0 ? ` · ${esc(dateZh(worked(q).at(-1).date))}修订` : ""}`)}${rel.length === 0 ? "" : `<br>${bi("Related: ", "相关：")}${rel.map((id) => `<a class="link" href="${recordHref(from, id)}">${id}</a>`).join(bi(", ", "、"))}`}</p>
    </div></div></details>`;
  };
  const body = `<main id="main" class="ax">
${PREVIEW_BANNER}
<header class="ax-head wrap">
  ${kicker(`<a href="${link(from, A.ARCHIVE_PAGES.home)}">${bi("Archive", "档案馆")}</a>`, bi(qs.length === 0 ? "Open questions" : `${qs.length} open ${qs.length === 1 ? "question" : "questions"} · checked against the repository`, qs.length === 0 ? "开放问题" : `${qs.length} 个开放问题 · 已对照仓库核实`))}
  <h1 class="ax-title">${bi("Questions we have not yet answered.", "我们还没有回答的问题。")}</h1>
  ${biP("p", "ax-stand", "Some are being studied, most are not. Each entry says what exists, what is missing, and what would prove us wrong. None is a promise to deliver.", "有的正在研究，多数还没有开始。每一条都写明已有什么、缺什么、什么结果会证明我们错了。任何一条都不是交付承诺。")}
</header>
<section class="wrap">
  ${qs.length === 0 ? EMPTY() : `<div class="ax-filter" role="group" data-aria-label-en="Filter by shelf" data-aria-label-zh="按书架筛选" aria-label="Filter by shelf"><span>${bi("Shelf", "书架")}</span>
    <button type="button" aria-pressed="true" data-shelf="">${bi("All", "全部")}</button>${Object.entries(A.ARCHIVE_SHELVES).filter(([s]) => qs.some((q) => q.shelves.includes(s))).map(([s, v]) => `<button type="button" aria-pressed="false" data-shelf="${s}">${k.V(v.label)}</button>`).join("")}</div>
  <p class="ax-qcount" aria-live="polite">${bi(`<span data-qn>${qs.length}</span> of ${qs.length} questions`, `共 ${qs.length} 个问题，显示 <span data-qn>${qs.length}</span> 个`)}</p>
  ${qs.map(entry).join("\n  ")}`}
  <div class="ax-note"><h2>${bi("Kept internal", "内部保留")}</h2><div>
    ${biP("p", "", "Further directions are kept in an internal inventory. None appears here until the founder decides it should.", "另有一些方向暂列内部清单，创始人决定之前不会出现在这里。")}
  </div></div>
</section>
<div class="ax-end"></div>
</main>`;
  addPage(from, { copy: ARCHIVE_PAGE_COPY.questions, body });
}

// ================================================================ principles crosswalk
{
  const from = "archive/principles/index.html";
  const k = kit(from);
  const ps = archive.principles;
  // "A ≠ B" is set as two halves and the sign between them; any other name is one half
  const big = (name) => name.split(" ≠ ").map((half) => `<span class="un">${esc(half)}</span>`).join(' <span class="ne">≠</span> ');
  // a principle quoted from the Charter opens the Charter at that very sentence, which is lit there
  // (build-charter.mjs gives the sentence the anchor; the two languages stand on one page, so each has its own)
  const sentence = (p, lang) => (p.standing === "charter" && p.quote ? `${link(from, "charter/")}#q-${p.id}${lang === "zh" ? "-zh" : ""}` : undefined);
  const quoted = (p, lang) => (sentence(p, lang) ? `<a href="${sentence(p, lang)}">${k.R(p.quote[lang], lang)}</a>` : k.R(p.quote[lang], lang));
  const where = (p) => {
    const say = (lang) => { const html = k.R(p.where[lang], lang); return sentence(p, lang) ? html.replace(/href="[^"]*charter\/index\.html#[a-z]+"/u, `href="${sentence(p, lang)}"`) : html; };
    return bi(say("en"), say("zh"));
  };
  const by = (s) => ps.filter((p) => p.standing === s).length;
  const tally = [["charter", "already Charter principles", "已是宪章原则"], ["repository-rule", "repository rules", "是仓库规则"], ["candidate", "candidates", "是候选"], ["discussion", "under discussion", "仍在讨论"]].filter(([s]) => by(s) > 0);
  const tallyEn = tally.map(([s, en], i) => `${i === 0 ? cap(numEn(by(s))) : numEn(by(s))} ${by(s) === 1 && s === "candidate" ? "is a candidate" : `${by(s) === 1 ? "is" : "are"} ${by(s) === 1 && en.endsWith("s") && s !== "charter" ? en.replace(/s$/u, "").replace(/^repository rule$/u, "a repository rule") : en}`}`);
  const tallyZh = tally.map(([s, , zh]) => `${numZh(by(s))}条${zh}`);
  const body = `<main id="main" class="ax">
${PREVIEW_BANNER}
<header class="ax-head wrap">
  ${kicker(`<a href="${link(from, A.ARCHIVE_PAGES.home)}">${bi("Archive", "档案馆")}</a>`, bi("A crosswalk, not a new rulebook", "对照表，不是新规章"))}
  <h1 class="ax-title">${bi(`${cap(numEn(ps.length))} principles, and where they are written.`, `${numZh(ps.length)}条原则，以及它们写在哪里。`)}</h1>
  ${biP("p", "ax-stand", `${esc(tallyEn.join(", ").replace(/, ([^,]*)$/u, " and $1"))}. The Archive quotes; it does not rephrase, and it makes nothing a rule.`, `${esc(tallyZh.join("，"))}。档案馆只引用原文，不改写，也不因收录而把任何一条变成规则。`)}
</header>
<section class="wrap">
  <ol class="ax-prs">
  ${ps.map((p) => `<li class="ax-pr" id="${esc(p.id)}">
    <h2>${bi(big(p.name.en), big(p.name.zh))}</h2>
    <div class="ax-pr-in">
      ${p.quote ? `<blockquote>${bi(quoted(p, "en"), quoted(p, "zh"))}</blockquote>` : `<p class="where muted">${bi("No single sentence to quote.", "没有可单独引用的原句。")}</p>`}
      <p class="where"><span class="lvl${p.standing === "candidate" ? " cand" : ""}">${k.V(label(A.STANDING, p.standing))}${p.standingNote ? ` · ${k.I(p.standingNote)}` : ""}</span>${where(p)}</p>
    </div>
  </li>`).join("\n  ")}
  </ol>
  <div class="ax-note"><h2>${bi("Notes", "说明")}</h2><div>
    ${biP("p", "", "“Answer ≠ reasoning” and the Charter’s “being able to answer questions is not the same as being able to teach” are different claims; the site’s “Answers ≠ Teaching” is the second one.", "“答案正确 ≠ 推理正确”与宪章中“会回答问题不等于会教学”是两个不同的主张；网站上的“Answers ≠ Teaching”说的是后者。")}
    ${k.P("p", "", { en: "Teaching principles under study keep their own registry and numbers ([P-001 to P-006](repo:docs/research/pedagogical-principles/README.md), all candidates). The Archive links to them and gives them no new numbers.", zh: "正在研究的教学原则保留在自己的登记册中，沿用原编号（[P-001 至 P-006](repo:docs/research/pedagogical-principles/README.md)，均为候选）。档案馆只链接，不重新编号。" })}
    ${k.P("p", "", { en: "Only the founder approves Charter text. A principle listed here as a candidate or under discussion binds nothing until it is adopted where it is written.", zh: "只有创始人能批准宪章文本。这里列为候选或讨论中的原则，在其原文所在处被采纳之前，不具有约束力。" })}
  </div></div>
</section>
<div class="ax-end"></div>
</main>`;
  addPage(from, { copy: ARCHIVE_PAGE_COPY.principles, body });
}

// ---------------------------------------------------------------------------------------------
// a record page in two layers: the surface (the finding in one sentence, the record's one picture, its
// status and how far its evidence reaches, read in half a minute) and beneath it the whole record,
// every section, source and revision as written, each folded and opened in place. The surface only
// restates and points; the evidence stays in the sections.

/** every { en, zh } text inside a value, in document order */
function bilinguals(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => bilinguals(v, out));
  else if (value && typeof value === "object") {
    if (typeof value.en === "string" && typeof value.zh === "string") out.push(value);
    else Object.values(value).forEach((v) => bilinguals(v, out));
  }
  return out;
}
/** the links in some texts that open lines of code at a commit, once each, with their labels in both languages */
function pinnedLinks(texts) {
  const byUrl = new Map();
  for (const t of texts) for (const lang of ["en", "zh"]) for (const run of A.parseArchiveInline(t[lang])) {
    if (run.kind !== "link" || A.archivePinnedLines(run.ref) === undefined) continue;
    const pin = byUrl.get(run.ref.url) ?? { ref: run.ref, lines: A.archivePinnedLines(run.ref), label: {} };
    pin.label[lang] ??= run.text;
    byUrl.set(run.ref.url, pin);
  }
  return [...byUrl.values()];
}
const linkRefs = (texts) => texts.flatMap((t) => [...A.parseArchiveInline(t.en), ...A.parseArchiveInline(t.zh)]).flatMap((run) => (run.kind === "link" ? [run.ref] : []));
const span = ([a, b]) => (a === b ? String(a) : `${a}–${b}`);

/** what a folded part holds, in names and numbers: "Table, 6 rows · 17 code links" */
function partMeta(list, top) {
  const c = { tables: 0, rows: 0, figs: 0, ref: false, steps: 0, gaps: 0, sup: 0, not: 0, items: 0, entries: 0, paras: 0 };
  for (const b of list) {
    if (b.kind === "p" || b.kind === "quote") c.paras += 1;
    else if (b.kind === "list" || b.kind === "readings") c.items += b.items.length;
    else if (b.kind === "route") { c.steps += b.steps.length; c.gaps += b.steps.filter((x) => x.gap).length; }
    else if (b.kind === "table") { c.tables += 1; c.rows += b.rows.length; }
    else if (b.kind === "figure") { if (top && b.image.src === top.src && !top.detail) c.ref = true; else c.figs += 1; }
    else if (b.kind === "bounds") { c.sup += b.supports.length; c.not += b.doesNot.length; }
    else if (b.kind === "lineage") c.entries += b.entries.length;
  }
  const en = [];
  const zh = [];
  const add = (e, z) => { en.push(e); zh.push(z); };
  if (c.tables) add(c.tables === 1 ? `table, ${c.rows} rows` : `${c.tables} tables`, c.tables === 1 ? `表格，${c.rows} 行` : `表格 ${c.tables} 张`);
  if (c.steps) add(`${c.steps} steps${c.gaps ? `, ${c.gaps} gaps` : ""}`, `${c.steps} 步${c.gaps ? `，${c.gaps} 处缺口` : ""}`);
  if (c.sup) add(`${c.sup} supported, ${c.not} not`, `能支持 ${c.sup} 条，不能支持 ${c.not} 条`);
  if (c.figs) add(c.figs === 1 ? "a figure" : `${c.figs} figures`, `图 ${c.figs} 幅`);
  if (c.ref) add("figure above", "图在上方");
  if (c.entries) add(`${c.entries} dated entries`, `${c.entries} 条日期记录`);
  if (en.length === 0 && c.items) add(`${c.items} items`, `${c.items} 条`);
  if (en.length === 0 && c.paras) add(c.paras === 1 ? "one paragraph" : `${c.paras} paragraphs`, `${c.paras} 段`);
  const pins = pinnedLinks(bilinguals(list)).length;
  if (pins) add(`${pins} links to code`, `${pins} 处代码链接`);
  return { en: cap(en.join(" · ")), zh: zh.join(" · ") };
}

/** how a record opens: what it is and when, its title, its finding where it has one, and its own postcard */
function opening(r, k, { from, kind, dates, finding = "" }) {
  return `<div class="ax-own-grid">
    <div>
      <p class="ax-where"><a href="${link(from, A.ARCHIVE_PAGES.home)}">${k.V(kind.label)}</a><span class="id">${r.id}</span>${r.shelves.map((x) => `<span>${k.V(A.ARCHIVE_SHELVES[x].label)}</span>`).join("")}</p>
      <h1 class="ax-rec-title${finding ? " is-small" : ""}">${k.I(r.title)}${stamp(r)}</h1>
      ${finding}
      <p class="ax-dates">${dates.join(bi(". ", "，"))}${bi(".", "。")}</p>
    </div>
    <span class="ax-own p-${postcardOf(r)}" aria-hidden="true"></span>
  </div>`;
}

/** where the lines of code this record links to are kept (tools/archive-code.mjs), for opening them in place */
const codeFile = (r) => `assets/archive/code/${r.id.toLowerCase()}.json`;
const codeOf = (from, r) => (existsSync(join(PROTO, codeFile(r))) ? ` data-code="${link(from, codeFile(r))}"` : "");
/** marks the links whose lines are kept there; a link to anything else leads to the repository, as before */
const linesInPlace = (r, html) => (!existsSync(join(PROTO, codeFile(r))) ? html
  : Object.keys(JSON.parse(readFileSync(join(PROTO, codeFile(r)), "utf8"))).reduce((out, url) => out.replaceAll(`href="${esc(url)}"`, `href="${esc(url)}" data-lines`), html));

function layered(r, k, { from, counter, rel, missing, sourceLi, kind, dates, url }) {
  const s = r.surface;
  const figs = r.sections.flatMap((x) => x.blocks).filter((b) => b.kind === "figure");
  const figAt = s.figure ? figs.findIndex((b) => b.image.src === s.figure.src) : -1;
  const fig = figAt < 0 ? "" : figure(figs[figAt], figAt + 1, k, from, s.figure.detail ? { eager: true, detail: s.figure.detail, narrow: s.figure.narrow } : { id: `fig-${figAt + 1}`, eager: true });
  const texts = [...bilinguals(r.sections), ...bilinguals(r.sources), ...bilinguals(r.status), ...bilinguals(r.gaps), ...bilinguals(r.revisions), ...(r.abstract ? [r.abstract] : [])];
  const pins = pinnedLinks(texts).sort((a, b) => a.ref.path.localeCompare(b.ref.path) || a.lines[0] - b.lines[0] || a.lines[1] - b.lines[1]);
  const commits = [...new Set(pins.map((x) => x.ref.commit))];
  const tree = (c) => `<a class="link" href="${A.ARCHIVE_GITHUB}/tree/${c}" rel="noopener"><code>${c.slice(0, 7)}</code></a>`;
  const commitsHtml = commits.map(tree).join(", ");
  const prs = new Set([...linkRefs(texts), ...r.sources.filter((x) => x.ref).map((x) => A.parseArchiveRef(x.ref))].filter((x) => x.kind === "pr").map((x) => x.number));
  const internal = r.sources.filter((x) => x.kind === "internal").length;

  // the parts, in the record's order, then the fixed ones; numbered as they stand
  const parts = [
    ...r.sections.map((x) => ({ id: x.id, title: k.I(x.title), meta: partMeta(x.blocks, s.figure), inner: blocks(x.blocks, k, counter, from) })),
    ...(rel.length === 0 ? [] : [{
      id: "related", title: bi("Related records", "相关档案"), meta: { en: `${rel.length} records`, zh: `${rel.length} 条` },
      inner: related(from, r, rel, k),
    }]),
    {
      id: "sources", title: bi("Sources", "来源"), meta: { en: `${r.sources.length} sources${internal ? `, ${internal} kept internally` : ""}`, zh: `${r.sources.length} 项${internal ? `，其中 ${internal} 项内部保存` : ""}` },
      inner: `<ul class="ax-srcs">${r.sources.map(sourceLi).join("")}</ul>
    ${internal ? biP("p", "muted", "◌ marks material kept internally: it is described above, never quoted or linked, and stays out of the repository until the founder decides otherwise.", "◌ 表示内部保留的材料：上文只作描述，不引用、不链接，在创始人另作决定之前不进入公开仓库。") : ""}`,
    },
    ...(pins.length === 0 ? [] : [{
      id: "code", title: bi("Code, line by line", "代码，逐行可查"), meta: { en: `${pins.length} places · commit ${commits.map((c) => c.slice(0, 7)).join(", ")}`, zh: `${pins.length} 处 · 提交 ${commits.map((c) => c.slice(0, 7)).join("、")}` },
      inner: region("Code, line by line", "代码，逐行可查", `<table class="ax-num ax-pins"><caption><b>${bi("CODE", "代码")}</b>${bi(`Every place in the code this record links to, pinned to commit ${commitsHtml}. Each opens the exact lines at that commit, as they were read.`, `本档案链接到的每一处代码，固定在提交 ${commitsHtml}。每一处都打开该提交中的具体行，与当时所读一致。`)}</caption><thead><tr><th scope="col">${bi("Lines", "行")}</th><th scope="col">${bi("Cited as", "引用为")}</th></tr></thead>${[...Map.groupBy(pins, (x) => x.ref.path)].map(([path, list]) => `<tbody><tr class="f"><th scope="rowgroup" colspan="2"><code>${esc(path)}</code></th></tr>${list.map((x) => `<tr><td class="ln">${span(x.lines)}</td><td>${bi(`<a class="link" href="${esc(x.ref.url)}" rel="noopener">${A.renderArchiveInline(x.label.en ?? x.label.zh, () => undefined)}</a>`, `<a class="link" href="${esc(x.ref.url)}" rel="noopener">${A.renderArchiveInline(x.label.zh ?? x.label.en, () => undefined)}</a>`)}</td></tr>`).join("")}</tbody>`).join("")}</table>`),
    }]),
    ...(missing.length === 0 ? [] : [{
      id: "missing", title: bi("Still missing", "尚缺材料"), meta: { en: `${missing.length} items`, zh: `${missing.length} 项` },
      inner: `${biP("p", "", "Named in the record but not yet in the repository. Each is listed, never filled in.", "档案中提到、但仓库里还没有的材料。只列出，不补写。")}
    <ul class="ax-missing">${missing.map((t) => k.P("li", "", t)).join("")}</ul>`,
    }]),
    {
      id: "history", title: bi("Revision history", "修订历史"), meta: { en: `${r.revisions.length} revisions · latest ${dateEn(lastRevised(r))}`, zh: `${r.revisions.length} 次 · 最近 ${dateZh(lastRevised(r))}` },
      inner: `${region("Revision history", "修订历史", `<table class="ax-reg stack"><caption class="visually-hidden">${bi("Revisions, newest first. Revisions are added, never written over.", "修订记录，最新在前。修订只追加，不覆盖。")}</caption><thead><tr><th scope="col">${bi("Date", "日期")}</th><th scope="col">${bi("Event", "事件")}</th><th scope="col">${bi("Note", "说明")}</th></tr></thead><tbody>${r.revisions.slice().reverse().map((v) => `<tr><td class="d">${v.date}</td><td>${k.V(label(A.REVISION_EVENTS, v.event))}</td><td>${k.I(v.note)}</td></tr>`).join("")}</tbody></table>`)}
    ${biP("p", "muted", "Revisions are added, never written over. The earliest entry is at the bottom.", "修订只追加，不覆盖。最早的一条在最下面。")}`,
    },
  ];
  const no = (id) => pad(parts.findIndex((x) => x.id === id) + 1);
  const titleOf = (id) => parts.find((x) => x.id === id).title;
  const see = (row) => `<p class="see"><span class="k">${bi("Evidence", "依据")}</span>${row.see.map((id) => `<a href="#${id}"><span class="no">${no(id)}</span><span class="t">${titleOf(id)}</span></a>`).join("")}</p>`;
  const reach = `<section class="ax-reach" aria-labelledby="reach">
    <h2 id="reach">${bi("How far the evidence reaches", "证据覆盖到哪一步")}</h2>
    <div class="cols">${s.reach.map((row) => `<div class="col m-${row.mark}"><h3><span class="mk" aria-hidden="true"></span>${k.V(A.REACH_MARKS[row.mark].label)}</h3>${row.note ? `<p class="nt">${k.V(row.note)}</p>` : ""}<ul>${row.items.map((t) => `<li>${k.V(t)}</li>`).join("")}</ul>${see(row)}</div>`).join("")}</div>
  </section>`;
  const count = (n, en, zh) => [`<b>${n}</b> ${en}`, `<b>${n}</b> ${zh}`];
  const facts = [
    ...(pins.length ? [[`<a href="#code">${count(pins.length, "links to exact lines of code", "处链接直达代码行")[0]}</a>, pinned to commit ${commitsHtml}`, `<a href="#code">${count(pins.length, "links to exact lines of code", "处链接直达代码行")[1]}</a>，固定在提交 ${commitsHtml}`]] : []),
    ...(prs.size ? [count(prs.size, prs.size === 1 ? "pull request" : "pull requests", "个 PR")] : []),
    [`<a href="#sources">${count(r.sources.length, "sources", "项来源")[0]}</a>${internal ? `, ${internal} kept internally` : ""}`, `<a href="#sources">${count(r.sources.length, "sources", "项来源")[1]}</a>${internal ? `，其中 ${internal} 项内部保存` : ""}`],
    [`<a href="#history">${count(r.revisions.length, "revisions", "次修订")[0]}</a>`, `<a href="#history">${count(r.revisions.length, "revisions", "次修订")[1]}</a>`],
  ];
  const part = (x, i) => `<details class="ax-part" id="${x.id}"><summary><span class="no">${pad(i + 1)}</span><h3 class="t">${x.title}</h3><span class="m">${bi(esc(x.meta.en), esc(x.meta.zh))}</span><span class="pm" aria-hidden="true"></span></summary><div class="in">
    ${x.inner}
    </div></details>`;
  return `<main id="main" class="ax ax-two"${codeOf(from, r)}>
${PREVIEW_BANNER}
<header class="ax-rec-head ax-sf wrap">
  ${opening(r, k, { from, kind, dates, finding: biP("p", "ax-finding", esc(s.finding.en), esc(s.finding.zh)) })}
  ${statusDl(r, k, { from })}
  ${fig}
  ${reach}
  <div class="ax-verify"><p>${facts.map(([en, zh]) => `<span>${bi(en, zh)}</span>`).join("")}</p><a class="ax-open" href="#evidence">${bi("Open the evidence", "展开证据")}<span aria-hidden="true">↓</span></a></div>
</header>
<section class="ax-deep" id="evidence" aria-labelledby="evidence-h">
<div class="wrap">
  <div class="ax-sh"><span class="n">${bi("Evidence", "证据")}</span><div><h2 id="evidence-h">${bi("Everything this record rests on", "这条档案依据的全部材料")}</h2></div>${biP("p", "", "The whole record as written, part by part. Each part opens in place; links to code open the exact lines at the commit that was read, and material kept internally is named, never quoted.", "完整的档案原文，按部分排列。每一部分都可就地展开；指向代码的链接打开当时所读提交中的具体行，内部保存的材料只列名称，不引用原文。")}</div>
  <div class="ax-deep-grid">
    <aside class="ax-deep-side">
      <p class="id">${r.id}</p>
      ${commits.length ? `<p class="pin">${bi(`Code pinned to ${commitsHtml}`, `代码固定在提交 ${commitsHtml}`)}</p>` : ""}
      <button type="button" class="ax-all" data-parts-all aria-expanded="false" hidden><span class="o">${bi("Open every part", "全部展开")}</span><span class="c">${bi("Close every part", "全部收起")}</span></button>
    </aside>
    <div class="ax-body">
      ${r.abstract ? `<section class="ax-abs"><h2>${bi(r.type === "thought" ? "In brief" : "Abstract", r.type === "thought" ? "概要" : "摘要")}</h2>${k.P("p", "", r.abstract)}</section>` : ""}
      <div class="ax-parts">
    ${parts.map(part).join("\n    ")}
      </div>
      <div class="ax-citeblock"><h2 class="s" id="cite">${bi("Cite", "引用")}</h2>
      <p class="ax-cite" id="cite-text">${bi(esc(`Teachometry Archive. ${r.id}: ${plain(r.title.en)}. Numbered ${dateEn(r.issued)}; last revised ${dateEn(lastRevised(r))}. ${url("en")}`), esc(`Teachometry 档案馆。${r.id}：${plain(r.title.zh)}。${dateZh(r.issued)}编号，${dateZh(lastRevised(r))}最近修订。${url("zh")}`))}</p><button type="button" class="cite-copy" data-copy-from="cite-text"><span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>复制</span></button></div>
    </div>
  </div>
</div>
</section>
<div class="ax-end"></div>
</main>`;
}

// ================================================================ a research or thought record
const withPages = records.filter((x) => x.type !== "question");
for (const r of withPages) {
  const from = `${A.archiveRecordPath(r.id)}index.html`;
  const k = kit(from);
  const counter = { table: 0, figure: 0, surface: r.surface?.figure };
  const rel = r.related.filter((id) => shown.has(id)).map((id) => shown.get(id));
  const missing = [...(r.pending ? [r.pending] : []), ...r.gaps];
  const fixed = [
    ...(rel.length > 0 ? [["related", bi("Related records", "相关档案")]] : []),
    ["sources", bi("Sources", "来源")],
    ...(missing.length > 0 ? [["missing", bi("Still missing", "尚缺材料")]] : []),
    ["history", bi("Revision history", "修订历史")],
    ["cite", bi("Cite", "引用")],
  ];
  const toc = [...r.sections.map((s) => [s.id, k.I(s.title)]), ...fixed];
  const n = (id) => pad(toc.findIndex(([x]) => x === id) + 1);
  const h2 = (id, title) => `<h2 class="s" id="${id}"><span class="n">${n(id)}</span>${title}</h2>`;
  const sourceLi = (s) => {
    const ref = s.ref ? A.parseArchiveRef(s.ref) : undefined;
    const target = ref ? k.href(ref) : undefined;
    const name = (t, lang) => (target ? `<a class="link" href="${esc(target)}"${/^https?:/u.test(target) ? ' rel="noopener"' : ""}>${k.R(t, lang)}</a>` : k.R(t, lang));
    const tail = (lang) => [s.date ? (lang === "en" ? dateEn(s.date) : dateZh(s.date)) : "", s.note ? k.R(s.note[lang], lang) : ""].filter(Boolean).map((x) => ` · ${x}`).join("");
    const kept = s.kind === "internal" || s.kind === "pending";
    return `<li><span class="k">${k.V(label(A.SOURCE_KINDS, s.kind))}</span><span${kept ? ' class="int"' : ""}>${bi(`${name(s.label.en, "en")}${tail("en")}`, `${name(s.label.zh, "zh")}${tail("zh")}`)}</span></li>`;
  };
  const url = (lang) => `${LIVE}${lang === "zh" ? "zh-cn/" : ""}${A.archiveRecordPath(r.id)}`;
  const kind = A.ARCHIVE_RECORD_TYPES[r.type];
  const dates = [
    ...(r.since ? [bi(`Earliest source ${esc(dateEn(r.since))}`, `最早来源 ${esc(dateZh(r.since))}`)] : []),
    bi(`Numbered ${esc(dateEn(r.issued))}`, `${esc(dateZh(r.issued))}编号`),
    bi(`Last revised ${esc(dateEn(lastRevised(r)))}`, `最近修订 ${esc(dateZh(lastRevised(r)))}`),
  ];
  const body = r.surface ? layered(r, k, { from, counter, rel, missing, sourceLi, kind, dates, url }) : `<main id="main" class="ax"${codeOf(from, r)}>
${PREVIEW_BANNER}
<header class="ax-rec-head wrap">
  ${opening(r, k, { from, kind, dates })}
  ${statusDl(r, k, { from })}
</header>
<div class="wrap ax-layout">
  <nav class="ax-toc" data-aria-label-en="On this record" data-aria-label-zh="本条目录" aria-label="On this record"><h2>${bi("On this record", "本条目录")}</h2><ol>${toc.map(([id, t], i) => `<li><a href="#${id}"><span>${pad(i + 1)}</span><span>${t}</span></a></li>`).join("")}</ol></nav>
  <article class="ax-body${r.type === "thought" ? " ax-th-body" : ""}">
    ${r.abstract ? `<section class="ax-abs"><h2>${bi(r.type === "thought" ? "In brief" : "Abstract", r.type === "thought" ? "概要" : "摘要")}</h2>${k.P("p", "", r.abstract)}</section>` : ""}
    ${r.sections.map((s) => `${h2(s.id, k.I(s.title))}
    ${blocks(s.blocks, k, counter, from)}`).join("\n\n    ")}
    ${rel.length === 0 ? "" : `${h2("related", bi("Related records", "相关档案"))}
    ${related(from, r, rel, k)}`}

    ${h2("sources", bi("Sources", "来源"))}
    <ul class="ax-srcs">${r.sources.map(sourceLi).join("")}</ul>
    ${r.sources.some((s) => s.kind === "internal") ? biP("p", "muted", "◌ marks material kept internally: it is described above, never quoted or linked, and stays out of the repository until the founder decides otherwise.", "◌ 表示内部保留的材料：上文只作描述，不引用、不链接，在创始人另作决定之前不进入公开仓库。") : ""}
    ${missing.length === 0 ? "" : `${h2("missing", bi("Still missing", "尚缺材料"))}
    ${biP("p", "", "Named in the record but not yet in the repository. Each is listed, never filled in.", "档案中提到、但仓库里还没有的材料。只列出，不补写。")}
    <ul class="ax-missing">${missing.map((t) => k.P("li", "", t)).join("")}</ul>`}

    ${h2("history", bi("Revision history", "修订历史"))}
    ${region("Revision history", "修订历史", `<table class="ax-reg stack"><caption class="visually-hidden">${bi("Revisions, newest first. Revisions are added, never written over.", "修订记录，最新在前。修订只追加，不覆盖。")}</caption><thead><tr><th scope="col">${bi("Date", "日期")}</th><th scope="col">${bi("Event", "事件")}</th><th scope="col">${bi("Note", "说明")}</th></tr></thead><tbody>${r.revisions.slice().reverse().map((v) => `<tr><td class="d">${v.date}</td><td>${k.V(label(A.REVISION_EVENTS, v.event))}</td><td>${k.I(v.note)}</td></tr>`).join("")}</tbody></table>`)}
    ${biP("p", "muted", "Revisions are added, never written over. The earliest entry is at the bottom.", "修订只追加，不覆盖。最早的一条在最下面。")}

    ${h2("cite", bi("Cite", "引用"))}
    <p class="ax-cite" id="cite-text">${bi(esc(`Teachometry Archive. ${r.id}: ${plain(r.title.en)}. Numbered ${dateEn(r.issued)}; last revised ${dateEn(lastRevised(r))}. ${url("en")}`), esc(`Teachometry 档案馆。${r.id}：${plain(r.title.zh)}。${dateZh(r.issued)}编号，${dateZh(lastRevised(r))}最近修订。${url("zh")}`))}</p><button type="button" class="cite-copy" data-copy-from="cite-text"><span class="en" data-copy-label>Copy</span><span class="zh" lang="zh-CN" data-copy-label>复制</span></button>
  </article>
</div>
<div class="ax-end"></div>
</main>`;
  // the previous and next record, in the register's order, as at the end of an essay
  const at = withPages.indexOf(r), prev = withPages[at - 1], next = withPages[at + 1];
  const step = (q, dir) => (q ? `<a class="${dir}" href="${recordHref(from, q.id)}"><span class="kicker">${dir === "prev" ? bi("Previous record", "上一条") : bi("Next record", "下一条")}</span><span class="t"><span class="id">${q.id}</span> ${k.I(q.title)}</span></a>` : "<span></span>");
  const pager = `<nav class="wrap essay-nav ax-pager" aria-label="Archive records" data-aria-label-en="Archive records" data-aria-label-zh="档案">
    ${step(prev, "prev")}
    <a class="all kicker" href="${link(from, A.ARCHIVE_PAGES.all)}">${bi("All records", "全部档案")}</a>
    ${step(next, "next")}
  </nav>
`;
  addPage(from, { copy: archiveRecordCopy(r), body: linesInPlace(r, body.replace('<div class="ax-end"></div>', `${pager}<div class="ax-end"></div>`)) });
}

// ---------------------------------------------------------------------------------------------
// write
if (CHECK) {
  const out = join(PROTO, "archive");
  const want = new Map(pages.map(({ path, html }) => [path, html]));
  const have = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? have(join(dir, e.name)) : [join(dir, e.name)]));
  const stale = [];
  for (const file of existsSync(out) ? have(out) : []) {
    const path = posix.join("archive", file.slice(out.length + 1).split(/[\\/]/u).join("/"));
    if (!want.has(path)) stale.push(`${path} (not built any more)`);
    else if (readFileSync(file, "utf8") !== want.get(path)) stale.push(`${path} (out of date)`);
    want.delete(path);
  }
  for (const path of want.keys()) stale.push(`${path} (missing)`);
  if (stale.length) {
    process.stderr.write(`archive pages differ from the records and the generator; run website/prototypes/spectrum/tools/build-archive.mjs:\n  ${stale.join("\n  ")}\n`);
    process.exit(1);
  }
  process.stdout.write(`archive: ${pages.length} pages up to date\n`);
} else if (!PREVIEW) {
  const out = join(PROTO, "archive");
  rmSync(out, { recursive: true, force: true });
  for (const { path, html } of pages) {
    mkdirSync(join(PROTO, posix.dirname(path)), { recursive: true });
    writeFileSync(join(PROTO, path), html);
  }
  process.stdout.write(`archive: ${pages.length} pages, ${records.length} public of ${everything.records.length} records\n`);
} else {
  // The preview is one folder: the Archive's pages at its root (home = index.html), the styles, scripts
  // and pictures they use beside them, and every other page linked on the live site. The viewer it is
  // published in admits only its own files and Google Fonts, so the fonts come from Google Fonts.
  const own = new Map(pages.map((p) => [p.path, p.path.slice("archive/".length)]));
  if (ENTRY !== undefined) {
    const entry = `${A.archiveRecordPath(ENTRY)}index.html`;
    if (!own.has(entry)) throw new Error(`--entry ${ENTRY}: no such record page in this preview`);
    own.set("archive/index.html", "home/index.html");
    own.set(entry, "index.html");
  }
  const assets = new Set();
  const place = (sitePath) => {
    if (own.has(sitePath)) return own.get(sitePath);
    if (sitePath === "fonts.css" || sitePath.startsWith("assets/fonts/") || sitePath.endsWith(".html")) return undefined;
    if (existsSync(join(PROTO, sitePath))) { assets.add(sitePath); return `site/${sitePath}`; }
    return undefined;
  };
  const move = (v, path) => {
    if (/^(?:[a-z]+:|#|\/)/u.test(v)) return v;
    const hash = v.indexOf("#");
    const [p, h] = hash < 0 ? [v, ""] : [v.slice(0, hash), v.slice(hash)];
    const site = posix.normalize(posix.join(posix.dirname(path), p));
    const local = place(site);
    if (local === undefined) return `${LIVE}${site.endsWith(".html") ? site.replace(/(^|\/)index\.html$/u, "$1") : site}${h}`;
    return `${posix.relative(posix.dirname(own.get(path)), local) || "index.html"}${h}`;
  };
  const relocate = (html, path) => html
    .replace(/(href|src)="([^"]*)"/gu, (m, attr, v) => `${attr}="${move(v, path)}"`)
    .replace(/srcset="([^"]*)"/gu, (m, v) => `srcset="${v.split(",").map((c) => c.trim().replace(/^\S+/u, (u) => move(u, path))).join(", ")}"`);
  // the site's own families, from Google Fonts (the site serves subsets that carry only public text)
  const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,400..700;1,400..600&family=Cormorant+Garamond:ital,wght@0,400..600;1,400..600&family=Geist:wght@300..600&family=Geist+Mono:wght@400..500&family=Instrument+Serif:ital@0;1&family=Newsreader:ital,wght@0,300..600;1,300..500&family=Noto+Sans+SC:wght@400..500&family=Noto+Serif+SC:wght@400..700&display=swap">';
  // #zh or #en in the address opens the preview in that language
  const BOOT = `<script>(function(){var h=location.hash.slice(1),r=document.documentElement;if(h==="zh"||h==="en"){var t=document.querySelector("[data-lang-toggle]");if(t&&r.getAttribute("data-lang")!==h)t.click();}})();</script>`;
  rmSync(PREVIEW, { recursive: true, force: true });
  for (const { path, html } of pages) {
    const target = join(PREVIEW, own.get(path));
    mkdirSync(join(target, ".."), { recursive: true });
    const page = html.replace(/<link rel="stylesheet" href="[^"]*fonts\.css"[^>]*>\n?/gu, "").replace(/<noscript><\/noscript>\n?/gu, "");
    writeFileSync(target, relocate(page, path).replace("</head>", `${FONTS}\n</head>`).replace("</body>", `${BOOT}\n</body>`));
  }
  // the stylesheets name their own files (fonts, textures)
  for (const css of [...assets].filter((a) => a.endsWith(".css"))) {
    for (const [, u] of readFileSync(join(PROTO, css), "utf8").matchAll(/url\(["']?([^"')]+)["']?\)/gu)) {
      if (/^(?:data:|https?:)/u.test(u)) continue;
      const site = posix.normalize(posix.join(posix.dirname(css), u));
      if (existsSync(join(PROTO, site))) assets.add(site);
    }
  }
  for (const a of assets) {
    mkdirSync(join(PREVIEW, "site", posix.dirname(a)), { recursive: true });
    copyFileSync(join(PROTO, a), join(PREVIEW, "site", a));
  }
  process.stdout.write(`archive preview: ${pages.length} pages, ${records.length} records (${everything.records.filter(A.isArchivePublic).length} public), ${assets.size} files → ${PREVIEW}\n`);
}
