# Spectrum — the Teachometry website

The Teachometry website (direction A, "Spectrum / 分光"): one static, bilingual page per route.
`npm run website:build` publishes it as the public site (`src/cli/spectrum-site.ts`): every page
is written in English at its route and in Chinese under `/zh-cn/`, with the search metadata
(title, description, robots, Open Graph, canonical, hreflang, structured data) of the existing
generated page for that route. Render scripts, tools, `journal-sample.html` and the unused earlier
cover sequences are left out. `TUTOR_BENCHMARK_SITE=legacy npm run website:build` builds the
generated pages instead (they also stay in use for the private audit build).

Language: on the published site the URL decides (`/zh-cn/` is Chinese). A reader whose browser
is set to Chinese and who lands on an English URL is sent to the Chinese page; the toggle opens
the other language's URL and the choice is remembered; either way the `?query` and `#anchor` of
the address go along. In this folder, `?lang=` or the toggle switches in place.

One language per published page. The sources here write every passage twice (paired `.en` / `.zh`
elements) and CSS hides one. The build keeps only the page's own language (`keepLanguage`), so
reader views, read-later tools and crawlers that ignore CSS get one language, not both interleaved.
The rules that follow from it:

- Mark both halves of every pair, and do not write CSS that depends on the hidden twin being a
  sibling (`span + span`, `:last-child` across a pair): the twin is not there on the published page.
- A label, placeholder or alt text is written once per language as `data-aria-label-en` /
  `data-aria-label-zh` (also `data-placeholder-*`, `data-alt-*`); an `<option>` uses `data-text-en`
  / `data-text-zh`. The build writes the page's own language into the real attribute
  (`localizeMarkup`), so it is right before any script runs.
- `404.html` keeps both languages: it is served for any missing address, and its script picks the
  language and points its links at `/zh-cn/` when the address is under it.
- Chinese that is meant to show on an English page (the cover line, the "中" of the switch, a
  language's own name) carries `lang="zh-CN"`. Brand names and code carry `translate="no"` (the
  build adds it to `pre`, `code`, `kbd` and `samp`), so browser translation leaves them alone.

Search metadata names the script, not one region: `hreflang="zh-Hans"` (and `x-default` for the
English page), `og:locale:alternate` for the other language. The Journal has an RSS feed per
language (`blog/feed.xml`, `zh-cn/blog/feed.xml`), written by the build from the essays' own
metadata and linked from the Journal's pages. Each entry carries the whole essay and its cover
(`src/cli/essay-feed.ts` takes the text from the finished page, with full addresses and no scripts).

Privacy. The site sets no cookies and loads nothing from other hosts (no analytics, no fonts, no
scripts), so it needs no consent banner. What it keeps in the reader's browser is three local notes
(language, fonts already fetched, and the place on the page while switching language) and a copy of its
own files for the next visit (`sw.js`). The Contact page says so under `#privacy`, linked from every
footer; update that text before adding anything that stores or sends data.

Open it with any static server from this folder:

```bash
cd website/prototypes/spectrum && python3 -m http.server 8770
# http://localhost:8770/?lang=zh   (or ?lang=en, add &motion=reduce to preview reduced motion)
```

