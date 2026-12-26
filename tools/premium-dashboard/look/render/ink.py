"""Where a rubber stamp left no ink: specks and thin places of the paper's own color, laid over the stamp.
(Not a mask: a page opened as a file may not use a picture as one.)
usage: python ink.py OUT_DIR      (needs numpy and pillow)"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
N, rng = 512, np.random.default_rng(7)
def noise(r):  # one octave that repeats at its edges, so the mask can tile
    a = np.tile(rng.random((N, N)), (3, 3))
    b = np.asarray(Image.fromarray((a * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(r)), float)[N:2 * N, N:2 * N]
    return (b - b.mean()) / b.std()
cloth = noise(1.1) * .55 + noise(3) * .6 + noise(14) * .7 + noise(44) * .75
bare = np.clip(.05 + np.clip(cloth - .95, 0, None) * .8, 0, .9)
a = np.full((N, N, 4), 252, "uint8"); a[..., 3] = (bare * 255).astype("uint8")
Image.fromarray(a, "RGBA").save(os.path.join(sys.argv[1], "ink.webp"), quality=70, method=6)
