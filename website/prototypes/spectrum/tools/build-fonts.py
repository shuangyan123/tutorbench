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

Run it again whenever pages gain new characters (tests/spectrum-site.test.ts fails until you do):

    pip install fonttools brotli
    python3 website/prototypes/spectrum/tools/build-fonts.py

Source fonts are downloaded once into ~/.cache/teachometry-fonts (or $FONT_CACHE).
"""
import glob
import html
import os
import re
import sys
import unicodedata
import urllib.request
from html.parser import HTMLParser

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PROTO = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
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
CJK_START = 0x2E80
CJK_BLOCKS = set(range(0x2E80, 0xA000)) | set(range(0xF900, 0xFB00)) | set(range(0xFE30, 0xFE50)) | set(range(0xFF00, 0xFFF0))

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
]


def site_text() -> str:
    """Every character a published page can show: the pages, and the scripts that build markup."""
    text = []
    for path in sorted(glob.glob(os.path.join(PROTO, "**", "*"), recursive=True)):
        rel = os.path.relpath(path, PROTO).replace(os.sep, "/")
        if not rel.endswith((".html", ".js", ".css")) or rel.split("/")[0] in ("render", "tools"):
            continue
        if rel == "journal-sample.html":
            continue
        source = open(path, encoding="utf8").read()
        text.append(html.unescape(source))
        text.extend(chr(int(code, 16)) for code in re.findall(r"\\u([0-9a-fA-F]{4})", source))
    return "".join(text)


class EnglishText(HTMLParser):
    """Collects the text a page shows in English: everything outside .zh elements (spectrum.css hides
    those while the page is in English) and outside head, script, style and template."""

    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.open, self.hidden, self.text = [], 0, []

    def handle_starttag(self, tag, attrs):
        if tag in self.VOID:
            return
        hides = tag in ("head", "script", "style", "template") or "zh" in (dict(attrs).get("class") or "").split()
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
        if rel.split("/")[0] in ("render", "tools") or rel == "journal-sample.html" or rel.startswith("data/cases/"):
            continue
        parser = EnglishText()
        with open(path, encoding="utf8") as handle:
            parser.feed(handle.read())
        text.extend(parser.text)
    return "".join(text)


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
        if rel.split("/")[0] in ("render", "tools") or rel == "journal-sample.html":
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


SHARED_SHARE = 0.45   # a character on at least this share of the pages goes in the shared file
SHARD = 40            # characters per frequency shard
OWN_MIN = 12          # a page's own characters get a file of their own from this many on


def shard(chars: set, pages: dict) -> list:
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
        if len(mine) >= OWN_MIN:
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


def build_face(src: str, axes: dict, unicodes: set, dest: str, layout: bool = True) -> set:
    font = TTFont(src)
    options = subset.Options()
    # keep ligatures, figures, small caps and the rest; a file of Chinese characters alone needs
    # none (they are not shaped with their neighbours), and each feature would pull alternate
    # glyphs (vertical, Japanese, Korean, traditional forms) into every one of the shards
    options.layout_features = ["*"] if layout else []
    # the Chinese shards keep only the basic English names: dozens of copies of every localized
    # name would add a kilobyte to each file
    options.name_IDs = ["*"] if layout else [0, 1, 2, 3, 4, 5, 6]
    options.name_languages = ["*"] if layout else [0x409]
    options.notdef_outline = True
    options.drop_tables = []
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=sorted(unicodes))
    subsetter.subset(font)
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    font.flavor = "woff2"
    font.save(dest)
    return set(font.getBestCmap().keys())


def main() -> None:
    for old in glob.glob(os.path.join(OUT, "noto-*-sc-[0-9][0-9].woff2")):
        os.remove(old)   # shards of an earlier build: the new cut may need fewer
    pages = chinese_pages()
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

        if chars == "latin":
            wanted = LATIN | {cp for cp in used if cp < CJK_START}
            covered = build_face(source(path), axes, wanted, os.path.join(OUT, name + ".woff2"))
            latin_covered.append(covered)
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
        base = build_face(source(path), axes, base_wanted, os.path.join(OUT, name + "-base.woff2")) & base_wanted
        files = shard(wanted - core - base, pages)
        got, sizes = [], []
        for index, chars in enumerate(files):
            file = name if index == 0 else f"{name}-{index:02d}"
            got.append(build_face(source(path), axes, chars, os.path.join(OUT, file + ".woff2"), layout=False) & chars)
            sizes.append(os.path.getsize(os.path.join(OUT, file + ".woff2")))
        rest = set().union(*got)
        missing = cjk - core - base - rest
        if missing:
            print(f"{family} has no glyph for: {''.join(chr(c) for c in sorted(missing))}", file=sys.stderr)
        rule(name + "-core", core)
        rule(name + "-base", base)
        # the shared file claims the rest of the CJK blocks, so a character added later without a
        # rebuild falls back to the reader's system font in place instead of skipping the face
        rule(name, (got[0] | CJK_BLOCKS) - core - base - set().union(*got[1:]))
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
        if any(folder == entry[0] for entry in licences):
            continue
        with open(source(folder + "/OFL.txt"), encoding="utf8") as handle:
            licences.append((folder, family, handle.read().strip()))
    with open(os.path.join(OUT, "OFL.txt"), "w", encoding="utf8") as handle:
        handle.write("\n\n".join(f"===== {family} =====\n\n{text}" for _, family, text in licences) + "\n")


if __name__ == "__main__":
    main()
