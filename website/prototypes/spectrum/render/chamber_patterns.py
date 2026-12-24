"""Draws the insides of the glass: slices of millefiori cane, filigree discs and veined petals.
Each picture is the colour light has after passing through the piece (linear, 0..1); chamber.py
takes the square root, because light crosses two faces. usage: python chamber_patterns.py OUTDIR"""
import sys, os, math
import numpy as np
from PIL import Image
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
S, SS = 512, 2
n = S * SS
yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
x = (xx + .5) / n * 2 - 1; y = 1 - (yy + .5) / n * 2
x0, y0 = x, y
x = x0 + .014 * np.sin(5.1 * y0 + .7) + .009 * np.sin(11.3 * x0 + 3 * y0) + .005 * np.sin(23 * y0 - 9 * x0)
y = y0 + .014 * np.sin(4.3 * x0 + 2.1) + .009 * np.sin(12.7 * y0 - 4 * x0) + .005 * np.sin(21 * x0 + 7 * y0)
r = np.hypot(x, y); a = np.arctan2(y, x)
C = dict(ice=(.93, .98, 1), aqua=(.58, .92, .95), peri=(.52, .60, 1), indigo=(.10, .13, .55), sea=(.16, .70, .68), teal=(.03, .34, .42), deep=(.015, .13, .27), mint=(.62, .93, .78),
         coral=(1, .34, .27), rose=(1, .60, .60), blush=(1, .82, .80), honey=(1, .70, .22), milk=(.86, .88, .95), lilac=(.72, .74, 1), night=(.06, .07, .26))
