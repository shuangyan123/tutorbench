"""Turns the PNGs of render/stills.py into the WebPs the pages ask for, in every size they ask for.
usage: python tools/build-pictures.py PNG_DIR [name ...]      (needs Pillow and numpy; no name: all that are there)
The largest size of each (-2x, -4k, and the frames in a folder that ends in -l) is for 4K and high-density screens;
srcset and scrub.js leave it out everywhere else. Then: tools/build-placeholders.py, build-menu.py, build-share-cards.mjs."""
import os, subprocess, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); IN = os.path.abspath(sys.argv[1]); ASSETS = os.path.join(HERE, "..", "assets")


def photo(im, vignette=0.18, grain=1.6, lift=1.0):
    """the light finish of render/photo_finish.py; the grain is finer than at 900 px, where it was 3"""
    a = 255 * (np.asarray(im, np.float32) / 255) ** lift; h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w]; r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2) / np.sqrt(2)
    a *= (1 - vignette * r ** 2.2)[..., None]; a += np.random.default_rng(1).normal(0, grain, (h, w))[..., None]
    return Image.fromarray(np.uint8(np.clip(a, 0, 255)))


def steel(im):
    """the gauge blocks a little cooler, as the page's own light"""
    r, g, b = im.split(); return Image.merge("RGB", (r.point(lambda v: v * .90), g.point(lambda v: v * .945), b))


def seat(im, under, at, px):
    """a frame set into the still it is drawn over: its edges are the still's own pixels. With transparent edges
    the browser rounds every pixel there down by one step, which stands in a plain sky as a faint line"""
    whole = Image.open(os.path.join(ASSETS, under + ".webp")).convert("RGB"); w, h = im.size; x, y = (round(whole.size[i] * at[i]) for i in (0, 1))
    u = np.minimum(np.arange(w) + .5, w - np.arange(w) - .5) / px; v = np.minimum(np.arange(h) + .5, h - np.arange(h) - .5) / px
    a = np.clip(np.minimum(v[:, None], u[None, :]), 0, 1); a = (a * a * (3 - 2 * a))[..., None]
    return Image.fromarray(np.uint8(np.rint(np.asarray(im, np.float32) * a + np.asarray(whole.crop((x, y, x + w, y + h)), np.float32) * (1 - a))))


def fade(im, share):
    """a cut-out whose shadow runs on past the picture: it thins out before the edge instead of stopping there"""
    a = np.asarray(im, np.float32).copy(); h, w, _ = a.shape; px = share * w
    u = np.minimum(np.arange(w) + .5, w - np.arange(w) - .5) / px; v = np.minimum(np.arange(h) + .5, h - np.arange(h) - .5) / px
    k = np.clip(np.minimum(v[:, None], u[None, :]), 0, 1); a[..., 3] *= k * k * (3 - 2 * k)
    return Image.fromarray(np.uint8(np.rint(a)))


same = lambda im: im
plain = lambda im: photo(im, 0, 1.5) if im.width >= 1300 else im      # the large sizes with a trace of grain, which hides the steps in a soft gradient
# soft gradients show the blocks of the compression below 90 or so, once each pixel is its own on the screen
COVER = [("-2x", 1980, 90), ("", 900, 88), ("-440", 440, 82)]
RICH = [("-2x", 1980, 80), ("", 900, 80), ("-440", 440, 78)]      # hundreds of books, contour lines, chalk, painted concrete: no blocks to be seen, and half the weight
WIDE = [("-4k", 3840, 88), ("", 2400, 88), ("-1200", 1200, 86)]
# name: (asset, sizes, finish)
STILLS = {
    **{n: ("journal/" + n, COVER, plain) for n in ("eraser", "hourglass", "podium")},
    **{n: ("journal/" + n, RICH, plain) for n in ("chalk", "ladder", "compass", "hooks")},
    **{n: ("journal/" + n, COVER, photo) for n in ("doorbells", "stones", "musicbox", "lens", "timeclock", "piano")},
    "pool": ("journal/pool", COVER, lambda im: photo(im, .12, .5)),   # tiles and moving light: grain would not be seen, only weigh
    "vine": ("journal/vine", COVER, lambda im: photo(im, lift=1.2)),
    "measure": ("work/measure", COVER[:2], plain),
    "catalogue": ("cases/catalogue", [("-2x", 1350, 90), ("", 900, 86)], plain),
    "seedtray": ("cases/seedtray", [("-2x", 1350, 80), ("", 900, 80)], plain),
    "recorder": ("results/recorder", [("", 900, 86)], plain),
    "cloche": ("results/cloche", [("-2x", 1350, 90), ("", 900, 86)], plain),
    "glasses": ("community/glasses", [("", 900, 86)], lambda im: photo(im, .1, 1.6, .9)),
    "press": ("about/press", [("-2x", 3840, 88), ("", 1600, 86), ("-900", 900, 86)], plain),
    "tracing": ("run/tracing", [("-4k", 3840, 88), ("", 1600, 86), ("-900", 900, 84)], plain),
    **{n: ("journal/" + n, WIDE, plain) for n in ("fence", "marks", "city", "maze")},
    "three-readers": ("community/three-readers", WIDE, plain),
    "seedtray-wide": ("cases/seedtray-wide", [("-4k", 3840, 80), ("", 2400, 80), ("-1200", 1200, 80)], plain),
    "rack": ("run/rack", [("-4k", 3840, 88), ("", 2800, 84), ("-1600", 1600, 84)], plain),
    "classroom": ("journal/classroom", [("-2x", 2430, 90), ("", 1800, 84)], plain),
    "price-tag": ("method/price-tag", [("-2x", 3200, 88), ("", 1600, 86), ("-m", 900, 84)], plain),
    "graphpaper": ("journal/graphpaper", [("-2x", 2430, 80), ("", 1800, 78)], plain),
}
# a picture out of a folder of frames: name: (folder, frame, asset, sizes, finish)
FRAMES = {
    "cabinet": ("cabinet", 0, "cases/cabinet", [("-4k", 3840, 88), ("", 2400, 86), ("-1400", 1400, 84)], same),
    "wring-still": ("wring-still", 0, "method/wring", [("-4k", 3840, 88), ("", 2400, 88)], steel),
    "wrung": ("wring-still", 48, "method/wrung", [("-4k", 3840, 88), ("", 2400, 88)], steel),
    "recorder-wide": ("recorder-wide", 0, "results/recorder-wide", [("-2x", 2280, 90), ("", 1520, 86)], same),
}
# the moving parts: name: (asset folder, how much smaller the ordinary set is, finish, the still they lie on, where: data-box). Convert the still first
MOVES = {
    "wring": ("method/wring", 2400 / 3840, steel, "method/wring-4k", (.63, 0)),
    "drawer": ("cases/drawer", 2000 / 3840, same, "cases/cabinet-4k", (.51, 0)),
    "drum": ("results/drum", 1520 / 2280, same, "results/recorder-wide-2x", (.48, .26)),
    "knob": ("micro/knob", None, same, None, None),
}


