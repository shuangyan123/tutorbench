# Teachometry Archive records

The Archive (`/archive/` on the website) indexes Teachometry's research, open questions and ideas:
where each came from, what evidence it rests on, what it changed, and how it was revised. It is an
index, not a second copy. The documents, pull requests, cases and essays a record cites stay where
they are, and the record links to them.

- `records/<id>.json`: one file per record, named by its ID in lower case (`research-001.json`).
  Both languages sit side by side in every text (`{ "en": …, "zh": … }`).
- `principles.json`: where each principle Teachometry works by is written down (the Charter, a
  repository rule, a case), quoted rather than restated.
- `strata.json`: dated events by month, each pointing to the pull request it cites.

`src/site/archive.ts` reads and checks these files; `tests/archive.test.ts` runs the checks below;
`website/prototypes/spectrum/tools/build-archive.mjs` builds the pages.

## IDs

`RESEARCH-001`, `QUESTION-001`, `THOUGHT-001`, numbered per type in the order records are opened.
An ID is permanent: never removed, renumbered or reused. A record that is superseded or withdrawn
keeps its ID, says so in a revision, and stays in this folder. A new record also gets an entry in
the `ISSUED` list of `tests/archive.test.ts`.

## Four statuses, kept apart

| Field | Values | Answers |
| --- | --- | --- |
| `research` | not-started, scoping, active, open, paused, concluded, superseded, not-a-study (thought records only) | Is the question being worked on? |
| `evidence` | unrecorded, hypothesis, exploratory, reviewed, supported, with a `basis`: synthetic, real-model, maintainer, independent, learners | What can the evidence establish? (the levels of `docs/research-promotion-policy-v0.1.md` §B) |
| `engineering` | none, not-applicable, experimental, completed, canonical | Did it change the software? (§A and §C of the same policy) |
| `standing` | charter, repository-rule, candidate, discussion, none | Does it bind us? |

A finished piece of engineering does not close the research. `reviewed` and `supported` need
independent reviewers or learners in the basis. Synthetic material is never described as a learning
effect, and a model-assisted reference is never described as independent expert truth.

## Text and links

Texts may use `` `code` ``, `*emphasis*` and `[label](ref)`, nothing else. A `ref` is one of:

- `repo:path#anchor`: a file on `main` (it must exist);
- `repo@<40-character commit>:path#L10-L20`: lines at the commit an audit read (checked with git);
- `pr:123`, `issue:45`, `site:charter/#integrity`, `record:QUESTION-001`, or an `https:` address.

A link to a record that is not public is shown as its plain label. The principles and the strata are
shown whatever is approved, so they link to public sources, never to records.

## Private material

The repository is public, so a record never holds a local path, an email address, a private
conversation's text, raw internal data or unapproved model results. Material kept internally is a
source of kind `internal` (no link), described in the record and never quoted. Material a record
names but the repository does not hold yet goes in `gaps` (listed on the page as still missing,
never filled in); `pending` marks a record that cannot be public until it arrives.

## Surface and evidence

A research or thought record may have a `surface`: what its page shows first, read in half a minute.
Beneath it the page keeps the whole record as written (abstract, sections, sources, a line-by-line
list of the code it links to, what is still missing, revisions), each part folded and opened in place.

- `finding`: one sentence, plain text, no links.
- `figure`: one of the record's own figures, by `src`. Shown whole at the top, its section points up
  to it; with `detail` (left, top, right, bottom, as fractions of the picture) only that rectangle is
  shown at the top and the whole figure stays in its section. `narrow` is a smaller rectangle for phones.
  A detail is drawn larger than the file's own pixels, so a screen capture may have a copy at twice
  the pixels beside it (`verdict-en-2x.webp` beside `verdict-en.webp`), captured again from the same
  screen at the same size; the pages offer it to dense screens wherever the figure appears. The file
  the record names stays as it was.
- `reach`: how far the evidence reaches, one row each for `covered`, `partly` and `not-yet`, in that
  order. Each row lists short plain items, may carry a `note` that holds for all of them ("in synthetic
  material only"), and names in `see` the sections it restates.

The surface only restates what the sections already say, never more: it adds no claim, no coverage and
no status. Writing or changing a surface adds a `summary-added` revision, and the founder approves its
wording as public text, record by record. A record without a surface keeps the single-layer page.

## Revisions

`revisions` only grow, in date order: drafted, published, new-source, materials-added,
engineering-completed, status-changed, conclusions-changed, corrected, summary-added, superseded,
withdrawn. A
correction adds a revision and keeps the earlier reading in the history; it never rewrites it
silently.

## Publication

Nothing is public by default (`"publication": { "public": false }`). A record goes on the website
only after the founder approves that record: set `"public": true` with `"approved": "YYYY-MM-DD"`,
add a `published` revision on that date, then rebuild the pages
(`node website/prototypes/spectrum/tools/build-archive.mjs`), the fonts
(`python3 website/prototypes/spectrum/tools/build-fonts.py`) and the route counts in
`tests/blog-pages.test.ts` and `tests/public-website.test.ts`. For review,
`build-archive.mjs --preview <dir>` builds every record into a separate folder; a preview is never
committed. Add `--public-only` for a preview of the public records alone (one that may be shown
outside), and `--entry <ID>` to open it on one record's page.
