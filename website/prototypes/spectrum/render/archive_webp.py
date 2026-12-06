# Teachometry Archive: turn archive_parts.py's PNGs into the WebPs the page uses.
#   ledge.png      crop the bleed off both ends (so the strip repeats without a seam), lighten its shadow,
#                  and drop the faint shading the renderer leaves on the wall above it
#   card-*.png     lighten the card's shadow on the wall to match; and card-*-bare.webp without any shadow
#   face-*.png     the picture sides, without shadow: the ring of cards that opens the shelf is in the air
#   layer-*.png    straight conversion
#   marker.png     lifted towards white: the ash bed must read paler than every rock, chalk included
#
# usage: python3 archive_webp.py OUT_DIR ASSET_DIR      (Pillow, numpy)
import glob, json, os, sys
import numpy as np
from PIL import Image

OUT, ASSETS = sys.argv[1], sys.argv[2]
SHADOW = 0.55          # the renderer's catcher shadows are darker than a wall lit from a room would be
FLOOR = 14             # and it leaves a faint veil on the whole wall, which goes
fr = json.load(open(os.path.join(OUT, "frames.json")))


def soften(a, reach=8):
    rgb, al = a[..., :3].astype(np.int32), a[..., 3].astype(np.float32)
    shadow = (rgb.max(axis=2) < 20) & (al < 250)   # catcher pixels are black and never opaque
    # full strength where the shadow meets the object, easing to SHADOW over `reach` pixels
    near = al >= 250; dist = np.full(al.shape, reach, np.float32)
    for i in range(reach):
        dist[near & (dist == reach)] = i
        g = near.copy()
        g[1:] |= near[:-1]; g[:-1] |= near[1:]; g[:, 1:] |= near[:, :-1]; g[:, :-1] |= near[:, 1:]
        near = g
    k = SHADOW + (1 - SHADOW) * (1 - dist / reach)
    al[shadow] *= k[shadow]
    # the faint shading the catcher records far from anything would end in a hard line at the picture's edge
    al[shadow] = np.maximum(0, al[shadow] - FLOOR) * 255 / (255 - FLOOR)
    a[..., 3] = np.clip(al, 0, 255).astype(np.uint8)
    return a, shadow


def save(a, name, q):
    Image.fromarray(a, "RGBA").save(os.path.join(ASSETS, name), "WEBP", quality=q, method=6)
    print("wrote", name, a.shape[1], "x", a.shape[0])


if os.path.exists(os.path.join(OUT, "ledge.png")):
    a = np.array(Image.open(os.path.join(OUT, "ledge.png")).convert("RGBA"))
    b = round(fr["ledge_bleed"] * 2)
    a = a[:, b:b + round(fr["ledge"]["w"] * 2)].copy()
    a, shadow = soften(a)
    solid = np.where((a[..., 3] > 250).all(axis=1))[0]
    a[: solid[0], :, 3] = np.where(shadow[: solid[0]], 0, a[: solid[0], :, 3])   # nothing on the wall above
    fade = np.linspace(1, 0, 40) ** 1.5                                          # nor a line at the bottom
    a[-40:, :, 3] = (a[-40:, :, 3] * fade[:, None]).astype(np.uint8)
    save(a, "ledge.webp", 84)
    lp = np.array(Image.open(os.path.join(OUT, "lip.png")).convert("RGBA"))[:, b:b + round(fr["ledge"]["w"] * 2)].copy()
    save(lp[: solid[-1] + 2], "lip.webp", 84)      # nothing below the wood

for p in sorted(glob.glob(os.path.join(OUT, "card-*.png"))):
    a, shadow = soften(np.array(Image.open(p).convert("RGBA")))
    h, w = a.shape[:2]
    xs, ys = np.arange(w)[None, :] + np.zeros((h, 1)), np.arange(h)[:, None] + np.zeros((1, w))
    edge = np.minimum(np.minimum(xs, w - 1 - xs), ys) / 24      # fade out towards the left, right and top
    al = a[..., 3].astype(np.float32); al[shadow] *= np.clip(edge, 0, 1)[shadow]; a[..., 3] = al.astype(np.uint8)
    save(a, os.path.basename(p)[:-4] + ".webp", 86)

for p in sorted(glob.glob(os.path.join(OUT, "card-*.png")) + glob.glob(os.path.join(OUT, "face-*.png"))):
    a = np.array(Image.open(p).convert("RGBA"))
    a[..., 3][(a[..., :3].max(axis=2) < 20) & (a[..., 3] < 250)] = 0      # the card alone, in the air
    name = os.path.basename(p)[:-4]
    save(a, (name + "-bare" if name.startswith("card-") else name) + ".webp", 86)

for p in sorted(glob.glob(os.path.join(OUT, "layer-*.png"))):
    save(np.array(Image.open(p).convert("RGBA")), os.path.basename(p)[:-4] + ".webp", 80)

mk = np.array(Image.open(os.path.join(OUT, "marker.png")).convert("RGBA")).astype(np.float32)
mk[..., :3] = 255 - (255 - mk[..., :3]) * 0.55                  # ~153 -> ~199, texture kept
save(mk.astype(np.uint8), "marker.webp", 80)
