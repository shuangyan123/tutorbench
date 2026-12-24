# The envelope of the results page, from render to page: its paper lifted a little, and the shadow it
# throws on the page drawn from its own outline (soft and blue-violet like the page, close under the
# near edge and longer away from the lamp). With wax frames, crops them to the seal for the moving light.
# usage: python envelope_finish.py ENVELOPE.png OUT_DIR [WAX_DIR]
import sys, os, glob
import numpy as np
from PIL import Image, ImageFilter, ImageChops

src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert("RGBA")).astype(np.float32) / 255
lift = lambda rgb: np.clip(rgb ** 0.90 * 1.035, 0, 1)
# the envelope is what is opaque and not black: the renderer's own shadow is black at any opacity
body = ((im[..., 3] > 0.9) & (im[..., :3].max(-1) > 0.16)).astype(np.uint8) * 255
body = Image.fromarray(body).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
body = body.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
W, H = body.size
shadow = np.zeros((H, W), np.float32)
for dx, dy, blur, strength in ((3, 4, 3, 0.30), (12, 16, 14, 0.22), (34, 44, 46, 0.26)):
    s = ImageChops.offset(body, dx, dy).filter(ImageFilter.GaussianBlur(blur))
    shadow = 1 - (1 - shadow) * (1 - np.asarray(s, np.float32) / 255 * strength)
m = np.asarray(body, np.float32)[..., None] / 255
rgb = lift(im[..., :3]) * m + np.array([0.13, 0.14, 0.27], np.float32) * (1 - m)
a = m[..., 0] + shadow * (1 - m[..., 0])
page = Image.fromarray((np.dstack([rgb, a]) * 255 + 0.5).astype(np.uint8), "RGBA")
os.makedirs(out, exist_ok=True)
page.save(os.path.join(out, "envelope.webp"), quality=86, alpha_quality=90, method=6)
page.resize((W * 3 // 5, H * 3 // 5), Image.LANCZOS).save(os.path.join(out, "envelope-1200.webp"), quality=84, alpha_quality=88, method=6)
if len(sys.argv) > 3:
    os.makedirs(os.path.join(out, "wax"), exist_ok=True)
    # the sixteen lamps are nearer than the still's: bring them, as a set, to the still's ruby
    fs = sorted(glob.glob(os.path.join(sys.argv[3], "*.png")))
    box = (int(W * .42), int(H * .38), int(W * .58), int(H * .64))          # results.css, .rs-wax
    def wax(f):
        w = Image.open(f).convert("RGBA")
        return np.asarray(w.crop(box) if w.size == (W, H) else w).astype(np.float32) / 255
    own = im[box[1]:box[3], box[0]:box[2], :3]
    inside = wax(fs[0])[..., 3] > 0.99
    goal = np.median(own[inside], axis=0); have = np.median(np.stack([wax(f)[..., :3][inside] for f in fs]), axis=(0, 1))
    gamma = np.log(goal) / np.log(have)
    for k, f in enumerate(fs):
        p = wax(f)
        p = np.dstack([lift(p[..., :3] ** gamma), p[..., 3]])
        Image.fromarray((p * 255 + 0.5).astype(np.uint8), "RGBA").save(os.path.join(out, "wax", f"{k:02d}.webp"), quality=84, alpha_quality=88, method=6)
