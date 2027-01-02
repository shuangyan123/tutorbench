import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

/**
 * The Teachometry Archive: an index of the project's research, open questions and ideas.
 *
 * The Archive is a presentation layer. Every record points to the documents, pull requests and
 * essays that hold the work itself; it never becomes a second copy of them. Records live in
 * `archive/records/<id>.json` (one file per record, both languages side by side), the principles
 * crosswalk in `archive/principles.json` and the dated strata in `archive/strata.json`. See
 * `archive/README.md` for the rules a record follows.
 *
 * Four statuses are kept apart on purpose: how far the research has gone, what the evidence can
 * establish, what the engineering changed, and whether anything binds us. A finished piece of
 * engineering can sit on an open question, and one word must never stand in for the others.
 *
 * Nothing is public by default. A record reaches the website only after the founder approves it,
 * and the approval date is recorded in the record itself.
 */

export const ARCHIVE_DIRECTORY = "archive";
export const ARCHIVE_GITHUB = "https://github.com/shuangyan123/tutorbench";

/** A text written in both languages. Both are required: the Archive has no one-language records. */
export interface Bilingual {
  readonly en: string;
  readonly zh: string;
}

interface Labelled {
  readonly label: Bilingual;
  readonly gloss?: Bilingual;
}

const L = (en: string, zh: string): Bilingual => ({ en, zh });

export const ARCHIVE_RECORD_TYPES = {
  research: { label: L("Research record", "研究档案"), plural: L("Research records", "研究档案"), prefix: "RESEARCH" },
  question: { label: L("Open question", "开放问题"), plural: L("Open questions", "开放问题"), prefix: "QUESTION" },
  thought: { label: L("Thought record", "思想档案"), plural: L("Thought records", "思想档案"), prefix: "THOUGHT" },
} as const;
export type ArchiveRecordType = keyof typeof ARCHIVE_RECORD_TYPES;

export const ARCHIVE_SHELVES = {
  teach: { label: L("Teaching ability", "AI 的教学能力"), gloss: L("What an AI tutor does at the moment it matters.", "关键时刻，AI Tutor 做了什么。") },
  eval: { label: L("Evaluation science", "评价科学"), gloss: L("Whether our judges, references and scores deserve trust.", "我们的评审、参考答案与分数是否值得信任。") },
  learn: { label: L("Learning outcomes", "学习结果"), gloss: L("What happens in the learner, which no transcript shows.", "发生在学习者身上、对话记录看不到的事。") },
  society: { label: L("Education and society", "教育与社会"), gloss: L("Cost, access, responsibility, motivation.", "成本、可及、责任与动力。") },
} as const satisfies Record<string, Labelled>;
export type ArchiveShelf = keyof typeof ARCHIVE_SHELVES;

/** How far the research has gone. The Archive's own words: a closed engineering task does not close the research. */
export const RESEARCH_PROGRESS = {
  "not-started": { label: L("Not started", "未开始") },
  scoping: { label: L("Scoping", "界定中") },
  active: { label: L("Active", "进行中") },
  open: { label: L("Open", "仍开放"), gloss: L("a stage is done, the question is not answered", "一个阶段已完成，问题尚未回答") },
  paused: { label: L("Paused", "暂停") },
  concluded: { label: L("Concluded", "已结题"), gloss: L("answered within its stated scope", "在其声明范围内已回答") },
  superseded: { label: L("Superseded or withdrawn", "被取代或撤回") },
  "not-a-study": { label: L("Not a study", "非研究项目"), gloss: L("thought records only", "仅用于思想档案") },
} as const satisfies Record<string, Labelled>;
export type ResearchProgress = keyof typeof RESEARCH_PROGRESS;

/** What the evidence can establish: the four levels of docs/research-promotion-policy-v0.1.md §B. */
export const EVIDENCE_STATUS = {
  unrecorded: { label: L("Not yet recorded", "尚未记录"), gloss: L("no evidence in the repository yet", "仓库中尚无证据") },
  hypothesis: { label: L("Hypothesis or design", "假设或设计") },
  exploratory: { label: L("Exploratory observation", "探索性观察") },
  reviewed: { label: L("Independently reviewed finding", "经独立审查的发现") },
  supported: { label: L("Supported for a specified use", "在限定用途内获得支持") },
} as const satisfies Record<string, Labelled>;
export type EvidenceStatus = keyof typeof EVIDENCE_STATUS;

/** What the evidence rests on. */
export const EVIDENCE_BASIS = {
  synthetic: { label: L("synthetic material", "合成材料") },
  "real-model": { label: L("real model replies", "真实模型回复") },
  maintainer: { label: L("maintainer review", "维护者复核") },
  independent: { label: L("independent reviewers", "独立审核者") },
  learners: { label: L("learners", "学习者") },
} as const satisfies Record<string, Labelled>;
export type EvidenceBasis = keyof typeof EVIDENCE_BASIS;

/** What the engineering changed: sections A and C of the same policy, where merging and canonical adoption are separate decisions. */
export const ENGINEERING_STATUS = {
  none: { label: L("No change", "无改动") },
  "not-applicable": { label: L("Not applicable", "不适用") },
  experimental: { label: L("Merged as experimental", "以实验身份合并") },
  completed: { label: L("Completed", "已结项") },
  canonical: { label: L("Adopted as canonical", "已采纳为正式规范") },
} as const satisfies Record<string, Labelled>;
export type EngineeringStatus = keyof typeof ENGINEERING_STATUS;

/** Whether anything binds us. Only the founder approves Charter text; nothing becomes a rule by being archived. */
export const STANDING = {
  charter: { label: L("Charter principle (approved)", "宪章原则（已批准）") },
  "repository-rule": { label: L("Repository rule", "仓库规则") },
  candidate: { label: L("Candidate", "候选") },
  discussion: { label: L("Discussion only", "仅为讨论") },
  none: { label: L("None", "无") },
} as const satisfies Record<string, Labelled>;
export type Standing = keyof typeof STANDING;

/** What a dated revision did. Modelled on the "what's new" events of systematic-review registers. */
export const REVISION_EVENTS = {
  drafted: { label: L("Record drafted", "起草档案") },
  published: { label: L("Made public", "公开") },
  "new-source": { label: L("New source added", "新增来源") },
  "materials-added": { label: L("Materials added", "补入材料") },
  "engineering-completed": { label: L("Engineering completed", "工程结项") },
  "status-changed": { label: L("Status changed", "状态变更") },
  "conclusions-changed": { label: L("Conclusions changed", "结论改变") },
  corrected: { label: L("Correction", "更正") },
  "summary-added": { label: L("Summary added", "补充摘要"), gloss: L("a plain-language summary above the evidence; the evidence is unchanged", "证据上方补入白话摘要；证据本身不变") },
  superseded: { label: L("Superseded", "被取代") },
  withdrawn: { label: L("Withdrawn", "撤回") },
} as const satisfies Record<string, Labelled>;
export type RevisionEvent = keyof typeof REVISION_EVENTS;

