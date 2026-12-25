#!/usr/bin/env python3
"""Builds the site's own web fonts (assets/fonts/) and their @font-face rules (fonts.css).

The pages used to load eight families from Google Fonts. That stylesheet is about 150 KB because of
the Chinese faces, it comes from another server and it blocks the first paint, so a phone on a slow
connection waited many seconds for any text. The site now serves the same families itself:

- the same font files Google Fonts serves (github.com/google/fonts, pinned below, all SIL OFL 1.1),
- limited to the weights the pages ask for (the ranges the old Google Fonts URL requested),
- and cut down to the characters the site uses. The text is static, so the Chinese faces only need
  the ~1,100 characters that appear in the pages: about 0.7 MB for the whole site instead of
  about 2.3 MB for the home page alone.
- Each Chinese face comes in three files, and `unicode-range` lets a page fetch only the ones it
  shows. English pages show a little Chinese too (the language switch on every page, two lines on
  the cover), and one such character used to fetch the whole face: about 360 KB for the "中" of the
  switch. So the few Chinese characters of the English pages sit in a small "core" file, Latin and
  punctuation in a "base" file, and the other Chinese characters in the files that follow. Only
  whole characters that stand alone are moved out: letters and punctuation stay together in one
  file, because kerning and the tightening of neighbouring Chinese punctuation ("）。") only work
  between glyphs of the same file.
- Those other Chinese characters are cut into shards by how many pages use them, so a Chinese page
  fetches about half of the face instead of all of it (the whole serif face was about 500 KB): one
  file of the characters most pages share (the bar, menu and footer, common words), files of
  about 40 characters in order of how often they appear, and one file per page for the characters
  only that page uses. The build prints what a Chinese page fetches before and after.

- The Chinese pages have a third face, Zhuque Fangsong (朱雀仿宋): where an English line turns italic,
  the Chinese line turns to fangsong (spectrum.css, "Chinese italic layer"). Only those places use it,
  so its shards follow the text of those places (RoleText), and one more file holds every other
  character of the site, so a new emphasis still finds its glyph before the next rebuild.
- Letters, figures and punctuation come in two files a face: what the site's text holds, and the rest of
  the block (accents, other currencies), which a page fetches only when it shows one. Of the layout
  tables only those the browser or the stylesheets turn on are kept (LAYOUT).
- The shards above are the whole faces: a page that needs one character of a shard fetches forty, at every
  weight. So a published page has files of its own as well (assets/fonts/pages/, --pages): exactly the
  Chinese characters it shows at each weight, less the ones a fifth of the Chinese pages share, which are
  in a shared file per weight. The build names them "... Page" and puts them in front of the whole faces
  (src/cli/page-fonts.ts), and any character they lack still comes from the shards.

Run it again whenever pages gain new characters (tests/spectrum-site.test.ts fails until you do):

    pip install -r website/prototypes/spectrum/tools/requirements.txt
    python3 website/prototypes/spectrum/tools/build-fonts.py

and, to bring the pages' own files up to date with their text, after a build of the site:

    node website/prototypes/spectrum/tools/measure-fonts.mjs website/dist /tmp/font-usage.json
    python3 website/prototypes/spectrum/tools/build-fonts.py --pages /tmp/font-usage.json

Source fonts are downloaded once into ~/.cache/teachometry-fonts (or $FONT_CACHE).
"""
import glob
import hashlib
import html
import io
import json
import os
import re
import sys
import tarfile
import unicodedata
import urllib.request
from html.parser import HTMLParser

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PROTO = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
# the Observatory tool page (observatory/try/) is set in the reader's own system fonts, as the tool is, and loads none of these
TOOL_PAGES = ("observatory/try/",)
OUT = os.path.join(PROTO, "assets", "fonts")
CACHE = os.environ.get("FONT_CACHE") or os.path.expanduser("~/.cache/teachometry-fonts")
COMMIT = "e7db6ca603fd4862010383ff17ffd6cc4ffac1c0"  # google/fonts main, 2026-10-24
RAW = f"https://raw.githubusercontent.com/google/fonts/{COMMIT}/ofl/"

