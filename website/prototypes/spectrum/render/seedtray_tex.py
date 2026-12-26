# Plant labels for the Evidence Matrix cover (seedtray.py): white plastic stakes, the public id of a case written on
# each with a soft pencil. OUT_DIR/stake_K.png, 40 pixels to the millimetre along 100 x 16 mm, the point to the right.
# usage: python3 seedtray_tex.py OUT_DIR
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from hand import Hand, tooth

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); PX = 40; W, H = 100 * PX, 16 * PX
CASES = ["fraction-misconception-001", "history-source-bias-001", "programming-off-by-one-001",
         "science-graph-error-001", "language-verb-check-001", "paired-fraction-conceptual-001"]
for k, case in enumerate(CASES):
    s = 225 if len(case) < 24 else 200; h = Hand(W, H, 20 + k, 25, wobble=.018, slant=.14); h.write(case, 5 * PX, H * .60, s, 1.05, drift=-.002)
    t = tooth(W, H, k, 1.6); lead = np.clip((h.a * 1.6 - t * .6) * 1.9, 0, 1)
    a = np.ones((H, W, 3), np.float32) * np.float32([.90, .905, .90]); a = a * (1 - .97 * lead[..., None]) + np.float32([.05, .053, .07]) * .97 * lead[..., None]
    # earth from the fingers, and splashes where it goes into the compost
    rng = np.random.default_rng(k); n = np.asarray(Image.fromarray(np.uint8(rng.integers(0, 256, (H // 16, W // 16)))).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    m = np.asarray(Image.fromarray(np.uint8(rng.integers(0, 256, (H // 90, W // 90)))).resize((W, H), Image.BICUBIC), np.float32) / 255
    x = np.linspace(0, 100, W)[None, :]; low = np.clip((x - 58) / 12, 0, 1); dirt = np.clip((.45 * n + .55 * m - .80 + .50 * low) * 3.2, 0, 1) * (.06 + .8 * low) * (.35 + .9 * t)
    a = a * (1 - dirt[..., None]) + np.float32([.24, .17, .11]) * dirt[..., None]
    Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).save(os.path.join(OUT, f"stake_{k}.png"))
