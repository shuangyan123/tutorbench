"""The rendered parts on two sheets: a large one for the reading room, a smaller one for the plates.
usage: atlas.py PARTS_DIR PX_PER_UNIT OUT_PREFIX  (writes OUT_PREFIX-large.webp, OUT_PREFIX.webp and OUT_PREFIX.json, whose
parts and ppu go into look/glass.js; needs numpy, pillow and opencv)"""
import json, sys
import cv2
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
    # hairs of the stalk that was faded out would be left hanging in the air
    k, lab, st, _ = cv2.connectedComponentsWithStats((a[..., 3] > 0).astype(np.uint8), connectivity=8)
    if n[:4] not in ("leaf", "leak"): a[..., 3] = np.where(np.isin(lab, [i for i in range(1, k) if st[i, 4] < 260]), 0, a[..., 3])
    # only what the picture holds goes on the sheet; the stem keeps its whole length, it is laid end to end
    ax, ay = round(-f[0] * P), round(f[3] * P)
    if n != "stem": ys, xs = np.where(a[..., 3] > 0); x0, y0 = max(0, xs.min() - 2), max(0, ys.min() - 2); a = a[y0:ys.max() + 3, x0:xs.max() + 3]; ax, ay = int(ax - x0), int(ay - y0)
    ims.append((n, Image.fromarray(a.copy(), "RGBA"), ax, ay))
ims.sort(key=lambda x: -x[1].height); W, x, y, rh, pos = round(2180 * P / 320 / 4) * 4, 0, 0, 0, {}
for n, i, _, _ in ims:
    if x + i.width + GAP > W: x, y, rh = 0, y + rh + GAP, 0
    pos[n] = (x, y); x += i.width + GAP; rh = max(rh, i.height)
H = (y + rh + 3) // 4 * 4; A = Image.new("RGBA", (W, H))
for n, i, _, _ in ims: A.paste(i, pos[n])
A.save(out + "-large.webp", "WEBP", quality=84, alpha_quality=84, method=5); q = .55
A.resize((round(W * q), round(H * q)), Image.LANCZOS).save(out + ".webp", "WEBP", quality=84, alpha_quality=84, method=5)
json.dump({"ppu": P, "parts": {n: [*pos[n], i.width, i.height, ax, ay] for n, i, ax, ay in ims}}, open(out + ".json", "w")); print(W, H)