# the Latin faces keep the whole Latin-1 block and common punctuation (so text added later in those
# ranges still renders in the right face), plus every other character the pages use below CJK
LATIN = set(range(0x20, 0x7F)) | set(range(0xA0, 0x180)) | set(range(0x2000, 0x2070)) | {
    0x131, 0x2BB, 0x2BC, 0x2C6, 0x2DA, 0x2DC, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193,
    0x2212, 0x2215, 0xFFFD,
}
# what the browser applies by itself, and the two kinds of figures the stylesheets ask for; small capitals,
# swashes and stylistic sets are never asked for, and each would bring its alternate glyphs along.
# halt and chws are how the browser tightens neighbouring Chinese punctuation ("）。")
LAYOUT = ["ccmp", "locl", "rlig", "liga", "clig", "calt", "rclt", "rvrn", "kern", "mark", "mkmk", "lnum", "tnum", "halt", "chws", "vhal", "vchw"]
CJK_START = 0x2E80
CJK_BLOCKS = set(range(0x2E80, 0xA000)) | set(range(0xF900, 0xFB00)) | set(range(0xFE30, 0xFE50)) | set(range(0xFF00, 0xFFF0))

# Zhuque Fangsong (TrionesType, SIL OFL 1.1, technical preview v0.212) is not in google/fonts. Its TTF
# comes from the npm registry, pinned by checksum: the same outlines as TrionesType's v0.212 release.
ZHUQUE = "zhuque/ZhuqueFangsong-Regular.ttf"
ZHUQUE_TGZ = "https://registry.npmjs.org/@fontpkg/zhuque-fangsong-technical-preview/-/zhuque-fangsong-technical-preview-0.212.0.tgz"
ZHUQUE_SHA256 = "558c62730844fe54ba220146ed62f859d4e2880188d92d985f8921c6e3743bc4"
ZHUQUE_COPYRIGHT = ("Copyright 2023 JadeFoci (Zhejiang JadeFoci Technology Co. Ltd., https://www.jadefoci.com/),\n"
                    "TrionesType (https://www.trionestype.com/). Designed by Junyi Yu, Yeong-sy Han, Yehang Yin, Jianqiao Li.")

# family, source file, output name, style, axis limits (the old Google Fonts request), which characters
FACES = [
    ("Instrument Serif", "instrumentserif/InstrumentSerif-Regular.ttf", "instrument-serif", "normal", {}, "latin"),
    ("Instrument Serif", "instrumentserif/InstrumentSerif-Italic.ttf", "instrument-serif-italic", "italic", {}, "latin"),
    ("Cormorant Garamond", "cormorantgaramond/CormorantGaramond[wght].ttf", "cormorant-garamond", "normal", {"wght": (400, 600)}, "latin"),
    ("Cormorant Garamond", "cormorantgaramond/CormorantGaramond-Italic[wght].ttf", "cormorant-garamond-italic", "italic", {"wght": (400, 600)}, "latin"),
    ("Bodoni Moda", "bodonimoda/BodoniModa[opsz,wght].ttf", "bodoni-moda", "normal", {"opsz": (6, 96), "wght": (400, 700)}, "latin"),
    ("Bodoni Moda", "bodonimoda/BodoniModa-Italic[opsz,wght].ttf", "bodoni-moda-italic", "italic", {"opsz": (6, 96), "wght": (400, 600)}, "latin"),
    # Newsreader: the pages set it at 400–600 upright and only at 400 in italic (checked 2026-12-06
    # on every page type), so the light end of the axis is dropped and the italic is pinned at 400
    ("Newsreader", "newsreader/Newsreader[opsz,wght].ttf", "newsreader", "normal", {"opsz": (6, 72), "wght": (400, 600)}, "latin"),
    ("Newsreader", "newsreader/Newsreader-Italic[opsz,wght].ttf", "newsreader-italic", "italic", {"opsz": (6, 72), "wght": 400}, "latin"),
    ("Geist", "geist/Geist[wght].ttf", "geist", "normal", {"wght": (300, 600)}, "latin"),
    ("Geist Mono", "geistmono/GeistMono[wght].ttf", "geist-mono", "normal", {"wght": (400, 500)}, "latin"),
    ("Noto Serif SC", "notoserifsc/NotoSerifSC[wght].ttf", "noto-serif-sc", "normal", {"wght": (400, 700)}, "all"),
    ("Noto Sans SC", "notosanssc/NotoSansSC[wght].ttf", "noto-sans-sc", "normal", {"wght": (400, 500)}, "all"),
    ("Zhuque Fangsong", ZHUQUE, "zhuque-fangsong", "normal", {}, "roles"),
    ("Zhuque Fangsong Cards", ZHUQUE, "zhuque-fangsong-cards", "normal", {}, "cards"),
    # the two Chinese lines on the English cover, alone: their comma and full stop used to bring the
    # whole punctuation files of both faces (about 135 KB) to every English reader of the home page
    ("Noto Serif SC Cover", "notoserifsc/NotoSerifSC[wght].ttf", "noto-serif-sc-cover", "normal", {"wght": 400}, "cover"),
    ("Noto Sans SC Cover", "notosanssc/NotoSansSC[wght].ttf", "noto-sans-sc-cover", "normal", {"wght": 400}, "cover"),
]


