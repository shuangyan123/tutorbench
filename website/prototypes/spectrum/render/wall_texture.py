# The school corridor's wall behind the scarf (hooks.py): concrete blocks, 40 x 20 cm, under a few coats of paint put on
# with a roller. The pores of the concrete still show, the joints were struck with a round iron, children have scuffed it.
# OUT_DIR/wall.jpg (colour), OUT_DIR/wall-height.png (0 to 1 is 9 mm): 1.6 x 1.6 m, it repeats in both directions
# usage: python3 wall_texture.py OUT_DIR
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); N = 4096; PX = N / 1600; rng = np.random.default_rng(12)      # pixels to the millimetre


def soft(a, mm):
    """blurred, and the blur runs on over the edges"""
    s = mm * PX; f = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(N)[:, None] ** 2 + np.fft.rfftfreq(N)[None] ** 2)); return np.fft.irfft2(np.fft.rfft2(a) * f, (N, N)).astype(np.float32)
def grain(mm):
    a = soft(rng.standard_normal((N, N), np.float32), mm); return (a - a.mean()) / a.std()


yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / PX; row = np.floor(yy / 200).astype(int); xs = (xx + 200 * (row % 2)) % 1600; col = np.floor(xs / 400).astype(int)
wob = .7 * grain(22) + .35 * grain(5); u, v = xs % 400, yy % 200                                                 # no edge of a block is quite straight
edge = np.minimum(np.minimum(u, 400 - u), np.minimum(v, 200 - v)) + wob; joint = np.clip(1 - edge / 5.2, 0, 1)
own = rng.random((8, 4)); lean = rng.normal(0, 1, (8, 4, 2)); face = .5 * own[row, col] + .55 * (lean[row, col, 0] * (u - 200) / 200 + lean[row, col, 1] * (v - 100) / 100)      # each stands a little proud, a little askew
a1, a2, a3 = grain(.55), grain(1.3), grain(3.2); pit = np.clip((a1 * .55 + a2 * .8 + a3 * .45 - 1.55) * 1.1, 0, 1.6)                                                      # the pores: many small, a few large
stone = .30 * grain(1.0) + .22 * grain(2.6) + .18 * grain(9)
roller = .10 * grain(.5) + .08 * grain(.9)
h = (face + stone) * (1 - joint) - 1.7 * soft(pit * (1 - joint), .35) - 3.6 * soft(joint ** .8, 1.0) + roller + .25 * grain(30)
h = .75 * h + .25 * soft(h, .8); H = np.clip((h + 5.4) / 9, 0, 1)
hollow = np.clip((soft(h, 3) - h) / 1.3, 0, 1); dust = np.clip(1 - (200 - v) / 9, 0, 1) * (.6 + .4 * np.clip(grain(18), -1, 1))
im = Image.new("L", (N, N), 0); d = ImageDraw.Draw(im)
for _ in range(46):                                                                                               # scuffs of bags and chair backs
    x, y, l, t = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(20, 150) * PX, rng.normal(0, .35); d.line([(x, y), (x + l * np.cos(t), y + l * np.sin(t))], fill=int(rng.uniform(40, 150)), width=int(rng.uniform(1, 5)))
scuff = np.asarray(im.filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255 * np.clip(.5 + .8 * grain(1.6), 0, 1) * (1 - joint)
chip = np.clip((grain(2.2) + .8 * grain(7) - 3.55 + 1.2 * joint) * 2.2, 0, 1)
paint = np.float32([.745, .735, .700])[None, None] * (1 + .018 * grain(60) + .012 * grain(9) + .02 * (own[row, col] - .5) * (1 - joint))[..., None]
c = paint * (1 - .30 * hollow - .10 * joint - .10 * dust - .26 * scuff)[..., None]; c = c * (1 - chip[..., None]) + np.float32([.47, .455, .43]) * (1 + .1 * a1[..., None]) * chip[..., None]
Image.fromarray(np.uint8(np.clip(c, 0, 1) * 255)).save(f"{OUT}/wall.jpg", quality=92, subsampling=0)
Image.fromarray(np.uint16(np.clip(H - chip * .05, 0, 1) * 65535)).save(f"{OUT}/wall-height.png")