Edition: light "research journal" in a periwinkle palette (reference: Noomo Agency). The
first screen of issue 1 (now `issues/1/`) is a real two-mirror kaleidoscope rendered in Blender (Cycles): mirrors at 30°
over a chamber of cathedral and dichroic glass, millefiori slices, cut crystal and air bubbles
in oil (`render/mandala.py`, palette "cool", seed 3). It opens on a still rosette inside a glass
eyepiece rim that floats on the page light; scrolling plays `K_000`–`K_119` (1400×1400, alpha
outside the eyepiece), turning the chamber by 15° so the pattern re-forms. The view never spins
and nothing moves on its own. Each frame renders a single wedge without mirrors (`WEDGE=1`), and
`render/fold.py` mirrors it into the rosette; two flat mirrors through the eye reflect exactly
across their lines, so this matches the full mirror render at a fraction of the cost
(`render/render_k.sh`, then `render/to_webp_k.py`). On a 4K screen the eyepiece is up to 1728 pixels
wide: the picture the page opens on, and the glass whenever it stands still, come from the same 120
frames at 1800×1800 (`assets/cover-l/`, rendered at 2160 on a graphics card with
`render/cover4k.py`, about 11 seconds a frame on an RTX 4060). In motion such a screen gets the 1400
pixel frames, because larger ones take too long to decode. `cover.js` decodes each frame before using
it (every 4th frame first, then every 2nd, then the rest), eases towards the scroll position and
blends neighbouring frames. On a slow connection (the browser reports 2g/3g, or the first pass came
in under 500 KB a second) it stops after every 4th frame, a quarter of the weight, and keeps
blending between those. Near the end of the cover the masthead slides up over it as a sheet.
The earlier three-mirror end-cap sequences (`R_*`, `Q_*`, `P_*`, `L_*`) are no longer in the
repository; their scene script (`render/scene.py`) is kept. Dimension markers are five Blender cut
gems (`assets/gems/`, `render/gems.py`): ruby oval, citrine pear, emerald step cut, sapphire
cushion, amethyst trillion. Each stone is cut as real facet planes at angles that suit its
refractive index, and rendered spectrally (12 wavelength bins, each with the stone's own absorption
bands and refractive index) in a jeweller's light tent in the site's colours. `gem-k.webp` is 96 px;
`gem-k-2x.webp` (192 px) serves the larger markers (Methodology's five lenses, the heatmap legend) on
high-density screens. The knowledge map's paler stones (`domain-*.webp`) come from the same script
with `GEMSET=domains`. The earlier glass beads (`assets/beads/`) show with `#beads`. Two GPT photographs open §2 and §3 as framed
plates, captioned as generated illustrations.
Link previews. Every page shares a 1200×630 card (`assets/share/<id>-en.jpg` / `-zh.jpg`): the
page's own headline in the site's type on the page light, beside its section's Blender cover. The
cards and the routes each one covers are listed in `tools/share-cards.json`; the build adds
`og:image` / `twitter:image` (large card) to every page from it. After changing a headline or a
cover, re-render with `node website/prototypes/spectrum/tools/build-share-cards.mjs [id ...]`.
Each teaching situation has a card of its own (`case-<id>`; `'case-*'` renders all of them): the student's words,
read from the case's page, on a library card in window light (`render/sharecard.py`).

Pictures. Every still and every moving picture is rendered once, at the size a 4K screen needs, and cut down from
there: `render/stills.py` holds the settings of each published frame (`--gpu` for an NVIDIA card, `--proof` for a
small one to compare with what is published), and `tools/build-pictures.py` writes the WebPs. A picture as wide as
the window has a `-4k` copy (3840 px), a cover or a plate a `-2x` copy; `srcset` and `sizes` leave both to the
screens that can show them, so give `sizes` the width the picture really has on the page.

Nine of these pictures (eraser, chalk, compass, podium, ladder, graph paper, press, seed tray tall and wide) share
one way of working: `render/matter.py` has their surfaces and their light, `render/hand.py` the hand that writes in
them. Paper, print and handwriting are drawn first, all into one folder, `TEX_DIR/sheets`:

    python3 render/page_texture.py S; python3 render/board_texture.py S; python3 render/map_texture.py S
    python3 render/graph_texture.py S; python3 render/shelf_texture.py S; python3 render/seedtray_tex.py S
    python3 render/wood_texture.py DOWNLOADS S; python3 render/podium_texture.py DOWNLOADS S
    python3 render/press_tex.py S "LibreCaslonText[wght].ttf"

What is photographed is CC0 and not in the repository. From Poly Haven: `oak_veneer_01` (8K) and
`wood_planks_grey` (4K) go into DOWNLOADS, `belfast_sunset_puresky` (4K .hdr) into S as `dawn.hdr`,
`photo_studio_loft_hall` (1K .hdr) into S as `loft.hdr`. From ambientCG: the colour of `Marble012` (4K) into S as
`stone.jpg`. The type is Libre Caslon Text (OFL). Wood on a picture is always a photograph of wood: computed
grain is too even and reads as plastic.

The scenes with furniture, benches and walls (`catalogue.py`, `recorder.py`, `classroom.py`, `hooks.py`, the fence
in `plates.py`, `pricetag.py`) take their scans from one place: `render/fetch_scans.py` downloads them (CC0, about
ten) into the folder named by `SCANS`, and `render/scans.py` lays them on at their true size, brought to a given mean
colour, every board from another part of the scan. Two surfaces are drawn: the painted concrete blocks behind the
scarf (`render/wall_texture.py`, its two files lie beside `knit.png`) and the handwriting on the price tag
(`render/pricetag_tex.py`). `render/sunthrough.py` follows the sun through the filled test tubes; its first run takes
about eight minutes on the processor and leaves a map that later runs read. The drawer and the drum that move with
the page are blended into `cabinet` and `recorder-wide`: after a change to either still, render its frames again.

Fonts and speed. The site serves its own fonts (`fonts.css`, `assets/fonts/`, all SIL OFL): the
same Google Fonts files, limited to the weights the pages use and cut to the characters they contain
(the Chinese faces hold only the ~1,100 characters on the pages). Each Chinese face is split into
three files that `unicode-range` picks from: `-core` (the few Chinese characters English pages show),
`-base` (Latin and punctuation) and the large file with the other Chinese characters, so an English
page no longer fetches a whole Chinese face for one character. The English cover's two Chinese lines
have small faces of their own (`-cover`), and the "中" of the language switch is a drawing.
`tools/build-fonts.py` rebuilds them (versions pinned in `tools/requirements.txt`); `tests/spectrum-site.test.ts` fails when a
page gains a Chinese character the fonts lack. On a
first visit the page paints in the reader's own fonts and `fonts.css` is switched on right after the
first paint (the head script in `index.html`); once the fonts are cached, later pages load them up
front. A face that is still on its way 3.4 seconds later (and has been asked for at least two
seconds) is dropped for that page, so the text does not change under a reader on a slow connection;
the next page tries again. Pages opened at an `#anchor` are re-seated on it after the fonts land
(`spectrum.js`), unless the reader has already scrolled. Below the cover, the home page's sections use `content-visibility: auto`, so a phone lays
out only the first screen. The build strips comments and spare whitespace from the stylesheets.
Checked with Lighthouse (mobile): 91–99 across the sections, 98 on the Chinese home page.

- **A Chinese page's own characters** (`src/cli/page-fonts.ts`). The files above hold the whole site's
  characters, and a page that shows one character of a file fetches all of it. So each published page has
  files cut to exactly what it shows (`assets/fonts/pages/`, `tools/font-pages.json`), named "Noto Serif SC
  Page" and so on in front of the whole faces; `fonts-more.css` brings the whole faces once the page has
  loaded, for words that come up later. A page whose text has changed since then simply loads the whole
  faces again, and the build prints how many do; a test fails when it is more than one page in ten. To
  bring them up to date after a change of text (about four minutes; needs Playwright's Chromium):

      npm run website:build
      node website/prototypes/spectrum/tools/measure-fonts.mjs website/dist /tmp/font-usage.json
      python3 website/prototypes/spectrum/tools/build-fonts.py --pages /tmp/font-usage.json

- **Moving pictures are reels** (`reel.js`, `reel-worker.js`, `tools/build-reels.py`). The cover's 120
  frames, the wring, the drawer, the drum and the arch are short AV1 files, a fifth to a tenth of the weight
  of their folders of frames, decoded in two workers. A file can only be decoded from its first frame, so
  the cover's hold eight frames each and are kept decoded whole around the reader's place, and every frame
  has four tiles a decoder can work on side by side: without these a slow turn at 4K size showed 40 of the
  120 frames. A browser that cannot decode them, or gets their colors wrong, plays the folder as before, so
  keep both, and run `tools/build-reels.py` after any change to the frames. The arch's frames for 4K
  screens stay a folder. The cover's reel is pressed hardest (about 36 dB against its folder, the others
  44 to 49), so when the glass stands still `cover.js` fetches the folder's own frames of that place and
  fades them in: a picture the reader can look at is never a compressed copy. They are brought to size in a
  worker (`picture` in `reel.js`), because on the page's own thread that holds up a turn for 30 ms.
- **A page carries its stylesheets** (`withOwnStyles` in `src/cli/spectrum-site.ts`), so a first visit
  paints from the page alone. Only the fonts' sheet stays a file. Its scripts are named in its head
  (`withScriptsAhead`), or a page with a security policy of its own would fetch them one after another.
- **Pages open ahead of the click** (speculation rules, `prefetchRules`). While a mouse rests on a link the
  page behind it is opened out of sight, typefaces and pictures included; on a touch screen only its text
  is fetched. A script that starts something of its own when a page opens (a sound, a one-time animation)
  has to wait for `prerenderingchange`, as `cover.js` and `spectrum.js` do.
- **Files are kept between visits** (`src/cli/site-cache.ts`, `sw.js`). GitHub Pages lets a browser keep
  a file for ten minutes only. The build writes the first characters of each file's SHA-256 behind its
  address (`?v=`), in pages, stylesheets and the names scripts give in full (`"assets/scope/back.webp"`),
  and `sw.js` keeps files so named; a page itself is always asked for, so a change to the
  site is seen at once. In a local copy `spectrum.js` does not register it (no `data-route-lang`). To take
  it back, publish a `sw.js` that calls `self.registration.unregister()` and `caches.delete("teachometry")`;
  deleting the file is not enough.

Display headings are set in Cormorant Garamond (OFL; chosen over Bodoni Moda and Instrument
Serif as free alternatives to Kessler, which needs a commercial licence). `#bodoni` /
`#instrument` (or `?serif=`) switch the face for comparison; `?display=grotesk` sets Geist.
Everything after it is laid out as one journal issue: masthead and
contents, margin notes, figures (Fig. 1–5), one booktabs table (Table 1),
a pull quote, notes and references, and a colophon.

- `index.html` — page structure, bilingual copy (paired `.en` / `.zh` spans).
- `spectrum.css` — design tokens (paper, ink, five spectral bands), journal grid and components.
- `cover.js` — plays the rendered cover frames (`assets/cover/`, as reels or WebP, 1400×1400;
  `cover-m/` for phones, `cover-l/` for 4K screens at rest) on a 2D
  canvas, decoded first and blended between neighbours. Scrolling turns the kaleidoscope, and so does
  dragging the glass. Reduced motion holds the opening still.
- `home.js` and `home.css` — everything only the home page has: the contents' pictures, the choice in
  §1 that §2 answers, the light that moves through the hours as the page is read (`body[data-hour]`),
  Fig. 4 with the learner's words beside it, Fig. 5 (48 dots that sort themselves), the shelf with one
  learner in focus, and the reply to judge at the end.
- `signature.js` — the brand's one repeatable visual rule, the **spectral signature**: every case is
  drawn as a line spectrum over TutorBench's 27 capability tags, grouped into the five dimensions
  (official order and mapping from `src/contracts/tutor-eval-taxonomy.ts` and
  `src/audits/rubric-authoring-qa.ts`). A line is lit for each capability the case is built to
  measure. Used on every plate card and in Fig. 4 (all 24 situations plus the summed spectrum of
  all 48 cases). It describes the case, never a score.
- `spectrum.js` — what every page shares: language switch, bar, menu, reveals.
- `specimens.js` — generated by `tools/build-specimens.py` from `website/dist/public-data/cases.json`
  (`tutor-eval-v0.2a@0.2a.6`): public case inputs only, no responses or scores.
- `assets/atmos.webp` — the page's light: soft peach, lavender and white glows bleeding into the
  periwinkle, fixed behind the issue (`tools/build-atmos.py`).
- `assets/` — byte-for-byte copies of the approved TutorBench T1 mark, plus two key
  visuals (`tabs-*`, `bench-*`, wide and tall crops, WebP) and the cover frames.

Boundaries kept: no model scores, rankings or model names; the tutoring exchange is a
constructed example (the same one used by Micro-Review) and the five-dimension reading
is labelled as illustrative, not a TutorBench score. Teachometry uses its own wordmark, signature
and seal (`assets/logo/`); the TutorBench mark stays separate.

## Issue 2 (`index.html`, December 2026) and the back issues (`issues/`)

The homepage is an issue: a cover, one question, its contents. Issue 2 asks "A hint, or the answer?".

- **Cover.** `scope.js` is a kaleidoscope the reader really turns: three layers of glass rendered without
  mirrors (`render/chamber.py`, `chamber_patterns.py`, packed by `chamber_pack.py` into `assets/scope/` and
  `scope-m/`) are folded into one 30° wedge in a WebGL2 shader. `cover-two.js` moves it: a hint clears three
  of twelve pieces, the answer clears all of them, and the equation below clears the rest hint by hint. It
  asks who draws and times one small frame first: without a graphics card two still pictures of pattern 777
  take its place (`still.webp`, `whole.webp`, and `-4k` copies for 4K screens), a slow card gets a smaller
  picture. `?k=NUMBER` shows one pattern again.
- **Contents and body.** `issue-two.css`, `issue-two.js`. The answers to the contents' questions are printed
  upside down and turn round on a button. §1 is a model arch in four states (`render/arch.py`, plan by
  `arch_plan.py`; `arch.py OUT.png T W H SPP`, T from 0 to 3; `CHECK=1` proves that no block passes through
  anything on its way): `assets/arch/arch-0..3` are the states, `assets/arch/u/`, `f/` and `m/` the frames
  between them (4K screens, most screens, phones), played by the clock, fetched when the figure is near and
  decoded a few at a time just ahead of the one on show. `render/arch_pack.py` makes them all
  from the renders. The learners' words come from the public cases, sorted by their disclosure policy.
- **Back issues.** `issues/1/index.html` is the homepage of issue 1 as it was published, with its paths
  changed and one line above the cover; it is kept, not generated. The list is `tools/build-issues.mjs`.
  When issue 3 comes, copy issue 2 the same way, add it to that script and to `src/site/pages/issues.ts`,
  and change the number in the footer (`index.html`, then rerun the section generators).

## Shared by every page (December 2026)

- **Type.** Fixed sizes are 12, 14, 16, 18, 20, 23, 26 or 32 px; titles use `--d1` to `--d7`. A small label is
  `font: var(--label)`: italic in English, upright in Chinese. Large titles are upright; the italic half is
  kept for the few that turn on a contrast. A number stands only where the order means something.
- **Large windows.** Write pixels, at a root of 16px. The published sheets count in `rem` (`scaleWithWindow` in
  `src/cli/spectrum-site.ts`) and the root's size grows with the window (`html` in `spectrum.css`), so above about
  1600 px the page is a larger setting of the same sheet; up to there nothing changes. Hairlines, queries and the
  paper's grain stay in pixels. A script that sets a size in pixels multiplies it by the root's size / 16. A
  picture's `sizes` grows in the same way (`sizesWithWindow`).
- **Chinese lines.** The build marks where short Chinese (up to 130 characters) may break, between phrases
  (`breakShortChinese`), and holds together what is read in one breath: a sum, a date, a record's number, a number
  with what it counts (`keepTogether`). A word the dictionary splits goes into `ZH_WHOLE`. `.nw` does the same by
  hand (a `<wbr>` inside it would still break).
- **Rules.** `--rule-1` (double) once per page, under the opening; `--rule-2` (ink) opens a section, a table
  or a list; `--rule-3` (hairline) is for everything inside. A rule begins and ends with the text. A dashed
  line means "no data yet" and nothing else.
- **Paper and shadow.** A white sheet is `background: var(--paper)` (`render/paper.py`); what lies on the page
  has `--lie`, what is held above it `--float`.
- **Edges.** The wordmark, the text and the pictures start at `--edge`. From 1400px a picture in a figure runs
  on to the window's own margin on the right.
- **Endings.** A page ends on its own last thought and one way on (`.end`, `.end-c`, `.end-r`).
- **Pictures that move with the page** (`scrub.js`): a `[data-scrub]` canvas plays a folder of frames by the
  scroll, only over the part that changes; the still behind it is what a reader without scripts sees. The frames
  come from `render/frames.py`. Movement goes by the clock, not by the frame, so a 160 Hz screen shows the same
  movement as a 60 Hz one; do the same in any new animation. `data-rest` names the places where the picture may
  stand still: a reader who stops between two of them sees it go on to the next, so nothing is left hanging in the
  air. `data-plays` lets a picture on the first screen move once by itself, in so many seconds, where scrolling
  would carry it out of sight first (the drawer of the case library). `data-scrub-l` is the same movement in larger frames, for a picture wider than `data-l` device pixels. The
  frames are opaque and carry the still's own pixels at their edges (`seat()` in `tools/build-pictures.py`):
  transparent edges leave a faint line in a plain sky.
- **Two texts side by side** (`both.js`): `[data-both]` lays a second reading beside the first, and
  `[data-twin]` ties the lines that belong together.
- **Command sheets** (`ops()` in `site-kit.mjs`, `.ops`): numbered steps, each with its own copy button.
- **Language.** Switching keeps the reader on the same block at the same height of the screen, and the two
  texts cross-fade (`blocks()` in `spectrum.js`, `tongue()` in the head script).
- **Phones.** The menu is a sheet from the bottom edge; it closes with a swipe down.
- **Light.** `<body data-light="…">` picks the chapter's own light (`assets/light/`): method, cases,
  results, essays, micro, archive and observatory. The home page and the pages about us keep
  `assets/atmos.webp`.
- **The light turns** as a page is read: the same light from the other side rises over it with the scroll
  (`light-round`, a scroll timeline). The home page has its own hours (`home.css`).
- **The bar** holds four sections (Method, Cases, Archive, Essays); everything else is one press away in the menu. It steps aside on the way down and comes back on the first scroll up or when the keyboard reaches
  it (`data-bar-away`, `spectrum.js` §2). Anything sticky under it uses `--bar-edge`. A short line stands
  under the section you are in and goes to the link pointed at.
- **Turning a page.** Cross-document view transitions, decided by the script in the head of `index.html`: the
  bar stays, a cover, a learner's words or a record's postcard grows out of the small one that was
  pressed, and the next and the previous essay, case or record turn over like a leaf (`data-leaf`), by their links
  or by ← and → (`spectrum.js` §7g). Browsers without them open the page as usual.
- **Arriving.** On the way down, `h2` titles rise line by line (a mask with a band per line, so the text stays
  one piece) and pictures come up like prints (`data-rise`, `data-dev`, `spectrum.js` §6); the text stands
  still. A picture still on its way shows a blurred stand-in: run `tools/build-placeholders.py` after adding or
  replacing one, and the site build writes them in (`withPlaceholders` in `src/cli/spectrum-site.ts`).
- **Pictures full screen** (`viewer.js`, added by `site-kit.mjs` to pages with a picture in a figure): offered
  only where the picture would come out clearly larger than on the page.
- **Copying.** Whatever a button copies lights up where it stands: the script that copied it sends a `copied`
  event with the element or the range (`spectrum.js` §6).
  Every such button goes through `Copy.press(button, text, from)`, which writes, lights and says "Copied".
  A published page holds one language, so a script finds a button's words by their class (`.en`, `.zh`),
  never by their place.
- **Folds.** What a reader unfolds is open again after a reload, on the way back and in the other language
  (`spectrum.js`); a section named in the address opens.
- **Paper.** Every page prints as a set sheet (`@media print` in each stylesheet, `@page` in
  `spectrum.css`): the page's address, the licence and the sheet's number stand under the text, parts lie
  open, controls stay away. After a new section, print the page to PDF once.
- **Menu.** Pointing at a link (or reaching it with the keyboard) shows that page's picture beside
  the list: `assets/menu/`, cut from the covers by `tools/build-menu.py`.
- **Chinese titles** break between words, never inside one: the build (`breakChineseTitles` in
  `src/cli/spectrum-site.ts`) puts a `<wbr>` between words and the styles keep the rest together. A
  new kind of large title goes in both lists, the one there and the `keep-all` rule in `spectrum.css`.
  A title of two or three parts (「所有档案，一页看完。」) breaks at its comma: `partsOfTitle` marks the parts
  (`<zh-part>`), and only where the browser cannot break by phrase (Safari, Firefox) is each part a box. In
  Chrome a box would hide the title from Ctrl+F and from links to its words, and it needs none.
- **Older browsers** (a school's computers, a classroom screen, an iPhone that stops at iOS 16) show every page
  whole. What they lack is made up for in three places: the build writes each measure in `svh` again in `vh`
  for browsers from before the end of 2022 (`withOlderWindowHeight` in `src/cli/spectrum-site.ts`);
  `spectrum.js` tells Safari up to 16 where a Chinese line held together may break, since that one breaks at
  no comma; and what only looks better by `:has()`, container units or `subgrid` must still read without them.
  Looked at in Chromium 94, 101 and 107, Firefox 115 and the WebKit of Safari 16.4.
- **Names for a screen reader** are written once per language (`data-aria-label-en`, `-zh`, `data-alt-…`). The
  parts every page has (header, footer, contents) have theirs in `SPOKEN_ZH` in `src/cli/spectrum-site.ts`.
- **On every frame of a scroll** a script writes only what changed: a word or an attribute written again, even the
  same one, can have the whole page styled again (`:has()` on the body does that).
- **A phone held sideways** (about 740 × 360 to 932 × 430): a cover shows its whole title on the first screen.
  The rules are `(min-aspect-ratio: 16/10)` with a `max-height`, beside each cover's phone rules.
- **While a page arrives** nothing stands where it will not stay: `cases.css` shows the twelve cards the
  library opens on until `cases.js` takes over (`data-live`). Try new pages at 400 kbit/s, compressed.
- **Without scripts** `noscript.css` lays out what a script would open (the five ways to run, the
  cover's still) and takes away what only a script could answer. A new control that needs a script
  goes in its list.
- **Case spectra** in generated pages are drawn by `tools/signature-svg.mjs`, the same drawing as
  `signature.js`, so they are there before any script runs.
- **Next page.** The build adds speculation rules that fetch a page of the site when its link is
  pointed at; their hash is in the content security policy. The sitemap lists each page's pictures
  (`src/cli/sitemap-images.ts`).
- **Search** (`search.js`) groups its results by kind of page and shows the page pointed at beside the
  list: its picture (the menu's, or an essay's cover) and how it opens. The index is written by
  `searchRecord` in `src/cli/spectrum-site.ts`. The 404 page uses the same index to guess which pages
  a mistyped address may have meant.
  How words are looked for is `window.Words` at the head of the same file, and the case library, the docs
  and the register use it too: other forms of an English word, a Chinese question without spaces, a word
  typed wrong. A word most pages hold counts less than a rare one. What readers call a page in words it
  does not use itself goes in `SEARCH_ALSO` (`src/cli/spectrum-site.ts`).
- `scripts/website-spectrum-hit-test.mjs` checks all of this in a real browser: no text in the colour
  of its ground, no title broken inside a word, and a page without scripts that still works. Its four
  parts run side by side, each in a browser of its own; a new check goes into the part it belongs to and
  sets its own window size.

## The Journal (`blog/`)

The first section rebuilt on the same skeleton: `blog/index.html` (contents) and one page per
essay at `blog/<slug>/index.html`, matching the live routes. Generated by
`tools/build-journal.mjs` (run `npm run build` first) straight from the live site's source,
`BLOG_POSTS` in `src/site/pages/blog.ts` and `SITE_ZH_CN_COPY` in `src/site/locale-copy.ts`, so the
essay text is never retyped; both languages sit on one page behind the homepage toggle. Only the
covers, figures and captions are new, defined in the generator.

- Section colour: sapphire `--lead` (`journal.css`), used for the interface only.
- Each essay has its own cover photograph, lit for its own scene, no props or lights shared:
  `render/eraser.py` (with `page_texture.py`), `render/hooks.py` (cloth-simulated scarf,
  `knit_texture.py`, wall by `wall_texture.py`), `render/hourglass.py`, `render/chalk.py`. The water light in `render/pool.py` is worked out
  rather than painted: rays are bent through the same waves the camera sees and counted where they land.
- The two longest essays have plates the width of the window between their sections (`plate:` in the
  generator, `.fig-full`, four scenes in `render/plates.py`): a line under each, and no number, since the
  text does not point to them.
- Figures: plates `render/classroom.py` and `render/graphpaper.py` (with `graph_texture.py`); the rest are typographic exhibits built only from what
  the essay says (lists, progressions, the two-learner example). Constructed exchanges are labelled
  as such; no model output, no scores.
- Share (`share.js`): the byline sits in a strip under a hairline, with one link-icon "Share" at its
  far end, so it is there before the essay starts. It opens a short list: copy link, post on X (a
  plain web intent, opened only when pressed) and the device's own share sheet where the browser
  has one. It shares the page's canonical address in the page's language. No third-party script,
  no counter, no tracking; the control stays hidden without script.
- Reading (`essay.js`): notes stand in the margin beside the line that cites them, the contents list says how
  long the section still takes, a phone gets the contents as a sheet, a selected sentence can be copied
  with its source, and the list of essays remembers how far each was read (in the browser only). The page ends
  on the whole cover of the next essay.
- `journal-sample.html` now redirects to the essay page it became.

## Methodology (`methodology/`)

`methodology/index.html`, generated by `tools/build-methodology.mjs`. Copy comes from the live
methodology page (`src/site/pages/developer.ts`, `SITE_ZH_CN_COPY`); the list of score dimensions
and the calibration status come from `dist/public-data/benchmark.json`, with the same status logic
as the live page (no scores are shown). The shared page frame, bilingual helpers and zh lookups
live in `tools/site-kit.mjs`, which both generators use.

- Section colour: amethyst `--lead` (`method.css`, loaded after `journal.css`).
- Cover: `render/gauge_blocks.py` (etched markings from `render/gauge_labels.py`), steel gauge
  blocks on a black granite surface plate; the wrung column is 50 + 20 + 1.4 + 1.005 = 72.405 mm.
- The opening plays with the scroll: the blocks slide together and are wrung into one column
  (`render/gauge_blocks.py` through `render/frames.py`, `assets/method/wring/`), and the length is added up beside it.
  One block lands at each third of the way, and at each of them the picture can rest.
- `method.js`: the map of ideas behind the cases answers to a click, and the five dimensions light up the
  words of one constructed reply. The gems at 320 px (`gem-0..4-l.webp`) come from `render/gems.py`.
- Figures are typographic: the five-stage pipeline, the five lenses with their gems, the evaluation
  architecture with the response boundary, what we measure and do not, and the status table.

## Cases (`data/`)

Generated by `tools/build-cases.mjs` from `dist/public-data/cases.json` and `benchmark.json`,
matching the live routes: the benchmark overview `data/index.html` (snapshot, three ways in, dataset
coverage), the library `data/cases/index.html`, one page per public case at
`data/cases/<id>/index.html` (48), and the evidence matrix `data/heatmap/index.html`. Labels and
counts go through the live formatters (`public-localization*.js`, `siteText`), so the zh text is
the site's own.

- Section colour: emerald `--lead` (`cases.css`).
- The library's filters are one sentence (“Show me mathematics from middle school, where the learner is
  sure, and wrong…”): each underlined word opens its options, which say how many cases would be left.
  The wording of every value is `SAID` in the generator. `cases.js` keeps every choice in the query
  string with the keys earlier versions used (eight filters, `q`, `sort`, `view`, `page`), so old
  addresses still work; `page=2` now means the list has grown twice. A card shows the learner's words,
  the title and the case's own spectrum.
- The library opens on a wall of drawers, one of which slides out with the scroll (`render/filecards.py`,
  `assets/cases/drawer/`). The benchmark opens on the 48 cases as a row of index cards (`matrix.js`): run
  along them and each says its learner's first words.
- Coverage on `data/` is a strip for each row, one hairline a case, always in the same place (`strip()` in the
  generator): pointing at a row lights the same cases in the others, and says how many they share. The five
  evaluation dimensions keep plain bars, because which case is judged on which is on the evaluator's side. The rows
  lead to the library with that value chosen.
- A Chinese question of two or three short sentences breaks between them (`bySentence`).
- Cover: `render/catalogue.py` (card faces from `render/catalogue_cards.py`), a card-catalogue
  drawer with 48 cards and five subject guides; the raised card is fraction-misconception-001,
  typed exactly as published. The ring pull hangs from a plate on the front, and the rod that holds the cards ends
  in the wood on both sides: nothing of it shows outside.
- The homepage plates section links to the library.

## Results (`leaderboard/`, `models/`, `data/trials/`)

Generated by `tools/build-results.mjs` from `benchmark.json`, `models.json` and `trials.json`,
matching the live routes: `leaderboard/index.html` (Results status, future schema, readiness,
result contract), `models/index.html` (registry), `models/profile/index.html` (stands in for the
live `/models/[modelId]/` route, which now leads on to the registry) and `data/trials/index.html`.
The four pages of evidence (Results, Models, Trials, Matrix) share one row of tabs that say how much each holds
today (`evidenceTabs` in `site-kit.mjs`). `results.js` lets the slip be drawn out of the envelope and the
recorder's drum turn with the page (`render/recorder.py`, `assets/results/drum/`); the envelope's wax and
paper are finished by `render/envelope_finish.py`.
Nothing is published yet, so every value cell is a dash; no score is drawn or implied. The recorder's paper on
`data/trials/` is written as the page is scrolled, and hangs at the left on tablets and phones; the future table
of `leaderboard/` turns into a list of names and questions below 1180 px.

- Section colour: ruby `--lead` (`results.css`).
- Cover: `render/sealed.py` (textures from `render/sealed_textures.py`), an archive envelope
  sealed with the Teachometry seal in red wax. The typed form carries only public facts (cohort,
  benchmark version, "none yet", "Not yet published.").
- The homepage results section links to `leaderboard/index.html`.

## Micro-Review (`micro-review/`)

Generated by `tools/build-micro.mjs`: three constructed conversations, one at a time (`TALKS`, with the
choice we stand by, the reason for each of the three choices, and the marks). `micro.js` opens the form
once it is bound; a choice (mouse, or A, B, C and Enter) shows its reason, draws the marks on the reply
in pencil with their notes in the margin, and lets the reader open the other two. Nothing is sent,
stored or put in the URL.

- Section colour: citrine (`micro.css`); deepened `--lead` for text, `--gem` for fills only.
- Cover: `render/selector.py` (legend from `render/selector_labels.py`), a selector knob cut from
  citrine on an instrument panel; its three positions are the demo's three choices and the pointer
  rests before any of them.
- The homepage Micro-Review aside ("Try it") links to the page.

## Run and Docs (`run/`, `docs/`)

Generated by `tools/build-run.mjs`, matching the live `/run/` and `/docs/` routes and their copy
(EN and the live zh; commands are printed exactly as the live page prints them). `run.js` ports the
live `site.js` handlers: the run console tabs (click, arrow keys, Home, End), the copy button with its
selection fallback, and the docs search, category filters and reference count. Labels, the count
line and attributes (aria-label, placeholder) carry both languages and follow the toggle; the
published page gets its own language's values from the build.

- Section colour: clear crystal (`run.css`); a glass slate `--lead` for text, pale glass for fills.
- Opening: `render/tubes.py` with `COUNT=24` (labels from `render/tubes_labels.py`), 24 test tubes in one
  rack, one for each situation, the four of the Quickstart in blue. `tools/run-tubes.json` says where every
  tube stands in the picture and how far it leans (`BOXES=` writes a first draft), so the page can lift the one
  pointed at and say its learner's words. Published frame: `INK=0,1,2,11 INKD=100 COUNT=24 STEP=20.5 SKY=0.55 SUN=7
  SUNDIR=0.26,0.80,0.74 EXPO=0.35 FSTOP=16 CAM=0,-1.25,0.36 TGT=0,-0.04,0.066 LENS=85 FOCUS=0,-0.008,0.09`,
  2800 × 1230, 56 samples.
- Every command on the Run page starts a file a clone has, on one line, in any shell (a unit test looks). The
  request under "External Tutor" is written by the CLI while the page is built, from a public case.
- What the Quickstart prints is taken from a run made while the page is built. Each printed line shows, beside it,
  the learner's words and the example tutor's scripted reply (`heard()`); both are read from the repository, the
  Chinese is a translation.
- Docs band: `render/vellum.py` (textures from `render/vellum_tex.py`), a sheet of tracing paper on the printed first
  page of the repository's own `docs/quickstart.md`, its parts boxed in pencil and numbered in the margin: the site
  as a map over the source documents, not a replacement. The print is set in the site's typefaces (pass a folder
  with `newsreader.ttf`, `cormorant-garamond.ttf` and `geist-mono.ttf`; fontTools turns the woff2 files into them).
  Published frame: `python vellum.py TEX out.png 3840 1344 72`, about 20 minutes on four processor cores; then
  `tools/build-pictures.py`, `build-menu.py docs`, `build-placeholders.py`, `build-share-cards.mjs docs`.
- The bar's Run button, the footer's Run link and a new footer Docs link point at the pages; the
  homepage §7 Reproduce links to the Run page.

## About, Community, Contact, Work with us and 404 (`about/`, `community/`, `contact/`, `work-with-us/`, `404.html`)

Generated by `tools/build-about.mjs`, matching the live `/about/`, `/community/`, `/contact/`,
`/work-with-us/` and `/404.html` routes and their copy (EN and the live zh; Community through the live `siteText` keys).
The About status ledger reads the website status, package version, dataset, case count and model-run
notice from the public artifacts and `package.json`. Community keeps every "not open yet" line: no
form, no waitlist, the future application contract shown as a spec card. Contact shows the email
as selectable text with a copy button (`about.js`), since mailto links are unreliable in previews.

- Section colour: no single gem (`about.css`). The interface stays in violet-black ink with hairline
  rules; the five dimensions are marked by the homepage's rendered gems, as on Methodology. The
  spectrum lives only in the covers (no multicolour bars or gradient rules, by the user's call).
- About cover: `render/press.py` (textures and glyph advances from `render/press_tex.py`), one line
  of lead type, ANSWERS ≠ TEACHING (the live page's own headline), set in a composing stick and
  inked split-fountain; its proof in front, the brayer and slab behind.
- Community cover: `render/perspectives.py` (card from `render/perspectives_tex.py`), three pairs of
  reading glasses on one printed review card for public case `correct-answer-wrong-reasoning-001`;
  the open pair magnifies the student's message, and the five dimension boxes stay empty. It fills the first screen.
  Any of the three pairs can be picked up (`glasses.js`): the rest of the table goes out of focus, and the page says
  what that reader sees in the same reply, with the boxes they would tick. An authored example, and marked as one.
- About sets the pairs of beliefs, and Community the four things a review is not, as two columns that light up
  together; Work with us lets the reader fill in four blanks and puts them into the mail it opens. The
  letter to learners lies on its own sheet (`render/letterpaper.py`), and the tape under the four steps is
  `render/tape.py` (4608 px wide, packed by `render/tape_pack.py`).
- Contact is typographic, set as a colophon; the 404 is an errata slip. Neither needs a picture,
  and neither repeats another section's idea.
- The footer gains a Project column (About, Charter, Community, Micro-Review, Work with us, Contact).
- Work with us (`work-with-us/`) is set as a prospectus. Its copy is `WORK_WITH_US` in
  `src/site/pages/work-with-us.ts` (the zh in `SITE_ZH_CN_COPY`), shared with the legacy page.
  Evaluation leads (a numbered list of four), research and advisory follow, selected engineering
  is a small aside; then the four steps (Discuss → Scope → Agreement → Delivery), the forms of
  engagement and the no-published-prices line, the independence rules (§ 1–4, Developer Preview kept)
  and the close: the address as selectable text with a copy button and a mail button whose subject
  line is in the page's language. No form, no prices, no client names. It stands in the first line of the
  menu (`.nav-work`), and the Contact email entry points to it.
- Work with us cover: `render/measure.py` (textures from `render/measure_tex.py`, pencil hand in
  Kalam Light, SIL OFL), "made to measure" (量体裁衣): a paper bodice pattern pinned to periwinkle
  wool, a tailor's tape across it, five glass-headed pins in the five dimension colours. 900×1100.

## The Observatory (`observatory/`, `observatory/try/`)

Generated by `tools/build-observatory.mjs` (`--check` compares the committed pages with a fresh build).
Its copy is `OBSERVATORY` in
`src/site/pages/observatory.ts` (the zh in `SITE_ZH_CN_COPY`), which also gives the legacy heads.

- `observatory/` introduces the tool: Plate I on the first screen, then how to read a specimen,
  the views, what stays in the browser, how to run it on one's own computer, what it does not do,
  and where to go next. (`assets/observatory/atlas-close.webp`, the tool's own flowers near by, is the menu's and the share card's picture of it.) Section colour: the tool's own indigo ink (`--lead: #3a46a0`, `observatory.css`).
- The page opens on Plate I as live drawings (`tools/observatory-plate.json`): point at a specimen and it says
  how that conversation went, while the same card's plants stay lit in every row and the rest step back. A click (on a
  phone, the link under the conversation) opens that conversation in the tool, by its run id in the address. The five rows are
  one height: a long conversation shows its first turns and its last, never without a turn that leaked, and the number at the gap
  counts them all. The bed is set as the tool sets it (one place per plant, the same folds), so *Open the sample* carries its rows over
  into the tool, each to its own tutor (`enterBed`, and `ARRIVAL_SCRIPT` in the build script). On a phone each tutor is one line that slides sideways. The large flower fills the place over its row, up to the bar. From 1500 px
  the first screen is wider than the page's column. What the pointer passes over never moves the page: the conversation has a place of one height
  (a long one is told with fewer messages), the views' names stay where they are, and on a phone the plant that was touched
  stays under the finger; the hit test points at every one of them. The flowers are the tool's own (`observatory/try/look/glass.js` and its parts sheet, drawn
  on canvases by `observatory.js`); each also has a line drawing in the page, shown without scripts or if the sheet
  does not arrive. The pictures of the views and the plate's data are taken from the tool by
  `tools/capture-observatory.mjs` (4:3 sheets that end after their last whole row; then to WebP by hand, with a
  1074 px version of each); run it after a change to the sample or to a view. It also writes where each plant stands on its
  sheet (`tools/observatory-spots.json`), so a plant pointed at there says its conversation and opens it. On a phone a card shows the
  part of its sheet that can be read (`CORNER` in the build script). The sheets lie in one book: choosing a view
  turns a page to it, a press on the sheet opens that view in the tool. Each view's name carries the question it answers, its
  text stands under the sheet, and the sheet moves down beside the name chosen; up to 760 px the views are cards swiped sideways. Opening a plant grows it from where it stands into
  the one on the tool's conversation page. The four outcomes under the plate are buttons that light their plants; the key's
  plant grows turn by turn when it comes into view, and lines run from its parts to their words. A step of *Run it yourself*
  can be ticked off; the ticks stay in this browser (`teachometry-observatory-steps`). A step that is done folds and the next one opens.
  The window box beside *Read in your browser* is `render/windowbox.py` (three layers: the window, the folder, the window's front; 1700 px and
  900 px WebP), with the tool's own flowers drawn between them; the folder is laid in as it comes into view. On a first visit
  `observatory-guide.js` points at three things in the tool, once.
