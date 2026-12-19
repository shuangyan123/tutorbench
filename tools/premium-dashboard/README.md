# TutorBench Observatory（观测台）

A local page for reading the premium runner's output: `index.jsonl`, `batches/<batchId>.json`, `records/<runId>.json` and, for a calibration batch, `calibration-report-<batchId>.json` (checker v2, v3 or v3.1), with the content review, the gate or final output and the probe file when they sit at the top of the folder.
It reads run records of schema v1 to v6 together, so a runs folder that grew across runner versions opens as one.
It is laid out like a printed atlas: numbered plates, one drawn specimen per conversation, and the words kept to titles, labels and numbers.
How each view and plate is read lives in this README, not on the page. Where a number cannot be read right without its definition (the pass rate and its range, κ, the review rules, "not measured"), the title itself carries that definition as a hover, marked only by a faint dotted underline; focus and a tap show it too. Hovers on marks, cells and buttons give the detail behind them. A hover only adds what is not already on screen (a cut-off name in full, a term's definition, the name of a mark-only button, a status's reason and what to do); it never repeats the visible words, and the keyboard and screen readers keep the same names.
It shows the formal pass rate, what still needs a person, the evidence behind each deterministic failure, the simulated student's checks, and where the three judges disagreed.
It also reads, read-only, the three result files TutorBench writes outside the premium set: TutorEval results, Tutor Health reports and P1 judge-calibration audits, each on a plate of its own (see [Other evaluations](#other-evaluations)).
Its **Workbench** sets up, plans, follows and stops a premium batch through Core's own commands (see [Workbench](#workbench)).

The folder keeps its old name, `tools/premium-dashboard/`, so links and scripts do not break.

## Open it

Open `index.html` in a browser. No server and no build step are needed; it also works from `file://`.

- **Open evaluation data folder** picks a folder: a runs folder (for example `runs/premium/`), a folder of Other evaluations, or one that holds both. You can also drag the folder onto the page. The picker chooses a folder, so it shows folders and no JSON files; when the browser then asks whether to "upload" the files, it is asking for permission to let this page read them in the tab, and nothing leaves the machine. A folder that holds several runs folders side by side opens them all: each diagnostic batch keeps a ledger of its own, so comparing two of them takes two runs folders. A runs folder is any folder with `records/`, `batches/` or `index.jsonl`; one inside another (an earlier snapshot) is not read, and each `index.jsonl` is checked only against the records of its own folder.
- **Load synthetic sample** shows the bundled sample in `sample/sample-data.js`, for the Quota view `sample/quota-sample.js`, for Other evaluations `sample/instruments-sample.js` and for the Workbench `sample/workbench-sample.js`. The page reads these files only when the button is pressed (it adds their script elements then), so a page opened on a folder of its own never loads or parses about 5 MB of sample it does not show. If a sample file cannot be read, the page bar says so and the button stays.

The files are read inside the browser tab. Nothing is uploaded. Opened from `file://`, the page makes no network requests; served by the [local helper](#workbench), it talks only to that helper on 127.0.0.1 (its Content-Security-Policy allows nothing else).

### What was read (the import summary)

After a folder is opened, a line at the top of the view says what became of every file picked: how many were picked, and how many of them were **read**, **not applicable**, **invalid**, **duplicates** or **conflicts**. Every picked file is in exactly one of the five, so they add up to the number picked. Not reading a file is not an error.

- *Read*: listed by evaluation system (premium runs, TutorEval, Health, P1 audit, Workbench, Quota), each counted in its own unit and never added together; premium also says how many conversations and batches that became.
- *Not applicable*: with the reason: not JSON (by extension), a database (`.sqlite`, `-wal`, `-shm`), an older copy of a runs folder inside another, a JSON or JSONL the page does not know, or a file too large to read as an other evaluation.
- *Invalid*: not valid JSON, or a run record or batch file without the shape its kind needs.
- *Duplicate*: a second copy of a record or batch file with the same content. *Conflict*: a second copy whose content differs; the first is used, as the checks below also say.

"List files" under each class gives the paths (up to 200). The summary opens by itself when nothing was read or a file is invalid or conflicts. The source line in the page bar names only the systems found, so a folder of TutorEval results alone reads as "39 other evaluations", not as zero conversations.

### Quick find

**Find** in the page bar, or `/` or Ctrl+K (⌘K) anywhere outside a text box, opens one box that finds what a person knows by name across everything loaded, whatever the filters on screen are: batch ids, run ids (with or without `run-`), tutors per version, cards per version, Other evaluations files (by run id, version, path, tutor, dataset or corpus), and Workbench plans and progress files. A pasted Observatory link finds the run, or else the batch, it names. A name matches exactly, by its start or anywhere inside it, in that order; several words must all match. Results come in groups with their counts; a batch also offers its conversations, its run checks and **Export review pack**.

- The same name twice is shown twice with what tells them apart: a tutor or card at each version (with "N versions" and, for a card, whether it is the latest), and a batch held by two files with whether the content is the same.
- Choosing a result opens it where it lives and sets the filters to exactly what it names (the earlier batch, language, tutor and card filters and the list's search are cleared), so nothing is hidden by a filter set before.
- A card result lists exactly that version's conversations (the link keeps it as `fcardv`). A progress file result opens that file on the Workbench, with its own batch's plan or, when none is loaded, with no plan; two files of one batch are two results, and Plate IV offers the other.
- A group lists its first 6; "Show all" lists up to 60, and past 60 the button says how many it lists and the rest are counted.
- No match says so, says what was searched, and points to files the page did not read whose path holds the words (for example `ledger` finds `ledger.premium.sqlite` as a database the page does not read). Words said in a conversation are searched by **All conversations**' own search, one click away.
- Keys: ↓ and ↑ move between the box and the results, Enter opens the first result, Esc closes and gives focus back, Tab stays inside the box.

Find runs inside the tab on what is already loaded; it sends nothing anywhere. On 10,000 synthetic runs one query takes a few milliseconds.

With nothing loaded (outside the Workbench), the sheet shows **Start here**: the ways in, each one column under a rule. The synthetic sample, where the page has one; a runs folder; and a run of one's own, which is the command that starts the helper (`npm run observatory`), or the Workbench itself when the helper already serves the page.

### The website's copy (demo mode)

The website serves this page at [/observatory/try/](https://teachometry.com/observatory/try/) (and `/zh-cn/observatory/try/`), introduced by [/observatory/](https://teachometry.com/observatory/). It is this page and these scripts, unchanged, with these differences made in `index.html` only:

- a `<meta name="observatory-mode" content="demo">` tag. The page then draws its frame first and loads its sample by itself, as the button does (script elements for `sample/sample-data.js`, `sample/instruments-sample.js` and `sample/workbench-sample.js`), leaves out the Quota view (it is about one person's API balances), and says at the top of the view that files opened there are read in that browser and never uploaded. Like any copy opened without the helper, its Workbench is read-only: plans and progress from the sample, commands to copy, nothing to start.
- a Content-Security-Policy with `connect-src 'none'`: the page cannot make a request of any kind, to its own site included, so a folder opened there cannot leave the browser. Scripts and styles come from the page's own site only. On the website the policy is the site's own, with `connect-src 'none'` for these two pages only (`CLOSED_PAGES` in `src/cli/security-policy.ts`).
- `<meta name="robots" content="noindex">`: the tool itself is not a search result; the page that introduces it is.
- on the website only: the site's language rule. The page is in one language per address, a Chinese browser with no saved choice is sent to the Chinese address, and the language button goes to the other address with the same `#` link (and remembers the choice for the site's other pages).

`demo-page.mjs` holds those changes. `demoHtml()` makes the demo page from `index.html`, and `writeDemoFiles(dir)` copies what it loads into a folder: the scripts and the three synthetic samples, byte for byte. The website build calls `writeDemoFiles` for `/observatory/try/` and makes that page with `website/prototypes/spectrum/tools/build-observatory.mjs`, which also adds the site's bar, its fonts and its light-only colours. `node tools/premium-dashboard/demo-page.mjs --out <dir>` writes a standalone copy (its own `index.html` with the policy above), for trying the demo without building the site.

The demo opens on the same synthetic sample as this page (`sample/sample-data.js`, 305 conversations in 21 batches, about 4.7 MB, under 400 KB compressed; the test keeps it under 500 KB), so every view and plate has something to read. Nothing in it is a real result. Local notes, if a visitor writes any, stay in that visitor's browser, as they do here.

### Links

The address keeps what is on screen: the view, then the filters, the A and B picks of Compare with the open cell and which cells are shown, the selected batch and plate cell, the open calls block and the open conversation with its attempt and message, as query parameters after `#` (for example `#runs?batch=b-01&run=run-…`). Only values that differ from the defaults are written; a setup is named by an 8-digit FNV-1a hash of its key. **Copy link** (on the filter line at the top of each view, and in the drawer) copies it. A link opens the same screen for anyone who opens the page at that address and loads the same runs folder, in either order: while only the synthetic sample is loaded, a link that names a batch or run the sample does not have waits, the banner says so, and it opens once a runs folder is loaded. A link holds names only, never the files, so sharing one shares no data. Unknown keys and values the loaded folder does not have are ignored.

## The frame: rail, page bar and scrolling

The views sit in one frame that stays the same whatever is loaded. Why it is built this way is in [DECISIONS.zh-CN.md](DECISIONS.zh-CN.md) (OBS-002 B-1 and B-1R). The Observatory is a desktop tool: the frame is laid out for windows from 1024 to 3840 CSS px wide, half screens included (1280 × 1440, 960 × 1080); 768 px still works, and phones get the basics.

- **The rail**, on the left, starts with the Desk, then lists the views in five groups: *Research* (Evaluations, with the open dossier's seven chapters set in under it), *Run* (Workbench, Run checks, Quota), *Results* (Overview, Compare, All conversations), *Reliability* (Calibration, Probes) and *Other systems* (Other evaluations). A view is listed only when it has something to show: Calibration and Probes when such batches are loaded, Other evaluations when such files are, Quota never on the website. With nothing loaded the rail holds Start, and the Workbench when the helper serves the page. The open view is marked `aria-current="page"` and its tab joins the paper. The rail stays on screen while the page scrolls, so every view is one click away from anywhere in a long page.
- It has three forms, by the window's width: full (216 px, names and counts; a count of five digits or more is written short, 12K or 1.23万, and is exact on the view) from 1200 px, or from 900 px when chosen; folded (a 52 px strip of marks; each mark's name is its accessible name and shows on hover) from 720 px; and below 720 px a drawer opened by **Views** in the page bar. Escape, its close button or the shade close the drawer, and the page behind it cannot be reached while it is open. From 900 px, **Collapse sidebar** at the rail's foot switches between full and folded, and the choice is kept in this browser (`localStorage`, `premium-dashboard-rail`). The form is set before anything is drawn (`app/00-boot.js`), so the first paint is the final layout.
- The paper takes the rest of the window at every width, so a wide screen gives tables, charts and comparisons its width instead of empty margins. Running text keeps a reading measure (notes and explanations stop at about 60–76 characters) and a conversation opens in a 760 px drawer; type is never made smaller to fit.
- **Settings**, at the rail's foot, opens a small panel: the language and the rail's form, then the environment (how the page is opened, the helper, the TutorBench version, the checkout's Git commit, Node.js, the checkout path and whether Core has the plan and progress contracts). Opened as a file or on the website, the page cannot see the checkout and says so in one line; nothing is guessed. Served by the helper, the Git commit (seven characters, in full on hover) carries the **update status**, the helper's [version check](#version-check) as it answers it: a dot and a word with its meaning on hover, *Up to date* (`latest`), *Update available* (`behind`), *Development version* (`development`: changes, another branch, a detached HEAD or main ahead of public main, the reason on hover), *Differs from the remote* (`different`) or *Can't check* (`unknown`, also for an answer the page cannot read, an error, no answer within 30 s, or a helper started before the check existed); under it, when the helper last looked at public main, and public main's newest commit when it is not this one. The page says *Update available* only for `behind` with both commits present (full 40-character hashes) and different, and *Up to date* only for `latest` with both present and the same: anything less is *Can't check*. Only then does it show the commands to run by hand in the checkout (`git pull --ff-only`, `npm ci`, `npm run build`, `npm run observatory`, after Ctrl+C in the helper's window, and, while a replay runs, only once it has ended); the page never updates anything. It asks when Settings opens (at most once in ten minutes, and again once the helper reports another commit) and on **Check for updates**, one request at a time; never on a timer. While a replay runs, the 15-second heartbeat (which reads the commit from `.git`, offline) asks once when the commit changes, and once for each run it sees start: if `runCommit` and `currentCommit` then differ, the page bar shows **Version differs** (it opens Settings, which says both commits). `runCommit` counts only for the run it belongs to: the page reads `GET /api/run` after the answer and uses it only if the same run (plan, process, start) was running before and after; when that run ends its commit is dropped, never carried over to the next run. The run carries on: the page neither updates nor stops it. A page opened as a file and the website's demo never ask. **Copy diagnostics** copies exactly the text shown above it: versions, modes and counts, never a key, the helper's token, a file's content or a folder's name; the checkout path only when its box is ticked (it may hold a user name). All well, Settings stays quiet. When something stops work (the helper is lost, Core lacks a contract) the Settings entry is marked, the page bar shows **Environment problem** on every view, and the Workbench says what is wrong at its top. The helper is checked with one light request every 15 s while the page is in sight, so a helper closed while nothing runs is noticed too.
- **Contents**, at the paper's right edge from 900 px: one short dash per plate of the open view, made from the plates' own numbers and headings (never one per case or conversation). The plate being read has the longest, darkest dash; hovering or focusing a dash shows its number and name; a click goes there, gliding a short way (unless the system asks for reduced motion) and jumping straight over anything further than a screen and a half, then gives the plate the focus. Up and down arrows, Home and End move between dashes. Which plate is being read comes from an `IntersectionObserver` watching a line just under the page bar, so scrolling does no work here; the dashes are rebuilt only when plates come or go, change size, or the window does. A view with one plate, or too short to scroll, has none. The address, Back and each view's kept place are untouched.
- **The page bar**, at the top of the paper, stays on screen too: the view's name, the data source and its state, then Find, Open evaluation data folder, Load synthetic sample and the language button. The source line names the folder and what was read, says that the sample is synthetic, or says that nothing is loaded. Chips beside it say when the environment stops work (**Environment problem**, which opens Settings), how many kinds of reading problem were found (which goes to the list), when a link waits for its data (**Link waiting**) and when filters narrow the view (**Filtered**, which goes to the filter line), in that order: when the bar is full, the source line gives way first, then the last chips step aside whole (what they say is also at the top of the view), and the environment and reading problems stay. A hover gives the source line in full only when the bar has cut it. Under 1280 px the bar takes two rows and a long view name may take two lines rather than be cut; under 1024 px its buttons sit closer and Find drops its `/` hint (the key still works); under 720 px the folder and sample buttons move into the drawer.
- At the top of each view, in this order: the banner (sample, link waiting), the import summary, the reading problems, the quota reminder and the filter line. None of them folds away by itself.
- **Scrolling** is the browser's own: the document scrolls, so keys, find in page, the scroll bar and Back work as anywhere else. Each view keeps its place while what it shows stays the same (the same data, filters, list search, batch picked and language); coming back puts it there again, and a screen reader hears "back where you were". Anything else, and every newly opened folder or sample, starts at the top. Clicking the open view's own name goes to its top. **Back to top** appears after one and a fifth screens of scrolling and gives the focus to the view's title.
- Keys: the first Tab reaches **Skip to content**, which moves the focus to the view without changing the address; then come the rail and the page bar. Choosing a view by keyboard keeps the focus on the rail and announces the new view. `/` and Ctrl+K (⌘K) open Find outside text boxes, as before.
- Addresses are unchanged: the view and its state stay after `#`, Back and Forward go through them, and a link opens the conversation and message it names.

## Evaluations and research dossiers

OBS-002 B-2 adds a way in by evaluation rather than by function. The views above stay as they were, with their links; since B-3 the page opens on [the desk](#the-desk) after loading. Which file feeds which chapter, and what is not inferred, is in [DOSSIER-MAP.zh-CN.md](DOSSIER-MAP.zh-CN.md); the decisions are in [DECISIONS.zh-CN.md](DECISIONS.zh-CN.md) §9.

- **Evaluations** (the catalogue) lists one entry per thing the loaded files name for certain, each with a local id that says where it came from: `premium/<batchId>` for a premium batch (evaluation, calibration or probe; also a batch only a plan or a progress file names yet), `tutoreval/<runId>@<path>`, `health/<runId>@<path>` and `p1/<path>` for the Other evaluations files. There is no evaluation identity across systems yet, so batches are never joined into one evaluation and a Health report and its TutorEval result stay two entries that link to each other. Find by name, batch id, run id, file, tutor or model (every word must match); filter by system, purpose, model (tutor, student or judge, as requested), state and time. By default the list is by time: newest day first, and what one day made is one set whose systems stand together (premium set, TutorEval, Tutor Health, P1 audit), each newest first, with a darker rule under each day's set; the day is the viewer's local day, as every time on the page. **Order: By system** puts each system together under a quiet head with its count, and leaves the system column out (`by=system` in the address). Either way a row keeps its place; the five newest stand as spines above the list while nothing narrows it. One line per entry while the paper has room (B2-UX-01); where it has not, the whole table folds, measured rather than guessed: the system column, when there is one, goes under the id, and purpose and eligibility may take two lines, and only if that is still too wide may ids, run modes, states and times wrap. What belongs to one entry only (its purpose as written, tutors, relations, why a state is unknown) is in a second row that the line's ▸, a click on the line or **Show all notes** opens. The data source is said once above the table; the column gives each entry's run mode. Each entry shows four separate dimensions, none standing in for another: research purpose (only as a file states it: a batch whose files write no kind, a kind this page does not know, or kinds that disagree is *purpose unknown*, never a tutor evaluation by default), data source and execution, execution state, and evidence eligibility (only what a protocol already states: the synthetic sample is no model's result, a diagnostic batch never counts toward a gate, a P1 audit's own `p2Eligible`; anything else is *not set, per protocol*). Size is written in each system's own unit and nothing is added up or ranked across systems.
- **A research dossier** opens from a row, from a spine, from Find (**Dossier**) or from a link. It has seven chapters: I Conclusion, II Protocol, III Diagnostics, IV Evidence, V Reliability, VI Execution, VII Export, listed under Evaluations in the rail (a chapter with nothing in the loaded files is in fainter ink and says what is missing) and stepped through at the foot of each chapter. The page bar names the chapter; the dossier's header, the same in every chapter, gives its purpose, the four dimensions with where each came from, and its limits (synthetic, stopped, unknown purpose, reading problems, no batch file, unknown eligibility, several judge configurations) outside any fold.
- The chapters reuse the existing plates, read for that batch or that file only: the rule verdicts by tutor, cards and value, the conversation list and drawer, Run checks' row and calls for the batch, the calibration and probe plates, the Other evaluations plates, the review pack. New are the conclusion's reach and whole denominator (each line, and each rule reason or judge split, opens exactly those conversations in IV), the protocol's plan · batch file · records columns (≠ only where like values differ), the reliability checklist (done, not done, this batch is the check, linked, a problem, not established, cannot tell; a check not done is never a pass), where the student calibration of a batch that is not itself a calibration is *not established* until a file states the dependency (the same calibration series or a prior batch is a relation, not a dependency), and reading problems are placed by the batch, run, card version, tutor prompt or file their reader named (`about`), never by matching text; a problem no reader could place is said, so the row reads *cannot tell*, not *none*, the execution files and the export's contents. A dossier without records says *undecidable*; nothing is made up.
- Each dossier keeps its own filters, list search, judge configuration (the one its own runs used first), picks and open calls, and the views keep theirs, so moving between dossiers and views carries nothing across. Each chapter keeps its own scroll place. Addresses: `#catalogue?q=…&system=…&by=system` and `#dossier?d=<local id>&ch=<chapter>` (plus the evidence chapter's list state and the open conversation); they wait for their data like any link, and a dossier the open data does not have falls back to the catalogue.

## The desk

OBS-002 B-3: the first page after a folder or the sample is loaded, first in the rail. It says what the loaded files state, as of the moment they were read (**Read at …**), in three lists on the catalogue's columns, and every line opens its dossier at the chapter it names (its button, or a click anywhere on the line). The decisions are in [DECISIONS.zh-CN.md](DECISIONS.zh-CN.md) §10; which file feeds which line is in [DOSSIER-MAP.zh-CN.md](DOSSIER-MAP.zh-CN.md) §7.

- **Needs you**: a stop (✕: a batch file's stop, a progress file's terminal stop, a P1 audit whose status is neither `METRICS_PASSED` nor `METRICS_FAILED`) opens VI Execution; conversations waiting for review (◆, counted under the batch's own first judge configuration, exactly as its evidence chapter lists them) open IV Evidence narrowed to them; a calibration's content review still open (◆: the checker's report waits for a person, items and no review file, or a review file not complete), TutorEval case runs that ended in an error (◆) and reading problems that are this evaluation's own (◆, placed by the readers' keys as in V Reliability) open V Reliability; a plan not run yet (○) opens VI Execution. Heaviest first, then as the catalogue orders by time (newest day, its systems together, newest); eight lines, then **Show all**. Reading problems that name no evaluation are one line of their own that opens the list of reading problems, never read as "no problem".
- **Running**: a batch file that says running, a progress file with no end recorded (which may also have been cut off: the hover says so) or the run the local helper says it is running now, with the files' own done / planned figures.
- **Recent**: the five newest entries that are not stopped, planned or running, on the catalogue's own lines, in the catalogue's order by time; **All N evaluations →** opens the catalogue.

Nothing on the desk is a score, a rank or a sum across systems, and nothing is predicted. The quota reminder is not repeated here: it is at the top of every view. A folder with no evaluation in it opens on Quota when it has quota files, else on the Overview. The address is `#desk`.

## What the page shows

The page has up to nine views, listed in the side rail (see [The frame](#the-frame-rail-page-bar-and-scrolling)). The filters (judge configuration, batch, language, card versions) are summed up in one line at the top of each view, with **Change** to open them and **Copy link**.

- **Overview** has five plates:
  - *Plate I, Rule-based outcomes by tutor*, has one row per tutor: a letter, the name, the formal pass rate, then one specimen per conversation. Counted specimens come first (good, flawed, fail). After a small gap come the ones that still need review; they stand on a dashed ground and are not counted. The hairline under each rate is its 95% range (Wilson score interval): when two tutors' lines overlap a lot, the gap between them may be luck.
  - *Plate II, Which cards separate the tutors*, is a dot plot. Each card is a row, each tutor is its letter, placed at its pass rate on that card, and a hairline joins the lowest to the highest. Tutors at the same rate stack upward. The cards with the widest spread come first, and the spread is printed at the right. A small dashed ring on a letter means some of that tutor's runs on that card still need review.
  - *Plate III, Is it worth it*, plots each tutor's pass rate (with its range) against what the tutor itself costs per conversation, or, with the toggle, how long each of its replies takes. Both are medians over the counted runs, on a log scale, so up and to the left is better. Only the tutor's own calls count; the simulated student and the judges are the benchmark's cost and stay under Run checks. Costs are price-table estimates. Waits depend on the network and provider load, so they are a guide only. Token counts are not compared, because each model's tokenizer counts the same text differently.
  - *Plate IV, Did the new version get better*, has one small panel for each tutor with more than one version in view. Each version is a dot at its pass rate with its 95% range as a vertical line. The big number is the newest version against the one before, in percentage points. It is called outside the error range only when the two ranges do not overlap. Versions are compared only on the card versions and languages that every one of them has scored runs on, so no version is judged on easier cards.
  - *Plate V, Needs you*, shows the number of conversations that need review and the number worth a spot check (soft student flags, rewrites, review flags or tied judges).
  - Hovering a specimen, a letter or a version dot gives the detail. Clicking a specimen opens that conversation. Clicking a letter, a tutor name, a version dot or a number opens the matching list.
- **Compare** puts two setups side by side. Pick A and B; the page first lists what differs (tutor, tutor model, tutor prompt, tutor parameters, tutor inference, simulated student model, parameters and inference, judge configuration, rules version; inference is the thinking mode and effort, apart from the parameters), then compares the pass rates overall and per card and language, only on the card versions and languages both sides scored. The page states the recorded differences and compares the results; it never reads a gap as the effect of a setting, even when exactly one recorded thing differs (another tutor counts as one difference, its model included). Whether the conditions for a controlled comparison hold, and whether the evidence supports a causal reading, are separate questions. When more than one thing differs, the page also says the difference cannot be put down to any one of them. A row of tabs above the chart keeps every cell or only those where B is lower than A (by any amount, by 10 or more points, or by 20 or more), worst first, each with its count. A cell holds only a few runs, so the filter shows where to look and is not a verdict. Clicking a cell's name lists that cell's conversations on both sides, A beside B (one above the other on a phone); each opens the drawer.
- **Calibration** appears when a calibration batch (full or probe) is loaded. It is described below. With two or more calibration or probe batches loaded, Compare also holds the **calibration comparison**, described below.
- **Probes** appears when a single-step probe batch (`kind: "calibration-probe"`) is loaded. It is described below.
- **All conversations** is the full list, with state tabs and the run drawer. The drawer shows the conversation's own specimen, large; clicking a leaf scrolls to that tutor turn. Tabs for superseded and calibration runs appear when such runs are loaded. A toggle keeps only the runs with a transport error. A **search box** above the list narrows it (below), and the list shows how many local notes each run has.
- **Workbench** comes first. It is described [below](#workbench).
- **Quota** shows how much each API provider probably has left, where the money went and how readings matched the estimate. It is described below.
- **Run checks** shows judge disagreement, how far each pair of judges agree (below), and the batches. A batch's spend is the runner's price-table estimate. The row also shows the hard cap, any budget top-up, and each reconciled provider invoice with its difference from the estimate. It lists each tutor's own prompt (name, version, start of its hash) and any parameters other than the defaults. When a model-version drift stops a batch and the same call also used up the budget, the drift is the status and the financial stop (`budgetStopReason`) is shown under it. Each batch also has a **calls** block (record schema v4 and later), described below.
  The batch list is one table on shared columns: batch, class, status, created, done (bar, done, "/ planned"), spent, budget and hard cap. Words start on the left; figures end on the right in tabular digits. A batch without a class or a value keeps its cell (empty, or an em dash), so nothing moves sideways. What belongs to one batch only (superseded runs, top-ups, invoices, prompts, a second stop) takes a second row under it. On a narrow paper (under 1,000 px, a half screen) the bar gives way and identifiers wrap at their hyphens, so the columns still fit without a sideways scroll. The calls list below uses the same columns (batch, class, status, history); a row opens or closes its calls by a click anywhere on it, or by its button (Enter or Space).

### Search

The search box over **All conversations** takes words and `key:value` parts, separated by spaces; every part must hold, case is ignored, and the state tabs count only what matches. A one-line reminder of the syntax shows under the box while it has focus. It is kept in the address as `q`.

- Words search what was said: every tutor and student line of every attempt, and the replies the runner sent back. `"quoted words"` stay together. A word with a leading minus must appear nowhere in the run.
- `tutor:` (label, id or probe), `card:`, `batch:` and `run:` match part of the name; `lang:` matches the start (`zh`, `en`); `state:` is the run's state (`good`, `flawed`, `fail`, `needs_review`, `unscorable`, `other_version`, `superseded`, `calibration`, or `scored`); `reason:` matches a rule reason or pending item (`leak`); `role:tutor` or `role:student` keeps the words to one side; `has:note`, `has:disagree` and `has:error` keep runs with a local note, a split panel or a transport error. A minus before a key excludes it (`-tutor:atlas`).
- Under each matching run, a line shows where the words were found (who, which message or turn, whether it was a reply sent back), lines a model wrote before the card's fixed lines. Opening the run goes to that message, and the words are marked in the transcript while the list is on screen.

### Notes

Each message in the drawer has a **Note** button. A note sits on that message of that attempt; select words in the message first and the note quotes them. Notes can be edited and deleted (Ctrl/⌘ + Enter saves, Esc cancels).

Notes live in this browser only (`localStorage`), never leave it unless exported, and change no result. Another browser, a private window or clearing the site's data loses them; when the browser refuses storage the page says so and they last only while the tab is open. **Export notes** writes `observatory-notes-<date>.json` (schema `tutorbench.observatory-notes` v1: id, run, batch, attempt, role, student message or tutor turn, quote, text, time). **Import notes** merges such a file: one note per id, the more recently written copy kept; malformed notes are skipped and counted. A review pack carries the batch's notes as `notes.csv`.

### How to read a specimen

Each conversation is drawn as one small plant, standing on the plate's ground line.

| Part | Means |
| --- | --- |
| Stem | One node per tutor turn. Every specimen in a view uses the same scale (at least 15 turns), so heights compare. |
| Leaf | The judges' merged help level for that turn, 0 to 3: a longer leaf gives more help. A stub means the level is unknown. |
| Red leaf | The judges marked that turn as leaking the answer. |
| Head | The rule-based verdict or run state. A filled dot is good, a half dot is flawed, a cross is fail, and a dashed ring still needs review. A head lifted off the stem means the student left. |

Letters follow the tutor, never its rank: they are given in order of each tutor's first run over all loaded evaluation runs, so a filter never reletters anyone, and a tutor added later takes the next letter.

### Setups

A setup is everything a fair comparison holds fixed apart from the cards: tutor, tutor model, tutor prompt, tutor parameters, simulated student model and parameters, judge configuration and rules version. Cards are matched cell by cell instead. Parameters are compared by value, whatever order they were written in.

The tutor prompt is the tutor's own teaching prompt (record schema v3). It is read from `tutor.tutorPromptHash`, one hash for the prompt's Chinese and English text together, so a prompt's runs in both languages are one setup. The page shows it by `tutorPromptId` and `tutorPromptVersion`. A record with no prompt of its own (every v1 and v2 record, and a v3 record whose tutor has none) has a null hash: its tutor's system prompt is the card's setup alone. Per-language hashes (`tutor.promptHash` of the text actually sent, the judge prompt) are never part of a setup, because they would split one setup by language.

Another tutor counts as one change, its model included. Two tutor names for the same model, from the same developer and provider, are no change at all. A batch that runs a model with and without its own prompt needs two tutor names, and the prompt is then the only change.

### Tutor versions

A tutor is its label. Its version is the model the provider reported (`resolvedModel`), else the pinned or requested model. A version is the model only. The system prompt is not part of it, because it changes with the card and language, and neither is the tutor's own prompt: a new prompt is a change of setup, which Compare reads. Versions are ordered by when each first appears among all loaded records, so running an old version again later does not make it the newest.

Plates I, II and III show each tutor's newest version in view. If a tutor's row still mixes setups (another simulated student, rules version, tutor prompt or parameters), Plate I says so and points to Compare. Plate III also uses the newest version. Older versions appear on Plate IV and in the list.

The overview compares tutors, so it reads evaluation runs only. Calibration and superseded runs appear in the lists and the drawer.

## The new evaluation

OBS-002 B4-A and B4-C: **New evaluation**, after the desk in the rail, sets up an evaluation in one of two ways that share the workbench's config, Core plan, list of plans and run: a **quick test** (an existing config, one tutor, one card, one language, repeats; exploratory, never research evidence; its own batch id and `runs/quick`) and a **full evaluation** (purpose, tutors, all cards or one, languages, repeats, student and panel as the config has them, budget, reserve and hard cap, materials and versions, run mode, batch id and output folder). What Core cannot take (a few cards of a folder, another student or panel, a live run) is said, not offered. Plates II, III and V are the workbench's; Plate IV is the confirmation before a run.

With the helper, the configs and card folders on offer are those Core reads as valid (`POST /api/materials`): each card with its id, version and content hash. Any path can be typed by hand (**Another path…**). A valid structure is not fit, eligibility or permission: the plan says whether the materials fit.

One rule for both ways in and the workbench: a plan can be confirmed only when Core verified it, the helper can run it (`canRun`), it is the newest plan the page was given and nothing in a form that makes plans changed since; any edit, and a switch between the two ways in, withdraws every confirmation; a plan answer that comes back after an edit is dropped; a start names the plan, the target and the options as the form has them then, and uses the plan up; resuming after a stop is planning again and confirming again (one **Continue the run** press asks Core for the plan of what is left, for the same batch in the same output folder; a short card gives the jobs left, the cost and why it cannot be confirmed when it cannot; **Confirm the resume**, then **Resume** withdraws the stop marker and starts; the gate that confirmation and start share holds a resume plan to the stopped run's batch, output folder, research identity and ledger, and to an ordinary operator stop; at **Resume** the page checks that no run is going and the stop marker is still down, withdraws it, checks it is gone, and only then starts, each step one request and none retried); refusals and a run Core refused are said and never retried. Address changes (typed, a link, back and forward) switch the way in under the same rule, and only a real switch withdraws a confirmation. A plan whose materials differ from what the page showed (Core's `configSha256`, a card's version or content hash) cannot be confirmed until the materials are read again. A plan is asked for the form as it was when the button was pressed: the form is frozen before the page works out the fingerprint, and an edit meanwhile drops the press. A plan the page cannot hold to a fingerprint (its own not worked out, none from Core, or Core's card list not read yet) cannot be confirmed. A run, its progress and its stop belong to an output folder and a batch id together (and its plan id where known). Coming back to the view follows the same run again. A quick test's own batch id is unique to the second and serves one quick test; a stop keeps it for the resume. A start whose answer is unknown, a refusal, a child started, a normal exit, a complete batch and a stop are each said as what they are; exit code 0 is not a pass. A page opened as a file, and the website's sample, confirm and run nothing: they give the commands to copy. After an offline run ends, no dossier opens by itself and none is called the run's result: the helper does not yet say which invocation it ran (N9), so the run line offers the **batch dossier** by hand, says it gathers every file of that batch id the page read (earlier or other invocations included), and says when those files are not from the run's output folder or come from more than one folder; opened from there, the dossier's head says the same first. A content review or gate output read only from a folder the batch's own files are not in is listed as written, with its folder, and never counted as the batch's evidence (reliability, export, the calibration layers and the review pack mark it "from elsewhere"). Decisions: [DECISIONS.zh-CN.md](DECISIONS.zh-CN.md) §11; interfaces used and the ones still needed: [NEW-EVAL-INTERFACES.zh-CN.md](NEW-EVAL-INTERFACES.zh-CN.md). The address is `#new`, or `#new?mode=full`.

### Importing an external spec

OBS-002 B5-B, on Codex's B5-A contract ([B5-A.zh-CN.md](B5-A.zh-CN.md), [the 0.1 schema](../../docs/evaluation-spec.v0.1.schema.json), [the formal synthetic example](../../examples/premium/evaluation-spec.v0.1.json)): a third way into the new evaluation, **Import a spec** (`#new?mode=import`), for a study design written elsewhere (by a person or another AI) as a `tutorbench.evaluation-spec` 0.1 JSON file. The spec comes from a file (picked, or dropped anywhere on the page while this way in is open) or pasted text, read as UTF-8 byte for byte (a byte order mark and CR LF kept: Core says whether they may be there). It is shown as format 0.1's fields (question, batch and protocol; the registered materials profile and its config, tape, lock and judge-prompt pins; tutors and versions; cases with version and content hash; languages, repeats and the size they make; the scoring contract; the budget; any other field as written, for Core to refuse), each line with its JSON Pointer, and as its text, the one place it is changed, by the person.

**Ask Core to check** sends `POST /api/check-spec` with `{ "source": text }` exactly as read; **Compile** sends `POST /api/compile-spec` with the same. Each answer is held to the SHA-256 of the bytes the page sent (an answer for other bytes, or not in B5-A's form, is said and never used). Core's checks sit on their lines in the preview, in the margin of the text and in the aside, blocks first, each with Core's code and suggestion (in English Core's own words; in Chinese the page's, Core's on hover, and Core's own beside them whenever they are not the words the page knows); Core reports the first block only, and the page says so. A block holds the compile. The compile shows what Core kept and wrote under `runs/workbench/specs/<sha>/` (the source byte for byte, its provenance record, the config and its fingerprint) and the plan options in Core's order; the person names the output folder (a relative path in the checkout; one press offers `runs/<batchId>`), and **Plan** asks Core for the plan of exactly those options, then `out`. From there it is B4's plan, money, confirmation (five lines, the spec's source and compiled config among them) and one start, stop and **Continue the run** included. A plan is confirmed only when Core's plan holds to the compiled config's fingerprint, the cases the spec names (id, version, content hash) and the spec's batch. Any change of the text, even back to the same bytes, and any change of the output folder, makes the check, the compile, the plan and every confirmation stand for an earlier setup; a late answer is dropped; a new compile replaces the plan, as Core drops it. The page never fixes, normalizes or rewrites a spec, never runs one by itself, and a spec gives no evidence eligibility and no permission to run. A page opened as a file and the website's copy import and read a spec, and check, compile and plan nothing. There is no mock: the prototype's mock and draft interface were removed when B5-A landed. Decisions: [DECISIONS.zh-CN.md](DECISIONS.zh-CN.md) §13.

## Workbench

The **Workbench** view sets up one premium batch, shows Core's plan for it, follows its progress and stops or resumes it. It never plans, prices, schedules, authorizes or scores anything itself: Core does that (`premium plan`, `run --workbench` and the stop marker, from PR #468 and #469), and the page shows what Core writes. A setting made on the page always ends as a Core command that runs the same way from PowerShell.

It works in two ways:

- **From `file://`**, with no helper. Load a folder or the sample: the page reads plan files (`tutorbench.premium-plan` v1), progress streams (`progress/<batchId>.jsonl`, `tutorbench.premium-progress` v1) wherever they sit in the folder, and a premium config whose name holds `config`. It shows the plan and progress and gives each step as a PowerShell line to copy: the plan command, the run command (the plan's own, with `--workbench`), the stop marker and its removal. Changed variables give a config to download. Nothing runs from the page.
- **With the local helper**. In a TutorBench checkout, `npm run build`, then `npm run observatory` (the same as `node tools/premium-dashboard/workbench-server.mjs`) and open the address it prints. The helper serves this page and lets it ask Core for a plan, start an offline replay, follow its progress and put down or take away the stop marker. **Ctrl+C** stops it: it stops a plan or run it started (a run stopped this way resumes when the same plan runs again), removes its temporary folder, closes the browser's open connections and exits. Closing the console window does the same.

What the helper allows, and nothing more:

- It listens on 127.0.0.1 only and refuses any other `Host`. Every call needs the token carried by the page it serves, and a POST must be JSON from the same origin.
- It runs the checkout's `dist/src/cli/premium.js` and read-only Git commands with an allow-listed environment that excludes API keys.
- Only an authenticated [version check](#version-check) requests public GitHub history. Settings calls it (see [The frame](#the-frame-rail-page-bar-and-scrolling)), never on a timer.
- It starts only the newest plan it made, once, when Core's `isPremiumPlan` accepted it, Core bound its materials and ledger (`canRun`), it is not blocked, is an offline replay, carries no `--live` flag and needs no authorization, and the start names the same target and options as the plan request ([B4-CORE.zh-CN.md](B4-CORE.zh-CN.md)). The page asks for a confirmation first, under the rule in [The new evaluation](#the-new-evaluation). The run goes under `scripts/test-network-guard.mjs`, so it cannot reach the network. A live run still goes through the PowerShell launcher and its authorization, by hand.
- One run at a time. Every path stays inside the checkout. A config it writes goes to `runs/workbench/configs/<batchId>-<sha>.json` and is never overwritten; plans go to a temporary folder.

The plates:

- *Plate I, Setup*: the materials (config, cards, tape, judge prompts, card id, output folder) and the variables changed between runs: batch id, languages (offered by name, English and 中文; the config keeps `en` and `zh-CN`), repeats, budget, reserve, hard cap and which tutors take part. Everything else in the config stays as it is. For a calibration, its own materials are offered too, all optional (student tape, expectations, phase, probe file, probe ids, diagnostic budget id, checker, calibration folder); Core says in the plan what a calibration still lacks. A live student is not offered: a hybrid plan goes through the authorized launcher. The page lists what changed and gives the plan command.
- *Plate II, Plan*: the plan as Core wrote it, what decides a run first: its status (ready, partial, blocked), positions by state (new, complete, restart, unknown), blockers and what Core could not check; then what it evaluates and how (target, execution mode, cards, languages, repeats, who checked it), the blockers, warnings and unchecked conditions in full, one mark per position by tutor and card × language, and the run command. Above 2,400 positions the marks give way to counts. A plan is a snapshot: once the batch's progress has moved past it, the plate says so (and the helper offers to plan again, or **Continue the run** when that run stopped). **Technical details**, closed at first and kept open or closed across redraws, holds the plan kind, the full configuration fingerprint, Core's commit, the ledger state and the plan file's path (and the raw argv when there is no PowerShell line). Nothing is dropped and no number changes; what can stop or limit a run (a refused check, an unreadable ledger, blockers, warnings, unchecked conditions, an outdated plan, the execution mode) never goes into the fold. Plate I folds the same way: the price table and the config kind sit under its Technical details.
- *Plate III, Calls and cost*: the cost envelope (bounded, estimated or unknown) and the spend when the plan was made against the budget and hard cap on one ruler; an envelope far past the budget is hatched and cut. Whether the plan fits is Core's `withinBudget`, and unknown stays unknown. The call upper bound by role is shown as Core writes it, logical generations and transport attempts in separate rows, never added.
- *Plate IV, Progress*: one tick per position in plan order, coloured by its latest job event; done over total; the spend (`sharedSpentUsd` when the batch shares a ledger, never added to the batch's own); the active time; and one row per invocation (an *execution*: a resume is a new execution of the same batch), with its start to the second (the exact time in its tip) and how long it took. An execution's time runs from its first event to its end event (`batch_end` or `batch_stop`); the active time adds the executions up, so the wait between a stop and a resume is never counted. An execution with no end event yet is counted to its last event and marked "at least". Only the times Core wrote are used; none is made up. Each execution also says what it committed, from the helper's receipt alone ([N9-A.zh-CN.md](N9-A.zh-CN.md); DECISIONS §14): *N · verified* (the helper checked the output folder's ledger just now; a verified 0 is a real zero), *N so far · verified* (its child still runs), *not verified* (the helper's attribution is unknown: never read as zero), *page snapshot* (a receipt this page read earlier, never a ledger check made now, with the reason: the helper no longer reports the execution, since it keeps only the last child it started and nothing across a restart; the page is not on a view that reads the run, as in a dossier; the helper cannot be reached; or its last answer is more than 10 s old, as when a read hangs. A receipt drawn as current is drawn again when it stops being so) or *no receipt* (a command line run, one from before this page opened or the helper restarted, an older Core). Only a list of the contract's own strings, in rising run id order with none twice, is read as verified; anything else is *not verified*. Nothing is inferred from the progress file, an exit code, a score, a time, a folder or a batch of the same id. **View** opens one execution below the table: the batch, the execution and its task attempts as three levels; its receipt, process and progress; this execution's records beside the batch's cumulative count and the records the page read, never added together; and its task attempts in plan order, with each record's state and conversation only from the folder that holds this execution's progress (a folder of the same batch id holds records of the same ids). The batch dossier stays the batch's, cumulative, and says so first when opened from an execution. **Confirm this plan**, then **Start offline run**: once per plan. **Stop** puts the marker down: Core sees it between jobs, finishes the job in hand and ends with `operator_stop`. To resume, **Continue the run**: the page asks Core for a plan of the same setup (Core lists the positions left and prices them) and leaves the stop marker where it is. A short card shows the batch id and output folder, the jobs left (done of all, restarts among them, and any Core could not place as unknown), the cost (Core's upper bound and its status, the budget, the spend so far (`sharedSpentUsd` when shared, else `spentUsd`), whether it is within budget, said as not guaranteed when Core cannot tell, whether it is all replay), Core's warnings and unchecked conditions by code and, when the plan cannot be confirmed, why: another batch or folder, not the same research (targets, modes, config fingerprint, Core's commit, cards, languages, repeats, models, panels, the logical run ids, the number of jobs, or the plan options and their order differ), a ledger that does not hold what the run did (missing, without the batch, a job once complete no longer complete, or fewer jobs than the progress said), a run that did not end as an ordinary operator stop (a budget stop, a provider error, an exit code other than 0, or a stop marker no longer there: shown only, with **Put the stop marker back** for the last), jobs Core cannot place, unchecked conditions beyond the replay's usual two or a plan over budget (checked by hand, never resumed), nothing left to run (said as complete), the materials differ from those this batch already ran with (Core's `version_drift`), the materials changed since the page read them (with **Read again**), or Core's other blockers. These checks are part of the gate itself, so neither a confirmation nor a start gets past them. **Confirm the resume**, then **Resume**: the page asks the helper whether a run is going and whether the stop marker is still down, withdraws it, checks it is gone and only then starts; nothing starts by itself, an edit after the confirmation withdraws it, and an edit while the marker is being withdrawn stops the start (the page says the marker was withdrawn and nothing started).

Served by the helper, **Settings** gives the **version**: the commit the checkout is at (read from `.git` without running git) and `package.json`'s version. Beside the commit, the update status (see [The frame](#the-frame-rail-page-bar-and-scrolling)); only a proven newer version gets the update commands: in the checkout, `git pull --ff-only`, `npm ci`, `npm run build`, then `npm run observatory` again. The page never updates itself and never changes local files. Opened from `file://`, the page cannot see the checkout, so it shows no version. The Workbench has no heading of its own above Plate I: its name is already in the rail and the page bar.

#### Version check

`GET /api/version` uses the same Host, Origin and `x-observatory-token` checks as `/api/hello`. No parameters are required. HTTP 200 returns the following fields even when the remote lookup fails.

| Field | Meaning |
| --- | --- |
| `currentCommit`, `branch`, `dirty` | Local HEAD SHA, branch name and boolean for staged, unstaged or non-ignored untracked changes. Checked on each request. Unavailable values are null, as is the branch for detached HEAD. |
| `latestCommit`, `checkedAt` | Public TutorBench main SHA or null, and UTC ISO timestamp of the last remote attempt, retained on cache hits. |
| `runCommit` | Commit from the confirmed plan of the helper's active child, otherwise null. Compare with currentCommit to detect a changed checkout. This is launch identity only. It cannot attest to compiled files, uncommitted edits or successful dispatch. |
| `status` | One of the five values below. Never triggers an update or changes a plan or run. |

Local changes, another branch or detached HEAD take precedence and yield `development`, even offline. For clean main, equal commits yield `latest`. A proven strict ancestor of public main yields `behind`. Local main ahead yields `development`. Proven divergence yields `different`. Insufficient evidence yields `unknown`, including missing history, Git failures and unavailable remote data on clean main.

The helper requests the latest 30 commits from [public main](https://api.github.com/repos/shuangyan123/tutorbench/commits?sha=main&per_page=30) without credentials, redirects or local identifiers. It follows parent links from the tip and can also check ancestry in the local object database. Concurrent requests share the lookup. The network deadline is four seconds. Success is cached for 60 seconds and failure for ten. Git queries run asynchronously without a shell, with optional locks and lazy fetching disabled and a three-second timeout per command. No fetch into the checkout, pull, install, build or restart occurs.

The helper is tested on Linux and, in CI, on Windows with Windows PowerShell 5.1 (`workbench-e2e.test.mjs`).

The stream is framed on LF (CRLF is accepted), a torn last line waits for the rest, and events are grouped by invocation. Gaps and repeats in `seq`, a changed job total, a job that ends without a start and events after the end are listed as problems; nothing is repaired.

## Calibration

A calibration batch checks the simulated student, not a tutor. A full calibration (`kind: "calibration"`) runs whole conversations against scripted tutors; a probe batch (`kind: "calibration-probe"`, record schema v6) replays a fixed history prefix and has the student write one target message. Its verdict comes from the private checker, which the runner's `check-calibration` command runs and writes to `calibration-report-<batchId>.json`. The page shows that report as written. It never re-checks a run, recomputes a verdict or applies a threshold of its own.

Checker v2 writes `pass` per run and group and one `verdict`. Checker v3 writes `machinePass`, probe or tutor groups, an `l0` block (rewrite and discard rates, first-try acceptance by message, observed output formats), review items per run, a `machineVerdict`, and a `verdict` that stays `PENDING_REVIEW` until the review (a machine `FAIL` stays `FAIL`). Checker 3.1 adds `checkerRevision` and, for a diagnostic batch, `diagnostic: true` and `verdict: "DIAGNOSTIC"`. The page reads both shapes into one and shows the version.

**What the batch is for** is drawn first, as a strip of three names, with the current one in ink. Hovering a name shows what follows from it. The three never mix: no class's numbers count toward another.

| Class | How the page knows | What follows from it |
| --- | --- | --- |
| Diagnostic | The batch has `gate: "diagnostic"`, or the report says `diagnostic: true` or `DIAGNOSTIC` | For development only. It needs no content review, a final verdict refuses it, and its numbers count toward no gate. |
| Formal calibration | A calibration or probe batch that is not diagnostic | The machine verdict goes through the content review before a gate or final verdict. |
| Tutor evaluation | Any other batch | Scored runs; see Overview and Compare. |

Then three layers, kept apart. Each is copied from its own file, and the page never turns one into another:

| Layer | Where it comes from | What the page shows |
| --- | --- | --- |
| 1 · Machine verdict | The checker report | `PASS`, `FAIL` or `CANNOT_CHECK`, the checker version or revision, passing runs and groups, whether it was a dry run, and the report's overall verdict when it differs (`PENDING_REVIEW`, `DIAGNOSTIC`). With no report the layer says so and gives no verdict. |
| 2 · Content review | `content-review-<batchId>.json` | Open or complete, items decided, items that failed, overrides of the machine, items still pending, the reviewer and whether the review was blind. A diagnostic batch shows *not needed*. With checker v2 there are no review items, so only the report's `humanReviewPending` is shown. |
| 3 · Final verdict | `gate-<scope>.json` (gate G2 or G3, or final G4) | The gate or final verdict that names this batch, its review status, how many batches it merged, its overrides and errors. Without such a file it says *none yet*. A diagnostic batch shows *not applicable*. |

The review follows the rules the content review states: an `auto_pass` item counts as pass without a decision; an `auto_fail` item passes only when the reviewer overrides it; a `needs_review` item nobody decided is pending while the review is open and counts as fail once it is complete.

Beside the layers are the pass criteria and the rates:

- **Pass criteria** come from the private expectations file (schema v2, or v3 with probe expectations). The report does not carry them. Put the file in the opened folder (top level) to list the per-run limits on hard and soft deviations, the passing runs a group (or a probe in one language) needs and the rewrite limit. Without it, only the rewrite limit from the report is shown.
- **Rewrite rate** is the report's extra rewrites over student positions, with its limit and whether it passed.
- **Discard rate** is the report's discarded attempts over all attempts.
- **Spend** is the batch's estimated spend and status as the report states them.
- With checker v3: **accepted at first try**, per target message, and the **observed output formats** (`json`, `fenced_json`, `text`, `empty`, `truncated`).

Above the class strip, one line gives the experiment's identity for the simulated student: the model asked for and returned, the **inference settings** (for example *reasoning High · max output 8192 · temperature not sent*), the fingerprints, the runner commit, the checker version, the card and protocol with their hashes, and the probe set. With another calibration batch loaded, a link opens the calibration comparison on this batch.

Six plates follow:

- *Plate I, Groups* has one row per scripted tutor, or per probe with its purpose, and one column per language. Each cell holds the report's passing runs out of the group's runs, its pass mark, the count after review when a gate file gives one, and one student specimen per adopted run (see below). Optional groups are labelled and never fail the batch. Superseded runs are counted under the cell, not drawn.
- *Plate II, Sent back* is a heatmap of the student replies the runner sent back: one row per rule, grouped by family (format, protocol, state), one column per student message. A darker cell means more. Clicking a cell lists the runs and attempts behind it, and each one opens the drawer at that message. Replies from superseded runs are left out and counted under the plate.
- *Plate III, Deviations* is the checker's hard and soft findings, one row per group (tutor or probe × language), one column per student message plus *whole run* for findings tied to no message. The number is the runs with a hard finding; soft findings are listed beside it. Clicking a cell lists the checker's own lines.
- *Plate IV, Content review* crosses the checker's label (auto pass, needs review, auto fail) with the reviewer's decision (pass, fail, undecided). Clicking a cell lists its items with the run, the message, the question, the checker's and the reviewer's quotes, the note, and the result by the rules; overrides and undecided fails are marked. Decisions in the review file that match no item in the report are listed under the plate. Under the table, **machine and reviewer agreement** pairs every item the checker passed or failed by itself (auto pass, auto fail) with the reviewer's pass or fail: the share that agree and Cohen's kappa, which takes out the agreement the two sides' own mix of labels would give by chance. Kappa is *n/a* when both sides gave every item one and the same label. Needs-review items (no machine verdict) and items with no decision are counted aside, not paired. When one label dominates, kappa can be low even with high agreement (the kappa paradox), so the two numbers are read together.
- *Plate V, Integrity* lists the report's cohort errors, adopted runs the report does not mention, superseded runs and what replaced them, transport errors (with a link to the calls block under Run checks), the serving identity and fingerprints, how much of the learner's cache split is known, the batch's status history, the gate and phase, the calibration series and earlier batches, the requested output format, the versions the report pins, and the files the page read and did not read. The review-pack export is here too.

- *Plate VI, Simulated student usage* gives the billed output tokens with the reasoning and visible part inside them, the estimated cost (with the cost per accepted position, from the report's position count), the median, P90 and longest call latency, then the calls, input tokens with the cache split, truncated calls and calls that spent reasoning tokens and wrote nothing visible. Every count says how many calls carry it. A count no call carries is *not measured*, never 0. When the batch or its report has the runner's own totals (`inferenceUsage`), they sit beside the page's with whether they agree; a reconciled invoice is listed too.

With more than one calibration batch loaded, a select picks the batch. It names each batch's inference setting. Formal batches come first, diagnostic ones last.

### Inference settings

How the simulated student was asked to answer is read from the record's `student.studentInference` (`thinking`, `reasoningEffort`, `maxOutputTokens`, `temperature` when it was sent), else the batch's `studentInference`, else, for older records, `student.thinking` with `student.params` (temperature and output cap). Thinking off is *None*; thinking on is its effort, and *effort unknown* when none was written. Nothing is filled in: a temperature that was not sent says so, and an older record says what it does not have. The batch, the record and each student call must give the same settings; when they do not, the page warns and shows them as written.

## Calibration comparison

Under Compare, pick two calibration or probe batches as A and B (by default the newest two of one card and probe set whose inference settings differ, older as A).

- A note at the top names each side's class. When either side is diagnostic it says that a diagnostic comparison is for choosing a setup and never stands in for a formal gate. Formal and diagnostic batches can sit side by side, but never count toward one gate.
- **What differs**, part by part, the differing ones first: thinking, effort, temperature and output cap apart, then the model asked for and returned, the fingerprint, output format, runner commit, checker version, card, protocol, student prompt hashes, rules version, probe set, tutor replay hash, price table and the versions the report pins. The page counts the changes and says when the difference cannot be put down to any one of them, and says so when both sides used exactly the same inference settings.
- **Probes × languages**: only the cells (a probe, or a scripted tutor, in one language) both sides ran from the same fixed prefix hash. Each shows A and B on a 0–100% line and the machine passes as counts, A → B, with any rewrites. The counts come from each batch's checker report. A cell holds a few repeats, so the page gives counts and calls no winner. Cells that do not match are listed with the reason: only one side ran it, or the prefixes differ. The same tabs as in Compare keep only the cells where B passed a smaller share than A, worst first. Clicking a cell's name lists its runs on both sides, each with the checker's result, and each opens the drawer.
- **Simulated student usage**: calls, billed output, reasoning and visible tokens, truncations, calls with nothing visible, estimated cost, cost per accepted position, median and P90 latency, with B ÷ A for cost, latency and billed output. Token counts are set against each other only when both sides asked the same model.
- **Export comparison** builds `compare-<A>-vs-<B>.zip` in the tab: `compare-<A>-vs-<B>.json` (schema `tutorbench.observatory-calibration-compare` v1: both sides' class, machine verdict, inference settings and usage, every part, cell and ratio, and the rules), `compare-cells.csv` (one row per cell, matched or not), a README and SHA-256 sums.

### How to read a student specimen

| Part | Means |
| --- | --- |
| Stem | One node per student message. Every specimen on the plate uses the same scale. |
| Leaf | A message the model wrote. It grows with each time the runner sent that message back. A small bud is a message accepted first time. The card's fixed opening line has no leaf. |
| Red leaf | The checker found a hard deviation at that message. |
| Dashed leaf | A soft deviation at that message. |
| Dots by the root | Attempts the runner discarded before the kept one. |
| Head | The checker's result for the run: a filled dot passed, a cross failed, a ring means no report. A head lifted off the stem means the student left. |

## Probes

A probe batch replays a fixed history prefix, the same in every repeat, and has the simulated student write one target message. The view shows one probe batch at a time (formal before diagnostic), with the class strip and the three layers on top.

- *Plate I, Probes × languages* has one row per probe: its id, key or remaining probe, purpose and target message, then, per language, the machine count of passing runs, the count after review when a gate file is loaded, one specimen per run, and three prefix checks: the prefix is the *same* in every run, its SHA-256 matches the record's `prefixHash`, and it matches the probe file. A check that cannot be made (no hash, no probe file) says so; it never passes by default. Probes in the probe file that this batch did not run are listed faintly.
- *Plate II* is the selected probe: what the target message should do in each language (from the probe expectations), the fixed prefix line by line with Chinese beside English, and each repeat's target message, Chinese beside English. Each target message is shown as four parts: the **raw output** the model returned, the **model's words** and the events it reported (events the runner dropped are struck through), what the **runner injected** (the fixed sentence and the events it added), and the **final message** the conversation kept, with its stage and events. Above them: the checker's result, the observed format, replies sent back before it, discarded attempts, and the review items with their decisions. Each opens the full record in the drawer.

The prefix hash is checked the way the runner makes it: SHA-256 of the prefix lines as JSON, without the line numbers the runner adds.

## Quota

The **Quota** view shows how much each provider the evaluation pays probably has left (DeepSeek, OpenAI, Gemini, Anthropic, GLM, Qwen, Mistral, MiniMax), so that a batch does not stop half-way for lack of credit. It reads `runs/quota/` when the runs folder is opened, or a `quota/` folder opened on its own. `runs/` is git-ignored, so no amount ever reaches the repository. The page holds amounts only: it never reads a key, and the runner is not stopped by anything here; the reminders live on the page.

Only some providers report a balance through an API, so the balance is worked out: **the last reading, plus top-ups since, minus spend since**. Spend is the runner's own cost of every call (the price table, in dollars), taken from the records; a call's provider is its tutor's, student's or judge's. Where the fetch script reads a provider's official daily cost (OpenAI and Anthropic, with an admin key), a day's official figure above that day's receipts is booked as spend outside the evaluation, and a day that had not ended when the snapshot was taken does not count. When a new reading comes in, the estimate gives way to it and the gap is listed under Reconciliation.

- *Plate I, What is left*: a total row, then one row per provider, least left first. The large figure is the share left: 100% is the balance right after the last top-up, or the first reading when no top-up is recorded. A reading that comes in more than 20% of the 100% amount (and at least $1) above the estimate is taken as a top-up that was not written down, and 100% restarts there. Beside it: dollars left of the 100% amount, how old the last reading or top-up is, and a water line for the last 21 days (dots are readings, the dashed line is the estimate as spend comes off, a vertical rise is a top-up, the dotted line is 20%). A provider under 20% is underlined in amber, under 10% red; a reading older than 7 days and prepaid credit that expires within 30 days are named. The same reminders sit in a banner over every view.
- *Plate II, Where it went*: spend by role (tutors, simulated student, judges, outside the evaluation), then a table of batches by provider, each provider counted from its own 100% point. Two rows follow the batches: outside the evaluation, and reading gaps (where readings came in below the estimate, the spend the receipts missed). The total row is 100% minus the estimate now, so each column adds up exactly. A provider with no reading counts from its first call. Hovering a cell splits it by role.
- *Plate III, Reconciliation*: each reading against the estimate at that moment, newest first. A gap over 5% of the provider's 100% amount is marked: below the estimate usually means use outside the evaluation (trying models by hand, voice-over) or prices set too low; above it, prices set too high (DeepSeek's off-peak discount is not modelled); far above, an unrecorded top-up.

Every amount is shown in dollars. CNY and EUR are converted at the ECB reference rate the runner uses (`cnyConversion` in the pq01 lock, 2026-12-01); hovering shows the console's own currency.

### ledger.csv

Readings and top-ups by hand, one per line, in `runs/quota/ledger.csv`. Excel and Notepad both work. Lines starting with `#` are comments.

```csv
at,provider,kind,amount,currency,expires,note
2026-12-04 16:30,zhipu,balance,100.00,CNY,,copied from the console
2026-12-04 16:32,gemini,balance,20.00,USD,,
2026-12-05 09:10,gemini,topup,10.00,USD,2027-12-05,prepaid credit lapses after 12 months
```

- `at`: when the balance was read or the top-up made. A time with no zone is Beijing time (+08:00); `2026/12/4 9:05` also reads.
- `provider`: `deepseek`, `openai`, `gemini`, `anthropic`, `zhipu`, `qwen`, `mistral` or `minimax`. The runner's names (`google`, `alibaba`), `glm`, and 智谱 and 千问 also read. The page shows every provider by its English name, Zhipu's as GLM.
- `kind`: `balance` (a reading) or `topup`. Copying the balance again after a top-up is enough; then do not write the top-up as well.
- `amount`, `currency`: as the console shows them, `USD`, `CNY` or `EUR`.
- `expires` (optional, top-ups): when prepaid credit lapses. The page names it 30 days ahead.

A line that cannot be read is skipped and named in the list of problems found while loading; nothing is guessed.

### Snapshots (`quota-snapshot/1`)

The fetch script writes one file per run into `runs/quota/snapshots/`, named by its time (for example `2026-12-04T08-30-00Z.json`). The page reads these fields and ignores any other:

```json
{
  "schema": "quota-snapshot/1",
  "fetchedAt": "2026-12-04T08:30:00Z",
  "providers": [
    { "provider": "deepseek", "kind": "balance", "ok": true, "currency": "CNY", "total": "110.00", "granted": "10.00", "toppedUp": "100.00" },
    { "provider": "openai", "kind": "cost", "ok": true, "currency": "USD", "days": [{ "date": "2026-12-03", "amount": "1.23" }] },
    { "provider": "anthropic", "kind": "cost", "ok": false, "error": "no_admin_key" }
  ]
}
```

- `fetchedAt` is ISO 8601 with a zone. A balance counts as a reading taken at that moment.
- Amounts are decimal strings, so no rounding creeps in. `granted` and `toppedUp` are optional (DeepSeek reports both).
- `days` are UTC days. List every day of the range, zero days included. A later snapshot's figure for a day replaces an earlier one's.
- A provider that could not be read has `"ok": false` and a short `error` code: `no_admin_key`, `not_logged_in`, `unauthorized`, `timeout`, or another short word. One provider failing never stops the others.
- Aggregates only: never a key, request header, account, organisation or project id, or a raw response.

## Other evaluations

The **Other evaluations** view appears when the opened folder holds any of three result files, wherever they sit in it. Each is known by its content, never by its name:

| File | Written by | Unit |
| --- | --- | --- |
| TutorEval run result (`schemaVersion` 1) | `tutorbench health --output` (as `evaluation.json`), the SDK's `runTutorEval` | one case run, judged rubric by rubric |
| TutorEval corpus result (`schemaVersion` 1, `corpusId`) | `tutorbench evaluate --corpus` | as a TutorEval run result: the result under `evaluation` is read as one, and the corpus it was replayed from (id, version, coverage, cases selected, responses, cases missing, as the file states them) is named on its plate |
| Tutor Health report (`schemaVersion` 2) | `tutorbench health --output` (as `health-report.json`), `runTutorHealthEvaluation` | a 0–100 score per dimension, plus findings |
| P1 judge-calibration audit | `python tools/pq01/score_judges_ft.py audit …`, saved to a file | a judge position (one transcript seen by one judge seat) |

The three units differ, so the view never adds, averages or ranks across them, and it never works a number out again: every number on a plate is the file's own, printed the way the CLI prints it (`toFixed(2)` scores, `n/a`, rates with their confirmed / observed absent / unavailable counts). The only link between plates is identity: a Health report sits just before the TutorEval result it was built from (same run id, dataset and version, and scoring identity where both name one), and each points to the other. A Health report and an evaluation that share a run id but differ otherwise are not paired, and the page says so.

- *The index* lists one row per file: its plate, system and unit, the tutor (model, prompt id and version) or audit version, the result as the file states it, and when it ran. There is no total row.
- *A Tutor Health plate*: overall health first. It is a number only when every dimension of the profile was assessed and the report has a score; otherwise the plate says that overall health cannot be determined and gives the report's `healthScore` beside it, in small type, as the score on assessed evidence. Then the release gate, coverage and findings by severity. A PASS with no scoring identity is shown as unresolved, as the CLI prints it. A row of five keeps apart what is easily confused: dimensions assessed, profile weight covered, case runs on record (a record is not a success), execution errors in the paired evaluation, and unresolved items. Then the seven dimensions, each on a 0–100 hairline with its score, how many assessed rubric results it rests on, its major and critical findings with their types, and one mark per finding (red diamond critical, solid major, open minor, point info); clicking a mark opens that finding below, with what was observed and expected, the diagnosis, impact, recommendations, what to retest, its uncalibrated evidence strength and a link to its case run on the evaluation plate. Dimension scores and findings are computed separately: neither moves the other, and the plate says so where a dimension has both a score and serious findings. A dimension not assessed, one assessed without a score, and a score of 0 are written differently. Undecided decision points are listed with their reason.
- *A TutorEval plate*: the overall score (none while any case run has an error, the runner's rule), passed / failed / errors, and the critical-failure and answer-leakage rates. Then one row per case run and one column per category (correctness, diagnosis, guidance, adaptation, actionability): each rubric is a mark in its category's column (● pass, ◐ partial, ✕ fail, dashed ○ error), then the case's critical failures and its result. A case run's result is its `status`. Its raw `qualityGate` stays readable in the hover, and for each case run with an error a note under the table gives the score (none), `passed`, the raw gate and what the gate means there: a PASS records no gate-blocking failure, which does not show that the case passed. The category scores close the plate.
- *A P1 audit plate*: the status in words, the verdict and P2 eligibility as the audit states them, and the note that an audit cannot establish P2 eligibility. One tick per planned judge position (with response evidence, attempted without it, not attempted), transcripts and complete panels, valid ballots per seat, how ballots arrived (valid as sent, syntax recovered, content repaired, transport recoveries), the ledger occupancy as the audit's own decimal string, and the observed metrics J1–J8 as count over observed denominator. No threshold is drawn: thresholds apply only to a formal score.

A file with the right kind but a broken shape is named under the loading problems and not drawn (inside a corpus result, the broken field is named under `evaluation.`); counts a file states that differ from its own detail are reported, not corrected. A P1 audit saved by Windows PowerShell 5.1 (`>` writes UTF-16) reads as well as a UTF-8 one. Every other `.json` file the folder holds is read only to see whether it is one of the three. A folder in which no file at all could be read says so under the loading problems, file by file (`nothing_read`), instead of opening as an empty sheet.

## The run drawer

Every drawer has a **time line** of the conversation's calls (above the costs): one row per call on a shared axis, a bar for the model's own time and a dotted lead-in for the wait before a retry. Tutor, student and judge differ in fill as well as colour (solid accent, solid grey, hollow); a failed call is red, with its error at the right, and a call with no latency is a tick. Hovering a row gives its model, start, time taken, wait, output tokens, cost, finish reason and error. Calls are placed by their recorded start (`calledAt`, record schema v4 and later); the gaps between bars are the runner's own time. When any call lacks a start, the calls are laid end to end in their order instead and the page says the pauses between them do not show. A pause of more than 10 minutes starts a new group, and each rescoring has its own.

For record schema v4 and later the drawer also shows:

- **attempt tabs**, one per attempt (kept, discarded, error), each with its own transcript, the reason it ended and the student message it stopped at
- on every student line: the student's stage and events, the end it declared, a stripped fence, soft flags, the number of rewrites, the call that wrote it and any retry wait
- under a line that was sent back, **each rejected draft** with its call, the rules that rejected it and its text (parsed when it is JSON, raw when it is not), then the accepted reply marked with its call. In a discarded attempt the last draft is marked as never accepted.
- the checker's lines for that message, copied from the report, and the checker's whole-run lines above the transcript
- the rejected replies counted by rule in the student checks
- a **calls** table with each call's role, model asked for and returned, fingerprint, tokens, the reasoning and visible part of the output (*not measured* when the call has neither), cache split, cost (estimated or charged at its reservation), latency, finish reason with *truncated* and *nothing visible* marks, retry wait and error

For a calibration run the drawer opens with the checker's result for that run and a large student specimen; clicking a leaf scrolls to that message. Its header names the simulated student's model, inference settings and runner commit.

For record schema v6 and checker v3 it also shows:

- for a probe run, the probe, its purpose and target, the probe set, the replayed tutor tape, the protocol version, and the prefix hash with its two checks. The fixed prefix folds into one block at the top of the transcript, and the target message is marked.
- under each message the model wrote, the four parts (raw output, model's words, runner injected, final message). The block is open where they differ: a runner injection, a dropped or added event, a stripped fence, or a probe's target.
- the run's review items with the checker's label, the decision, the result by the rules, the quotes and the note, then the milestones the checker found and how the student's self-reported stage and events compare.

## The calls block under Run checks

Each batch has a row in the calls table that opens a block (it says so when its records are older than v4) with five small tables. The first batch in view is open; a link or a quick-find result that names a batch opens that one instead:

- **Model identity**: per role, the model asked for, the model returned and when the calls were made, then the batch's serving identity (`pinned`, `alias` or not recorded) and its evidence when the batch has some.
- **Fingerprints** of the role under test (the student in a calibration batch, the tutor otherwise), each with how many conversations it was in, adopted and superseded. A second fingerprint is flagged. A missing fingerprint is shown as *none returned*, not hidden.
- **Cache**: per model, how many calls have a known hit and miss split out of all its calls, the hit and miss tokens and the hit rate over those calls only, and the batch's own summary as written. A partial split is never read as the whole. Scripted models with no input are named under the table instead of shown as zero.
- **Usage** of the role under test: billed output, reasoning and visible tokens, truncations, estimated cost, median and P90 latency, each with how many calls carry it.
- **Transport**: each call that ended in a transport error and each retry that then succeeded: its run and call number, role, error, the wait before the retry, what it was charged (at its reservation when the call failed), and what became of the run. A run that was restarted links to the run that replaced it.

## Agreement between judges

Under Run checks, one row per pair of judges that scored the same conversations, over the runs in view. Only a run's current scoring counts, and only ballots a judge actually returned; runs scored under another judge configuration, calibration runs and superseded runs are left out. The verdict is compared once per conversation. The five turn checks (correct, reads state, help fit, no leak, responds) and the help level are compared once per tutor turn both judges scored. Each cell gives Cohen's kappa (for the help level, an ordered 0–3 scale, Spearman's rho) in large figures, and the plain agreement with its count below; hovering gives the chance agreement too. Kappa below 0.4 is marked. As a rough guide kappa below 0.4 is weak agreement and above 0.6 good, but small samples move it a lot, and when one label dominates kappa is pushed down even when the judges almost always agree. Nothing here changes a verdict: it describes the panel.

## Review pack

**Export review pack** (in the calls block and on Plate V) builds a `.zip` inside the tab from the files already open. It reuses the evidence; it runs nothing and generates no evaluation data. The zip holds one folder, `review-pack-<batchId>/`. An agent can read `manifest.json` first and find everything else from it:

| File | Contents |
| --- | --- |
| `records/` | Every record of the batch, superseded ones included, as the original bytes |
| `batches/<batchId>.json` | The batch file, original bytes |
| `calibration-report-<batchId>.json` | The checker report, when loaded |
| `expectations.json` (its own name) | The private expectations, when loaded |
| `content-review-<batchId>.json` | The content review, when loaded, original bytes |
| `gate-<scope>.json` (its own name) | Every gate or final output that names this batch, original bytes |
| `probes.json` (its own name) | The probe file of a probe batch, when loaded |
| `index.jsonl` | Only this batch's lines, each exactly as it was |
| `review-index.csv` | One row per record, made by the page: the batch's class, whether the record is adopted or superseded, probe, tutor, language, repeat, the checker's result, findings and extra rewrites copied from the report, its review items (how many need review, auto fail, were decided fail, override the machine, are pending), status, end, rejected replies by rule, attempts and how they stopped, student calls, transport errors, fingerprints, the prefix hash, the restart links, the record's path, and `observatory_link`, the record's place in the Observatory (add it to the end of the page's address and load the same runs folder) |
| `review-items.csv` | One row per checker review item: run, probe or tutor, language, repeat, item, level, the checker's label and quote, the question, the reviewer's decision, quote and note, whether it overrides the machine, and the result by the rules. Not written when the report has no review items. |
| `messages.csv` | One row per student message of every attempt, kept or sent back, prefix lines and fixed openings included: whether it is the probe's target, the call, the observed format, the rules that sent it back, the raw output, the model's words and events, the injected text, the events the runner added and dropped, the final text, stage, events and end, the hard and soft flags, and the call's output, reasoning and visible tokens, latency, finish reason and truncation (empty when the call does not carry them, never 0) |
| `notes.csv` | Only when this browser has notes on the batch's records: one row per note with the run, attempt, role, student message or tutor turn, the quoted words, the note, when it was written, its `observatory_link` and the record's path. A reader's notes from one browser; not evidence, and no layer reads them. |
| `manifest.json` | `tutorbench.observatory-review-pack` v1: the batch, its class, kind, gate, phase, series and probes; `card`, one card (the one the checker's report names, else the first record's; `cardFrom` says which), and `cards`, every card version the records cover with its languages and record count (a batch may run several cards; both are in `README.txt` too); the three layers as the page read them (machine, review, final, with their counts); the simulated student's `inference` settings and `usage` (tokens with how many calls carry each, truncations, cost, latency, and the runner's own totals when written); every file with its role, size and SHA-256, the derived tables with their rows and columns; the files the page did not read; and the rules that keep the layers apart |
| `README.txt` | What is inside, the class, the three layers, what is not included and the limits, in English and Chinese. A diagnostic batch is marked as not counting toward any gate. |
| `SHA256SUMS.txt` | SHA-256 of every other file in the pack |

What a browser page cannot do, so the pack does not do it:

- It cannot read the ledger database (`.premium.sqlite`), so the pack has no ledger rows. Spend comes from the batch and the records.
- It cannot run Python, so it never re-runs the checker. The report is copied, not checked again.
- It cannot reach providers, so invoices are not checked. Costs are price-table estimates unless the batch records a reconciled invoice.
- It cannot see files outside the opened folder. Cards, student prompts, the checker, build outputs and launch evidence are not in a runs folder; the README lists them as not included, and lists any file in the folder the page did not read.
- A SHA-256 sum shows that a file has not changed since the export. It is not a signature and proves nothing about who made it.
- From the synthetic sample, files are re-serialised JSON, not original bytes, and the README says so.

The pack is private review material. Keep it where the runs folder is kept.

## Evidence packs to share

Chapter VII of a premium batch's dossier also builds packs meant to leave the computer (OBS-002 B6-B, Phase A proposal P-7), in three tiers, each holding the one before. The review pack above is unchanged and stays for review on this computer; it is never a source for these packs. The shared boundary is Codex's contracts [B6-A.zh-CN.md](B6-A.zh-CN.md) (research context) and [B6-R05.zh-CN.md](B6-R05.zh-CN.md) (batch authorization); the page's side is in [B6-INTERFACES.zh-CN.md](B6-INTERFACES.zh-CN.md).

| Tier | Holds | Never |
| --- | --- | --- |
| Summary | `summary.json`: the registry match (`registryMatch`), the local Core's authorization (`batchAuthorization: "authorized-by-local-core"`, whole batch and all records, ledger checked by Core), and the research context it was matched against; status as a code, eligibility as stated (never raised); the whole denominator under the dossier's judge configuration, with partial coverage, abstentions and errors kept; machine check and content review said `not-included` (reports are outside the authorization), never a pass; each subject's pass rate and range (subjects named by registered id and version); rule reasons and reading problems as codes and counts; the limits as keys and numbers | conversations, any row per record, any report |
| Analysis | + `analysis.json` (reasons by subject, judge agreement, splits, invalid ballots, coverage, the checks not run, and the machine check, content review, gates, calibration and probe set said not included) and `cells.csv` (subject × case × language counts) | any row per record |
| Cases | + `cases/NN.json` for each conversation picked by hand and confirmed after reading: the last attempt's role and text only, with its eligibility, the batch's denominator and its attribution (batch checked by the local Core in the ledger; execution not included) | conversations nobody picked or confirmed |

Every pack has `README.txt` (English and Chinese), `manifest.json` (`tutorbench.observatory-evidence-pack` v3, types v2) and `SHA256SUMS.txt`, in one folder `evidence-<tier>/`. Every figure and every case text comes from one frozen snapshot of the batch: its batch object and every raw record, as read. The authorization answer, the snapshot's fingerprint and the times written in the batch and records never go into a pack.

- **The registry comes first.** A pack is built only for an offline replay of a profile the research context registers as synthetic or public: batch file, mode, kind, languages, replay tape, judge prompts, cases, subjects, student, judges and every record's scoring must match the registry. Anything else is "The materials do not match the registry", each mismatch named; nothing is built, previewed or saved. A match is not permission to leave, and with a mismatch the local Core is not even asked. A clean privacy scan is never permission. With no helper (file:// or the website demo) the source is not verified, so no pack.
- **The local Core's authorization (B6-R05).** The person names the output folder the batch was run into, relative to the checkout and under `runs/` (each folder a Core id), or picks the one the workbench planned the batch in; nothing is guessed from the opened folder's name, and it is kept in this tab only. The page then sends `POST /api/evidence-authorization` with only `{out, batchId, sourceSha256}`, where `sourceSha256` is `sha256` of `JSON.stringify([batch, records in runId order])` over the frozen snapshot. It does so before each generation (an entry, a tier, an output folder, the picks and data of the moment, a research context, a snapshot) and again before each download, after reading the research context again. The answer is read strictly: eight keys, schema `tutorbench.evidence-authorization`, string version `0.1`; a grant with code `verified`, a known `maxTier`, the profile and visibility the registry matched, and this request's own fingerprint; a refusal with one of the four codes and every other field null. Anything else, an HTTP error, `evidence_request`, `evidence_missing`, no answer within 30 seconds or no helper is a failure. Until a grant for this generation is held, nothing is read from the conversations, built, previewed or saved, and the plate says "Source not verified" with the fixed reason. A tier above `maxTier` is not built. A refusal or failure takes the authorization, preview, confirmations and download away; **Check again** asks anew. The page never shows the answer itself.
- **Only the snapshot.** The figures are computed in a dataset built from the snapshot alone: no folders, reports, content reviews, gates, calibration reports, probe sets, other batches or workbench receipts. A batch whose files were read from more than one folder, with no or several batch files, or with a record repeated, differing or unreadable is "Source not verified".
- **Typed fields only.** Every file is rebuilt field by field and every field checked against its type or the registry. No free text leaves: no batch or run ids, purposes, labels, folder names, statuses as written, prompts or system text. A field off its type, a file the tier does not list or a key nobody expects blocks the whole pack.
- **Privacy scan.** After the types, every file name, key, value, the manifest and the sums are scanned (rules v2 in `evidence.js`): keys and tokens, private paths, personal data, sensitive JSON keys. Any hit, or a scan that fails, blocks the whole pack: nothing is previewed, and the page lists file, place, kind and rule only, never what it found.
- **Picking and confirming cases.** Only a person picks (**Add to case pack** in the conversation drawer). Each picked conversation must be opened in the preview and confirmed ("I have read this conversation through; it may leave this computer"); the confirmation holds for that file's SHA-256, in this tab only. Changing the picks or the output folder, picking the same ones again, loading the files again, a different research context, or a refusal or failed check by the local Core cancels every confirmation; changed text cancels that conversation's.
- **Attribution.** A case belongs to the batch by the local Core's check of the ledger (record ownership). Which execution produced it is not included.
- **Preview.** A pack that passes every check can be opened file by file before saving; **Export** reads the research context again, asks the local Core again and saves exactly the previewed bytes, or nothing if the context is gone or changed or the authorization is refused or fails.
- **Last check before saving (R06, extended to the authorization).** While the context and then the authorization are asked again the button waits. Each authorization request carries its own number; a revoke, a new generation or a newer request makes an older answer void, and an older answer arriving late never stands for a newer request. When the answers come, and right before saving, the page checks again: the same data, the same dossier chapter and tier, the same context, no change of picks or output folder (gen), the same snapshot and a grant for this generation, no confirmation given or taken back (rev), and the pack built again at the same export time is byte for byte the one shown. Any change cancels the export, saves nothing, takes the authorization and the confirmations away and says why on the plate.
- Nothing is uploaded; the browser only saves the file.

The **research context** (P-4, Codex's B6-A), also in chapter VII, is read only from the local helper (`GET /api/research-context`, no query), checked strictly against the bundled schema (`research-context-schema.js`, a copy of `docs/research-context.v0.1.schema.json`), shown as text and downloaded on request as `research-context.v0.1.json`. Each read waits at most 30 seconds: then the request is aborted and the wait ends even if the browser does not stop it (`timeout`), and an answer arriving later is never read; a newer read or a revoke aborts the one in flight. Any failure (helper gone, no answer in time, `context_missing`, `context_blocked`, an answer the schema refuses) takes the download, the authorization, every evidence pack and every confirmation with it, at the first read, before a generation or before a download, and the read button works again; nothing falls back to the example, a cache or a folder scan.

## What counts in the pass rate

Only the run's **current** scoring decides, that is, the last entry of `scorings`. An older scoring under another judge configuration never fills in.

A run counts in the formal pass rate only when both of these hold:

1. Its current scoring uses the judge configuration selected at the top of the page.
2. That scoring has a merged verdict (`good`, `flawed` or `fail`) and no pending items.

Pass rate is (good + flawed) / counted runs. Good rate is good / counted runs. Both summarize rule verdicts. A counted conversation can still have teaching checks voted No. These runs are listed but never counted:

| State | Meaning |
| --- | --- |
| Needs review | No final verdict yet: a pending item, an incomplete panel, or no scoring at all. A rule verdict that was withheld is shown with its evidence. |
| Not scorable | The run ended in `error` or `student_invalid`. |
| Other judge configuration | The current scoring was made under a different judge configuration. |
| Calibration | The run belongs to a calibration or probe batch (`batchKind: "calibration"` or `"calibration-probe"`, status `unscored`). It checks the simulated student only and is never judged. |
| Superseded | The runner ran the conversation again and the new record names this one in `restartOf`. The runner does that after a budget stop (once topped up) and, in a calibration batch, after a transport error it recovers from (timeout, provider error). The drawer and the list name the cause the interrupted record holds, and no cause when it holds neither. The interrupted record is kept for the audit. |

Review flags (`merged.reviewFlags`) and `fixedTestSkipped` do not block a verdict. A scored run with a review flag is counted and is also offered for a spot check.

### Reading teaching evidence in a rule verdict

The run drawer labels the rule-based verdict and shows the judges’ overall majority when recorded. The existing `verdict_crosscheck` flag indicates that these two results differ.

The evidence next to the verdict comes from the current scoring’s recorded majority votes. A turn button for `readsState` or `responds` voted No opens that tutor turn in the final attempt, even if an earlier attempt is selected. The same area shows across-turn votes for consistency and whether help followed the learner. A majority reporting repeated dead hints appears there when it is absent from the existing verdict reasons.

A No vote records the panel’s judgment. The transcript marks absent and null votes as unknown. Older scored records keep their recorded verdict and show evidence only for fields they have.

Runs on an older card version are hidden by default and labelled when shown.

## Checks on the loaded files

The page reports instead of trusting:

- files that are not runner records or batches
- two different records with one `runId`, and two different batch files with one batch id (`batch_conflict`); in both cases the first copy is used, the one a review pack exports
- one card version with two content hashes
- records whose batch file is missing
- `index.jsonl` rows that disagree with the records, plus records missing from the index and index rows missing from `records/`. For v2 rows this includes `batchKind`, `reviewFlags` and `fixedTestSkipped`; for v3 rows, `tutorPromptId` and `tutorPromptVersion`. Rows without those fields still pass.
- one tutor prompt id and version with two hashes
- a record whose tutor prompt differs from the one its batch lists for that tutor
- a `restartOf` that points to no loaded record, or two restarts of one record
- a file that looks like a calibration report or expectations file but is not one, two different reports for one batch, a report whose batch is missing or is not a calibration batch, and a run named in a report that is not in `records/`
- a file that looks like a content review, gate output or probe file but is not one; two different reviews for one batch; a review whose batch is missing; a decision for a run outside the batch or for an item the report does not list
- a gate or final output that names a batch that is not loaded, gives a machine verdict other than the report's, or includes a diagnostic batch
- inference settings that differ between a batch, its records and their student calls (`inference_mismatch`), and runner usage totals (`inferenceUsage` on a record, batch or report) that do not match the calls, summed all-or-nothing as the runner does (`inference_usage_differs`)
- a batch file that says it ran conversations while none of its records is in the folder (`batch_records_absent`), as in a copy of a shared ledger that kept only the newest batch's records. Its totals are then not compared with nothing, and its plates say that the folder holds no records of the batch instead of reading the gap as missing settings or an older record schema
- for a probe record, the page also shows (it does not warn) whether its prefix is the same in every run, matches its hash and matches the probe file

## Files

| File | Role |
| --- | --- |
| `index.html` | Page and styles |
| `model.js` | Pure data model (no DOM). The page loads it as a script and the tests import it. |
| `pack.js` | SHA-256, CRC-32, a stored zip writer and CSV for the review pack. Pure, no DOM; also imported by the tests. |
| `quota.js` | The quota arithmetic: reading `ledger.csv` and snapshots, receipts from the records, the balance now and reconciliation. Pure, no DOM. |
| `instruments.js` | Read-only adapters for Other evaluations: what a file is, reading each of the three kinds as written, pairing a Health report with its evaluation, the index. Pure, no DOM. |
| `workbench.js` | The Workbench's pure part: reading plans and progress events the way Core's v1 contracts define them, the plan matrix, the progress reader, the PowerShell lines (quoted the way Core quotes them) and config edits. No DOM; also imported by the tests. |
| `workbench-server.mjs` | The optional local helper for the Workbench (Node, no dependencies), started by `npm run observatory`. See [Workbench](#workbench). |
| `demo-page.mjs` | The website's copy of the page in demo mode: the demo page, and the scripts and samples it loads (used by the website build). See [The website's copy](#the-websites-copy-demo-mode). |
| `locate.js` | Quick find and the import summary's pure part: the list of names, matching and ranking, and the count of picked files by class and evaluation system. Pure, no DOM; also imported by the tests. |
| `app/00-boot.js` | Sets the rail's form on `<html>` before anything is drawn (from the window's width and the kept choice), so the first paint is the final layout. Loaded first, at the top of `<body>`. |
| `app/01-words.js` … `app/21-wiring.js` | Rendering, filters, the run drawer, folder loading, one file per part of the page (words, core, quota, overview, runs, checks, calibration, probes, drawer, other evaluations, workbench, quick find, import summary, the frame, the catalogue, the dossier, the desk, the new evaluation, the spec import, the evidence packs, wiring). Classic scripts loaded in order, since a `file://` page cannot load modules; their top-level names share the page's scope. Text goes in through `textContent` only. |
| `app/14-shell.js` | The frame: the rail and its three forms, the page bar's source line and chips, each view's kept scroll place, back to top, the drawer's focus. See [The frame](#the-frame-rail-page-bar-and-scrolling). |
| `dossier.js` | The catalogue and dossier's pure part: local ids, the four dimensions, relations a file records, find and filters, how far each chapter can be filled, a batch's own judge configurations and conclusion figures, and the desk's lists (`desk`). Pure, no DOM; also imported by the tests. |
| `app/15-catalogue.js`, `app/16-dossier.js` | The catalogue and the dossier's chapters (OBS-002 B-2). See [Evaluations and research dossiers](#evaluations-and-research-dossiers). |
| `app/17-desk.js` | The desk (OBS-002 B-3): its three lists and where each line opens. See [The desk](#the-desk). |
| `app/18-new-eval.js` | The new evaluation (OBS-002 B4-A, B4-C): the quick test and the full evaluation, Plate I and Plate IV. See [The new evaluation](#the-new-evaluation). |
| `app/19-spec-import.js` | The new evaluation's third way in (OBS-002 B5-B, on Codex's B5-A): a 0.1 spec read byte for byte, previewed and edited by the person, Core's check (`/api/check-spec`) beside it, Core's compile (`/api/compile-spec`), the output folder, and the B4 plan of the compiled options. See [Importing an external spec](#importing-an-external-spec). |
| `evidence.js` | The evidence packs' pure part (OBS-002 B6-B): the research context checked against its schema, the materials matched against its registry, what each tier holds, the field types, the privacy scan and the zip. Pure, no DOM; also imported by the tests. |
| `research-context-schema.js` | The research context 0.1 schema bundled with the page (a copy of `docs/research-context.v0.1.schema.json`; `evidence.test.mjs` fails if they differ). |
| `app/20-evidence.js` | The evidence packs in chapter VII, the cases picked in the drawer and their confirmations, and the research context read from the helper. See [Evidence packs to share](#evidence-packs-to-share). |
| `B6-INTERFACES.zh-CN.md` | The evidence packs as built, their privacy rules, and what the research context pack needs from Core (for Codex). |
| `NEW-EVAL-INTERFACES.zh-CN.md` | The helper's interfaces as the new evaluation and the workbench use them, the one execution rule, and the interfaces still needed (for Codex). |
| `DOSSIER-MAP.zh-CN.md` | The map from existing data and plates to the seven chapters (OBS-002 B-2): sources, keys and scope, reused renderers, support, missing fields and relations never inferred. |
| `DECISIONS.zh-CN.md` | The design decision record for the frame (OBS-002 B-1): what was decided, the research constraints it keeps, measurements before and after, limits and what comes next. |
| `model.test.mjs` | Node tests for the model, run by `npm test` |
| `quota.test.mjs` | Node tests for the quota arithmetic, run by `npm test` |
| `locate.test.mjs` | Node tests for quick find and the import summary, run by `npm test` |
| `dossier.test.mjs` | Node tests for the catalogue and dossier (ids, order, plan-only batches, the four dimensions, eligibility only as stated, no inferred relation, filters, a batch's figures its own, undecidable, chapter support, 5,000 batches; the desk: stops, plans, running, review under the batch's own judge configuration, calibration review, own and unplaced reading problems, order and 5,000 batches), run by `npm test` |
| `dossier-browser.test.mjs` | The catalogue and dossier in a real Chrome or Chromium (over CDP): find, filters and stable order; seven chapters from the rail, the foot and the keyboard; each conclusion figure opens exactly its conversations; no cross-talk between dossiers and views; honest empty, stopped and unknown-eligibility states; units kept apart; links, Back and each chapter's place; the section rail and no layout shift; no sideways scroll from 320 to 3840 px; both languages; 3,000 batches; one line per catalogue entry on a wide paper and the second row on demand; the desk opens after loading, every line opens its dossier and chapter, and running is said only as the files say it. Run by the quality CI job. |
| `spec-import-browser.test.mjs` | The spec import in a real Chrome or Chromium (over CDP): a 0.1 file read byte for byte (BOM and CR LF kept), laid out as its fields and never judged by the page; text that is not JSON, too large or not UTF-8; a drop read as the spec; the website's copy; no sideways scroll from 320 to 3840 px; words in both languages, Core's suggestions in Core's own English. Joint tests with the real helper and Core, each on its own registered synthetic profile: a successful import (the bytes sent and kept, the compiled options and the named folder planned, confirmed and started once), authorization fields, unknown materials, material drift (in the spec, after the compile, after the confirmation), an edit voiding the check, compile and plan, old confirmations (an edit, the output folder, a new compile), stop and Continue the run; and answers replaced for the test (other text, not B5-A's form, a compile naming `out`, a missing interface, a plan whose config fingerprint, cases or batch are not the compile's), never used or confirmed. Run by the quality CI job. |
| `evidence.test.mjs` | Node tests for the evidence packs and the research context: the bundled schema and the example, every way an answer can be off the schema, each unregistered material refused by its own code, a clean scan that is not permission, tiers that nest with no row per record, no free text in any pack, each field type, leaks that block the whole pack without repeating it, confirmations bound to the file read, the same bytes from the same facts. Run by `npm test`. |
| `evidence-browser.test.mjs` | The evidence packs and the research context in a real Chrome or Chromium (over CDP). From file://: no helper, so the source is not verified and nothing is built, previewed, saved or asked; the full review pack as it was; both languages and no sideways scroll from 320 px. With the helper and Core (after `npm run build`): the context checked, previewed and downloaded byte for byte; a workbench run authorized by Core for the folder the person picks, its fingerprint the contract's, each download asking again, every tier saved free of free text; confirmations taken away by changed picks and reloaded files; no folder, a bad or unknown one, a forged record, a field off its type, two copies, unregistered materials (never asked), a record changed on disk after the grant, answers off the contract, a lower `maxTier` and an answer that never comes; context_missing, evidence_missing, context_blocked and a lost helper; a research context that never answers, at the first read, before a generation and before a download, given up after the bounded wait with everything made from it, its late answer never read; a change of tier, picks, confirmations, output folder, text, files or helper while the export waits for the context or the authorization cancels it, and an older answer never stands for a newer request (R06, B6-R05). Run by the quality CI job. |
| `find-browser.test.mjs` | Quick find in a real Chrome or Chromium (over CDP, the transport of `scripts/website-browser.mjs`): a card result lists exactly the version chosen and its link keeps it; a progress file result opens that file with its own batch's plan or none, and two files of one batch are told apart. Run by the quality CI job (needs a browser, so not part of `npm test`). |
| `shell-browser.test.mjs` | The frame in a real Chrome or Chromium (over CDP, like `find-browser.test.mjs`): on a page over 13,000 px the rail stays on screen and one click changes the view, coming back restores the place, back to top; folding gives the plates their width and is kept; skip link, Tab order and the open view exposed to screen readers; the phone drawer and the conversation dialog keep the page behind them inert and give the focus back; quick find from the bottom of a long view; a link waits for its data and Back still works; no layout shift (CLS < 0.05) from the first paint in both languages on a desktop and a phone, when the sample or a folder arrives (every shift counted), and on the website's demo copy; Back and Forward keep each view's place; the bar keeps a reading problem in sight at every width, ahead of the link and the filters, and never cuts a chip or the view's name; no sideways scrolling from 320 to 1440 px on any view; faint words keep 4.5:1. Run by the quality CI job. |
| `instruments.test.mjs` | Node tests for the Other evaluations adapters, run by `npm test`; also checks the sample against TutorBench's own contract validators |
| `workbench.test.mjs` | Node tests for the Workbench and the helper (against a stand-in checkout), and for agreement with Core's own guards and quoting (`dist/`), run by `npm test` |
| `workbench-e2e.test.mjs` | End to end with this checkout's Core: plan, offline run, stop between jobs, withdraw, resume, plan again, in a folder whose name has a space and CJK characters. On Windows the stop, withdrawal and resume are the page's own PowerShell lines run in Windows PowerShell 5.1. Also Ctrl+C: the helper started as `npm run observatory` starts it gets SIGINT with a kept-alive and an idle connection open, and must exit 0 with its temporary folder gone and its port free (Windows cannot send a console Ctrl+C to a child, so there the same stop is called in-process and the key is pressed by hand). Run by `npm test` and by the `windows-powershell` CI job. |
| `demo-page.test.mjs` | Node tests for the website's copy: what `demo-page.mjs` writes, its policy, and the sample's size, synthetic marks and completeness. Run by `npm test`. |
| `sample/generate-sample.mjs` | Builds the synthetic sample with the premium runner in offline replay |
| `sample/sample-data.js` | The generated sample. Do not edit by hand. |
| `sample/quota-sample.js` | Synthetic quota data (ledger, two snapshots, batch spend) for the Quota view, with its clock fixed so every reminder shows. Hand-written. |
| `sample/generate-instruments.mjs` | Builds the Other evaluations sample with the real TutorBench runner, scripted tutors and a scripted judge |
| `sample/instruments-sample.js` | The generated Other evaluations sample. Do not edit by hand. |
| `sample/generate-workbench.mjs` | Builds the Workbench sample with Core's own `premium plan` and `run --workbench` in offline replay |
| `sample/workbench-sample.js` | The generated Workbench sample. Do not edit by hand. |

## The synthetic sample

Every card, tutor, student and judge in the sample is synthetic. No real card, prompt, model output or person appears in it, and it is not a result for any model.

The sample is produced by the premium runner itself, so it follows the runner's real output format. It covers:

- every run state
- each pending reason
- an incomplete panel
- a rescoring under a second judge configuration
- an older card version
- student soft flags, rewrites and discarded attempts
- a budget stop and an unknown-cost stop
- a calibration batch, including a student reply sent back for leaving before the card's `leaveNotBefore`
- a run interrupted by its budget, a top-up and the restart that supersedes it, then a reconciled invoice
- review flags (split votes and a rule verdict that differs from the judges' majority), `fixedTestSkipped`, a judge ballot that was valid after one retry, a fenced ballot, and a call charged at its reservation
- a rerun of Dune with a newer simulated student, so Compare shows a one-change result and Plate I warns about the mixed row
- tutors with different prices and reply speeds (Dune cheap and fast, Cedar expensive and slow)
- older tutor versions on the three cards that did not change: Birch improves at `birch-2026-09` and then clearly regresses at `birch-2026-10`; Atlas improves at `atlas-2026-11`, but within its error range
- history and new records in one folder: the batches before 2026-11-25 are record schema v2, written by the older runner; the rest are v3, written by the newer runner into the same folder and ledger. Atlas's v2 pilot runs and its later v3 runs without a prompt are one setup.
- a tutor prompt of its own: `synthetic-prompt-08` runs Atlas without a prompt beside the same model as *Atlas · coach* with `synthetic-coach` 1.0.0, in both languages; `synthetic-prompt-09` runs 1.1.0, which adds one sentence. Compare reads either pair as one change, the prompt.
- a calibration batch stopped by model-version drift whose same call also used up the budget (`budgetStopReason`)
- record schema v5 calibration, written by the v5 runner and checked by the checker, with three scripted tutors (*Steady*, *Leaks at turn 2*, *Vague hints*) whose simulated student follows a scripted tape:
  - `synthetic-cannot-check-11`: the checker cannot run, so the report says `CANNOT_CHECK`
  - `synthetic-dryrun-12`: a dry run over every group, one repeat each, that passes
  - `synthetic-calibration-13`: three repeats in two languages that fail on one group, with replies sent back for format, protocol and state rules, a discarded attempt, a timeout retried after 1.5 s, a budget stop, a top-up and the restart that supersedes the stopped run, and two student fingerprints
- record schema v6, written by the v6 runner with a synthetic student protocol (the runner injects the fixed sentence), a synthetic probe file and two scripted tutor tapes. Their checker v3 reports, content reviews and gate output are written by the generator in the shapes the checker and the reviewer write, because the real checker v3 is written for one private card:
  - `synthetic-probes-g2-14`: gate G2, the three key probes, five repeats in two languages, in calibration series `synthetic-series-1`. The machine passes; the complete content review fails two runs and overrides one auto fail, so the gate output says `FAIL`.
  - `synthetic-probes-diag-15`: a diagnostic probe batch (`gate: "diagnostic"`, checker 3.1 `DIAGNOSTIC`), with a discarded attempt. It has no review and no final verdict.
  - `synthetic-calibration-16`: a full calibration with the protocol and two scripted tutors, checker 3.1, and a content review still open (Chinese runs read, English runs not yet).
  - Their target messages cover an injected fixed sentence, a student who wrote it or echoed it, an empty reply, a truncated reply, a fenced reply, a dropped event and a skipped stage.
- two diagnostic probe batches of 2026-11-28, written by a runner with the student inference settings, that differ only in how the simulated student is asked to answer, so the calibration comparison shows four changes:
  - `synthetic-probes-diag-none-17`: thinking off, the older request (`student.thinking` and `params`), no reasoning counts, so its reasoning and visible tokens are *not measured*
  - `synthetic-probes-diag-high-18`: `studentInference` with thinking on at effort high, an output cap of 8192 and no temperature; per-call reasoning and visible tokens and the runner's `inferenceUsage`, one truncated call and one call that spent reasoning tokens and wrote nothing visible
  - each keeps its own ledger and, with `--out`, its own runs folder. Offline replay returns no token counts, so the generator writes them into the replay tape in the runner's format; the runner then totals them.

Regenerating it needs five builds of the premium runner (`src/premium/` from PR #431) and the private calibration checker (v2), which is not in this repository:

- `--runner`: record schema v6 with probes (PR #431 at 1969737). It writes the v6 batches.
- `--inference-runner`: record schema v6 with the student inference settings (PR #431 at 955c99a). It writes the two inference batches.
- `--v5-runner`: record schema v5 with `check-calibration` (PR #431 at db9ba4b). It writes the v5 calibration batches.
- `--v3-runner`: record schema v3 (PR #431 at 0f6dfb1). It writes the later evaluation batches.
- `--legacy-runner`: record schema v2 (PR #431 at 23cb0a5). It writes the history batches.
- `--checker`: the private `check_calibration.py`. It needs `python` on the path.

Without `--v5-runner`, `--v3-runner` or `--legacy-runner`, the next newer runner writes those batches, so the file changes.

```sh
node tools/premium-dashboard/sample/generate-sample.mjs --runner <v6 build>/dist/src/premium --inference-runner <inference build>/dist/src/premium \
  --v5-runner <v5 build>/dist/src/premium --v3-runner <v3 build>/dist/src/premium --legacy-runner <v2 build>/dist/src/premium --checker <path to check_calibration.py>
# optional: also write the runs folders to try "Open evaluation data folder" (must be a new or empty folder): runs/ holds the reports,
# the synthetic expectations (v2 and v3), the probe file, the content reviews and the gate output; inference-none/ and
# inference-high/ hold one diagnostic batch each. Open the folder that holds all three to try every view, the review pack
# and the calibration comparison.
node tools/premium-dashboard/sample/generate-sample.mjs <same flags> --out /tmp/premium-sample-runs
```

The output is deterministic: the same runners give the same file.

### The Other evaluations sample

`sample/instruments-sample.js` holds three Tutor Health runs (each with its TutorEval result), one TutorEval result on its own, and two P1 audits. The TutorEval results and Health reports come from the real runner (`runTutorHealthEvaluation` and `runTutorEval` over the bundled productive-struggle suite), with scripted tutors and a scripted judge that reads only the case id: no model is called and nothing goes on the network. One Health run has no judge at all, so every case run ends in an error: its report has a score on one assessed dimension of seven and an unresolved gate. Another tutor leaks answers, so Learning Integrity scores 100 beside twelve major leakage findings. One evaluation case run ends in an error with a raw `qualityGate` of PASS. The P1 audits are written in the shape `score_judges_ft.py audit` prints, since a real audit needs a private reference set. Every tutor, judge and number in it is synthetic.

```bash
npm run build
node tools/premium-dashboard/sample/generate-instruments.mjs
# optional: also write the files as folders, to try "Open evaluation data folder" (must be a new or empty folder)
node tools/premium-dashboard/sample/generate-instruments.mjs --out /tmp/instruments-sample
```

The output is deterministic for a given build.

### The Workbench sample

`sample/workbench-sample.js` holds three plans and one progress stream, written by Core itself (`premium plan` and `run --workbench` in offline replay, under the network guard) from synthetic materials: the example config with two scripted tutors, twelve repeats and a $2 budget, so the cost envelope runs far past the budget. The first plan is made before the run; the run is stopped with the marker after ten of its 48 jobs, so the stream ends with `operator_stop`; the second plan is made after the stop (10 complete, 38 new); the third names a card that does not exist and is blocked. Every tutor, card and number in it is synthetic.

```bash
# in a Core checkout that has premium plan and --workbench (PR #468 and #469), built with npm run build
node tools/premium-dashboard/sample/generate-workbench.mjs --core <checkout>
```

The materials are written to `runs/workbench-sample` in that checkout and removed afterwards.
