# The sheet in "When Learning Starts to Feel Like Failure": a learner working out what the parameter a does to y = ax^2.
# Printed millimetre paper; pencil axes; parabolas for a = 1/2, 1, 2, each drawn through the points that were worked out first;
# one attempt rubbed out; the curve moved along to x = 3; notes in the learner's hand. OUT_DIR/graph.jpg and graph-press.png
# (the grooves). An A4 sheet on its side at 16 pixels to the millimetre.
# usage: python3 graph_texture.py OUT_DIR
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from hand import Hand, spline, tooth

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); MM = 16; W, H = 297 * MM, 210 * MM; rng = np.random.default_rng(9)
blur = lambda a, s: np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(s)), np.float32) / 255
T = tooth(W, H, 5, .9)

# ---- what is printed: a grid in pale blue-green ink, a little uneven, as it comes off a ruling machine
grid = np.zeros((H, W), np.float32); X, Y = np.arange(W), np.arange(H)
for span, wide, k in ((1, 1.7, .34), (5, 2.4, .56), (10, 3.4, .95)):
    for ax, n in ((0, 297), (1, 210)):
        for i in range(0, n + 1, span):
            if span < 10 and i % (5 if span == 1 else 10) == 0: continue
            c = i * MM + rng.uniform(-.4, .4); q = Y if ax else X; v = np.clip(wide / 2 + .5 - np.abs(q - c), 0, 1) * k
            if ax: grid = np.maximum(grid, v[:, None])
            else: grid = np.maximum(grid, v[None, :])
grid[:int(6 * MM)] = 0; grid[-int(6 * MM):] = 0; grid[:, :int(6 * MM)] = 0; grid[:, -int(6 * MM):] = 0                       # the white margin
grid *= .62 + .5 * (1 - T)

# ---- the drawing; one unit is two squares, the origin low and a little left of the middle
OX, OY, U = 140 * MM, 180 * MM, 20 * MM; P = lambda x, y: (OX + x * U, OY - y * U)
def graph(f, x0, x1, hand, press, off=.006, marks=()):
    """drawn freehand through its points in two or three pulls that do not quite meet"""
    cuts = np.linspace(x0, x1, 4); wob = np.random.default_rng(int(abs(x0) * 100) + 3); k = wob.normal(0, off, 40)
    for a, b in zip(cuts, cuts[1:]):
        x = np.linspace(a - .02 * (b - a), b + .03 * (b - a), 26); y = f(x); s = np.interp(np.linspace(0, 6, 26), np.arange(7), wob.normal(0, off * 1.6, 7)); p = np.stack(P(x + s, y + s * .4), 1)
        hand.line(spline(p, 1.2), press * wob.uniform(.92, 1.05))
        if wob.random() < .75: hand.line(spline(p[3:-2] + wob.normal(0, 1.4, 2), 1.2), press * .62)                             # gone over a second time
    for x in marks: cx, cy = P(x, f(x)); s = 1.15 * MM; hand.line(spline([(cx - s, cy - s * .9), (cx + s, cy + s)], 1), press); hand.line(spline([(cx - s * .9, cy + s), (cx + s, cy - s)], 1), press)
pen, old = Hand(W, H, 4, 7.4, slant=.14), Hand(W, H, 8, 8.0, slant=.14)
for a, b in (((-5.55, 0), (6.15, .012)), ((0, -.42), (.008, 7.55))):                                                             # the axes, along a ruler
    p, q = np.array(P(*a)), np.array(P(*b)); pen.line(spline([p, q], 1.0), .96); pen.line(spline([p + (3, 1), q + (-40, 1.5) if a[1] == 0 else q + (1.5, 40)], 1.0), .7)
for tip, d in ((P(6.15, .012), (-1, 0)), (P(.008, 7.55), (0, 1))):
    d = np.array(d); n = np.array((-d[1], d[0]))
    for s in (-1, 1): pen.line(spline([np.array(tip), np.array(tip) + (d * 2.7 + n * s * 1.25) * MM], 1), .95)
for k in range(-5, 6):
    if k: x, y = P(k, 0); pen.line(spline([(x, y - 1.3 * MM), (x + 1, y + 1.3 * MM)], 1), .8); s = str(abs(k)); (k < 0) and pen.line(spline([(x - 2.6 * MM, y + 4.1 * MM), (x - 1.1 * MM, y + 4.0 * MM)], 1), .7); pen.write(s, x - .9 * MM, y + 5.6 * MM, 3.4 * MM, .8)
for k in range(1, 8): x, y = P(0, k); pen.line(spline([(x - 1.3 * MM, y), (x + 1.3 * MM, y + 1)], 1), .8); k % 2 == 0 and pen.write(str(k), x - 5.2 * MM, y + 1.7 * MM, 3.4 * MM, .8)
graph(lambda x: .5 * x * x, -3.72, 3.72, pen, .88, marks=(-3, -2, -1, 1, 2, 3))
graph(lambda x: x * x, -2.62, 2.62, pen, 1.02, marks=(-2, -1, 1, 2))
graph(lambda x: 2 * x * x, -1.86, 1.86, pen, .94, marks=(-1.5, -1, 1, 1.5))
graph(lambda x: (x - 3) ** 2, .42, 5.58, pen, .98, marks=(1, 2, 3, 4, 5))
graph(lambda x: 1.35 * x * x, -2.2, 2.2, old, 1.0, .02)                                                                          # the attempt that was rubbed out

