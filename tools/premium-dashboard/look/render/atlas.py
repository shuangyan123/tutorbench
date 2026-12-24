"""The rendered parts on two sheets: the full one for the reading room, a smaller one for the plates.
usage: atlas.py PARTS_DIR PX_PER_UNIT LARGE.webp SMALL.webp TABLE.json"""
import json, sys
import numpy as np
from PIL import Image
src, P, large, small, js = sys.argv[1], int(sys.argv[2]), *sys.argv[3:6]
man = json.load(open(src + "/parts.json")); GAP = 12
STEM = ((.46, 1.10, 1.30), .68, .68, .96)

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def tint(c, lum, tone, k, g): return (c ** g) * (1 - k) + (lum ** g) * np.array(tone) * k
def grade(n, i):
    """glass that has to read at forty pixels: its greys take the glass's own colour, its darks open up"""
    a = np.asarray(i).astype(np.float32) / 255; c, al = np.clip(a[..., :3], 0, 1), a[..., 3:].copy()
    h, w = c.shape[:2]; up = (man[n][3] * P - np.arange(h))[:, None, None] / P      # units above the joint, row by row
    if n == "stem":   # one even stretch of the tube: a reflection that ends half way up would repeat at every joint
        rows = slice(int(h * .40), int(h * .85)); c = np.repeat(np.median(c[rows], 0, keepdims=True), h, 0); al = np.repeat(np.median(al[rows], 0, keepdims=True), h, 0)
    lum = (c * (.30, .59, .11)).sum(-1, keepdims=True)
    if n.startswith("leak"): tone, k, g, t = (1.55, .46, .44), .60, .80, .90
    elif n.startswith("leafx") or n == "bud": tone, k, g, t = (.90, .98, 1.22), .35, .80, .9
    elif n.startswith("leaf"): tone, k, g, t = (.42, 1.12, 1.30), .72, .64, .84
    elif n in ("stem", "node"): tone, k, g, t = STEM
    elif n == "fail": tone, k, g, t = (1.25, .74, .82), .22, .80, .96
    else: tone, k, g, t = (.62, .82, 1.85), .30, .70, .97
    out = tint(c, lum, tone, k, g)
    if n == "flawed": m = np.clip((np.arange(w) / P - .995) / .17, 0, 1)[None, :, None]; out = out * (1 - m) + (c ** g) * m
    if n in ("good", "flawed", "fail", "bud"):   # the head's stalk goes on from the stem in the stem's own colour, and only above the joint
        x = np.abs(np.arange(w) / P + man[n][0])[None, :, None]; far = {"fail": .60, "bud": .42}.get(n, .42)
        s = (1 - smooth(.10, far, up)) * (1 - smooth(.075, .10, x)); out = out * (1 - s) + tint(c, lum, STEM[0], STEM[1], STEM[2]) * s
        al = np.where(x < .11, al * np.clip(up * P + 1, 0, 1), al)
    return Image.fromarray((np.clip(np.concatenate([out, al * t], -1), 0, 1) * 255 + .5).astype(np.uint8), "RGBA")

ims = sorted(((n, grade(n, Image.open(f"{src}/{n}.png").convert("RGBA"))) for n in man), key=lambda x: -x[1].height)
W, x, y, rh, pos = round(1200 / 176 * P / 4) * 4, 0, 0, 0, {}
for n, i in ims:
    if x + i.width + GAP > W: x, y, rh = 0, y + rh + GAP, 0
    pos[n] = (x, y); x += i.width + GAP; rh = max(rh, i.height)
H = (y + rh + 3) // 4 * 4; a = Image.new("RGBA", (W, H))
for n, i in ims: a.paste(i, pos[n])
a.save(large, "WEBP", quality=88, alpha_quality=92, method=6)
q = .55
if small != "-": a.resize((round(W * q), round(H * q)), Image.LANCZOS).save(small, "WEBP", quality=88, alpha_quality=92, method=6)
json.dump({n: [*pos[n], i.width, i.height, round(-man[n][0] * P), round(man[n][3] * P)] for n, i in ims}, open(js, "w"))   # x, y, w, h, and where the joint stands
print(W, H, [round(W * q), round(H * q)])