def site_text() -> str:
    """Every character a published page can show: the pages, and the scripts that build markup."""
    text = []
    for path in sorted(glob.glob(os.path.join(PROTO, "**", "*"), recursive=True)):
        rel = os.path.relpath(path, PROTO).replace(os.sep, "/")
        if not rel.endswith((".html", ".js", ".css")) or rel.split("/")[0] in ("render", "tools") or rel.startswith(TOOL_PAGES):
            continue
        if rel == "journal-sample.html":
            continue
        source = open(path, encoding="utf8").read()
        text.append(html.unescape(source))
        text.extend(chr(int(code, 16)) for code in re.findall(r"\\u([0-9a-fA-F]{4})", source))
    return "".join(text)


class EnglishText(HTMLParser):
    """Collects the text a page shows in English: everything outside .zh elements (spectrum.css hides
    those while the page is in English), Chinese case cards, and head, script, style and template."""

    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.open, self.hidden, self.text = [], 0, []

    def handle_starttag(self, tag, attrs):
        if tag in self.VOID:
            return
        values = dict(attrs)
        # a link in Chinese is a card of a Chinese case (/data/): its words show when a reader reaches for it
        card = tag == "a" and values.get("lang") == "zh-CN" and "cases/" in (values.get("href") or "")
        hides = tag in ("head", "script", "style", "template") or card or "zh" in (values.get("class") or "").split()
        self.open.append((tag, hides))
        self.hidden += hides

    def handle_endtag(self, tag):
        for index in range(len(self.open) - 1, -1, -1):
            if self.open[index][0] == tag:
                self.hidden -= sum(hides for _, hides in self.open[index:])
                del self.open[index:]
                return

    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)


def english_text() -> str:
    """What the pages show while in English. The case library is left out: it prints the zh-CN cases
    in Chinese in either language, so those pages need the large files anyway."""
    text = []
    for path in sorted(glob.glob(os.path.join(PROTO, "**", "*.html"), recursive=True)):
        rel = os.path.relpath(path, PROTO).replace(os.sep, "/")
        if rel.split("/")[0] in ("render", "tools") or rel.startswith(TOOL_PAGES) or rel == "journal-sample.html" or rel.startswith("data/cases/"):
            continue
        parser = EnglishText()
        with open(path, encoding="utf8") as handle:
            parser.feed(handle.read())
        text.extend(parser.text)
    return "".join(text)


class CoverText(HTMLParser):
    """The Chinese a page shows while it is in English: what is marked lang="zh-CN" and is not a .zh
    twin (the English home page's cover carries two such lines)."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.open, self.text = [], []

    def handle_starttag(self, tag, attrs):
        if tag in EnglishText.VOID:
            return
        values = dict(attrs)
        self.open.append((tag, values.get("lang") == "zh-CN", "zh" in (values.get("class") or "").split()))

    def handle_endtag(self, tag):
        for index in range(len(self.open) - 1, -1, -1):
            if self.open[index][0] == tag:
                del self.open[index:]
                return

    def handle_data(self, data):
        if any(entry[1] for entry in self.open) and not any(entry[2] for entry in self.open):
            self.text.append(data)


def cover_text() -> set:
    parser = CoverText()
    with open(os.path.join(PROTO, "index.html"), encoding="utf8") as handle:
        parser.feed(handle.read())
    found = {ord(c) for c in "".join(parser.text) if ord(c) >= CJK_START}
    return found   # none on the cover of issue 2, whose English page is all English


def cards_text() -> set:
    """What the learners say on the case library's cards. The library shows every one of those lines at
    once, so they get one file of their own instead of a piece of every case page's."""
    with open(os.path.join(PROTO, "data/cases/index.html"), encoding="utf8") as handle:
        said = re.findall(r'<span class="cx-msg"[^>]*lang="zh-CN">(.*?)</span>', handle.read(), re.S)
    found = {ord(c) for c in html.unescape("".join(said)) if ord(c) >= CJK_START}
    if not found:
        sys.exit("data/cases/index.html: the cards' Chinese lines are gone, so their face can go too")
    return found


