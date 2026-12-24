"""The two Chinese faces of the Observatory, cut down to what the page needs: the 3,755 common characters of GB 2312 and every
character of the page's own words. A rarer character falls back to the reader's system. Needs fonttools and brotli.
usage: fonts.py serif NotoSerifSC.ttf | fangsong ZhuqueFangsong.ttf | digits CormorantGaramond.woff2 | check"""
import sys, os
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
    return {c for c in page if ord(c) >= 0x2E80} | common | set("，。、；：？！“”‘’（）《》〈〉【】—…·～￥％／＋－＝×÷√≤≥≠≈°")

def cut(src, out, weight=None):
    f = TTFont(src)
    if weight: f = instancer.instantiateVariableFont(f, {"wght": weight})
    o = subset.Options(); o.layout_features = ["*"]; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in wanted()]); s.subset(f); f.flavor = "woff2"; f.save(os.path.join(FONTS, out))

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
if what == "serif": cut(sys.argv[2], "observatory-serif-sc.woff2", 400)
elif what == "fangsong": cut(sys.argv[2], "observatory-fangsong.woff2")
elif what == "digits": lining(sys.argv[2])
else:
    for name in ("observatory-serif-sc.woff2", "observatory-fangsong.woff2"):
        have = TTFont(os.path.join(FONTS, name)).getBestCmap(); print(name, "lacks", "".join(sorted(c for c in wanted() if ord(c) >= 0x2E80 and ord(c) not in have)) or "nothing")
