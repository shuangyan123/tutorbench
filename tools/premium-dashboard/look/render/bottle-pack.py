"""Puts the pictures of bottle.py side by side as look/bottle.webp: empty, full, half full, each divided by the empty paper, so that the
page can lay them on its own (mix-blend-mode: multiply). Prints the measures look.css uses.
usage: python bottle-pack.py DIR OUT.webp      (needs opencv, numpy and Pillow)"""
import json, sys
import cv2, numpy as np
from PIL import Image
D, OUT = sys.argv[1:3]; m = json.load(open(D + "/bottle.json")); H = m["h"]
get = lambda k: cv2.imread(f"{D}/bottle-{k}.png", -1)[..., 2::-1].astype(float); paper = cv2.GaussianBlur(get("none"), (0, 0), 9)
y0, y1 = round(H * .075), round(H * .905); strip = []
for k in ("empty", "full", "half"):
    a = np.clip(get(k) / paper, 0, 1); far = np.clip((a.min(2) - .965) / .03, 0, 1)[..., None]; far = cv2.GaussianBlur(far, (0, 0), 3)      # what is almost paper is paper
    a = a if far.ndim == 3 else a * (1 - far[..., None]) + far[..., None]; strip.append(a[y0:y1])
Image.fromarray((np.hstack(strip) * 255 + .5).astype(np.uint8)).save(OUT, quality=88, method=6)
h = y1 - y0; at = lambda v: round((v * H - y0) / h * 100, 3)
print({"frame": [m["w"], h], "axis": round(m["axis"] * 100, 2), "radius": round(m["radius"] * 100, 2), "top": at(m["top"]), "floor": at(m["floor"]), "foot": at(m["foot"]), "face": round(m["face"] * H / h * 100, 3)})
