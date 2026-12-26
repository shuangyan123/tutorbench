# The face of the price tag on the Methodology page (pricetag.py): white manila card with the learner's own sum from the
# case mc-percent-reversal written on it in pencil: 200, up 20 %, down 20 %, and an equals sign with the last price left
# open. The tutor in that case may hint but must not write the answer, so the tag never shows it.
# OUT_DIR/tag.jpg (colour) and tag-press.png (how deep the pencil went, and the card's own grain); 120 x 60 mm
# usage: python3 pricetag_tex.py OUT_DIR
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from hand import G, WIDE, Hand, spline, tooth

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); PX = 40; W, H = 120 * PX, 60 * PX; rng = np.random.default_rng(5)      # pixels to the millimetre
G["%"] = [[(.24, .98), (.08, .88), (.08, .66), (.24, .56), (.38, .70), (.36, .90), (.22, .98)], [(.80, 1.0), (.46, .48), (.10, -.02)], [(.66, .42), (.52, .32), (.52, .10), (.68, .0), (.82, .14), (.80, .34), (.64, .42)]]; WIDE["%"] = .98
soft = lambda a, s: np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(s)), np.float32) / 255
low = lambda c, r: np.asarray(Image.fromarray(np.float32(rng.standard_normal((r, c)))).resize((W, H), Image.BICUBIC))
T = tooth(W, H, 9, 1.5); pen = Hand(W, H, 11, .78 * PX, .017, .13); mm = lambda x, y: (x * PX, y * PX)
pen.write("200", *mm(36.5, 16.2), 11.0 * PX, 1.0); pen.write("+", *mm(31.6, 29.4), 10.4 * PX, .96); pen.write("20%", *mm(42.0, 29.6), 9.8 * PX, 1.0); pen.line(spline([mm(32.2, 39.3), mm(35.3, 38.9), mm(38.6, 38.8)], 1.0), .98); pen.write("20%", *mm(41.4, 43.2), 9.8 * PX, .98)
pen.write("=", *mm(31.4, 55.4), 10.4 * PX, 1.0); pen.line(spline([mm(43.5, 55.2), mm(57, 54.6), mm(74, 55.0)], 1.0), .66)
lead = np.clip(pen.a * 1.15 - np.clip((.62 - T) * 1.7, 0, .75) * (1.05 - .4 * pen.a), 0, 1); rub = soft(pen.a, 15) * np.clip(.5 + .35 * low(30, 15), 0, 1)      # graphite holds on the peaks; the side of the hand has dragged a little of it along
im = Image.new("L", (W // 2, H // 2), 0); d = ImageDraw.Draw(im)
for _ in range(1500):                                                                                               # fibres in the pulp
    x, y, t, l = rng.uniform(0, W / 2), rng.uniform(0, H / 2), rng.uniform(0, 6.3), rng.uniform(6, 34); b = t + rng.normal(0, .7); d.line([(x, y), (x + l * np.cos(t), y + l * np.sin(t)), (x + l * (np.cos(t) + np.cos(b)), y + l * (np.sin(t) + np.sin(b)))], fill=int(rng.uniform(40, 150)), width=1)
fibre = np.asarray(im.resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.0)), np.float32) / 255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / PX; edge = np.minimum(np.minimum(xx, 120 - xx), np.minimum(yy, 60 - yy)); grip = np.exp(-(((xx - 98) / 13) ** 2 + ((yy - 9) / 8) ** 2)) + .8 * np.exp(-(((xx - 106) / 9) ** 2 + ((yy - 50) / 9) ** 2))
paper = np.float32([.868, .860, .835])[None, None] * (1 + .020 * (T - .5) + .010 * low(14, 7) + .006 * low(60, 30))[..., None] * (1 - np.float32([.03, .045, .075]) * fibre[..., None]); paper *= (1 - np.float32([.035, .045, .06]) * (np.clip(1 - edge / 1.3, 0, 1) ** 2 * (.6 + .4 * low(50, 25)) + .7 * grip * np.clip(.6 + .3 * low(40, 20), 0, 1))[..., None])
k = np.clip(lead * .90 + rub * .055, 0, 1)[..., None]; c = paper * (1 - k) + np.float32([.165, .168, .185]) * k
Image.fromarray(np.uint8(np.clip(c, 0, 1) * 255)).save(f"{OUT}/tag.jpg", quality=95, subsampling=0)
Image.fromarray(np.uint8(np.clip(.62 - .5 * soft(pen.a, 3) + .16 * (T - .5) + .05 * fibre, 0, 1) * 255)).save(f"{OUT}/tag-press.png"); print("tag", W, H)
