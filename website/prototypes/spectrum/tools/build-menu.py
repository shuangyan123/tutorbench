"""Builds assets/menu/<key>.webp: the small pictures the site menu shows beside its links.
Each is a 600 x 684 crop of a picture the site already has (that section's own cover), so the menu
fetches about 30 KB for a link it is pointed at, not the full cover.
Run: python3 tools/build-menu.py [key ...]  (needs Pillow; no key builds all of them)"""
import os
import sys
from PIL import Image

W, H = 600, 684
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
PAGE = (0xcc, 0xd6, 0xec, 255)
# key: (picture, centre of the crop as shares of its width and height, zoom: 1 is the largest crop that fits)
PICS = {
    "contents": ("cover/K_060.webp", .5, .5, 1.0),
    "methodology": ("method/gauge-blocks.webp", .5, .55, 1.0),
    "cases": ("cases/catalogue.webp", .5, .6, 1.0),
    "results": ("results/sealed.webp", .5, .5, 1.0),
    "archive": ("archive/parts/card-pic-07-tall-2x.webp", .49, .475, 1.32),
    "essays": ("journal/stones.webp", .5, .6, 1.0),
    "run": ("run/tubes.webp", .5, .5, 1.0),
    "docs": ("run/tracing.webp", .30, .5, 1.0),
    "observatory": ("observatory/atlas-whole.webp", .56, .86, 2.4),
    "micro-review": ("micro/selector.webp", .5, .6, 1.0),
    "benchmark": ("cases/benchmark.webp", .5, .62, 1.0),
    "about": ("about/press-2x.webp", .47, .5, 1.0),
    "community": ("community/glasses.webp", .5, .5, 1.0),
    "work": ("work/measure.webp", .5, .5, 1.0),
    "contact": ("about/letterbox.webp", .5, .3, 1.0),
    # beside the home page's contents (home.js), where the menu has no picture of its own
    "tabs": ("issue-1/tabs-tall.webp", .5, .62, 1.0),
    "bench": ("issue-1/bench-wide.webp", .8, .5, 1.0),
}


def build(key):
    file, cx, cy, zoom = PICS[key]
    src = Image.open(os.path.join(ASSETS, file)).convert("RGBA")
    ground = Image.new("RGBA", src.size, PAGE)          # the cover's rosette is cut out: it sits on the page's colour
    ground.alpha_composite(src)
    w, h = src.size
    cw = min(w, h * W / H) / zoom
    ch = cw * H / W
    x = min(max(cx * w - cw / 2, 0), w - cw)
    y = min(max(cy * h - ch / 2, 0), h - ch)
    out = os.path.join(ASSETS, "menu", f"{key}.webp")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ground.convert("RGB").resize((W, H), Image.LANCZOS, box=(x, y, x + cw, y + ch)).save(out, quality=80, method=6)
    print(f"menu/{key}.webp", os.path.getsize(out))


if __name__ == "__main__":
    for name in sys.argv[1:] or PICS:
        build(name)
