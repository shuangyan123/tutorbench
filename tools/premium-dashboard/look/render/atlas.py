"""The rendered parts on two sheets: a large one for the reading room, a smaller one for the plates.
usage: KIND=shirley atlas.py PARTS_DIR STYLE PX_PER_UNIT OUT_PREFIX  (writes OUT_PREFIX-large.webp, OUT_PREFIX.webp and OUT_PREFIX.json,
whose parts, ppu and tips go into look/glass.js)"""
import json, os, sys
import numpy as np
from PIL import Image

# Glass is rendered on the colour of the page; cut() turns it into a clear picture that looks the same on that colour.
PAGE = np.array((.840, .872, .945), np.float32)
def cut(im, style):
    a = np.asarray(im.convert("RGBA")).astype(np.float32) / 255
    if style == "wax":
        b = np.asarray(im.convert("RGBA")).copy(); b[..., 3] = np.where(b[..., 3] < 5, 0, b[..., 3]); return Image.fromarray(b, "RGBA")
    I = a[..., :3]
    al = np.maximum(1 - (I / PAGE).min(-1), ((I - PAGE) / (1 - PAGE)).max(-1)); al = np.clip((al - .018) / .982, 0, 1); al[:3] = al[-3:] = 0; al[:, :3] = al[:, -3:] = 0      # no veil of noise, no frame
    C = np.clip(I - PAGE * (1 - al[..., None]), 0, 1); C = np.where(al[..., None] > 0, C / np.maximum(al[..., None], 1e-4), 0)
    return Image.fromarray((np.clip(np.concatenate([C, al[..., None]], -1), 0, 1) * 255 + .5).astype(np.uint8), "RGBA")

src, style, P, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
j = json.load(open(src + "/parts.json")); man = j["parts"]; GAP = 12; ims = []
for n, f in man.items():
    i = cut(Image.open(f"{src}/{n}.png"), style); a = np.asarray(i).copy(); h, w = a.shape[:2]
    if n == "stem" and os.environ.get("KIND") != "shirley": a = np.repeat(np.median(a[int(h * .3):int(h * .8)], 0, keepdims=True), h, 0).astype(np.uint8)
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
json.dump({"ppu": P, "parts": {n: [*pos[n], i.width, i.height, round(-man[n][0] * P), round(man[n][3] * P)] for n, i in ims}, "tip": j["tip"]}, open(out + ".json", "w")); print(W, H)
