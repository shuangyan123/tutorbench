"""Builds the pages' misty light, like wet pigment bleeding into paper.
assets/atmos.webp is the house light: large soft glows (peach-pink, lavender, pale white) on the
periwinkle base, their edges pushed about by low-frequency noise so they bleed instead of fading in
perfect circles. assets/light/<section>.webp is the same light with that section's gem in the glows;
the base stays, so the chapters differ the way the hours of one day do.
Run: python3 tools/build-atmos.py [name ...]  (needs numpy + Pillow; no name builds all of them)"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 1600, 1000
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
BASE = np.array([0xcc, 0xd6, 0xec], float) / 255


def light(out, glows, seed, quality):
    rng = np.random.default_rng(seed)

    def noise(scale, octaves=4):
        field = np.zeros((H, W)); amp = 1.0; tot = 0
        for o in range(octaves):
            gx, gy = max(2, int(W / scale * 2 ** o)), max(2, int(H / scale * 2 ** o))
            g = Image.fromarray((rng.random((gy, gx)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
            field += amp * (np.asarray(g) / 255.0 - 0.5); tot += amp; amp *= 0.5
        return field / tot

    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    # domain warp: every glow's outline is pushed by the same slow noise, so they bleed into each other
    wx, wy = noise(700) * 260, noise(700) * 260
    X, Y = xx + wx, yy + wy

    img = np.ones((H, W, 3)) * BASE
    for cx, cy, rx, ry, col, k in glows:
        d = np.sqrt(((X - cx * W) / (rx * W)) ** 2 + ((Y - cy * H) / (ry * W)) ** 2)
        a = np.clip(1 - d, 0, 1) ** 1.6 * k
        a *= 0.85 + 0.3 * (noise(260, 3) + 0.5)          # uneven pigment inside each glow
        img = img * (1 - a[..., None]) + np.array(col) * a[..., None]

    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(34))
    arr = np.asarray(im).astype(float)
    arr += (rng.random((H, W, 1)) - 0.5) * 5.0           # a little grain against banding
    path = os.path.join(ASSETS, out)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(path, quality=quality, method=6)
    print(out, os.path.getsize(path))


HAZE = (0.95, 0.96, 1.00)   # the pale white haze every light keeps in its lower middle
# name: (file, seed, webp quality, glows as (cx, cy, rx, ry, colour, strength))
LIGHTS = {
    "house": ("atmos.webp", 7, 94, [
        (0.22, 0.06, 0.30, 0.34, (1.00, 0.86, 0.84), 0.75),   # peach-pink, top left
        (0.86, 0.30, 0.26, 0.32, (0.84, 0.80, 0.98), 0.60),   # lavender, right
        (0.52, 0.72, 0.34, 0.26, (0.93, 0.94, 0.99), 0.55),   # pale white haze, lower middle
        (0.05, 0.62, 0.20, 0.30, (0.98, 0.88, 0.90), 0.45),   # rose, left edge
        (0.70, 0.95, 0.24, 0.20, (1.00, 0.90, 0.82), 0.40),   # warm peach, bottom right
        (0.38, 0.34, 0.16, 0.14, (0.88, 0.86, 1.00), 0.30),   # faint violet, centre
    ]),
    "method": ("light/method.webp", 11, 92, [                 # amethyst
        (0.12, 0.10, 0.36, 0.40, (0.86, 0.76, 1.00), 0.85), (0.88, 0.20, 0.30, 0.36, (0.98, 0.86, 0.93), 0.55),
        (0.52, 0.74, 0.36, 0.28, HAZE, 0.60), (0.02, 0.70, 0.24, 0.34, (0.80, 0.80, 1.00), 0.60),
        (0.78, 0.98, 0.30, 0.24, (0.88, 0.80, 1.00), 0.65),
    ]),
    "cases": ("light/cases.webp", 23, 92, [                   # emerald
        (0.16, 0.04, 0.34, 0.36, (0.78, 0.93, 0.88), 0.80), (0.90, 0.34, 0.28, 0.34, (0.84, 0.90, 0.98), 0.60),
        (0.50, 0.70, 0.36, 0.28, HAZE, 0.62), (0.03, 0.68, 0.22, 0.32, (0.90, 0.95, 0.88), 0.55),
        (0.74, 0.98, 0.28, 0.22, (0.76, 0.91, 0.90), 0.60),
    ]),
    "results": ("light/results.webp", 5, 92, [                # ruby
        (0.20, 0.05, 0.34, 0.36, (1.00, 0.80, 0.82), 0.80), (0.90, 0.26, 0.28, 0.34, (0.95, 0.82, 0.95), 0.65),
        (0.50, 0.74, 0.36, 0.28, HAZE, 0.60), (0.03, 0.66, 0.22, 0.32, (1.00, 0.86, 0.86), 0.60),
        (0.76, 0.98, 0.28, 0.22, (1.00, 0.84, 0.82), 0.55),
    ]),
    "essays": ("light/essays.webp", 31, 92, [                 # sapphire
        (0.14, 0.08, 0.38, 0.40, (0.72, 0.82, 1.00), 0.80), (0.88, 0.24, 0.30, 0.34, (0.88, 0.90, 1.00), 0.70),
        (0.52, 0.74, 0.38, 0.30, (0.96, 0.97, 1.00), 0.70), (0.02, 0.72, 0.24, 0.34, (0.80, 0.86, 1.00), 0.60),
        (0.80, 0.98, 0.28, 0.22, (1.00, 0.90, 0.86), 0.42),
    ]),
    "micro": ("light/micro.webp", 17, 92, [                   # citrine
        (0.20, 0.04, 0.34, 0.36, (1.00, 0.94, 0.76), 0.72), (0.90, 0.30, 0.28, 0.34, (0.90, 0.88, 1.00), 0.60),
        (0.52, 0.74, 0.36, 0.28, HAZE, 0.64), (0.03, 0.66, 0.22, 0.32, (1.00, 0.93, 0.84), 0.50),
        (0.76, 0.98, 0.28, 0.22, (1.00, 0.92, 0.74), 0.50),
    ]),
    "archive": ("light/archive.webp", 41, 92, [               # umber, the drill core's
        (0.16, 0.06, 0.36, 0.38, (0.86, 0.80, 0.84), 0.78), (0.90, 0.28, 0.28, 0.34, (0.80, 0.80, 0.92), 0.60),
        (0.50, 0.74, 0.36, 0.28, (0.92, 0.92, 0.97), 0.60), (0.03, 0.68, 0.22, 0.32, (0.90, 0.84, 0.84), 0.55),
        (0.76, 0.98, 0.28, 0.22, (0.84, 0.78, 0.84), 0.60),
    ]),
    "observatory": ("light/observatory.webp", 53, 92, [       # indigo
        (0.14, 0.06, 0.36, 0.38, (0.70, 0.74, 0.98), 0.78), (0.90, 0.26, 0.28, 0.34, (0.78, 0.84, 1.00), 0.65),
        (0.50, 0.74, 0.36, 0.28, HAZE, 0.55), (0.03, 0.68, 0.22, 0.32, (0.74, 0.78, 1.00), 0.60),
        (0.76, 0.98, 0.28, 0.22, (0.82, 0.78, 1.00), 0.60),
    ]),
}

if __name__ == "__main__":
    for name in sys.argv[1:] or LIGHTS:
        light(*(LIGHTS[name][i] for i in (0, 3, 1, 2)))