- `observatory/try/` is the tool itself in demo mode (`tools/premium-dashboard`, see its README):
  its `index.html` with the site's bar and language rule; its scripts, its look (`look/`: styles, pictures and
  typefaces, without the render scripts) and its synthetic samples are copied byte for byte by the website build. `noindex`, left out of search and of
  the font subsets (`TOOL_PAGES` in `build-fonts.py`), and its policy is `connect-src 'none'`
  (`CLOSED_PAGES` in `src/cli/security-policy.ts`). Its head names every script (`rel="preload"`): behind a policy in a
  meta tag Chromium looks for no script ahead, and forty of them one after the other took seconds.
- Not in the bar. Entries: the footer's Product column (after Run), Run's next steps, the Docs index
  (execution evidence) and a line under the Cases entries. Share card `observatory` (plate art from
  the atlas picture, indigo lead).

## The Charter (`charter/`)

Generated by `tools/build-charter.mjs` (after `npm run build`), which never types the Charter's
words: it reads `CHARTER.md` and `CHARTER.zh-CN.md` at the repository root through
`src/site/charter.ts`, checks the two editions are aligned, and writes both languages. Edit the
Markdown, not the page; changing the Charter's text needs the founder's approval (see `AGENTS.md`).
`tests/charter.test.ts` fails if the page no longer shows every paragraph and note of its edition.
English first, not English only: `/charter/` is the English page and `/zh-cn/charter/` the
complete Chinese one; the two texts are equally authoritative.

