# The printed sheet and the printed dial of "Are We Seeking Truth, or Trying to Prove Ourselves Right?".
# A country that does not exist, drawn the way survey sheets are: contours from a real height field, woods, a beck and
# two tarns, tracks, a grid, names. OUT_DIR/map.jpg (62 x 62 cm), map-folds.png (where the sheet was folded), dial.png
# usage: python3 map_texture.py OUT_DIR [FONT_DIR]      FONT_DIR: LiberationSerif-Italic, -Regular, LiberationSans-Regular
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = sys.argv[1]; F = sys.argv[2] if len(sys.argv) > 2 else "/usr/share/fonts/truetype/liberation"; os.makedirs(OUT, exist_ok=True)
S = 6000; rng = np.random.default_rng(21); font = lambda n, s: ImageFont.truetype(f"{F}/{n}.ttf", s)
SERIF, ITAL, SANS = "LiberationSerif-Regular", "LiberationSerif-Italic", "LiberationSans-Regular"
up = lambda a, s=S: np.asarray(Image.fromarray(np.float32(a)).resize((s, s), Image.BICUBIC), np.float32)


def field(sizes, seed, n=1500):
    g = np.random.default_rng(seed); out = np.zeros((n, n), np.float32)
    for s, k in sizes: out += k * up(g.standard_normal((s + 3, s + 3)), n)
    return out