export const SOURCE_KINDS = {
  pr: { label: L("Pull request", "PR") },
  doc: { label: L("Document", "文档") },
  rule: { label: L("Rule", "规则") },
  issue: { label: L("Issue", "Issue") },
  essay: { label: L("Essay", "札记") },
  charter: { label: L("Charter", "宪章") },
  case: { label: L("Case", "案例") },
  external: { label: L("External", "外部") },
  internal: { label: L("Kept internal", "内部保留") },
  pending: { label: L("Pending", "待入库") },
} as const satisfies Record<string, Labelled>;
export type SourceKind = keyof typeof SOURCE_KINDS;

export interface StatusValue<T extends string> {
  readonly value: T;
  readonly note?: Bilingual;
}

export interface ArchiveStatus {
  readonly research: StatusValue<ResearchProgress>;
  readonly evidence: StatusValue<EvidenceStatus> & { readonly basis: readonly EvidenceBasis[] };
  readonly engineering: StatusValue<EngineeringStatus>;
  readonly standing: StatusValue<Standing>;
}

export type ArchiveBlock =
  | { readonly kind: "p"; readonly text: Bilingual; readonly style?: "drop" | "muted" }
  | { readonly kind: "list"; readonly items: readonly Bilingual[] }
  | { readonly kind: "route"; readonly steps: readonly ArchiveRouteStep[] }
  | { readonly kind: "table"; readonly head: readonly Bilingual[]; readonly rows: readonly (readonly Bilingual[])[]; readonly numeric: readonly number[]; readonly caption: Bilingual }
  | { readonly kind: "figure"; readonly image: ArchiveImage; readonly caption: Bilingual }
  | { readonly kind: "bounds"; readonly supports: readonly Bilingual[]; readonly doesNot: readonly Bilingual[] }
  | { readonly kind: "lineage"; readonly entries: readonly ArchiveLineageEntry[] }
  | { readonly kind: "quote"; readonly text: Bilingual; readonly cite: Bilingual }
  | { readonly kind: "readings"; readonly items: readonly { readonly name: Bilingual; readonly text: Bilingual }[] };

/** The eight steps every research task goes through. A step with no evidence in the repository is marked, never filled in. */
export const ROUTE_STEPS = {
  discovery: L("Research discovery", "研究发现"),
  verification: L("Evidence verification", "证据核实"),
  audit: L("Existing-asset audit", "已有资产审计"),
  gaps: L("Gap analysis", "缺口分析"),
  experiment: L("Controlled experiment", "对照实验"),
  change: L("Minimal engineering change", "最小工程改动"),
  review: L("Independent review", "独立审查"),
  archive: L("Archive", "归档"),
} as const;
export type RouteStep = keyof typeof ROUTE_STEPS;

export interface ArchiveRouteStep {
  readonly step: RouteStep;
  readonly text?: Bilingual;
  /** what is missing for this step: shown as a gap, never as a fact */
  readonly gap?: Bilingual;
}

export interface ArchiveImage {
  /** file under website/prototypes/spectrum/assets/archive/; `{lang}` is replaced by en or zh for a per-language image */
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: Bilingual;
}

export interface ArchiveLineageEntry {
  readonly date: string;
  readonly kind: Bilingual;
  readonly what: Bilingual;
  readonly quote?: Bilingual;
}

export interface ArchiveSection {
  readonly id: string;
  readonly title: Bilingual;
  readonly blocks: readonly ArchiveBlock[];
}

/**
 * How far a record's evidence reaches, in three marks for the surface of a record page. Each row
 * restates in plain words what a section of the record already says (`see`), never more.
 */
export const REACH_MARKS = {
  covered: { label: L("Covered", "已覆盖") },
  partly: { label: L("Partly", "部分覆盖") },
  "not-yet": { label: L("Not yet", "尚无") },
} as const satisfies Record<string, Labelled>;
export type ReachMark = keyof typeof REACH_MARKS;

export interface ArchiveReach {
  readonly mark: ReachMark;
  readonly items: readonly Bilingual[];
  /** what holds for every item in the row, such as "in synthetic material only" */
  readonly note?: Bilingual;
  /** the ids of the sections whose evidence the row restates */
  readonly see: readonly string[];
}

/**
 * The surface of a record page, read in half a minute: the finding in one sentence, the record's one
 * picture, and how far the evidence reaches. The sections below stay the record; the surface only
 * points into them, so it holds plain text and no links.
 */
export interface ArchiveSurface {
  readonly finding: Bilingual;
  /**
   * the record's one picture: a figure of its sections, by `src`. Shown whole at the top, its section
   * points up to it; with a `detail` (a rectangle as fractions of the picture: left, top, right,
   * bottom), only that part is shown at the top and the whole figure stays in its section; `narrow`
   * is a smaller rectangle for a phone, where the whole detail would be too small to read.
   */
  readonly figure?: { readonly src: string; readonly detail?: readonly [number, number, number, number]; readonly narrow?: readonly [number, number, number, number] };
  readonly reach: readonly ArchiveReach[];
}

/** The fixed headings of an open question (the founder's brief, §3 B). Each one is optional. */
export const QUESTION_FIELDS = {
  why: L("Why it matters", "为什么重要"),
  aim: L("What we want to know", "要研究什么"),
  exists: L("What exists", "已有基础"),
  hypotheses: L("Hypotheses", "当前假设"),
  test: L("How to test or refute", "如何验证或证伪"),
  missing: L("What is missing", "缺少什么"),
  stage: L("Stage", "阶段"),
} as const;
export type QuestionField = keyof typeof QUESTION_FIELDS;

export interface ArchiveSource {
  readonly kind: SourceKind;
  readonly label: Bilingual;
  /** a reference in the Archive's link syntax (repo:, pr:, issue:, site:, https:), absent for a pending source */
  readonly ref?: string;
  readonly date?: string;
  readonly note?: Bilingual;
}

export interface ArchiveRevision {
  readonly date: string;
  readonly event: RevisionEvent;
  readonly note: Bilingual;
}

export interface ArchivePublication {
  readonly public: boolean;
  /** the date the founder approved publication; required when public */
  readonly approved?: string;
}

export interface ArchiveRecord {
  readonly id: string;
  readonly type: ArchiveRecordType;
  readonly title: Bilingual;
  readonly shelves: readonly ArchiveShelf[];
  /** the date the ID was issued: fixed for ever */
  readonly issued: string;
  /** the earliest dated evidence the record rests on, when it is older than the record */
  readonly since?: string;
  /** one line on where the record stands, for lists */
  readonly line: Bilingual;
  readonly status: ArchiveStatus;
  readonly abstract?: Bilingual;
  /** the plain-language surface of the record page; the sections, sources and revisions stay the evidence beneath it */
  readonly surface?: ArchiveSurface;
  readonly sections: readonly ArchiveSection[];
  readonly question?: Readonly<Partial<Record<QuestionField, Bilingual | readonly Bilingual[]>>>;
  readonly sources: readonly ArchiveSource[];
  readonly related: readonly string[];
  /** materials the record names but the repository does not hold yet */
  readonly gaps: readonly Bilingual[];
  /** when set, the record cannot be made public: its materials are not in the repository */
  readonly pending?: Bilingual;
  readonly revisions: readonly ArchiveRevision[];
  readonly publication: ArchivePublication;
}

