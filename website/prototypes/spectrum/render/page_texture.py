# The exercise page of "When Learning Starts to Feel Like Failure": a learner's working in pencil, the first three
# lines rubbed out. What is left of them is a grey ghost, a smear, and the groove the pencil pressed into the paper.
# usage: python3 page_texture.py OUT_DIR
import sys
import numpy as np
from PIL import Image, ImageFilter
from hand import Hand, spline, tooth

W, H = 4200, 5600                                  # 21 x 28 cm, 200 to the centimetre
OUT = sys.argv[1]
blur = lambda a, s: np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(s)), np.float32) / 255


def smear(a, dx, dy, n):
    """the same marks dragged along (dx, dy)"""
    s = np.zeros_like(a)
    for i in range(n): s += np.roll(a, (round(dy * i / n), round(dx * i / n)), (0, 1))
    return s / n


T = tooth(W, H)
first, second = Hand(W, H, 7, 13, slant=.12), Hand(W, H, 12, 13.5, slant=.12)
S = 205
y = 640                                            # what was tried first: tops with tops, bottoms with bottoms
x = first.fraction("1", "3", 640, y, S); x = first.write("+", x, y + S * .45, S); x = first.fraction("1", "4", x + 40, y, S)
x = first.write("=", x + 10, y + S * .45, S); first.fraction("2", "7", x + 50, y, S, 1.12)
first.write("top + top", 640, 1210, S * .82, drift=.012); first.write("bottom + bottom", 640, 1530, S * .8, drift=.016)
first.fraction("2", "7", 2450, 1240, S * 1.02, 1.1); first.write("?", 2760, 1340, S * 1.05, 1.15)
y = 2020                                           # and what came after
x = second.fraction("1", "3", 640, y, S); x = second.write("=", x, y + S * .42, S); x = second.fraction("4", "12", x + 40, y, S)
x = second.fraction("1", "4", x + 330, y, S); x = second.write("=", x, y + S * .42, S); second.fraction("3", "12", x + 40, y, S)
y = 2560
x = second.fraction("4", "12", 640, y, S); x = second.write("+", x, y + S * .42, S); x = second.fraction("3", "12", x + 40, y, S)
x = second.write("=", x, y + S * .42, S); x0 = x; x = second.fraction("7", "12", x + 40, y, S, 1.1)
second.line(spline([(x0 + 20, 2800), (x0 + 190, 2812), (x0 + 400, 2790)], 1.0), .9)

lead = lambda a: np.clip((a * 1.42 - T * 1.12) * 1.9, 0, 1) * np.clip(a * 1.6, 0, 1)
g1, g2 = lead(first.a), lead(second.a)
# rubbing: strokes of the eraser over the first lines, back and forth, a few of them short of the ends. Worked out at a
# quarter of the size: these are broad, soft marks
Q = 4; h, w = H // Q, W // Q
small = lambda a: np.asarray(Image.fromarray(a).resize((w, h), Image.BOX), np.float32)
large = lambda a: np.asarray(Image.fromarray(np.float32(a)).resize((W, H), Image.BICUBIC), np.float32)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) * Q; rng = np.random.default_rng(5); rub = np.zeros((h, w), np.float32)
for k in range(84):
    cx, cy = rng.uniform(620, 2950), 430 + 1330 * ((k * .618) % 1); a = np.deg2rad(rng.normal(-24, 6)); l, t = rng.uniform(460, 860), rng.uniform(85, 135)
    u = (xx - cx) * np.cos(a) + (yy - cy) * np.sin(a); v = -(xx - cx) * np.sin(a) + (yy - cy) * np.cos(a)
    rub = np.maximum(rub, np.clip((1 - np.abs(u) / l) * 5, 0, 1) * np.clip((1 - np.abs(v) / t) * 3, 0, 1) * rng.uniform(.82, 1))
streak = smear(np.float32(rng.random((h, w)) > .5), 260 // Q, -116 // Q, 26); streak = np.clip((streak - .5) * 5 + .5, 0, 1); f = small(first.a)
dirt = large((.55 * smear(f, 330 // Q, -147 // Q, 22) + .45 * smear(f, -300 // Q, 134 // Q, 22)) * rub * (.35 + 1.1 * streak)); rub = np.clip(large(rub), 0, 1)
left = 1 - rub * .87

rule = np.zeros((H, W), np.float32)
for i, ry in enumerate(range(420, H, 160)): rule[ry - 2:ry + 2] = 1
rule *= (.72 + .28 * (1 - T)) * (1 - .35 * rub); margin = np.zeros((H, W), np.float32); margin[:, 470:474] = 1; margin *= (.75 + .25 * (1 - T)) * (1 - .35 * rub)
paper = np.float32([.935, .94, .95]); a = np.ones((H, W, 3), np.float32) * paper
a *= (1 - .018 * (T - .5))[..., None]
a = a * (1 - rule[..., None] * (1 - np.float32([.66, .74, .90]))); a = a * (1 - margin[..., None] * (1 - np.float32([.93, .62, .66])))
a = a + (rub * .012)[..., None]
ink = np.float32([.20, .205, .225])
for m in (np.clip(g1 * left, 0, 1) * .95, np.clip(dirt * .42, 0, .34), g2 * .94): a = a * (1 - m[..., None]) + ink * m[..., None]
# the side of the hand has been over the lower lines
hand = large(smear(small(second.a), 180 // Q, 60 // Q, 16)); m = np.clip(blur(hand, 5) * .1, 0, .1); a = a * (1 - m[..., None]) + ink * m[..., None]
Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).save(f"{OUT}/page.jpg", quality=94, subsampling=0)
press = 1 - np.clip(blur(np.maximum(first.a, second.a * .8), 3.0), 0, 1)
fuzz = (T - .5) * (.10 + .22 * rub)
Image.fromarray(np.uint8(np.clip(press * .8 + .1 + fuzz, 0, 1) * 255)).save(f"{OUT}/page-press.png")