# ---- the land, worked out at a quarter of the size: ridges, then worn into valleys
n = 1500; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
warp = field([(4, .05), (9, .02)], 3), field([(4, .05), (9, .02)], 4)
pick = lambda f: f[np.clip((yy + warp[0]) * n, 0, n - 1).astype(int), np.clip((xx + warp[1]) * n, 0, n - 1).astype(int)]
h = pick(1 - np.abs(field([(4, .55), (8, .22)], 5))) * 150 + field([(3, 60), (6, 26), (14, 9), (30, 3.2), (60, 1.1)], 6)
beck = .50 + .16 * np.sin(yy * 5.2 + .7) + .05 * np.sin(yy * 13); h -= 85 * np.exp(-((xx - beck) / .055) ** 2) + 40 * np.exp(-((xx - beck) / .16) ** 2)
h = up(np.asarray(Image.fromarray(h).resize((n // 6, n // 6), Image.BOX), np.float32), n); h = 210 + (h - h.min()) * .85
H = up(h); gy, gx = np.gradient(H); slope = np.hypot(gx, gy) + 1e-6
img = np.ones((S, S, 3), np.float32) * np.float32([.965, .965, .955])
lay = lambda m, c, k=1.0: img.__imul__(1 - (np.clip(m, 0, 1) * k)[..., None] * (1 - np.float32(c)))            # inks print over each other
# woods: on the valley sides, with a clean edge, and little trees
wd = up(field([(7, 1), (16, .5), (40, .22)], 11)) - .003 * np.abs(H - 330); edge = np.clip((wd - .62) * 40, 0, 1); lay(edge, (.80, .90, .74))
moor = np.clip((H - 455) / 18, 0, 1); lay(moor, (.965, .925, .85), .7)
shade = np.clip(.5 + (gx * .7 + gy * .7) * 9, 0, 1); lay(np.clip(shade - .5, 0, 1), (.70, .72, .80), .55)
# contours every 5 m, each fifth one heavier
for step, w, k in ((5.0, 1.25, .62), (25.0, 2.6, .85)):
    lv = H / step; d = np.abs(lv - np.round(lv)) / (slope / step); lay(np.clip(w - d + .5, 0, 1), (.80, .56, .40), k)
# water
bx = up(beck.astype(np.float32)) * S; X = np.arange(S, dtype=np.float32)[None, :]; Y = np.arange(S, dtype=np.float32)[:, None]
sl = np.abs(np.gradient(bx, axis=0)); river = np.abs(X - bx) / np.sqrt(1 + sl ** 2); lay(np.clip(7 - river, 0, 1), (.45, .66, .86))
for cx, cy, r, sq in ((.285, .30, .034, 1.5), (.76, .66, .042, .75)):
    a = np.arctan2(Y / S - cy, X / S - cx); rr = r * (1 + .22 * np.sin(2 * a + 1) + .10 * np.sin(5 * a + cx * 9)); d = np.hypot((X / S - cx) / sq ** .5, (Y / S - cy) * sq ** .5) - rr
    img[d < 0] = np.float32([.80, .895, .965]); lay(np.clip(3.2 - np.abs(d) * S, 0, 1), (.36, .58, .80))
im = Image.fromarray(np.uint8(np.clip(img, 0, 1) * 255)); d = ImageDraw.Draw(im)
for _ in range(1500):                                                                                        # trees
    x, y = rng.integers(40, S - 40, 2)
    if edge[y, x] > .9: s = 11; d.line([(x, y + s), (x, y + 3)], fill=(110, 150, 104), width=3); d.arc([x - 9, y - 13, x + 9, y + 5], 150, 30, fill=(110, 150, 104), width=3)
def curve(pts, k=60):
    p = np.array(pts, float) * S; q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); t = np.linspace(0, 1, k, endpoint=False)[:, None]; o = []
    for a, b, c, e in zip(q, q[1:], q[2:], q[3:]): o.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t ** 2 + (3 * b - a - 3 * c + e) * t ** 3))
    return np.vstack(o)
road = curve([(-.02, .815), (.16, .80), (.30, .735), (.44, .72), (.60, .765), (.80, .74), (1.02, .79)]); lane = curve([(.44, .72), (.47, .60), (.42, .47), (.45, .33), (.40, .16), (.43, -.02)]); path = curve([(.60, .765), (.66, .60), (.62, .45), (.70, .30), (.86, .24), (1.02, .20)])
for c, w, ink, fill in ((road, 26, (120, 104, 98), (246, 214, 132)), (lane, 18, (130, 116, 108), (255, 255, 250))):
    p = [tuple(q) for q in c]; d.line(p, fill=ink, width=w, joint="curve"); d.line(p, fill=fill, width=w - 9, joint="curve")
for i in range(0, len(path) - 3, 5): d.line([tuple(q) for q in path[i:i + 3]], fill=(150, 62, 56), width=6)
for x, y, w, l, t in [(.475, .742, 34, 20, .2), (.455, .752, 22, 22, .2), (.49, .755, 26, 16, .5), (.425, .738, 40, 18, -.1), (.447, .690, 24, 18, .8), (.412, .455, 34, 18, .4), (.402, .465, 20, 20, .4), (.835, .752, 30, 20, 0), (.175, .815, 32, 18, .1)]:
    c, s = math.cos(t), math.sin(t); d.polygon([(x * S + u * c - v * s, y * S + u * s + v * c) for u, v in ((-w, -l), (w, -l), (w, l), (-w, l))], fill=(96, 88, 92))
G = 8
for k in range(1, G):
    p = round(k * S / G); d.line([(p, 0), (p, S)], fill=(128, 168, 208), width=4); d.line([(0, p), (S, p)], fill=(128, 168, 208), width=4)
    for q in range(G): d.text((p + 14, q * S / G + S / G / 2), str(40 + k), fill=(96, 140, 190), font=font(SANS, 54)); d.text((q * S / G + S / G / 2, p - 66), str(88 - k), fill=(96, 140, 190), font=font(SANS, 54))
def name(t, x, y, s, fill, f=ITAL, gap=0, turn=0):
    ft = font(f, s); w = int(sum(ft.getlength(c) + gap for c in t)) + 40; L = Image.new("L", (w, int(s * 1.7)), 0); dd = ImageDraw.Draw(L); px = 20
    for c in t: dd.text((px, s * .2), c, font=ft, fill=255); px += ft.getlength(c) + gap
    L = L.rotate(turn, expand=True, resample=Image.BICUBIC); im.paste(Image.new("RGB", L.size, fill), (int(x * S - L.width / 2), int(y * S - L.height / 2)), L)
K = (52, 50, 58); B = (58, 112, 168)
for t in (("HIGH MOOR", .80, .43, 120, K, SERIF, 46, 6), ("Long Tarn", .285, .365, 92, B), ("Hollin Tarn", .765, .725, 92, B), ("Oxley Beck", .575, .30, 84, B, ITAL, 12, 78), ("Hollin Wood", .23, .56, 100, (78, 112, 74), ITAL, 14, -8), ("Stonegarth", .43, .795, 118, K, SERIF, 6), ("Beck Farm", .355, .452, 76, K, SERIF),
          ("Raven Edge", .66, .14, 100, K, ITAL, 16, -14), ("Low Pasture", .15, .70, 84, K), ("Fell Side", .64, .555, 84, K), ("Old Quarry", .90, .585, 74, K), ("Mossdale", .14, .17, 110, K, SERIF, 30), ("Kell Bridge", .545, .698, 70, K, SERIF), ("NORTH FELL", .30, .075, 110, K, SERIF, 50, 3)): name(*t)
for x, y in ((.70, .20), (.86, .36), (.20, .44), (.60, .40), (.33, .22), (.555, .62), (.93, .50), (.12, .30), (.68, .88), (.30, .90)):
    v = int(H[int(y * S), int(x * S)]); d.ellipse([x * S - 9, y * S - 9, x * S + 9, y * S + 9], fill=(70, 60, 56)); d.text((x * S + 20, y * S - 30), str(v), fill=(70, 60, 56), font=font(SANS, 56))
ax, ay = .52 * S, .36 * S                                                                                    # north, printed plainly: it does not move
halo = Image.new("L", (S, S), 0); hd = ImageDraw.Draw(halo); hd.ellipse([ax - 260, ay - 660, ax + 260, ay + 150], fill=235); halo = halo.filter(ImageFilter.GaussianBlur(46)); im.paste(Image.new("RGB", (S, S), (247, 247, 244)), (0, 0), halo); d = ImageDraw.Draw(im)
d.polygon([(ax, ay - 400), (ax - 84, ay + 60), (ax, ay - 34)], fill=(34, 36, 46)); d.polygon([(ax, ay - 400), (ax, ay - 34), (ax + 84, ay + 60)], fill=(247, 247, 244), outline=(34, 36, 46), width=7)
ft = font(SERIF, 190); w = ft.getlength("N"); d.text((ax - w / 2, ay - 640), "N", fill=(34, 36, 46), font=ft)
a = np.asarray(im, np.float32) / 255
# printed in dots, on paper that has been in a pocket: ink gone along the folds, corners soft, a little grey from hands
u = np.arange(S, dtype=np.float32) / S; rough = up(field([(60, .5), (200, .5), (500, .5)], 31)); fold = np.zeros((S, S), np.float32)
for p in (.25, .5, .75): fold = np.maximum(fold, np.exp(-((u[None, :] - p + rough * .0005) / .0011) ** 2)); fold = np.maximum(fold, np.exp(-((u[:, None] - p + rough * .0005) / .0011) ** 2))
near = np.zeros((S, S), np.float32)
for p in (.25, .5, .75):
    for q in (.25, .5, .75): near = np.maximum(near, np.exp(-(np.hypot(u[None, :] - p, u[:, None] - q) / .010) ** 2))
loss = np.clip(fold * (.45 + .9 * np.clip(rough + .4, 0, 1)) + near * np.clip(rough + .55, 0, 1), 0, 1)[..., None]; a = a * (1 - loss * .85) + np.float32([.93, .925, .91]) * loss * .85
hands = up(field([(5, .6), (11, .4), (40, .25)], 41)); a *= (1 - np.clip(hands * .035, 0, .09))[..., None]; a += rng.normal(0, .010, (S, S))[..., None]
Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).save(f"{OUT}/map.jpg", quality=94, subsampling=0); Image.fromarray(np.uint8(np.clip(.5 + .16 * rough - .35 * loss[..., 0], 0, 1) * 255)).save(f"{OUT}/map-folds.png")