def save(im, to, quality):
    path = os.path.join(ASSETS, to + ".webp"); os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path, quality=quality, method=6); return os.path.getsize(path)


def still(job):
    name, file, asset, sizes, finish = job; im = Image.open(file).convert("RGB"); said = []
    for suffix, w, q in sizes:
        small = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        said.append(f"{small.width} {save(finish(small), asset + suffix, q) // 1024} KB")
    return f"{name}: " + ", ".join(said)


def frame(job):
    file, asset, i, share, finish, under, at = job; im = Image.open(file)
    if share is None: return save(fade(im.convert("RGBA"), .178), f"{asset}/{i:02d}", 86)            # the knob is cut out already
    im = seat(finish(im.convert("RGB")), under, at, 26); half = im.resize((round(im.width * share), round(im.height * share)), Image.LANCZOS)
    return save(im, f"{asset}-l/{i:02d}", 82) + save(half, f"{asset}/{i:02d}", 86)


def strip(k):
    im = Image.open(os.path.join(IN, "strips", f"strip-{k}.png")).convert("RGBA"); size = []
    for suffix, w in (("-4k", 3840), ("", 1920)):
        path = os.path.join(ASSETS, "archive", "parts", f"layer-{k}-wide{suffix}.webp")
        im.resize((w, round(w * 606 / 1920)), Image.LANCZOS).save(path, quality=78, alpha_quality=88, method=6); size.append(f"{os.path.getsize(path) // 1024} KB")
    return f"layer-{k}: " + ", ".join(size)


def main():
    asked = sys.argv[2:]; wanted = lambda n: not asked or n in asked; stills = []; frames = {}
    for n, (asset, sizes, finish) in STILLS.items():
        f = os.path.join(IN, n + ".png")
        if wanted(n) and os.path.exists(f): stills.append((n, f, asset, sizes, finish))
    for n, (folder, i, asset, sizes, finish) in FRAMES.items():
        f = os.path.join(IN, folder, f"{i:03d}.png")
        if wanted(n) and os.path.exists(f): stills.append((n, f, asset, sizes, finish))
    for n, (asset, share, *rest) in MOVES.items():
        d = os.path.join(IN, n)
        if wanted(n) and os.path.isdir(d): frames[n] = [(os.path.join(d, f), asset, int(f[:3]), share, *rest) for f in sorted(os.listdir(d)) if f.endswith(".png") and f[:3].isdigit()]
    strips = [k for k in range(12) if wanted("strips") and os.path.exists(os.path.join(IN, "strips", f"strip-{k}.png"))]
    for job in stills: print(still(job), flush=True)
    for n, jobs in frames.items(): print(f"{n}: {len(jobs)} frames, {sum(map(frame, jobs)) // 1024} KB", flush=True)
    for k in strips: print(strip(k), flush=True)
    if wanted("cards") and os.path.exists(os.path.join(IN, "cards", "card-blank.png")):     # the Archive's postcards
        subprocess.run([sys.executable, os.path.join(HERE, "..", "render", "archive_webp.py"), os.path.join(IN, "cards"), os.path.join(ASSETS, "archive", "parts")], check=True)


main()