- Set as a founding document, not an essay or a landing page: no picture, no cards, no icons, no
  motion and no script of its own (`charter.css`, loaded after `journal.css`). A title page with the
  document's facts (no version number: while a draft, its status, date and languages; once approved,
  its approval and revision dates and languages; draft numbers appear only in the revision table),
  a table of contents, then
  one row per section: the numeral and title in a margin that stays beside the text while it is
  read (sticky from 861px wide and 560px tall), the text in one column of about 35em.
- Anchors are the same in both languages (`#mission`, `#flourishing` … `#governance`, `#notes`,
  `#note-languages` … `#note-legal-status`, `#history`),
  with a § link beside each title. The English page carries no Chinese (so its pages keep the small
  core font files); the Chinese page adds each section's English title and the English closing.
- The record at the end: the Charter's notes (language editions, research independence, amendment,
  dates, automated checks, the CC BY 4.0 license, legal status), then the revision table (stacked
  on phones), what the Charter does and does not change, links to both source files and their
  history, and a contact link for discrepancies.
- A revision can be read in place: `tools/charter-changes.mjs` compares the dated editions and writes
  `charter-changes.json`; the page marks what each revision added or took out. Run it after a new edition.
- Entry points: the menu and footer Project column (after About), and a line in About's "What we
  believe". The share card (`charter-*.jpg`) is set in type alone: the title beside the contents.