class ChineseText(EnglishText):
    """What a page shows in Chinese: everything outside .en elements, and the Chinese text of its
    attributes (alt, labels, the data-*-zh strings the scripts swap in)."""

    ATTRS = ("alt", "title", "aria-label", "placeholder", "data-alt-zh", "data-aria-label-zh", "data-ph-zh", "data-zh", "data-tpl-zh")

    def handle_starttag(self, tag, attrs):
        if tag in self.VOID:
            return
        values = dict(attrs)
        hides = tag in ("head", "style", "template") or "en" in (values.get("class") or "").split()
        if not hides and not self.hidden:
            self.text.extend(values[name] for name in self.ATTRS if values.get(name))
        self.open.append((tag, hides))
        self.hidden += hides


def chinese_pages() -> dict:
    """The stand-alone characters each page can show in Chinese, with the strings of its scripts."""
    pages = {}
    for path in sorted(glob.glob(os.path.join(PROTO, "**", "*.html"), recursive=True)):
        rel = os.path.relpath(path, PROTO).replace(os.sep, "/")
        if rel.split("/")[0] in ("render", "tools") or rel.startswith(TOOL_PAGES) or rel == "journal-sample.html":
            continue
        with open(path, encoding="utf8") as handle:
            source = handle.read()
        parser = ChineseText()
        parser.feed(source)
        text = "".join(parser.text)
        for script in re.findall(r'<script src="([^"]+)"', source):
            file = os.path.normpath(os.path.join(os.path.dirname(path), script))
            if os.path.exists(file):
                with open(file, encoding="utf8") as handle:
                    text += handle.read()
        pages[rel] = {ord(c) for c in text if stands_alone(ord(c))}
    return pages


class RoleText(HTMLParser):
    """The Chinese text a page sets in Zhuque Fangsong, the italic layer of the Chinese pages: emphasis
    inside headings and display lines, an essay's title, pull quotes and an Archive record's finding
    (the "Chinese italic layer" rule in spectrum.css), and what students say and ask: a case's question,
    the evidence matrix's line, the run page's tubes, the two display lines of the essays page and the
    ways into the documentation (the other "Zhuque Fangsong" rules). Keep this list and those rules alike."""

    VOID = EnglishText.VOID
    LINES = {"pp-line", "md-motto"}
    BLOCKS = {"pull", "ax-pull", "ax-finding", "cf-q", "jx-say", "mx-t", "mr-notes", "ab-letter"}   # mx-t: the matrix prints these in .mx-read
    INSIDE = {"jx-aside": "h2", "rn-rack": "span", "dc-ways": "b"}   # a class, and the element in it

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.open, self.text = [], []

    def handle_starttag(self, tag, attrs):
        if tag in self.VOID:
            return
        classes = set((dict(attrs).get("class") or "").split())
        hidden = tag in ("head", "script", "style", "template") or "en" in classes
        display = tag in ("h1", "h2", "h3") or bool(classes & self.LINES)
        role = ((tag in ("em", "i", "mark") and any(entry[2] for entry in self.open))
                or {"essay-title", "is-essay"} <= classes or bool(classes & self.BLOCKS)
                or any(self.INSIDE.get(name) == tag for entry in self.open for name in entry[4]))
        self.open.append((tag, hidden, display, role, classes))

    def handle_endtag(self, tag):
        for index in range(len(self.open) - 1, -1, -1):
            if self.open[index][0] == tag:
                del self.open[index:]
                return

    def handle_data(self, data):
        if any(entry[3] for entry in self.open) and not any(entry[1] for entry in self.open):
            self.text.append(data)


