"""The rendered parts on two sheets: a large one for the reading room, a smaller one for the plates.
usage: atlas.py PARTS_DIR PX_PER_UNIT OUT_PREFIX  (writes OUT_PREFIX-large.webp, OUT_PREFIX.webp and OUT_PREFIX.json, whose
parts and ppu go into look/glass.js)"""
import json, sys
import numpy as np
from PIL import Image

src, P, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
man = json.load(open(src + "/parts.json"))["parts"]; GAP = 12; ims = []
for n, f in man.items():
    a = np.asarray(Image.open(f"{src}/{n}.png").convert("RGBA")).copy(); h, w = a.shape[:2]; a[..., 3] = np.where(a[..., 3] < 5, 0, a[..., 3])
    if n[:4] in ("good", "flaw", "fail", "bud"):      # its own stalk starts at the joint, not below it
        up = (f[3] * P - np.arange(h)) / P; x = np.abs(np.arange(w) / P + f[0]); ramp = np.clip((up + .10) / .20, 0, 1)[:, None]
        green = a[..., 1].astype(int) > a[..., 0]      # a limp petal may hang in front of the stalk, and stays whole
        a[..., 3] = np.where((x[None] < .09) & green, a[..., 3] * ramp, a[..., 3])
    ims.append((n, Image.fromarray(a, "RGBA")))
ims.sort(key=lambda x: -x[1].height); W, x, y, rh, pos = round(2180 * P / 320 / 4) * 4, 0, 0, 0, {}
for n, i in ims:
    if x + i.width + GAP > W: x, y, rh = 0, y + rh + GAP, 0
    pos[n] = (x, y); x += i.width + GAP; rh = max(rh, i.height)
H = (y + rh + 3) // 4 * 4; A = Image.new("RGBA", (W, H))
for n, i in ims: A.paste(i, pos[n])
A.save(out + "-large.webp", "WEBP", quality=88, alpha_quality=92, method=5); q = .55
A.resize((round(W * q), round(H * q)), Image.LANCZOS).save(out + ".webp", "WEBP", quality=88, alpha_quality=92, method=5)
json.dump({"ppu": P, "parts": {n: [*pos[n], i.width, i.height, round(-man[n][0] * P), round(man[n][3] * P)] for n, i in ims}}, open(out + ".json", "w")); print(W, H)
