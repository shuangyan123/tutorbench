# Teachometry Archive: turn archive_parts.py's PNGs into the WebPs the page uses. The postcards stand in
# a ring in the air (archive.css .ax-ring), so only the cards themselves are kept: no shadow, no ledge.
#   card-*.png       the written sides: card-*-bare.webp
#   specimen-NN.png  printed on card-blank.png's face (multiplied, so the paper's grain and light stay) as each
#                    card's picture side, stood upright: card-pic-NN-tall.webp, with a -2x copy for the record
#                    pages, where the card is larger than on the shelf (render with ARCHIVE_X=2)
#   strip-N.png      a rock face as wide as the page, for the strata: layer-N-wide.webp, 1920 x 606
# and the register's thumbnails, card-pic-NN-s.webp, from the upright cards already in ASSET_DIR (card-pic-NN-tall.webp)
#
# usage: python3 archive_webp.py OUT_DIR ASSET_DIR      (Pillow, numpy)
import glob, json, os, sys
import numpy as np
from PIL import Image

OUT, ASSETS = sys.argv[1], sys.argv[2]
fr = json.load(open(os.path.join(OUT, "frames.json"))); S = fr.get("scale", 2)      # picture pixels to a CSS pixel


def save(a, name, q):
    Image.fromarray(a, "RGBA").save(os.path.join(ASSETS, name), "WEBP", quality=q, method=6)
    print("wrote", name, a.shape[1], "x", a.shape[0])


def bare(a):
    a = a.copy()
    a[..., 3][(a[..., :3].max(axis=2) < 20) & (a[..., 3] < 250)] = 0      # the card alone, in the air
    return a


for kind in ("research", "question", "thought"):       # the written sides
    p = os.path.join(OUT, f"card-{kind}.png")
    if os.path.exists(p):
        save(bare(np.array(Image.open(p).convert("RGBA"))), f"card-{kind}-bare.webp", 86)

# the picture sides: the picture with a 5 mm border all round, and nothing printed on it
PIC = (9.0, 9.0, 248.4, 171.0)        # CSS px within the card's face
TALL = (432, 648)                     # the upright card as the shelf shows it, two pixels to a CSS pixel


def face(a):
    """the card and nothing of the wall behind it: a clean edge, one pixel soft"""
    f = fr["card_face"]; m = Image.new("L", (a.shape[1] * 4, a.shape[0] * 4), 0); k = S * 4
    box = Image.fromarray(np.uint8((a[..., :3].max(axis=2) > 90) & (a[..., 3] > 250)) * 255).getbbox()
    m.paste(255, (box[0] * 4 + 2, box[1] * 4 + 2, box[2] * 4 - 2, box[3] * 4 - 2)); a = a.copy()
    a[..., 3] = np.minimum(a[..., 3], np.asarray(m.resize((a.shape[1], a.shape[0]), Image.BOX))); return a


blank_p = os.path.join(OUT, "card-blank.png")
if os.path.exists(blank_p):
    blank = np.array(Image.open(blank_p).convert("RGBA"))
    fx, fy = fr["card_face"]["left"] * S, fr["card_face"]["top"] * S
    x0, y0 = round(fx + PIC[0] * S), round(fy + PIC[1] * S)
    pw, ph = round(PIC[2] * S), round(PIC[3] * S)
    paper = blank[y0:y0 + ph, x0:x0 + pw, :3].astype(np.float32)
    grain = paper / paper.reshape(-1, 3).mean(axis=0)               # the card's own light and grain
    for p in sorted(glob.glob(os.path.join(OUT, "specimen-*.png"))):
        k = os.path.basename(p)[9:11]
        pic = Image.open(p).convert("RGB")
        W0, H0 = pic.size; ch = round(W0 * ph / pw)                   # crop to the window's proportions
        pic = pic.crop((0, (H0 - ch) // 2, W0, (H0 - ch) // 2 + ch)).resize((pw, ph), Image.LANCZOS)
        a = blank.copy()
        a[y0:y0 + ph, x0:x0 + pw, :3] = np.clip(np.asarray(pic, np.float32) * grain * 0.97, 0, 255).astype(np.uint8)
        tall = Image.fromarray(face(a), "RGBA").transpose(Image.ROTATE_270)
        for name, size in ((f"card-pic-{k}-tall-2x.webp", (TALL[0] * 2, TALL[1] * 2)), (f"card-pic-{k}-tall.webp", TALL)):
            if S * TALL[0] // 2 >= size[0]:
                save(np.array(tall.resize(size, Image.LANCZOS)), name, 86 if size == TALL else 82)

for p in sorted(glob.glob(os.path.join(OUT, "strip-*.png"))):
    im = Image.open(p).convert("RGBA").resize((1920, 606), Image.LANCZOS)
    im.save(os.path.join(ASSETS, f"layer-{os.path.basename(p)[6:-4]}-wide.webp"), quality=78, alpha_quality=88, method=6)

for p in sorted(glob.glob(os.path.join(ASSETS, "card-pic-*-tall.webp"))):
    im = Image.open(p).convert("RGBA")
    im.crop(im.getchannel("A").getbbox()).convert("RGB").resize((108, 152), Image.LANCZOS).save(p.replace("-tall", "-s"), quality=80, method=6)
