# The tape of the Work with us page from tape.py's render: the published colours, and the shadows fade out before
# the picture ends.
# usage: TAPE_PX=24 python measure_tex.py HAND_FONT.ttf TEX; python tape.py TEX TAPE.png 4608 128
#        python tape_pack.py TAPE.png       writes assets/work/tape-4k.webp (4608 wide) and tape.webp (3000)
import os
import sys

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "work")
# red, green and blue of the page's tape from 1, r, g, b, rr, gg, bb, rg, rb, gb of the render (least squares)
C = np.array([[0.170, 0.124, -0.076],
              [1.418, 0.444, -0.036],
              [-0.809, 0.283, 0.498],
              [-0.086, -0.091, 0.763],
              [-1.147, -0.697, -0.397],
              [-2.179, -1.088, 1.192],
              [-0.197, 0.029, 0.652],
              [3.360, 1.889, -0.524],
              [-2.342, -0.885, 2.855],
              [2.870, 1.038, -3.973]])


def smooth(x):
    x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


a = np.asarray(Image.open(sys.argv[1]).convert("RGBA")).astype(np.float32) / 255
rgb, al = a[..., :3], a[..., 3]; r, g, b = (rgb[..., k] for k in range(3))
graded = np.clip(np.stack([np.ones_like(r), r, g, b, r * r, g * g, b * b, r * g, r * b, g * b], -1) @ C, 0, 1)
dark = np.clip(rgb * [.94, 1.0, 1.12] + .02 * (al > .97)[..., None], 0, 1); w = smooth(rgb.max(-1) / .38)[..., None]       # shadow and ink stay neutral
h = al.shape[0]; al = al * (1 - smooth((np.arange(h) / h - .76) / .22))[:, None]
im = Image.fromarray((np.dstack([graded * w + dark * (1 - w), al]) * 255 + .5).astype(np.uint8), "RGBA")
im.save(os.path.join(OUT, "tape-4k.webp"), quality=86, method=6, alpha_quality=90)
im.resize((3000, round(3000 * h / im.width)), Image.LANCZOS).save(os.path.join(OUT, "tape.webp"), quality=88, method=6, alpha_quality=90)