## The Archive (`archive/`)

Generated by `tools/build-archive.mjs` (after `npm run build`) from the records in `archive/` at the
repository root (one JSON file per record, both languages; rules in `archive/README.md`), read and
checked through `src/site/archive.ts`. Edit the records, not the pages. Only records the founder
has approved are built into the site; `--preview <dir>` builds every record into a separate folder
for review, each unapproved one marked "awaiting approval" (`.ax-preview`, `.ax-stamp`), with
Chinese from Google Fonts because the site's subset fonts only carry public text. A preview is never
committed: `tests/archive.test.ts` fails if a page holds an unapproved record, its title or a link
to it. Approving a record: set `publication`, add a `published` revision, rebuild the pages, then the
fonts (`tools/build-fonts.py`) and the route counts in `tests/blog-pages.test.ts` and
`tests/public-website.test.ts`.

- Direction A, "the core store", for the home page and the record pages: a cover that fills the first
  screen (`assets/archive/cores-wide.webp` with a `-2x` copy, `cores-tall.webp` for a screen held upright;
  Blender, `render/cores.py` with `COVER=wide|tall`: core boxes, pencil labels, the first box dated to the
  first commit; a mouse over the boxes carries a loupe that shows the 2x picture, `archive.js`), the newest
  finding in large type, the postcard shelf, open questions, principles, strata newest first, and the
  last changes, the first sentence of each with the rest folded. Direction B, "the register", for
  `/archive/all/`: the whole catalogue first, searchable and filterable, statuses in columns, each row
  with its postcard (`card-pic-NN-s.webp`); the toolbar folds to one line once the list runs under it.
  Smoky quartz (`#5b4535`) leads; ink hairlines, no pills, no cards.