def paren(x, y, s, side): pen.line(spline([(x + side * .16 * s, y - .98 * s), (x - side * .04 * s, y - .5 * s), (x + side * .16 * s, y + .12 * s)], 1), .95)
def label(x, y, text, size, press=1.0, up=None):
    x, y = P(x, y); s = size * MM; x = pen.write(text, x, y, s, press, drift=.008)
    if up: x = pen.write(up, x - .05 * s, y - .48 * s, s * .62, press)
    return x, y, s
x, y, s = label(-4.78, 7.06, "a = ", 5.0); pen.fraction("1", "2", x, y - .42 * s, s * .92)
label(-3.22, 7.24, "a = 1", 5.0); label(-2.04, 7.26, "a = 2", 5.0)
x, y = P(3.92, 7.06); s = 5.4 * MM; paren(x, y, s, 1); x = pen.write("x - 3", x + .16 * s, y, s); paren(x + .10 * s, y, s, -1); pen.write("2", x + .22 * s, y - .52 * s, s * .62)
label(-5.42, 5.42, "y = ax", 6.4, 1.05, "2"); label(-5.42, 4.72, "bigger a", 5.2, .95)
x, y = P(-5.38, 4.17); s = 5.2 * MM; pen.line(spline([(x, y - .28 * s), (x + 1.25 * s, y - .30 * s)], 1), .95); pen.line(spline([(x + .92 * s, y - .54 * s), (x + 1.27 * s, y - .30 * s), (x + .90 * s, y - .02 * s)], 1), .95); pen.write("narrower", x + 1.65 * s, y, s, .95)
label(5.95, -.24, "x", 4.6); label(.13, 7.42, "y", 4.6)

# ---- lead catches on the peaks of the sheet; the eraser takes most of it off and spreads the rest
lead = lambda a: np.clip((a * 1.42 - T * 1.12) * 1.9, 0, 1) * np.clip(a * 1.6, 0, 1); g1, g2 = lead(old.a), lead(pen.a); Q = 4; h, w = H // Q, W // Q
small = lambda a: np.asarray(Image.fromarray(np.float32(a)).resize((w, h), Image.BOX), np.float32); large = lambda a: np.asarray(Image.fromarray(np.float32(a)).resize((W, H), Image.BICUBIC), np.float32)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) * Q; rub = np.zeros((h, w), np.float32)
for s in (-1, 1):
    for k in range(20):
        t = .35 + 1.9 * k / 19; cx, cy = P(s * t, 1.35 * t * t); a = np.deg2rad(rng.normal(62 * s, 12)); l, b = rng.uniform(150, 280), rng.uniform(52, 84); u = (xx - cx) * np.cos(a) - (yy - cy) * np.sin(a); v = (xx - cx) * np.sin(a) + (yy - cy) * np.cos(a)
        rub = np.maximum(rub, np.clip((1 - np.abs(u) / l) * 4, 0, 1) * np.clip((1 - np.abs(v) / b) * 3, 0, 1) * rng.uniform(.8, 1))
def smear(a, dx, dy, n):
    s = np.zeros_like(a)
    for i in range(n): s += np.roll(a, (round(dy * i / n), round(dx * i / n)), (0, 1))
    return s / n
f = small(old.a) + .25 * small(pen.a); dirt = large((.5 * smear(f, 110 // Q, 170 // Q, 18) + .5 * smear(f, -110 // Q, -170 // Q, 18)) * rub); rub = np.clip(large(rub), 0, 1); left = 1 - rub * .90; keep = 1 - rub * .10

a = np.ones((H, W, 3), np.float32) * np.float32([.945, .948, .940]); a *= (1 - .02 * (T - .5))[..., None]; a *= 1 - (grid * (1 - .35 * rub))[..., None] * (1 - np.float32([.44, .68, .74])); a += (rub * .010)[..., None]; ink = np.float32([.19, .195, .215])
for m in (np.clip(g1 * left, 0, 1) * .95, np.clip(dirt * .5, 0, .3), g2 * keep * .95): a = a * (1 - m[..., None]) + ink * m[..., None]
m = np.clip(blur(large(smear(small(pen.a), 150 // Q, 40 // Q, 16)), 5) * .11, 0, .10); a = a * (1 - m[..., None]) + ink * m[..., None]             # where the side of the hand went over it
Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).save(f"{OUT}/graph.jpg", quality=94, subsampling=0)
press = 1 - np.clip(blur(np.maximum(old.a, pen.a * .85), 2.6), 0, 1); Image.fromarray(np.uint8(np.clip(press * .8 + .1 + (T - .5) * (.10 + .2 * rub), 0, 1) * 255)).save(f"{OUT}/graph-press.png")