def role_pages() -> dict:
    """The stand-alone characters each page sets in Zhuque Fangsong."""
    pages = {}
    for path in sorted(glob.glob(os.path.join(PROTO, "**", "*.html"), recursive=True)):
        rel = os.path.relpath(path, PROTO).replace(os.sep, "/")
        if rel.split("/")[0] in ("render", "tools") or rel.startswith(TOOL_PAGES) or rel == "journal-sample.html":
            continue
        with open(path, encoding="utf8") as handle:
            source = handle.read()
        parser = RoleText()
        parser.feed(source)
        pages[rel] = {ord(c) for c in "".join(parser.text) if stands_alone(ord(c))}
    return pages


SHARED_SHARE = 0.45   # a character on at least this share of the pages goes in the shared file
SHARD = 40            # characters per frequency shard
OWN_MIN = 12          # a page's own characters get a file of their own from this many on


def shard(chars: set, pages: dict, own_min: int = OWN_MIN) -> list:
    """Splits the Chinese characters into files: [shared, by frequency..., per page..., odd ones]."""
    seen = {cp: tuple(sorted(name for name, used in pages.items() if cp in used)) for cp in chars}
    shared = {cp for cp in chars if len(seen[cp]) >= SHARED_SHARE * len(pages)}
    own = {cp for cp in chars if len(seen[cp]) == 1}
    unseen = {cp for cp in chars if not seen[cp]}
    middle = sorted(chars - shared - own - unseen, key=lambda cp: (-len(seen[cp]), seen[cp], cp))
    files = [shared] + [set(middle[i:i + SHARD]) for i in range(0, len(middle), SHARD)]
    odd = set(unseen)
    for name in sorted(pages):
        mine = pages[name] & own
        if len(mine) >= own_min:
            files.append(mine)
        else:
            odd |= mine
    if odd:
        files.append(odd)
    return files


def stands_alone(cp: int) -> bool:
    """True for a character the font never shapes together with its neighbours, so it can come from
    another file than they do: Chinese characters, and symbols and non-Latin letters below them."""
    category = unicodedata.category(chr(cp))
    if cp >= CJK_START:
        return category == "Lo"
    return cp > 0x7F and category[0] in "LNS" and not unicodedata.name(chr(cp), "").startswith("LATIN")


def source(path: str) -> str:
    if path == ZHUQUE:
        local = os.path.join(CACHE, "zhuque-0.212", os.path.basename(path))
        if not os.path.exists(local):
            os.makedirs(os.path.dirname(local), exist_ok=True)
            print("download", ZHUQUE_TGZ, file=sys.stderr)
            with urllib.request.urlopen(ZHUQUE_TGZ) as response, tarfile.open(fileobj=io.BytesIO(response.read())) as archive:
                data = archive.extractfile("package/" + os.path.basename(path)).read()
            if hashlib.sha256(data).hexdigest() != ZHUQUE_SHA256:
                sys.exit(f"{ZHUQUE_TGZ}: the font is not the pinned v0.212 file")
            with open(local, "wb") as handle:
                handle.write(data)
        return local
    local = os.path.join(CACHE, COMMIT[:12], path)
    if not os.path.exists(local):
        os.makedirs(os.path.dirname(local), exist_ok=True)
        url = RAW + path.replace("[", "%5B").replace("]", "%5D")
        print("download", url, file=sys.stderr)
        urllib.request.urlretrieve(url, local + ".part")
        os.replace(local + ".part", local)
    return local


def ranges(codepoints) -> str:
    """unicode-range value for a set of code points"""
    out, run = [], None
    for cp in sorted(codepoints):
        if run and cp == run[1] + 1:
            run[1] = cp
        else:
            if run:
                out.append(run)
            run = [cp, cp]
    if run:
        out.append(run)
    return ", ".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in out)


def build_face(src: str, axes: dict, unicodes: set, dest: str, layout: bool = True, flavor: str | None = "woff2") -> set:
    font = TTFont(src)
    options = subset.Options()
    # a file of Chinese characters alone needs no layout tables (they are not shaped with their
    # neighbours), and each feature would pull alternate glyphs (vertical, Japanese, Korean,
    # traditional forms) into every one of the shards
    options.layout_features = LAYOUT if layout else []
    # the basic English names only: dozens of copies of every localized name would add a kilobyte to each file
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6]
    options.name_languages = [0x409]
    options.notdef_outline = True
    options.drop_tables = []
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=sorted(unicodes))
    subsetter.subset(font)
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    font.flavor = flavor
    font.save(dest)
    return set(font.getBestCmap().keys())