- A record page: its postcard stands beside the title, and turns up there from the shelf or the register
  (`Shared by every page`, turning a page). A link pinned to a commit opens the exact lines in place:
  `tools/archive-code.mjs` keeps them in `assets/archive/code/<record>.json`, read from this repository's
  history at that commit, so run it after adding such a link (`tests/archive.test.ts` compares them). Lines
  from the evaluator's side of a case are never copied; their links lead to GitHub. The
  records it names, and the ones that name it, stand round it as a small map (`.ax-net`).
- The principles: each in display type, "A ≠ B" with its two sides set apart; the Charter's words link to
  their own sentence (`charter/#q-…`, wrapped by `tools/build-charter.mjs`, which stops if the sentence
  is no longer there). The open questions open one at a time, and the page stays where it is.
- The shelf, a carousel: the postcards stand in a ring that turns about an upright axis, seen from a
  little above, like a rotary card file (`.ax-ring`, sized, turned and opened by `archive.js`).
  Picture sides face out and written sides face in (`card-<type>-bare.webp`: stamp, postmark with
  the date, address lines), so the far side of the ring shows the backs. Every card has its own
  picture, one of 24 drill cores (`card-pic-NN-bare.webp`: twelve rocks, each laid out two of four
  ways, on four pale sheets), picked from the record's kind and number (`PIC_FROM` in
  `build-archive.mjs`) so it never changes as records are added. Nothing is printed on the picture
  side: the number and title are the link's name for screen readers (`.ax-pc-name`), and the card
  in front has them under the ring. The ring turns by drag, sideways swipe, arrow keys, the step
  buttons or a click on a card (a click on the card in front opens it). Beside it the shelves are
  listed in large type (`.ax-idx`): the shelf of the card in front carries an arrow, the others
  recede, and choosing one turns the ring to that shelf's first card. On a wide screen, with motion,
  the carousel is held on screen for a run of scrolling (`.ax-pin`, 1.5 screens): the first 40%
  opens the stack into the ring while it turns once round, the rest turns it a quarter of the way
  on, and when the scroll stops between two cards the nearer one comes to the front. Phones open
  it as it scrolls into view, without the hold. Then it turns by itself one card at a time while
  it is in view and nobody is using it; hover, focus or any use stops it, and the pause button stops it for
  good. Reduced motion: opened and still. Without the script the ring stands opened, all cards
  links. Every size in `archive.css` comes from `frames.json` at 1800 px/m.
