# Teachometry Archive: turn archive_parts.py's PNGs into the WebPs the page uses.
#   ledge.png      crop the bleed off both ends (so the strip repeats without a seam), lighten its shadow,
#                  and drop the faint shading the renderer leaves on the wall above it
#   card-*.png     lighten the card's shadow on the wall to match; and card-*-bare.webp without any shadow
#   specimen-NN.png  printed on card-blank.png's face (multiplied, so the paper's grain and light stay) as each
#                  card's picture side: card-pic-NN.webp, and card-pic-NN-bare.webp without shadow for the air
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


def bare(a):
    a = a.copy()
    a[..., 3][(a[..., :3].max(axis=2) < 20) & (a[..., 3] < 250)] = 0      # the card alone, in the air
    return a


def feather(a, shadow):
    h, w = a.shape[:2]
    xs, ys = np.arange(w)[None, :] + np.zeros((h, 1)), np.arange(h)[:, None] + np.zeros((1, w))
    edge = np.minimum(np.minimum(xs, w - 1 - xs), ys) / 24      # fade out towards the left, right and top
    al = a[..., 3].astype(np.float32); al[shadow] *= np.clip(edge, 0, 1)[shadow]; a[..., 3] = al.astype(np.uint8)
    return a


for kind in ("research", "question", "thought"):       # the written sides
    p = os.path.join(OUT, f"card-{kind}.png")
    if os.path.exists(p):
        raw = np.array(Image.open(p).convert("RGBA"))
        save(bare(raw), f"card-{kind}-bare.webp", 86)
        a, shadow = soften(raw)
        save(feather(a, shadow), f"card-{kind}.webp", 86)

# the picture sides: a 5 mm border, the picture, and below it the band the page prints the caption in
PIC = (9.0, 9.0, 248.4, 100.0)        # CSS px within the card's face (archive.css .ax-pc-cap sits below)
blank_p = os.path.join(OUT, "card-blank.png")
if os.path.exists(blank_p):
    blank = np.array(Image.open(blank_p).convert("RGBA"))
    fx, fy = fr["card_face"]["left"] * 2, fr["card_face"]["top"] * 2
    x0, y0 = round(fx + PIC[0] * 2), round(fy + PIC[1] * 2)
    pw, ph = round(PIC[2] * 2), round(PIC[3] * 2)
    paper = blank[y0:y0 + ph, x0:x0 + pw, :3].astype(np.float32)
    grain = paper / paper.reshape(-1, 3).mean(axis=0)               # the card's own light and grain
    for p in sorted(glob.glob(os.path.join(OUT, "specimen-*.png"))):
        k = os.path.basename(p)[9:11]
        pic = Image.open(p).convert("RGB")
        W0, H0 = pic.size; ch = round(W0 * ph / pw)                   # crop to the window's proportions
        pic = pic.crop((0, (H0 - ch) // 2, W0, (H0 - ch) // 2 + ch)).resize((pw, ph), Image.LANCZOS)
        a = blank.copy()
        a[y0:y0 + ph, x0:x0 + pw, :3] = np.clip(np.asarray(pic, np.float32) * grain * 0.97, 0, 255).astype(np.uint8)
        save(bare(a), f"card-pic-{k}-bare.webp", 86)
        a, shadow = soften(a)
        save(feather(a, shadow), f"card-pic-{k}.webp", 86)

for p in sorted(glob.glob(os.path.join(OUT, "layer-*.png"))):
    save(np.array(Image.open(p).convert("RGBA")), os.path.basename(p)[:-4] + ".webp", 80)

mk = np.array(Image.open(os.path.join(OUT, "marker.png")).convert("RGBA")).astype(np.float32)
mk[..., :3] = 255 - (255 - mk[..., :3]) * 0.55                  # ~153 -> ~199, texture kept
save(mk.astype(np.uint8), "marker.webp", 80)