def main() -> None:
    for old in glob.glob(os.path.join(OUT, "noto-*-sc-[0-9][0-9].woff2")) + glob.glob(os.path.join(OUT, "zhuque-fangsong*.woff2")):
        os.remove(old)   # shards of an earlier build: the new cut may need fewer
    pages = chinese_pages()
    roles = role_pages()
    used = {ord(c) for c in site_text() if ord(c) >= 0x20}
    cjk = {cp for cp in used if cp >= CJK_START}
    english = {ord(c) for c in english_text() if ord(c) >= 0x20}
    os.makedirs(OUT, exist_ok=True)
    rules = [
        "/* Generated by tools/build-fonts.py: the site's own copies of its web fonts (SIL OFL 1.1,",
        "   see assets/fonts/OFL.txt), cut to the characters the pages use. Do not edit by hand. */",
    ]
    latin_covered = []  # what each Latin face ended up with, to see which symbols fall through to Chinese
    for family, path, name, style, axes, chars in FACES:
        weight = axes.get("wght")
        weights = f"{weight[0]} {weight[1]}" if isinstance(weight, tuple) else str(weight or 400)

        def rule(file: str, claimed: set) -> None:
            rules.append(
                "@font-face { font-family: \"%s\"; font-style: %s; font-weight: %s; font-display: swap;\n"
                "  src: url(assets/fonts/%s.woff2) format(\"woff2\");\n  unicode-range: %s; }"
                % (family, style, weights, file, ranges(claimed))
            )
            print(f"{file}.woff2  {os.path.getsize(os.path.join(OUT, file + '.woff2')) // 1024} KiB", file=sys.stderr)

        if chars == "roles":
            # Chinese punctuation in one file (it is shaped with its neighbours), the characters of the
            # italic layer in shards by page, and every other character of the site in a last file.
            # Latin and the general punctuation (“”—…) stay with the Noto face of the line around them.
            hans = {cp for cp in cjk if stands_alone(cp)}
            shown = set().union(*roles.values())
            base = build_face(source(path), axes, {cp for cp in cjk if not stands_alone(cp)}, os.path.join(OUT, name + "-base.woff2"))
            files = [part for part in shard(shown, {page: chars for page, chars in roles.items() if chars}, own_min=1) if part] + [hans - shown]
            got, sizes = [], []
            for index, part in enumerate(files):
                file = name if index == 0 else f"{name}-{index:02d}"
                got.append(build_face(source(path), axes, part, os.path.join(OUT, file + ".woff2"), layout=False) & part)
                sizes.append(os.path.getsize(os.path.join(OUT, file + ".woff2")))
            lacking = hans - set().union(*got)
            if lacking & shown:
                sys.exit(f"{family} has no glyph for {''.join(chr(c) for c in sorted(lacking & shown))}, which the italic layer shows")
            if lacking:
                print(f"{family} has no glyph for: {''.join(chr(c) for c in sorted(lacking))} (the Noto face stands in)", file=sys.stderr)
            rule(name + "-base", base & (cjk - hans))
            # the last file claims the rest of the CJK blocks, as the Noto shared file does
            rule(f"{name}-{len(files) - 1:02d}", (got[-1] | CJK_BLOCKS) - base - set().union(*got[:-1]))
            for index, part in enumerate(got[:-1]):
                rule(name if index == 0 else f"{name}-{index:02d}", part)
            fetched = sorted(sum(size for part, size in zip(got, sizes) if part & used_here) for used_here in roles.values() if used_here)
            print(f"{family}: a page with an italic layer fetches {fetched[len(fetched) // 2] // 1024} KiB (median, at most "
                  f"{fetched[-1] // 1024}) of {sum(sizes) // 1024} KiB in {len(files)} files", file=sys.stderr)
            continue
        if chars == "cover" and not cover_text():
            continue
        if chars in ("cover", "cards"):
            rule(name, build_face(source(path), axes, cover_text() if chars == "cover" else cards_text(), os.path.join(OUT, name + ".woff2")))
            continue
        if chars == "latin":
            shown = {cp for cp in used if cp < CJK_START} | set(range(0x20, 0x7F)) | {0xA0}
            covered = build_face(source(path), axes, shown, os.path.join(OUT, name + ".woff2"))
            rest = build_face(source(path), axes, LATIN - shown, os.path.join(OUT, name + "-ext.woff2")) - covered
            latin_covered.append(covered | rest)
            rule(name + "-ext", rest)
            rule(name, covered)
            continue
        # Core: the Chinese characters the English pages show, and the symbols in English text that
        # some Latin face lacks (λ, →, ≠), which the browser also takes from the Chinese face.
        # Base: Latin, punctuation and everything else that is shaped together with its neighbours.
        # The file without a suffix and the numbered ones: the other Chinese characters (shard()).
        every_latin_face = set.intersection(*latin_covered)
        wanted = used | LATIN
        core_wanted = {cp for cp in english if stands_alone(cp) and (cp >= CJK_START or cp not in every_latin_face)}
        base_wanted = {cp for cp in wanted if cp not in core_wanted and not (cp >= CJK_START and stands_alone(cp))}
        core = build_face(source(path), axes, core_wanted, os.path.join(OUT, name + "-core.woff2"), layout=False) & core_wanted
        # the letters and punctuation the site's text holds, and apart from them the rest of the Latin blocks
        rare = {cp for cp in base_wanted if cp not in used and cp > 0x7E}
        base = build_face(source(path), axes, base_wanted - rare, os.path.join(OUT, name + "-base.woff2")) & base_wanted
        ext = build_face(source(path), axes, rare, os.path.join(OUT, name + "-ext.woff2")) & rare
        files = shard(wanted - core - base, pages)
        got, sizes = [], []
        for index, chars in enumerate(files):
            file = name if index == 0 else f"{name}-{index:02d}"
            got.append(build_face(source(path), axes, chars, os.path.join(OUT, file + ".woff2"), layout=False) & chars)
            sizes.append(os.path.getsize(os.path.join(OUT, file + ".woff2")))
        rest = set().union(*got)
        missing = cjk - core - base - ext - rest
        if missing:
            print(f"{family} has no glyph for: {''.join(chr(c) for c in sorted(missing))}", file=sys.stderr)
        rule(name + "-core", core)
        rule(name + "-ext", ext)
        rule(name + "-base", base)
        # the shared file claims the rest of the CJK blocks, so a character added later without a
        # rebuild falls back to the reader's system font in place instead of skipping the face
        rule(name, (got[0] | CJK_BLOCKS) - core - base - ext - set().union(*got[1:]))
        for index, chars in enumerate(got[1:], 1):
            rule(f"{name}-{index:02d}", chars)
        fetched = sorted(sum(size for chars, size in zip(got, sizes) if chars & shown) for shown in pages.values())
        print(f"{family}: a Chinese page fetches {fetched[len(fetched) // 2] // 1024} KiB of {sum(sizes) // 1024} KiB "
              f"(median; quarter of pages under {fetched[len(fetched) // 4] // 1024}, at most {fetched[-1] // 1024}) in {len(files)} files", file=sys.stderr)
        heavy = sorted(pages, key=lambda page: -sum(size for chars, size in zip(got, sizes) if chars & pages[page]))[:4]
        print(f"{family}: heaviest pages {', '.join(heavy)}", file=sys.stderr)
    with open(os.path.join(PROTO, "fonts.css"), "w", encoding="utf8") as handle:
        handle.write("\n".join(rules) + "\n")
    # the Chinese characters the faces cover: tests/spectrum-site.test.ts checks every page against it
    with open(os.path.join(OUT, "cjk-coverage.txt"), "w", encoding="utf8") as handle:
        handle.write("".join(chr(c) for c in sorted(cjk)) + "\n")
    licences = []
    for family, path, *_ in FACES:
        folder = path.split("/")[0]
        if any(folder == entry[0] for entry in licences) or path == ZHUQUE:
            continue
        with open(source(folder + "/OFL.txt"), encoding="utf8") as handle:
            licences.append((folder, family, handle.read().strip()))
    # Zhuque's package carries no licence file; the font names SIL OFL 1.1 and declares no Reserved Font Name
    ofl = licences[-1][2]
    licences.append(("zhuque", "Zhuque Fangsong", ZHUQUE_COPYRIGHT + "\n\n" + ofl[ofl.index("This Font Software is licensed"):]))
    with open(os.path.join(OUT, "OFL.txt"), "w", encoding="utf8") as handle:
        handle.write("\n\n".join(f"===== {family} =====\n\n{text}" for _, family, text in licences) + "\n")


