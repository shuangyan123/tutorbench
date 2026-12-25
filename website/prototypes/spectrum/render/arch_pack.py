# The model arch for the page (issue 2, §1): one light grade over every render, then the four states in three
# sizes and the frames between them in three (u: 4K screens, f: most, m: phones).
# usage: python render/arch_pack.py STILLS FRAMES        STILLS/s-0..3.png (3840 x 1824), FRAMES/f-<T x 10000>.png (the same size)
#        FRAMES "-": the stills alone
#        python render/arch_pack.py key COLOUR.png MASK.png   the keystone on the dial (ONLY=rgb and ONLY=mask of arch.py)
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageEnhance
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "arch")
SEG = [28, 72, 44]                                       # frames between two states, the same numbers as issue-two.js


def table(g=.84, lift=(1.0, 1.005, 1.025)):
    """a lighter middle, a touch more blue, and whites that roll off instead of clipping"""
    out = []
    for c in lift:
        y = (np.arange(256) / 255) ** g * c
        y = np.where(y > .92, .92 + .08 * (1 - np.exp(-(y - .92) / .08)), y)
        out += list(np.clip(y * 255 + .5, 0, 255).astype(int))
    return out


LUT = table()


def clear(im):
    """in a few bevelled corners the light goes round between flat faces for ever and Cycles returns a black chip:
    it takes the colour of the glass next to it"""
    a = np.asarray(im).copy(); dark = nd.binary_dilation(a.max(axis=2) < 14, iterations=2); spots, n = nd.label(dark)
    for sl in nd.find_objects(spots):
        y, x = (slice(max(0, s.start - 12), s.stop + 12) for s in sl); part, m = a[y, x], dark[y, x]
        near = nd.distance_transform_edt(m, return_distances=False, return_indices=True)
        soft = np.stack([nd.gaussian_filter(part[..., c][tuple(near)].astype(np.float32), 2.5) for c in range(3)], axis=2)
        part[m] = soft[m]
    return Image.fromarray(a)


def grade(path):
    return ImageEnhance.Color(clear(Image.open(path).convert("RGB")).point(LUT)).enhance(1.12)


def save(im, name, width, quality):
    h = round(width * im.height / im.width)
    (im if im.width == width else im.resize((width, h), Image.LANCZOS)).save(os.path.join(OUT, name), quality=quality, method=5)


def still(src, i):
    im = grade(os.path.join(src, f"s-{i}.png"))
    save(im, f"arch-{i}-4k.webp", 3840, 88); save(im, f"arch-{i}.webp", 1920, 86); save(im, f"arch-{i}-960.webp", 960, 84)


def frame(stills, frames, n):
    k, i = n, 0
    while i < 3 and k >= SEG[i]:
        k -= SEG[i]; i += 1
    path = os.path.join(stills, f"s-{i}.png") if k == 0 else os.path.join(frames, "f-%05d.png" % round((i + k / SEG[i]) * 10000))
    im = grade(path)
    save(im, f"u/{n:03d}.webp", 3840, 76); save(im, f"f/{n:03d}.webp", 1920, 76); save(im, f"m/{n:03d}.webp", 900, 74)


if __name__ == "__main__":
    for d in ("", "u", "f", "m"):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    if sys.argv[1] == "key":
        mask = Image.open(sys.argv[3]).getchannel("A"); key = grade(sys.argv[2]); key.putalpha(mask); key = key.crop(mask.getbbox())
        key.resize((168, round(168 * key.height / key.width)), Image.LANCZOS).save(os.path.join(OUT, "key.webp"), quality=90)
        sys.exit()
    stills, frames = sys.argv[1:3]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda i: still(stills, i), range(4)))
        if frames != "-": list(pool.map(lambda n: frame(stills, frames, n), range(sum(SEG) + 1)))