- A ruler under the shelf (`[data-scale]`, a slider) shows where the card in front stands among all of
  them; it drags, and the arrow keys move it.
- The strata: one rock per month, twelve rocks (`layer-0..11-wide.webp`), so a year never repeats one. Each
  month is a rock face the width of the page with its entries on a sheet of paper pinned to it; a layer
  reaches up under the torn edge of the one above, so no light shows between them, and each older year is a
  little darker (`--yr`). The section grows with the months; nothing has to be re-rendered.
- Rendering (repo docs only, never on a page): `render/archive_prep.py TEX_DIR` makes the stamps,
  print, postmark and rock detail maps from CC0 textures (Poly Haven rocks and white oak veneer,
  ambientCG Paper001; the list is in the script); `render/archive_parts.py OUT SPP TEX_DIR` renders
  the written sides, a blank card, the layers, the 24 core pictures (from the layers, so after them) and,
  with `strip`, the wide rock faces, framed against the oak ledge of the first shelf design (rendered too, no longer
  used on the page); `render/archive_webp.py OUT assets/archive/parts` takes the cards out of their
  shadows, prints each picture on the blank card and writes the WebP files. The textures are not committed.
- The four statuses (research, evidence with its basis, engineering, standing) always appear
  separately; one never stands in for another.
- Open questions are entries on `/archive/questions/` (`#question-001`, opened by a link to them);
  research and thought records have a page each (`/archive/research-001/`). The principles and the
  strata are shown whatever is approved, so they link to public sources, never to records.
- Classes are prefixed `ax-` and `b-` (not `.gap`, `.tbl` or `ar-`, which belong to other pages).
- Entry points: the primary nav (after Cases), the menu's issue list (after Results) and the footer
  Resources column (after Docs). Share card `archive-*.jpg`: the home headline beside the cover.

The full direction, design system and phased plan live in the project's plan doc.