# ---- the dial: enamelled white, the rose engraved, degrees round the rim
D = 3000; im = Image.new("RGB", (D, D), (240, 240, 236)); d = ImageDraw.Draw(im); c = D / 2; K = (28, 29, 34); at = lambda deg, r: (c + r * c * math.sin(math.radians(deg)), c - r * c * math.cos(math.radians(deg)))
for r, w in ((.965, 9), (.90, 4), (.62, 4), (.60, 9)): d.ellipse([c - r * c, c - r * c, c + r * c, c + r * c], outline=K, width=w)
for g in range(0, 360): d.line([at(g, .90 - (.075 if g % 10 == 0 else .052 if g % 5 == 0 else .032)), at(g, .90)], fill=K, width=9 if g % 10 == 0 else 4)
def turned(t, g, r, s, fill, f): L = Image.new("L", (s * 3, s * 3), 0); ImageDraw.Draw(L).text((s * 1.5, s * 1.5), t, font=font(f, s), fill=255, anchor="mm"); L = L.rotate(-g, resample=Image.BICUBIC); x, y = at(g, r); im.paste(Image.new("RGB", L.size, fill), (int(x - L.width / 2), int(y - L.height / 2)), L)
for g in range(0, 360, 30): turned(str(g), g, .765, 78, K, SANS)
for g in (1, 3, 5, 7, 0, 2, 4, 6):  # the rose
    t = g * 45; L = .56 if g % 2 == 0 else .36; w = .085 if g % 2 == 0 else .055
    d.polygon([at(t, L), at(t - 45, w * 1.35), (c, c)], fill=(150, 154, 164)); d.polygon([at(t, L), at(t + 45, w * 1.35), (c, c)], fill=(72, 77, 92)); d.line([at(t - 45, w * 1.35), at(t, L), at(t + 45, w * 1.35)], fill=K, width=4)
for g, t in ((0, "N"), (90, "E"), (180, "S"), (270, "W")): x, y = at(g, .47 if t in "NS" else .46); d.ellipse([x - 118, y - 118, x + 118, y + 118], fill=(240, 240, 236)); turned(t, g if t != "S" else 180, .465, 210, (176, 32, 30) if t == "N" else K, SERIF)
a = np.asarray(im, np.float32) / 255; age = np.asarray(Image.fromarray(field([(6, .5), (30, .4), (120, .3)], 51)).resize((D, D), Image.BICUBIC), np.float32); r = np.hypot(np.arange(D)[None, :] - c, np.arange(D)[:, None] - c) / c
a *= (1 - np.clip(.05 * age + .16 * np.clip(r - .8, 0, 1), 0, .2))[..., None] * np.float32([1, .992, .965]); Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).save(f"{OUT}/dial.png")
