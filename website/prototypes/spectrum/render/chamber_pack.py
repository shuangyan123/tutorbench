"""EXR passes from chamber.py -> the pictures the cover loads.
usage: python chamber_pack.py EXRDIR OUTDIR SIZE QUALITY [LAYER ...]
X.webp       the tint, sRGB of value/1.35 (room for the sparkle on the facets)
X-bend.webp  lossless, two thirds the size: red and green = how far light was bent (signed square root of offset/0.25),
             blue = how much light the piece gives itself"""
import sys, os, numpy as np, bpy
from PIL import Image
src, out, size, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True)
def load(p):
    im = bpy.data.images.load(os.path.abspath(p)); im.colorspace_settings.name = "Non-Color"; w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1, :, :3].copy()
def srgb(x): return np.where(x <= .0031308, 12.92 * x, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
def fit(a, n): return np.stack([np.asarray(Image.fromarray(a[..., i]).resize((n, n), Image.BOX)) for i in range(a.shape[2])], -1) if a.shape[0] != n else a
for l in sys.argv[5:] or ("back", "mid", "front"):
    t = fit(np.clip(load(f"{src}/{l}-tint.exr") / 1.35, 0, 1), size)        # averaged as light, not as sRGB
    Image.fromarray((srgb(t) * 255 + .5).astype(np.uint8)).save(f"{out}/{l}.webp", quality=q, method=6, use_sharp_yuv=True)
    if l == "back": continue
    b = load(f"{src}/{l}-bend.exr"); n = b.shape[0]; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    pos = np.stack([(xx + .5) / n * 2 - 1, 1 - (yy + .5) / n * 2], -1); w = b[..., 2:3]
    d = np.where(w > .02, (b[..., :2] / np.maximum(w, .02) - .5) * 4 - pos, 0); d = np.clip(d, -.25, .25); d[np.abs(d) < 8e-4] = 0
    own = np.clip(load(f"{src}/{l}-own.exr")[..., :1], 0, 1); m = size * 2 // 3
    d = fit(d.astype(np.float32), m); own = fit(own, m); d[np.abs(d) < 8e-4] = 0
    e = np.round(np.sign(d) * np.sqrt(np.abs(d) / .25) * 63) / 63 * .5 + .5   # seven bits are plenty, and pack much smaller
    Image.fromarray((np.concatenate([e, np.round(own * 15) / 15], -1) * 255 + .5).astype(np.uint8)).save(f"{out}/{l}-bend.webp", lossless=True, method=6)
print({f: os.path.getsize(f"{out}/{f}") // 1024 for f in sorted(os.listdir(out))})
