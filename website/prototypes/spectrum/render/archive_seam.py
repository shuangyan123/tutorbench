# Teachometry Archive: the photographed paper on the picture cards is laid twice, and where the two sheets meet its grain
# is smeared: a faint band across the middle of every upright card. Here the band takes the grain of the paper beside it;
# the card's own light, the core and its shadow stay as they are. Run once, after archive_webp.py.
#
# usage: python3 archive_seam.py ASSET_DIR      (Pillow, numpy)
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter


def blur(a, sigma):
    """a Gaussian, along both axes"""
    r = int(3 * sigma + 1); g = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2); g /= g.sum()
    for axis in (0, 1):
        a = np.moveaxis(a, axis, 0); padded = np.pad(a, ((r, r), (0, 0)), "edge")
        a = np.moveaxis(sum(v * padded[i:i + len(a)] for i, v in enumerate(g)), 0, axis)
    return a


for path in sorted(glob.glob(os.path.join(sys.argv[1], "card-pic-*-tall*.webp"))):
    im = Image.open(path).convert("RGBA"); a = np.asarray(im).astype(np.float32); k = im.width / 864
    rgb, solid = a[..., :3], a[..., 3] > 250
    lum = rgb.mean(axis=2)
    paper = solid & (np.asarray(Image.fromarray(np.uint8((lum < 168) | ~solid) * 255).filter(ImageFilter.MaxFilter(max(3, int(9 * k) | 1)))) == 0)      # neither core nor deep shadow nor edge
    w = paper.astype(np.float32); norm = np.maximum(blur(w, 5 * k), 1e-3)
    low = np.stack([blur(rgb[..., c] * w, 5 * k) / norm for c in range(3)], axis=2)      # the light, without the grain
    grain = np.where(paper[..., None], rgb - low, 0)
    y = np.arange(im.height)[:, None] / k
    band = np.clip((y - 536) / 10, 0, 1) * np.clip((634 - y) / 10, 0, 1)
    out = rgb.copy(); left = np.broadcast_to(band, lum.shape) * w
    for shift in (118, -118, 236, -236):                                                              # rows of clean paper, above or below
        d = int(round(shift * k)); g = np.roll(grain, d, axis=0); there = np.roll(paper, d, axis=0)
        take = (left > 0) & there
        out[take] = (out + (low + g - rgb) * left[..., None])[take]; left = np.where(take, 0, left)
    res = np.dstack([np.clip(out, 0, 255), a[..., 3]]).astype(np.uint8)
    Image.fromarray(res, "RGBA").save(path, "WEBP", quality=84 if k == 1 else 88, method=6)
    print(os.path.basename(path), im.size, f"{100 * (np.broadcast_to(band, lum.shape) * w > 0).mean():.1f} % of the card")
