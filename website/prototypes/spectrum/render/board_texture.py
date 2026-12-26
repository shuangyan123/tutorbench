# What a morning's lessons have left on the board of "Teaching and Supervision Are Different Jobs": how much chalk lies
# where, 0..1. The sweeps of a felt eraser, a line of algebra that did not quite come off, dust towards the ledge.
# usage: python3 board_texture.py OUT_DIR
import sys
import numpy as np
from PIL import Image, ImageFilter
from hand import Hand, tooth

W, H = 5000, 3000; Q = 2; h, w = H // Q, W // Q; rng = np.random.default_rng(8)
soft = lambda a, s: np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(s)), np.float32) / 255
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) * Q


def streaks(n, *sizes):
    a = np.zeros(n, np.float32)
    for s, k in sizes: b = np.interp(np.arange(n), np.arange(0, n + 2 * s, s), rng.random(len(np.arange(0, n + 2 * s, s)))); a += k * b
    return a / sum(k for _, k in sizes)


haze = np.full((h, w), .15, np.float32)
for k in range(38):
    cx, cy = rng.uniform(-200, W + 200), rng.uniform(0, H); a = np.deg2rad(rng.normal(-14, 16)); L, T = rng.uniform(700, 1500), rng.uniform(230, 330); bend = rng.uniform(-1.6, 1.6) * 1e-4
    u = (xx - cx) * np.cos(a) + (yy - cy) * np.sin(a); v = -(xx - cx) * np.sin(a) + (yy - cy) * np.cos(a) + bend * u * u
    m = np.clip((1 - np.abs(u) / L) * 7, 0, 1) * np.clip((1 - np.abs(v) / T) * 9, 0, 1)
    p = streaks(1024, (3, .5), (11, .8), (60, 1.2)); q = p[np.clip((v / T * .5 + .5) * 1023, 0, 1023).astype(int)]
    lip = np.clip(1 - np.abs(np.abs(u) / L - .94) / .035, 0, 1) * np.clip((1 - np.abs(v) / T) * 9, 0, 1)                      # where the felt was lifted off
    haze = haze * (1 - .55 * m) + m * (.03 + .24 * q ** 1.6) + lip * .10 * q
old = Hand(w, h, 4, 13, slant=.08); S = 150
x = old.write("x + 3 = 8", 640, 420, S, drift=.02); old.write("x = 5", 1010, 700, S, drift=.02); old.write("6 x 7", 150, 830, S * .9)
f = old.a; ghost = .5 * f + .5 * sum(np.roll(f, (int(-4 * i * .3), int(4 * i)), (0, 1)) for i in range(18)) / 18
haze = haze + soft(ghost, 1.2) * (.10 + .22 * np.clip(haze * 5, 0, 1))
low = np.clip(1 - (h * Q - yy) / 700, 0, 1); haze = haze + .16 * low ** 2.2 * (.6 + .8 * soft(np.float32(rng.random((h, w))), 24))
full = np.asarray(Image.fromarray(haze).resize((W, H), Image.BICUBIC), np.float32); g = tooth(W, H, 9, .9)
full = full * (.55 + .9 * g) + np.clip(g - .80, 0, 1) * full * 1.2
fleck = np.float32(rng.random((H, W)) > .99993); fleck = np.clip(soft(fleck, 1.6) * 14, 0, 1) * .5
Image.fromarray(np.uint8(np.clip(np.maximum(full, fleck), 0, 1) * 255)).save(f"{sys.argv[1]}/board.png")