export interface ArchivePrinciple {
  readonly id: string;
  readonly name: Bilingual;
  readonly standing: Standing;
  readonly standingNote?: Bilingual;
  readonly where: Bilingual;
  readonly quote?: Bilingual;
}

export interface ArchiveStratum {
  readonly month: string;
  readonly title: Bilingual;
  readonly events: readonly { readonly date: string; readonly text: Bilingual; readonly ref?: string }[];
}

export interface Archive {
  readonly records: readonly ArchiveRecord[];
  readonly principles: readonly ArchivePrinciple[];
  readonly strata: readonly ArchiveStratum[];
}

// ---------------------------------------------------------------------------------------------
// links and inline markup

/** The Archive's link syntax. Text may use [label](ref), `code` and *emphasis*; nothing else is markup. */
export type ArchiveRef =
  | { readonly kind: "repo"; readonly path: string; readonly anchor: string; readonly url: string; readonly commit?: string }
  | { readonly kind: "pr" | "issue"; readonly number: number; readonly url: string }
  | { readonly kind: "site"; readonly path: string; readonly anchor: string }
  | { readonly kind: "record"; readonly id: string }
  | { readonly kind: "external"; readonly url: string };

const ID_PATTERN = /^(RESEARCH|QUESTION|THOUGHT)-(\d{3})$/u;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

