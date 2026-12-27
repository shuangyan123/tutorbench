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
# key: (picture, centre of the crop as shares of its width and height, zoom: 1 is the largest crop that fits, less leaves a margin)
PICS = {
    "contents": ("scope/whole.webp", .5, .5, .935),
    "contents-1": ("cover/K_060.webp", .5, .5, 1.0),      # the menu of issue 1's own page
    "methodology": ("method/gauge-blocks.webp", .5, .55, 1.0),
    "cases": ("cases/catalogue.webp", .5, .6, 1.0),
    "results": ("results/sealed.webp", .5, .5, 1.0),
    "archive": ("archive/parts/card-pic-07-tall-2x.webp", .49, .475, 1.32),
    "essays": ("journal/stones.webp", .5, .6, 1.0),
    "run": ("run/tubes.webp", .5, .5, 1.0),
    "docs": ("run/tracing-4k.webp", .72, .5, 1.0),
    "observatory": ("observatory/atlas-close.webp", .28, .5, 1.12),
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
    edge = round(max(src.size) * max(0, 1 / zoom - 1) / 2)   # a zoom under 1 leaves the page's colour around the picture
    ground = Image.new("RGBA", (src.width + 2 * edge, src.height + 2 * edge), PAGE)   # the cover's rosette is cut out: it sits on the page's colour
    ground.alpha_composite(src, (edge, edge))
    w, h = ground.size
    cw = min(w, h * W / H) / max(zoom, 1)
    ch = min(cw * H / W, h)                              # a square picture must not round past its own edge
    x = min(max(cx * w - cw / 2, 0), w - cw)
    y = min(max(cy * h - ch / 2, 0), h - ch)
    out = os.path.join(ASSETS, "menu", f"{key}.webp")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ground.convert("RGB").resize((W, H), Image.LANCZOS, box=(x, y, x + cw, y + ch)).save(out, quality=80, method=6)
    print(f"menu/{key}.webp", os.path.getsize(out))


if __name__ == "__main__":
    for name in sys.argv[1:] or PICS:
        build(name)