PAGE_SHARE = 0.2   # a character on at least this share of the Chinese pages is in the shared file of its weight


def build_pages(usage_file: str) -> None:
    """The pages' own files, from what tools/measure-fonts.mjs saw each page show: one per page, face and
    weight, and one per face and weight for what the pages share. Each weight is cut from the variable face
    at that weight alone, which halves a character. tools/font-pages.json lists what each file holds and
    which files each page has."""
    with open(usage_file, encoding="utf8") as handle:
        usage = json.load(handle)
    out = os.path.join(OUT, "pages")
    os.makedirs(out, exist_ok=True)
    files, page_files = {}, {page: [] for page in usage}
    for family, path, name, _, axes, chars in FACES:
        if chars not in ("all", "roles"):
            continue
        limit = axes["wght"][1] if "wght" in axes else 400
        shown = {}   # weight -> page -> characters; a heavier request than the face has gets its heaviest, as in fonts.css
        for page, faces in usage.items():
            for key, text in faces.items():
                face, weight = key.split("|")
                if face == family:
                    shown.setdefault(min(int(weight), limit), {}).setdefault(page, set()).update(text)
        for weight, pages in sorted(shown.items()):
            chinese = [text for page, text in pages.items() if page.startswith("zh-cn/")]
            shared = {c for c in set().union(*pages.values()) if sum(c in text for text in chinese) >= PAGE_SHARE * len(chinese)}
            # the whole site at this weight first, then each page's cut from that small font
            whole = os.path.join(CACHE, f"{name}-{weight}.ttf")
            build_face(source(path), {"wght": weight} if axes else {}, {ord(c) for text in pages.values() for c in text}, whole, layout=False, flavor=None)
            cuts = {page: [part for part in (shared if text & shared else set(), text - shared) if part] for page, text in pages.items()}
            for part in {"".join(sorted(part)): part for parts in cuts.values() for part in parts}.values():
                text = "".join(sorted(part))
                file = f"{name}-{weight}-{hashlib.sha256(text.encode()).hexdigest()[:10]}"
                files[file] = {"family": family, "weight": weight, "text": text}
                if not os.path.exists(os.path.join(out, file + ".woff2")):
                    if build_face(whole, {}, {ord(c) for c in part}, os.path.join(out, file + ".woff2"), layout=False) != {ord(c) for c in part}:
                        sys.exit(f"{family} {weight} lacks some of {text}")
                for page, parts in cuts.items():
                    if part in parts:
                        page_files[page].append(file)
            os.remove(whole)
    for old in glob.glob(os.path.join(out, "*.woff2")):
        if os.path.basename(old)[:-6] not in files:
            os.remove(old)
    # characters a page shows in the reader's own font alone: no file is missing for them
    system = {}
    for page, faces in sorted(usage.items()):
        only = set(faces.get("|0", "")) - {c for key, text in faces.items() if key != "|0" for c in text}
        if only:
            system[page] = "".join(sorted(only))
    with open(os.path.join(PROTO, "tools", "font-pages.json"), "w", encoding="utf8") as handle:
        json.dump({"files": dict(sorted(files.items())), "pages": {page: sorted(names) for page, names in sorted(page_files.items()) if names}, "system": system}, handle, ensure_ascii=False, indent=1)
        handle.write("\n")
    size = {file: os.path.getsize(os.path.join(out, file + ".woff2")) for file in files}
    fetched = sorted(sum(size[file] for file in names) for page, names in page_files.items() if page.startswith("zh-cn/"))
    print(f"{len(files)} files of the pages' own, {sum(size.values()) // 1024} KiB; a Chinese page fetches {fetched[len(fetched) // 2] // 1024} KiB "
          f"of Chinese (median, at most {fetched[-1] // 1024})", file=sys.stderr)


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--pages":
        build_pages(sys.argv[2])
    elif len(sys.argv) == 1:
        main()
    else:
        sys.exit("Usage: build-fonts.py [--pages <usage.json from measure-fonts.mjs>]")