export function parseArchiveRef(ref: string): ArchiveRef {
  const split = (value: string): [string, string] => {
    const hash = value.indexOf("#");
    return hash < 0 ? [value, ""] : [value.slice(0, hash), value.slice(hash)];
  };
  // repo:<path>#<anchor> links to main; repo@<commit>:<path>#L1-L9 pins a line range to the commit an audit read
  const repo = /^repo(?:@([0-9a-f]{40}))?:(.*)$/u.exec(ref);
  if (repo !== null) {
    const commit = repo[1];
    const [path, anchor] = split(repo[2] ?? "");
    if (path === "" || path.startsWith("/") || path.includes("..") || /\s/u.test(path)) throw new Error(`Bad repository path in ${ref}`);
    const url = `${ARCHIVE_GITHUB}/blob/${commit ?? "main"}/${path}${anchor}`;
    return commit === undefined ? { kind: "repo", path, anchor, url } : { kind: "repo", path, anchor, url, commit };
  }
  const numbered = /^(pr|issue):(\d+)$/u.exec(ref);
  if (numbered !== null) {
    const kind = numbered[1] === "pr" ? "pr" : "issue";
    const number = Number(numbered[2]);
    return { kind, number, url: `${ARCHIVE_GITHUB}/${kind === "pr" ? "pull" : "issues"}/${number}` };
  }
  if (ref.startsWith("site:")) {
    const [path, anchor] = split(ref.slice(5));
    // the folder of a Chinese case ends in its locale, zh-CN, so capitals are allowed
    if (!/^(?:[A-Za-z0-9-]+\/)*$/u.test(path)) throw new Error(`Bad site path in ${ref}: write a folder such as charter/ or blog/<slug>/`);
    return { kind: "site", path, anchor };
  }
  if (ref.startsWith("record:")) {
    const id = ref.slice(7);
    if (!ID_PATTERN.test(id)) throw new Error(`Bad record reference ${ref}`);
    return { kind: "record", id };
  }
  if (/^https:\/\/[^\s"<>]+$/u.test(ref)) return { kind: "external", url: ref };
  throw new Error(`Unknown link reference: ${ref}`);
}

export type ArchiveInline =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "em"; readonly text: string }
  | { readonly kind: "link"; readonly text: string; readonly ref: ArchiveRef };

/** Splits a text into runs of plain text, code, emphasis and links. Unclosed markup stays as text. */
export function parseArchiveInline(text: string): ArchiveInline[] {
  const out: ArchiveInline[] = [];
  let plain = "";
  let index = 0;
  const flush = (): void => {
    if (plain !== "") out.push({ kind: "text", text: plain });
    plain = "";
  };
  while (index < text.length) {
    const char = text[index];
    if (char === "`") {
      const end = text.indexOf("`", index + 1);
      if (end > index + 1) {
        flush();
        out.push({ kind: "code", text: text.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }
    if (char === "*") {
      const end = text.indexOf("*", index + 1);
      if (end > index + 1 && !/\s/u.test(text[index + 1] ?? " ")) {
        flush();
        out.push({ kind: "em", text: text.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }
    if (char === "[") {
      const close = text.indexOf("](", index + 1);
      const end = close < 0 ? -1 : text.indexOf(")", close + 2);
      if (close > index + 1 && end > close + 2) {
        flush();
        out.push({ kind: "link", text: text.slice(index + 1, close), ref: parseArchiveRef(text.slice(close + 2, end)) });
        index = end + 1;
        continue;
      }
    }
    plain += char;
    index += 1;
  }
  flush();
  return out;
}

const escapeText = (value: string): string => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const escapeAttr = (value: string): string => escapeText(value).replaceAll('"', "&quot;");

/**
 * Renders a text's inline markup as HTML. `href` gives the address for a reference, or undefined
 * when the link must not be drawn (a record that is not public): its label is then kept as text.
 * `title`, when given, may add a hover title to a link, such as the file and lines a pinned link opens.
 */
export function renderArchiveInline(text: string, href: (ref: ArchiveRef) => string | undefined, title?: (ref: ArchiveRef) => string | undefined): string {
  return parseArchiveInline(text).map((run) => {
    switch (run.kind) {
      case "text": return escapeText(run.text);
      case "code": return `<code>${escapeText(run.text)}</code>`;
      case "em": return `<em>${escapeText(run.text)}</em>`;
      case "link": {
        const target = href(run.ref);
        if (target === undefined) return escapeText(run.text);
        const outside = /^https?:/u.test(target);
        const hover = title?.(run.ref);
        return `<a class="link" href="${escapeAttr(target)}"${hover === undefined ? "" : ` title="${escapeAttr(hover)}"`}${outside ? ' rel="noopener"' : ""}>${renderLabel(run.text)}</a>`;
      }
    }
  }).join("");
}

/** The lines a pinned repository link opens: "#L10-L20" → [10, 20], "#L7" → [7, 7]; undefined for any other link. */
export function archivePinnedLines(ref: ArchiveRef): readonly [number, number] | undefined {
  if (ref.kind !== "repo" || ref.commit === undefined) return undefined;
  const match = /^#L(\d+)(?:-L(\d+))?$/u.exec(ref.anchor);
  if (match === null) return undefined;
  const first = Number(match[1]);
  return [first, match[2] === undefined ? first : Number(match[2])];
}

/** Lines that hold what only an evaluator may see: the site never carries a copy of them, a link leads to the repository. */
export function archiveEvaluatorSide(lines: readonly string[]): boolean {
  return lines.some((line) => /evaluatorOnly|evaluatorReferenceState|groundTruth|knownMisconception|hiddenReasoning/iu.test(line));
}

/** A link's label may hold `code` and *emphasis*, never another link. */
function renderLabel(label: string): string {
  return parseArchiveInline(label.replaceAll("[", "&#91;")).map((run) => {
    const text = escapeText(run.text).replaceAll("&amp;#91;", "[");
    return run.kind === "code" ? `<code>${text}</code>` : run.kind === "em" ? `<em>${text}</em>` : text;
  }).join("");
}

/** The text with its markup removed, for titles, descriptions and search. */
export function archivePlainText(text: string): string {
  return parseArchiveInline(text).map((run) => (run.kind === "link" ? parseArchiveInline(run.text.replaceAll("[", "&#91;")).map((inner) => inner.text).join("").replaceAll("&#91;", "[") : run.text)).join("");
}

// ---------------------------------------------------------------------------------------------
// routes

/** Research and thought records have a page of their own; an open question is a section of the questions page. */
export function archiveRecordPath(id: string): string {
  const slug = id.toLowerCase();
  return id.startsWith("QUESTION-") ? `archive/questions/#${slug}` : `archive/${slug}/`;
}

export const ARCHIVE_PAGES = {
  home: "archive/",
  all: "archive/all/",
  questions: "archive/questions/",
  principles: "archive/principles/",
} as const;

export const isArchivePublic = (record: ArchiveRecord): boolean => record.publication.public;

/** The site routes the Archive publishes ("/archive/", "/archive/research-001/", ...). */
export function archiveRoutes(archive: Archive): string[] {
  const records = archive.records.filter((record) => isArchivePublic(record) && record.type !== "question");
  return [
    ...Object.values(ARCHIVE_PAGES).map((path) => `/${path}`),
    ...records.map((record) => `/${archiveRecordPath(record.id)}`),
  ];
}

// ---------------------------------------------------------------------------------------------
// reading and checking the files

class ArchiveError extends Error {}

type Json = unknown;
interface Ctx { readonly file: string; readonly at: string }
const fail = (ctx: Ctx, message: string): never => {
  throw new ArchiveError(`${ctx.file}: ${ctx.at === "" ? "" : `${ctx.at}: `}${message}`);
};
const sub = (ctx: Ctx, key: string | number): Ctx => ({ file: ctx.file, at: ctx.at === "" ? String(key) : `${ctx.at}.${key}` });

function object(value: Json, ctx: Ctx, keys: readonly string[], required: readonly string[] = keys): Record<string, Json> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fail(ctx, "expected an object");
  const record = value as Record<string, Json>;
  for (const key of Object.keys(record)) if (!keys.includes(key)) fail(ctx, `unknown field "${key}"`);
  for (const key of required) if (record[key] === undefined) fail(ctx, `missing field "${key}"`);
  return record;
}
function string(value: Json, ctx: Ctx): string {
  if (typeof value !== "string" || value.trim() === "" || value !== value.trim()) return fail(ctx, "expected a non-empty trimmed string");
  return value;
}
function date(value: Json, ctx: Ctx): string {
  const text = string(value, ctx);
  if (!DATE_PATTERN.test(text) || Number.isNaN(Date.parse(`${text}T00:00:00Z`))) fail(ctx, `expected a date YYYY-MM-DD, got ${text}`);
  return text;
}
function array(value: Json, ctx: Ctx, nonEmpty = false): Json[] {
  if (!Array.isArray(value)) return fail(ctx, "expected a list");
  if (nonEmpty && value.length === 0) fail(ctx, "expected at least one item");
  return value;
}
function oneOf<T extends string>(value: Json, ctx: Ctx, vocabulary: Readonly<Record<T, unknown>>): T {
  const text = string(value, ctx);
  if (!Object.hasOwn(vocabulary, text)) fail(ctx, `"${text}" is not one of ${Object.keys(vocabulary).join(", ")}`);
  return text as T;
}
function bilingual(value: Json, ctx: Ctx): Bilingual {
  const record = object(value, ctx, ["en", "zh"]);
  const en = string(record.en, sub(ctx, "en"));
  const zh = string(record.zh, sub(ctx, "zh"));
  for (const [text, at] of [[en, "en"], [zh, "zh"]] as const) {
    try {
      parseArchiveInline(text);
    } catch (error) {
      fail(sub(ctx, at), (error as Error).message);
    }
    // the Archive never shows a local path, an email address or a private note as public text
    if (/[A-Za-z]:\\|\/home\/|\/Users\/|\/mnt\//u.test(text)) fail(sub(ctx, at), "contains a local file path");
    // link targets such as repo@<commit>:path are references, not addresses: check the words around them
    if (/[^\s@()[\]]+@[^\s@()[\]]+\.[a-z]{2,}/iu.test(text.replace(/\]\([^)]*\)/gu, "]"))) fail(sub(ctx, at), "contains an email address");
  }
  if (/[㐀-鿿]/u.test(en)) fail(sub(ctx, "en"), "English text contains Chinese characters");
  return { en, zh };
}
function bilingualList(value: Json, ctx: Ctx, nonEmpty = false): Bilingual[] {
  return array(value, ctx, nonEmpty).map((item, index) => bilingual(item, sub(ctx, index)));
}
function optional<T>(value: Json, read: (value: Json) => T): T | undefined {
  return value === undefined ? undefined : read(value);
}

function parseStatus(value: Json, ctx: Ctx): ArchiveStatus {
  const record = object(value, ctx, ["research", "evidence", "engineering", "standing"]);
  const axis = <T extends string>(key: string, vocabulary: Readonly<Record<T, unknown>>, extra: readonly string[] = []): { value: T; note?: Bilingual; raw: Record<string, Json> } => {
    const at = sub(ctx, key);
    const raw = object(record[key], at, ["value", "note", ...extra], ["value"]);
    const note = optional(raw.note, (v) => bilingual(v, sub(at, "note")));
    return { value: oneOf(raw.value, sub(at, "value"), vocabulary), ...(note === undefined ? {} : { note }), raw };
  };
  const research = axis("research", RESEARCH_PROGRESS);
  const evidence = axis("evidence", EVIDENCE_STATUS, ["basis"]);
  const engineering = axis("engineering", ENGINEERING_STATUS);
  const standing = axis("standing", STANDING);
  const basis = array(evidence.raw.basis ?? [], sub(ctx, "evidence.basis")).map((item, index) => oneOf(item, sub(ctx, `evidence.basis.${index}`), EVIDENCE_BASIS));
  if (new Set(basis).size !== basis.length) fail(ctx, "evidence.basis repeats a value");
  const plain = <T extends string>(axisValue: { value: T; note?: Bilingual }): StatusValue<T> => (axisValue.note === undefined ? { value: axisValue.value } : { value: axisValue.value, note: axisValue.note });
  return {
    research: plain(research),
    evidence: { ...plain(evidence), basis },
    engineering: plain(engineering),
    standing: plain(standing),
  };
}

function parseImage(value: Json, ctx: Ctx): ArchiveImage {
  const record = object(value, ctx, ["src", "width", "height", "alt"]);
  const src = string(record.src, sub(ctx, "src"));
  if (!/^[a-z0-9-]+(?:-\{lang\})?\.(?:webp|jpg|png)$/u.test(src)) fail(sub(ctx, "src"), "expected a file name in assets/archive/, such as verdict-{lang}.webp");
  const size = (key: "width" | "height"): number => {
    const number = record[key];
    if (typeof number !== "number" || !Number.isInteger(number) || number <= 0) return fail(sub(ctx, key), "expected a positive whole number");
    return number;
  };
  return { src, width: size("width"), height: size("height"), alt: bilingual(record.alt, sub(ctx, "alt")) };
}

function parseBlock(value: Json, ctx: Ctx): ArchiveBlock {
  const kind = typeof value === "object" && value !== null ? (value as Record<string, Json>).kind : undefined;
  switch (kind) {
    case "p": {
      const record = object(value, ctx, ["kind", "text", "style"], ["kind", "text"]);
      const style = record.style === undefined ? undefined : oneOf(record.style, sub(ctx, "style"), { drop: 1, muted: 1 });
      return { kind, text: bilingual(record.text, sub(ctx, "text")), ...(style === undefined ? {} : { style }) };
    }
    case "list": {
      const record = object(value, ctx, ["kind", "items"]);
      return { kind, items: bilingualList(record.items, sub(ctx, "items"), true) };
    }
    case "route": {
      const record = object(value, ctx, ["kind", "steps"]);
      const steps = array(record.steps, sub(ctx, "steps"), true).map((item, index) => {
        const at = sub(ctx, `steps.${index}`);
        const step = object(item, at, ["step", "text", "gap"], ["step"]);
        const text = optional(step.text, (v) => bilingual(v, sub(at, "text")));
        const gap = optional(step.gap, (v) => bilingual(v, sub(at, "gap")));
        if (text === undefined && gap === undefined) fail(at, "a step needs a text, a gap, or both");
        return { step: oneOf(step.step, sub(at, "step"), ROUTE_STEPS), ...(text === undefined ? {} : { text }), ...(gap === undefined ? {} : { gap }) };
      });
      const order = Object.keys(ROUTE_STEPS);
      if (steps.map((s) => s.step).join() !== order.join()) fail(ctx, `a route lists the eight steps in order: ${order.join(", ")}`);
      return { kind, steps };
    }
    case "table": {
      const record = object(value, ctx, ["kind", "head", "rows", "numeric", "caption"], ["kind", "head", "rows", "caption"]);
      const head = bilingualList(record.head, sub(ctx, "head"), true);
      const rows = array(record.rows, sub(ctx, "rows"), true).map((row, index) => {
        const cells = bilingualList(row, sub(ctx, `rows.${index}`), true);
        if (cells.length !== head.length) fail(sub(ctx, `rows.${index}`), `expected ${head.length} cells`);
        return cells;
      });
      const numeric = array(record.numeric ?? [], sub(ctx, "numeric")).map((n, index) => {
        if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n >= head.length) return fail(sub(ctx, `numeric.${index}`), "expected a column index");
        return n;
      });
      return { kind, head, rows, numeric, caption: bilingual(record.caption, sub(ctx, "caption")) };
    }
    case "figure": {
      const record = object(value, ctx, ["kind", "image", "caption"]);
      return { kind, image: parseImage(record.image, sub(ctx, "image")), caption: bilingual(record.caption, sub(ctx, "caption")) };
    }
    case "bounds": {
      const record = object(value, ctx, ["kind", "supports", "doesNot"]);
      return { kind, supports: bilingualList(record.supports, sub(ctx, "supports"), true), doesNot: bilingualList(record.doesNot, sub(ctx, "doesNot"), true) };
    }
    case "lineage": {
      const record = object(value, ctx, ["kind", "entries"]);
      const entries = array(record.entries, sub(ctx, "entries"), true).map((item, index) => {
        const at = sub(ctx, `entries.${index}`);
        const entry = object(item, at, ["date", "kind", "what", "quote"], ["date", "kind", "what"]);
        const quote = optional(entry.quote, (v) => bilingual(v, sub(at, "quote")));
        return { date: date(entry.date, sub(at, "date")), kind: bilingual(entry.kind, sub(at, "kind")), what: bilingual(entry.what, sub(at, "what")), ...(quote === undefined ? {} : { quote }) };
      });
      const dates = entries.map((entry) => entry.date);
      if (dates.join() !== [...dates].sort().join()) fail(ctx, "lineage entries are listed oldest first");
      return { kind, entries };
    }
    case "quote": {
      const record = object(value, ctx, ["kind", "text", "cite"]);
      return { kind, text: bilingual(record.text, sub(ctx, "text")), cite: bilingual(record.cite, sub(ctx, "cite")) };
    }
    case "readings": {
      const record = object(value, ctx, ["kind", "items"]);
      const items = array(record.items, sub(ctx, "items"), true).map((item, index) => {
        const at = sub(ctx, `items.${index}`);
        const reading = object(item, at, ["name", "text"]);
        return { name: bilingual(reading.name, sub(at, "name")), text: bilingual(reading.text, sub(at, "text")) };
      });
      return { kind, items };
    }
    default:
      return fail(ctx, `unknown block kind ${JSON.stringify(kind)}`);
  }
}

/** The surface is plain words: no links, code or emphasis, so it can only restate what the sections hold. */
function plainBilingual(value: Json, ctx: Ctx, max: { en: number; zh: number }): Bilingual {
  const text = bilingual(value, ctx);
  for (const lang of ["en", "zh"] as const) {
    const runs = parseArchiveInline(text[lang]);
    if (runs.some((run) => run.kind !== "text")) fail(sub(ctx, lang), "the surface is plain text: no links, code or emphasis");
    if ([...text[lang]].length > max[lang]) fail(sub(ctx, lang), `keep it short: at most ${max[lang]} characters`);
  }
  return text;
}

function parseSurface(value: Json, ctx: Ctx, type: ArchiveRecordType, sections: readonly ArchiveSection[]): ArchiveSurface {
  if (type === "question") fail(ctx, "an open question has no page of its own, so no surface");
  const raw = object(value, ctx, ["finding", "figure", "reach"], ["finding", "reach"]);
  // one sentence: a reader takes it in at a glance
  const finding = plainBilingual(raw.finding, sub(ctx, "finding"), { en: 200, zh: 90 });
  if (/[.!?]\s+\S/u.test(finding.en) || /[。！？].+/u.test(finding.zh)) fail(sub(ctx, "finding"), "the finding is one sentence");
  const figures = sections.flatMap((section) => section.blocks.flatMap((block) => (block.kind === "figure" ? [block.image.src] : [])));
  const figure = optional(raw.figure, (v) => {
    const at = sub(ctx, "figure");
    const fig = object(v, at, ["src", "detail", "narrow"], ["src"]);
    const src = string(fig.src, sub(at, "src"));
    if (!figures.includes(src)) fail(sub(at, "src"), `not a figure of this record (${figures.join(", ") || "it has none"})`);
    const rect = (value: Json, key: string): [number, number, number, number] => {
      const box = array(value, sub(at, key)).map((n) => (typeof n === "number" && n >= 0 && n <= 1 ? n : fail(sub(at, key), "fractions of the picture, from 0 to 1")));
      const [left, top, right, bottom] = box;
      if (box.length !== 4 || left === undefined || top === undefined || right === undefined || bottom === undefined || left >= right || top >= bottom) return fail(sub(at, key), "four fractions: left, top, right, bottom");
      return [left, top, right, bottom];
    };
    if (fig.detail === undefined) return fig.narrow === undefined ? { src } : fail(sub(at, "narrow"), "a narrow rectangle refines a detail: give the detail first");
    return { src, detail: rect(fig.detail, "detail"), ...(fig.narrow === undefined ? {} : { narrow: rect(fig.narrow, "narrow") }) };
  });
  const ids = sections.map((section) => section.id);
  const marks = Object.keys(REACH_MARKS);
  const reach = array(raw.reach, sub(ctx, "reach"), true).map((item, index) => {
    const at = sub(ctx, `reach.${index}`);
    const row = object(item, at, ["mark", "items", "note", "see"], ["mark", "items", "see"]);
    const mark = oneOf(row.mark, sub(at, "mark"), REACH_MARKS);
    const items = array(row.items, sub(at, "items"), true).map((entry, n) => plainBilingual(entry, sub(at, `items.${n}`), { en: 90, zh: 40 }));
    if (items.length > 6) fail(sub(at, "items"), "at most six items a row");
    const note = optional(row.note, (v) => plainBilingual(v, sub(at, "note"), { en: 60, zh: 24 }));
    const see = array(row.see, sub(at, "see"), true).map((entry, n) => {
      const id = string(entry, sub(at, `see.${n}`));
      if (!ids.includes(id)) fail(sub(at, `see.${n}`), `no section "${id}" in this record`);
      return id;
    });
    if (new Set(see).size !== see.length || see.length > 3) fail(sub(at, "see"), "name each section once, at most three");
    return { mark, items, ...(note === undefined ? {} : { note }), see };
  });
  const order = reach.map((row) => marks.indexOf(row.mark));
  if (order.join() !== [...new Set(order)].sort((a, b) => a - b).join()) fail(sub(ctx, "reach"), `one row a mark, in the order ${marks.join(", ")}`);
  return { finding, ...(figure === undefined ? {} : { figure }), reach };
}

const RECORD_KEYS = ["id", "type", "title", "shelves", "issued", "since", "line", "status", "abstract", "surface", "sections", "question", "sources", "related", "gaps", "pending", "revisions", "publication"] as const;
const RECORD_REQUIRED = ["id", "type", "title", "shelves", "issued", "line", "status", "sources", "related", "gaps", "revisions", "publication"] as const;

/** Reads one record file, checking every field. Throws with the file and field on the first problem. */
export function parseArchiveRecord(value: Json, file: string): ArchiveRecord {
  const ctx: Ctx = { file, at: "" };
  const record = object(value, ctx, RECORD_KEYS, RECORD_REQUIRED);
  const id = string(record.id, sub(ctx, "id"));
  const match = ID_PATTERN.exec(id);
  if (match === null) fail(sub(ctx, "id"), `expected RESEARCH-001, QUESTION-001 or THOUGHT-001, got ${id}`);
  const type = oneOf(record.type, sub(ctx, "type"), ARCHIVE_RECORD_TYPES);
  if (ARCHIVE_RECORD_TYPES[type].prefix !== match?.[1]) fail(sub(ctx, "type"), `${id} is not a ${type} ID`);
  const shelves = array(record.shelves, sub(ctx, "shelves"), true).map((item, index) => oneOf(item, sub(ctx, `shelves.${index}`), ARCHIVE_SHELVES));
  if (new Set(shelves).size !== shelves.length) fail(sub(ctx, "shelves"), "a shelf is listed twice");
  const issued = date(record.issued, sub(ctx, "issued"));
  const since = optional(record.since, (v) => date(v, sub(ctx, "since")));
  if (since !== undefined && since > issued) fail(sub(ctx, "since"), "the earliest evidence cannot be newer than the record");
  const status = parseStatus(record.status, sub(ctx, "status"));
  if (type === "thought" && status.research.value !== "not-a-study") fail(sub(ctx, "status.research"), "a thought record is not a study: use not-a-study");
  if (type !== "thought" && status.research.value === "not-a-study") fail(sub(ctx, "status.research"), "not-a-study is for thought records only");
  if (status.evidence.value !== "unrecorded" && status.evidence.value !== "hypothesis" && status.evidence.basis.length === 0) fail(sub(ctx, "status.evidence.basis"), "say what the evidence rests on");
  if ((status.evidence.value === "reviewed" || status.evidence.value === "supported") && !status.evidence.basis.includes("independent") && !status.evidence.basis.includes("learners")) {
    fail(sub(ctx, "status.evidence"), "a reviewed or supported finding needs independent reviewers or learners in its basis");
  }
  const abstract = optional(record.abstract, (v) => bilingual(v, sub(ctx, "abstract")));
  const sections = array(record.sections ?? [], sub(ctx, "sections")).map((item, index) => {
    const at = sub(ctx, `sections.${index}`);
    const section = object(item, at, ["id", "title", "blocks"]);
    const sectionId = string(section.id, sub(at, "id"));
    if (!/^[a-z][a-z0-9-]*$/u.test(sectionId)) fail(sub(at, "id"), "expected a lower-case anchor id");
    return { id: sectionId, title: bilingual(section.title, sub(at, "title")), blocks: array(section.blocks, sub(at, "blocks"), true).map((block, n) => parseBlock(block, sub(at, `blocks.${n}`))) };
  });
  if (new Set(sections.map((s) => s.id)).size !== sections.length) fail(sub(ctx, "sections"), "two sections share an id");
  const surface = optional(record.surface, (v) => parseSurface(v, sub(ctx, "surface"), type, sections));
  let question: ArchiveRecord["question"];
  if (record.question !== undefined) {
    if (type !== "question") fail(sub(ctx, "question"), "only an open question has question fields");
    const raw = object(record.question, sub(ctx, "question"), Object.keys(QUESTION_FIELDS), []);
    const fields: Partial<Record<QuestionField, Bilingual | readonly Bilingual[]>> = {};
    for (const [key, item] of Object.entries(raw)) {
      fields[key as QuestionField] = Array.isArray(item) ? bilingualList(item, sub(ctx, `question.${key}`), true) : bilingual(item, sub(ctx, `question.${key}`));
    }
    question = fields;
  }
  if (type === "question" && sections.length > 0) fail(sub(ctx, "sections"), "an open question uses question fields, not sections");
  const sources = array(record.sources, sub(ctx, "sources")).map((item, index) => {
    const at = sub(ctx, `sources.${index}`);
    const source = object(item, at, ["kind", "label", "ref", "date", "note"], ["kind", "label"]);
    const kind = oneOf(source.kind, sub(at, "kind"), SOURCE_KINDS);
    const ref = optional(source.ref, (v) => string(v, sub(at, "ref")));
    if (ref !== undefined) {
      try {
        parseArchiveRef(ref);
      } catch (error) {
        fail(sub(at, "ref"), (error as Error).message);
      }
    }
    const unlinked = kind === "pending" || kind === "internal";
    if (unlinked !== (ref === undefined)) fail(at, unlinked ? `a${kind === "internal" ? "n internal" : " pending"} source has no public link` : "a source needs a link");
    const sourceDate = optional(source.date, (v) => date(v, sub(at, "date")));
    const note = optional(source.note, (v) => bilingual(v, sub(at, "note")));
    return { kind, label: bilingual(source.label, sub(at, "label")), ...(ref === undefined ? {} : { ref }), ...(sourceDate === undefined ? {} : { date: sourceDate }), ...(note === undefined ? {} : { note }) };
  });
  const related = array(record.related, sub(ctx, "related")).map((item, index) => {
    const relatedId = string(item, sub(ctx, `related.${index}`));
    if (!ID_PATTERN.test(relatedId) || relatedId === id) fail(sub(ctx, `related.${index}`), `bad related record ${relatedId}`);
    return relatedId;
  });
  const gaps = bilingualList(record.gaps, sub(ctx, "gaps"));
  const pending = optional(record.pending, (v) => bilingual(v, sub(ctx, "pending")));
  const revisions = array(record.revisions, sub(ctx, "revisions"), true).map((item, index) => {
    const at = sub(ctx, `revisions.${index}`);
    const revision = object(item, at, ["date", "event", "note"]);
    return { date: date(revision.date, sub(at, "date")), event: oneOf(revision.event, sub(at, "event"), REVISION_EVENTS), note: bilingual(revision.note, sub(at, "note")) };
  });
  const dates = revisions.map((revision) => revision.date);
  if (dates.join() !== [...dates].sort().join()) fail(sub(ctx, "revisions"), "revisions are appended in date order, oldest first; never rewrite an earlier one");
  if ((revisions[0]?.date ?? "") < (since ?? issued) && revisions[0]?.event === "drafted") fail(sub(ctx, "revisions"), "the record cannot be drafted before its evidence");
  const publicationRaw = object(record.publication, sub(ctx, "publication"), ["public", "approved"], ["public"]);
  if (typeof publicationRaw.public !== "boolean") fail(sub(ctx, "publication.public"), "expected true or false");
  const approved = optional(publicationRaw.approved, (v) => date(v, sub(ctx, "publication.approved")));
  const publication: ArchivePublication = approved === undefined ? { public: publicationRaw.public === true } : { public: publicationRaw.public === true, approved };
  if (publication.public && approved === undefined) fail(sub(ctx, "publication"), "a public record needs the date the founder approved it");
  if (publication.public && pending !== undefined) fail(sub(ctx, "publication"), "a record whose materials are pending cannot be public");
  if (publication.public && !revisions.some((revision) => revision.event === "published" && revision.date === approved)) {
    fail(sub(ctx, "revisions"), "making a record public adds a \"published\" revision on the approval date");
  }
  return {
    id,
    type,
    title: bilingual(record.title, sub(ctx, "title")),
    shelves,
    issued,
    ...(since === undefined ? {} : { since }),
    line: bilingual(record.line, sub(ctx, "line")),
    status,
    ...(abstract === undefined ? {} : { abstract }),
    ...(surface === undefined ? {} : { surface }),
    sections,
    ...(question === undefined ? {} : { question }),
    sources,
    related,
    gaps,
    ...(pending === undefined ? {} : { pending }),
    revisions,
    publication,
  };
}

export function parseArchivePrinciples(value: Json, file: string): ArchivePrinciple[] {
  const ctx: Ctx = { file, at: "" };
  const root = object(value, ctx, ["principles"]);
  const principles = array(root.principles, sub(ctx, "principles"), true).map((item, index) => {
    const at = sub(ctx, `principles.${index}`);
    const raw = object(item, at, ["id", "name", "standing", "standingNote", "where", "quote"], ["id", "name", "standing", "where"]);
    const id = string(raw.id, sub(at, "id"));
    if (!/^[a-z][a-z0-9-]*$/u.test(id)) fail(sub(at, "id"), "expected a lower-case anchor id");
    const standingNote = optional(raw.standingNote, (v) => bilingual(v, sub(at, "standingNote")));
    const quote = optional(raw.quote, (v) => bilingual(v, sub(at, "quote")));
    return {
      id,
      name: bilingual(raw.name, sub(at, "name")),
      standing: oneOf(raw.standing, sub(at, "standing"), STANDING),
      ...(standingNote === undefined ? {} : { standingNote }),
      where: bilingual(raw.where, sub(at, "where")),
      ...(quote === undefined ? {} : { quote }),
    };
  });
  if (new Set(principles.map((p) => p.id)).size !== principles.length) fail(ctx, "two principles share an id");
  return principles;
}

export function parseArchiveStrata(value: Json, file: string): ArchiveStratum[] {
  const ctx: Ctx = { file, at: "" };
  const root = object(value, ctx, ["strata"]);
  const strata = array(root.strata, sub(ctx, "strata"), true).map((item, index) => {
    const at = sub(ctx, `strata.${index}`);
    const raw = object(item, at, ["month", "title", "events"]);
    const month = string(raw.month, sub(at, "month"));
    if (!/^\d{4}-\d{2}$/u.test(month)) fail(sub(at, "month"), "expected YYYY-MM");
    const events = array(raw.events, sub(at, "events"), true).map((event, n) => {
      const eventAt = sub(at, `events.${n}`);
      const e = object(event, eventAt, ["date", "text", "ref"], ["date", "text"]);
      const eventDate = date(e.date, sub(eventAt, "date"));
      if (!eventDate.startsWith(month)) fail(sub(eventAt, "date"), `not in ${month}`);
      const ref = optional(e.ref, (v) => string(v, sub(eventAt, "ref")));
      if (ref !== undefined) parseArchiveRef(ref);
      return { date: eventDate, text: bilingual(e.text, sub(eventAt, "text")), ...(ref === undefined ? {} : { ref }) };
    });
    return { month, title: bilingual(raw.title, sub(at, "title")), events };
  });
  const months = strata.map((s) => s.month);
  if (months.join() !== [...months].sort().join() || new Set(months).size !== months.length) fail(ctx, "strata are listed once per month, oldest first");
  return strata;
}

/** Every text field of a record (for reference checks and search). */
export function archiveRecordTexts(record: ArchiveRecord): string[] {
  const texts: string[] = [];
  const add = (value: Bilingual | undefined): void => {
    if (value !== undefined) texts.push(value.en, value.zh);
  };
  add(record.title);
  add(record.line);
  add(record.abstract);
  add(record.pending);
  if (record.surface !== undefined) {
    add(record.surface.finding);
    for (const row of record.surface.reach) { row.items.forEach(add); add(row.note); }
  }
  for (const axis of Object.values(record.status)) add((axis as StatusValue<string>).note);
  for (const section of record.sections) {
    add(section.title);
    for (const block of section.blocks) {
      switch (block.kind) {
        case "p": add(block.text); break;
        case "list": block.items.forEach(add); break;
        case "route": block.steps.forEach((step) => { add(step.text); add(step.gap); }); break;
        case "table": block.head.forEach(add); block.rows.forEach((row) => row.forEach(add)); add(block.caption); break;
        case "figure": add(block.image.alt); add(block.caption); break;
        case "bounds": block.supports.forEach(add); block.doesNot.forEach(add); break;
        case "lineage": block.entries.forEach((entry) => { add(entry.kind); add(entry.what); add(entry.quote); }); break;
        case "quote": add(block.text); add(block.cite); break;
        case "readings": block.items.forEach((item) => { add(item.name); add(item.text); }); break;
      }
    }
  }
  for (const value of Object.values(record.question ?? {})) {
    if (Array.isArray(value)) (value as readonly Bilingual[]).forEach(add);
    else add(value as Bilingual);
  }
  for (const source of record.sources) {
    add(source.label);
    add(source.note);
  }
  record.gaps.forEach(add);
  record.revisions.forEach((revision) => add(revision.note));
  return texts;
}

/** Every reference a text or source makes, so a build can check that it resolves. */
export function archiveReferences(archive: Archive): ArchiveRef[] {
  const refs: ArchiveRef[] = [];
  const scan = (text: string): void => {
    for (const run of parseArchiveInline(text)) if (run.kind === "link") refs.push(run.ref);
  };
  for (const record of archive.records) {
    archiveRecordTexts(record).forEach(scan);
    for (const source of record.sources) if (source.ref !== undefined) refs.push(parseArchiveRef(source.ref));
  }
  for (const principle of archive.principles) [principle.name, principle.where, principle.quote, principle.standingNote].forEach((value) => {
    if (value !== undefined) { scan(value.en); scan(value.zh); }
  });
  for (const stratum of archive.strata) for (const event of stratum.events) {
    scan(event.text.en);
    scan(event.text.zh);
    if (event.ref !== undefined) refs.push(parseArchiveRef(event.ref));
  }
  return refs;
}

/** Checks the records against each other: IDs, numbering, file names and cross references. */
export function checkArchive(archive: Archive, fileNames: readonly string[]): void {
  const ids = archive.records.map((record) => record.id);
  if (new Set(ids).size !== ids.length) throw new ArchiveError("Two archive records share an ID.");
  archive.records.forEach((record, index) => {
    const expected = `${record.id.toLowerCase()}.json`;
    if (fileNames[index] !== expected) throw new ArchiveError(`${fileNames[index] ?? "?"}: the file of ${record.id} is named ${expected}.`);
  });
  // IDs are issued in order and never reused: each type counts 001, 002, ... without a gap
  for (const type of Object.keys(ARCHIVE_RECORD_TYPES) as ArchiveRecordType[]) {
    const numbers = archive.records.filter((record) => record.type === type).map((record) => Number(record.id.slice(-3))).sort((a, b) => a - b);
    numbers.forEach((number, index) => {
      if (number !== index + 1) throw new ArchiveError(`${ARCHIVE_RECORD_TYPES[type].prefix} IDs skip ${String(index + 1).padStart(3, "0")}: an issued ID is never removed or reused.`);
    });
  }
  const known = new Set(ids);
  for (const record of archive.records) {
    for (const relatedId of record.related) if (!known.has(relatedId)) throw new ArchiveError(`${record.id}: related record ${relatedId} does not exist.`);
  }
  for (const ref of archiveReferences(archive)) {
    if (ref.kind === "record" && !known.has(ref.id)) throw new ArchiveError(`A link points to ${ref.id}, which does not exist.`);
  }
  // the principles and the strata are shown whatever the founder has approved, so they point to
  // public sources (the Charter, documents, pull requests), never to a record that may not be public
  const framing = [
    ...archive.principles.flatMap((principle) => [principle.name, principle.where, principle.standingNote, principle.quote]),
    ...archive.strata.flatMap((stratum) => [stratum.title, ...stratum.events.map((event) => event.text)]),
  ].filter((text): text is Bilingual => text !== undefined);
  const framingRefs = [
    ...framing.flatMap((text) => [...parseArchiveInline(text.en), ...parseArchiveInline(text.zh)]).flatMap((run) => (run.kind === "link" ? [run.ref] : [])),
    ...archive.strata.flatMap((stratum) => stratum.events.flatMap((event) => (event.ref === undefined ? [] : [parseArchiveRef(event.ref)]))),
  ];
  for (const ref of framingRefs) {
    if (ref.kind === "record") throw new ArchiveError(`The principles and strata link to public sources, not to records (${ref.id}).`);
  }
  for (const text of framing) {
    for (const id of ids) if (text.en.includes(id) || text.zh.includes(id)) throw new ArchiveError(`The principles and strata name ${id}: point to its public source instead.`);
  }
  // a public page never names a record the founder has not approved (related lists drop such records by themselves)
  const unpublished = archive.records.filter((record) => !isArchivePublic(record)).map((record) => record.id);
  for (const record of archive.records.filter(isArchivePublic)) {
    const texts = archiveRecordTexts(record);
    for (const id of unpublished) if (texts.some((text) => text.includes(id))) throw new ArchiveError(`${record.id} is public but names ${id}, which is not: point to its public source instead.`);
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads and checks the whole Archive from a repository checkout. Every repo: link to main must name
 * a file or folder that exists, so a record cannot point at a document that has been moved or removed.
 */
export async function loadArchive(repositoryRoot: string): Promise<Archive> {
  const directory = join(repositoryRoot, ARCHIVE_DIRECTORY);
  const readJson = async (path: string): Promise<Json> => JSON.parse(await readFile(join(directory, path), "utf8")) as Json;
  const fileNames = (await readdir(join(directory, "records"))).filter((name) => name.endsWith(".json")).sort();
  const records = await Promise.all(fileNames.map(async (name) => parseArchiveRecord(await readJson(`records/${name}`), `archive/records/${name}`)));
  const archive: Archive = {
    records,
    principles: parseArchivePrinciples(await readJson("principles.json"), "archive/principles.json"),
    strata: parseArchiveStrata(await readJson("strata.json"), "archive/strata.json"),
  };
  checkArchive(archive, fileNames);
  for (const ref of archiveReferences(archive)) {
    // a link pinned to a commit points at history, which tests/archive.test.ts checks with git; the rest must exist now
    if (ref.kind === "repo" && ref.commit === undefined && !(await exists(join(repositoryRoot, ref.path)))) throw new ArchiveError(`A link points to ${ref.path}, which is not in the repository.`);
  }
  return archive;
}

/** The Archive as the public site shows it: only records the founder approved. */
export function publicArchive(archive: Archive): Archive {
  return { ...archive, records: archive.records.filter(isArchivePublic) };
}
