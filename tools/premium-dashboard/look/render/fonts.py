"""The two Chinese faces of the Observatory, cut down to what the page needs: the 3,755 common characters of GB 2312 and every
character of the page's own words. A rarer character falls back to the reader's system. Needs fonttools and brotli.
Each face is two files. The first holds what the page and its synthetic sample say, so a first visit loads only that; the
second holds the rest and is fetched when a record shows one of its characters. look.css names the first file's characters
(its last two @font-face rules, which this script writes).
usage: fonts.py serif NotoSerifSC.ttf | fangsong ZhuqueFangsong.ttf | digits CormorantGaramond.woff2 | check
After new words on the page `check` says what a file lacks: a first file without one of them makes a first visit load both."""
import sys, os, re
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
HERE = os.path.dirname(os.path.abspath(__file__)); TOOL = os.path.dirname(os.path.dirname(HERE)); FONTS = os.path.join(TOOL, "look", "fonts")

def wanted():
    page = set(open(os.path.join(TOOL, "index.html"), encoding="utf8").read())
    for f in os.listdir(os.path.join(TOOL, "app")): page |= set(open(os.path.join(TOOL, "app", f), encoding="utf8").read())
    common = set()
    for hi in range(0xB0, 0xD8):
        for lo in range(0xA1, 0xFF):
            try: common.add(bytes([hi, lo]).decode("gb2312"))
            except UnicodeDecodeError: pass
    chat = set("嗯呃哦咦哇噢唉嘿嘛呗喔诶哎咯嗨嘻呵呐唔噗哟咋")   # how students answer; some of them are not among the common ones
    return {c for c in page if ord(c) >= 0x2E80} | common | chat | set("，。、；：？！“”‘’（）《》〈〉【】—…·～￥％／＋－＝×÷√≤≥≠≈°")

def first():
    """what the page and its sample say"""
    said = set()
    for folder in ("", "app", "sample"):
        for f in os.listdir(os.path.join(TOOL, folder)):
            if f == "index.html" or (folder and f.endswith(".js")): said |= set(open(os.path.join(TOOL, folder, f), encoding="utf8").read())
    return {c for c in said if ord(c) >= 0x2E80} | set("，。、；：？！“”‘’（）《》〈〉【】—…·～￥％／＋－＝×÷√≤≥≠≈°")

def ranges(chars):
    out, run = [], []
    for u in sorted(map(ord, chars)) + [None]:
        if run and u != run[-1] + 1: out.append("U+%X" % run[0] + ("-%X" % run[-1] if len(run) > 1 else "")); run = []
        run.append(u)
    return ", ".join(out)

def cut(src, name, family, weight=None):
    core = first(); have = set()
    for out, chars in ((name, core), (name + "-rest", wanted() - core)):
        f = TTFont(src)
        if weight and "fvar" in f: f = instancer.instantiateVariableFont(f, {"wght": weight})
        o = subset.Options(); o.layout_features = ["*"]; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f); f.flavor = "woff2"; f.save(os.path.join(FONTS, out + ".woff2"))
        if chars is core: have = {c for c in core if ord(c) >= 0x2E80 and ord(c) in f.getBestCmap()}
    path = os.path.join(TOOL, "look", "look.css"); css = open(path, encoding="utf8").read()
    rule = '@font-face { font-family: "%s"; src: url(fonts/%s.woff2) format("woff2"); font-display: swap; unicode-range: U+2014-2026, %s; }' % (family, name, ranges(have))
    css, n = re.subn(r'@font-face \{ font-family: "%s"; src: url\(fonts/%s\.woff2\)[^\n]*' % (family, name), lambda m: rule, css); assert n == 1
    open(path, "w", encoding="utf8", newline="\n").write(css)

def lining(path):
    """lining figures without being asked: the `font` shorthand resets font-variant-numeric wherever it is used"""
    f = TTFont(path); gs = f["GSUB"].table; m = {}
    for r in gs.FeatureList.FeatureRecord:
        if r.FeatureTag == "lnum":
            for st in gs.LookupList.Lookup[r.Feature.LookupListIndex[0]].SubTable: m = getattr(st, "ExtSubTable", st).mapping
    for t in f["cmap"].tables:
        for ch in "0123456789$€£¥":
            if t.cmap.get(ord(ch)) in m: t.cmap[ord(ch)] = m[t.cmap[ord(ch)]]
    f.flavor = "woff2"; f.save(path)

what = sys.argv[1] if len(sys.argv) > 1 else "check"
if what == "serif": cut(sys.argv[2], "observatory-serif-sc", "Observatory Serif SC", 400)
elif what == "fangsong": cut(sys.argv[2], "observatory-fangsong", "Observatory Fangsong")
elif what == "digits": lining(sys.argv[2])
else:
    for name in ("observatory-serif-sc", "observatory-fangsong"):
        core, rest = (set(TTFont(os.path.join(FONTS, name + end)).getBestCmap()) for end in (".woff2", "-rest.woff2"))
        lacks = lambda chars, have: "".join(sorted(c for c in chars if ord(c) >= 0x2E80 and ord(c) not in have)) or "nothing"
        print(name, "lacks", lacks(wanted(), core | rest), "| its first file lacks", lacks(first(), core))