aa = 5.5 / n * SS
def step(d): return np.clip(d / aa + .5, 0, 1)[..., None]           # 1 where d > 0
def over(im, mask, c): return im * (1 - mask) + np.array(C[c], np.float32) * mask
def base(c): return np.ones((n, n, 3), np.float32) * np.array(C[c], np.float32)
def save(im, name):
    im = im.reshape(S, SS, S, SS, 3).mean(axis=(1, 3))
    Image.fromarray((np.clip(im, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)).save(f"{out}/{name}.png")
def star(k, ro, ri, rot=0, soft=1.0):       # signed: >0 inside a k-pointed star
    t = np.mod((a + rot) * k / math.pi, 2); t = np.minimum(t, 2 - t)
    return (ro * (1 - t ** soft) + ri * t ** soft) - r
def dots(k, rad, size, rot=0):
    t = np.mod((a + rot) * k / (2 * math.pi) + .5, 1) - .5
    ang = t * 2 * math.pi / k
    return size - np.hypot(r * np.cos(ang) - rad, r * np.sin(ang))
def petals(k, ro, w, rot=0):                # a flower: k rounded petals out to ro
    t = np.abs(np.mod((a + rot) * k / (2 * math.pi) + .5, 1) - .5) * 2 * math.pi / k
    u = np.clip(r / ro, 0, 1)
    return np.where(r < ro, w * np.sqrt(np.clip(np.sin(np.pi * u ** .8), 0, 1)) - r * np.sin(np.minimum(t, 1.4)), -1)

def murrine(i, k, cols, kind):
    rim, ring, ground, flower, core = cols
    im = base(rim)
    im = over(im, step(.90 - r), ring); im = over(im, step(.83 - r), ground)
    if kind == 0:      # a flower in a ring of seeds
        im = over(im, step(dots(k * 3, .72, .040)), "milk")
        im = over(im, step(petals(k, .62, .15)), flower); im = over(im, step(petals(k, .50, .055)), "blush")
        im = over(im, step(.13 - r), core); im = over(im, step(.06 - r), "milk")
    elif kind == 1:    # a star inside a star
        im = over(im, step(star(k, .78, .40)), "milk"); im = over(im, step(star(k, .72, .36)), flower)
        im = over(im, step(star(k, .46, .22, math.pi / k)), core); im = over(im, step(.10 - r), "milk")
        im = over(im, step(dots(k, .70, .035, math.pi / k)), core)
    elif kind == 2:    # rays
        t = np.mod(a * k * 2 / math.pi, 2)
        im = over(im, step(.76 - r) * step((t - 1) * r * .25), flower); im = over(im, step(.40 - r), "milk"); im = over(im, step(.35 - r), ground)
        im = over(im, step(petals(k, .30, .075)), core); im = over(im, step(.05 - r), "milk")
    else:              # a rosette of canes
        for ring_r, cnt, sz, c in ((.66, k * 2, .115, flower), (.40, k, .13, core), (0, 1, .16, flower)):
            d = dots(cnt, ring_r, sz) if ring_r else sz - r
            im = over(im, step(d), "milk"); im = over(im, step(d - .022), c); im = over(im, step(d - sz * .62), "milk")
    save(im, f"mur{i}")
sets = [("ice", "teal", "sea", "blush", "honey"), ("aqua", "milk", "deep", "aqua", "coral"), ("mint", "teal", "teal", "mint", "honey"),
        ("ice", "coral", "blush", "coral", "teal"), ("aqua", "ice", "sea", "ice", "coral"), ("ice", "honey", "deep", "lilac", "honey"),
        ("mint", "ice", "indigo", "peri", "rose"), ("blush", "coral", "ice", "sea", "coral"), ("ice", "aqua", "teal", "rose", "blush"),
        ("aqua", "deep", "aqua", "deep", "honey"), ("ice", "sea", "lilac", "indigo", "aqua"), ("mint", "honey", "sea", "blush", "coral")]
for i, c in enumerate(sets): murrine(i, (6, 8, 7, 9, 5, 12, 8, 6, 10, 8, 6, 7)[i], c, i % 4)

def filigree(i, turns, k, ground, thread, second):   # reticello: two sets of threads wound against each other
    im = base(ground)
    for sgn, c, w in ((1, thread, .012), (-1, second, .008)):
        ph = np.mod((a * k + sgn * r ** .9 * turns * 2 * math.pi) / (2 * math.pi), 1); d = (.5 - np.abs(ph - .5)) * 2 * math.pi / k * np.maximum(r, .02)
        d /= np.sqrt(1 + (turns * 2 * math.pi / k * r) ** 2)
        im = over(im, step(w - d) * step(r - .10), c)
    im = over(im, step(.10 - r), thread); im = over(im, step(.055 - r), ground)
    im = over(im, step(r - .90), second)
    save(im, f"fil{i}")
for i, p in enumerate([(1.1, 18, "ice", "milk", "honey"), (.8, 14, "aqua", "ice", "teal"), (1.5, 24, "ice", "sea", "milk"), (.9, 20, "blush", "coral", "milk"),
                       (1.3, 16, "deep", "aqua", "honey"), (.7, 28, "mint", "teal", "ice")]): filigree(i, *p)

def petal(i, foot, tip, vein):   # u runs from the foot (-1) to the tip (+1); chamber.py cuts the outline
    u = np.clip((y + 1) / 2, 0, 1)
    im = np.array(C[foot], np.float32) * (1 - u[..., None]) ** 1.3 + np.array(C[tip], np.float32) * (1 - (1 - u[..., None]) ** 1.3)
    side = np.abs(x)
    d = np.minimum(side, 1)
    im = over(im, step(.010 * (1.2 - u) - d) * .8, vein)
    ph = np.mod((y - side * .95) * 5.5, 1); w = np.abs(ph - .5) / 5.5
    im = over(im, step(.0052 - w) * step(.62 - side) * .55, vein)
    streak = np.sin(x * 23 + np.sin(y * 3 + i) * 2) * .5 + .5
    im *= (1 - .10 * streak)[..., None]
    save(im, f"pet{i}")
for i, p in enumerate([("teal", "aqua", "ice"), ("sea", "ice", "teal"), ("coral", "blush", "milk"), ("deep", "sea", "aqua"), ("aqua", "mint", "milk"), ("honey", "blush", "milk"),
                       ("peri", "ice", "indigo"), ("rose", "ice", "coral")]): petal(i, *p)
