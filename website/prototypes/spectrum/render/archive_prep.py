# Teachometry Archive: everything render/archive_parts.py reads from TEX_DIR, made ready.
#   oak_diff_r.png, oak_rough_r.png   Poly Haven white_oak_veneer, turned so the grain runs along the ledge
#   detail-<rock>.png  the fine detail of a photographed rock (Poly Haven, CC0): its brightness over its own
#                      blurred brightness, so the layer shader keeps its colours and takes only the grain
#   stamp-<type>.png  a perforated stamp, its picture cropped from the Archive cover (assets/archive/cores.webp)
#   print.png         the postcard back's printed rules: the divider and three address lines
#   photo-<type>.png  the picture side: a larger crop of the same cover, printed inside a white border
#   postmark.png      a cancellation: a ring with the Archive's name and wavy bars across the stamp;
#                     the page writes each record's date inside the ring
#
# usage: python3 archive_prep.py TEX_DIR      (Pillow; run before archive_parts.py)
# TEX_DIR must already hold the downloads (CC0): from https://polyhaven.com/a/<name>, the 1k JPG diffuse of
# each rock in ROCKS (as <name>.jpg) and the 2k diffuse and roughness of white_oak_veneer; from
# https://ambientcg.com/a/Paper001, the 2K JPG colour and normal maps.
# The card layout below is shared with archive.css (.ax-pc): fractions of the card's width and height.
import math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = sys.argv[1]
os.makedirs(TEX, exist_ok=True)

# where each stamp's picture comes from in the cover (2000 x 1000): one stone per kind of record
CROPS = {
    "research": (840, 620, 1080, 894),    # the pink granite core
    "question": (170, 300, 410, 574),     # the banded grey core
    "thought": (1060, 440, 1300, 714),    # the green veined core
}
SW, SH, PITCH, R, MARGIN = 440, 520, 22, 7, 30   # a 22 x 26 mm stamp at 20 px/mm

# the oak, turned a quarter
for n in ("diff", "rough"):
    Image.open(os.path.join(TEX, f"white_oak_veneer_{n}_2k.jpg")).transpose(Image.ROTATE_90).save(os.path.join(TEX, f"oak_{n}_r.png"))

# rock detail: high-passed brightness, 0.5 = no change
ROCKS = ["worn_rock_natural_01", "rock_surface", "rock_boulder_dry", "rock_01", "dry_river_pebbles", "dark_rock",
         "rock_08", "rock_05", "seaside_rock", "marble_cliff_05"]
for name in ROCKS:
    src = os.path.join(TEX, f"{name}.jpg")
    if not os.path.exists(src):
        print("missing", src); continue
    lum = Image.open(src).convert("L"); w, h = lum.size
    big = Image.new("L", (w * 3, h * 3))          # blur across the seams, so the detail still tiles
    for i in range(3):
        for j in range(3):
            big.paste(lum, (i * w, j * h))
    a = np.asarray(lum, np.float32) + 4
    blur = np.asarray(big.filter(ImageFilter.GaussianBlur(28)).crop((w, h, 2 * w, 2 * h)), np.float32) + 4
    d = np.clip(0.5 + (a / blur - 1) * 0.9, 0, 1)
    Image.fromarray((d * 255).astype(np.uint8), "L").save(os.path.join(TEX, f"detail-{name}.png"))

cover = Image.open(os.path.join(HERE, "..", "assets", "archive", "cores.webp")).convert("RGB")
for kind, box in CROPS.items():
    st = Image.new("RGBA", (SW, SH), (246, 246, 244, 255))
    pic = cover.crop(box).resize((SW - 2 * MARGIN, SH - 2 * MARGIN - 26), Image.LANCZOS)
    pic = ImageEnhance.Color(ImageEnhance.Contrast(pic).enhance(1.18)).enhance(1.15)   # printed inks are denser
    st.paste(pic, (MARGIN, MARGIN))
    d = ImageDraw.Draw(st)
    d.rectangle((MARGIN - 1, MARGIN - 1, SW - MARGIN, SH - MARGIN - 26), outline=(70, 62, 58, 255), width=2)
    # perforations: half-holes along every edge
    mask = Image.new("L", (SW, SH), 255); m = ImageDraw.Draw(mask)
    for x in range(PITCH // 2, SW, PITCH):
        m.ellipse((x - R, -R, x + R, R), fill=0); m.ellipse((x - R, SH - R, x + R, SH + R), fill=0)
    for y in range(PITCH // 2, SH, PITCH):
        m.ellipse((-R, y - R, R, y + R), fill=0); m.ellipse((SW - R, y - R, SW + R, y + R), fill=0)
    st.putalpha(mask.filter(ImageFilter.GaussianBlur(0.6)))
    st.save(os.path.join(TEX, f"stamp-{kind}.png"))

# the postcard back, 148 x 105 mm at 10 px/mm
W, H = 1480, 1050

# the picture side, seen as the cards turn in the ring that opens the shelf: a 5 mm white border
PHOTOS = {"research": (560, 260, 1500, 907), "question": (140, 60, 1020, 666), "thought": (1060, 0, 2000, 647)}
BORDER = 50
for kind, box in PHOTOS.items():
    ph = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pic = cover.crop(box).resize((W - 2 * BORDER, H - 2 * BORDER), Image.LANCZOS)
    pic = ImageEnhance.Color(ImageEnhance.Contrast(pic).enhance(1.08)).enhance(1.06)
    ph.paste(pic, (BORDER, BORDER))
    ph.save(os.path.join(TEX, f"photo-{kind}.png"))
INK = (52, 56, 72)
LAYOUT = {"divider": 0.575, "rule_x": (0.615, 0.965), "rules": (0.585, 0.715, 0.845), "top": 0.1, "bottom": 0.9}
pr = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(pr)
x = round(LAYOUT["divider"] * W)
d.line((x, LAYOUT["top"] * H, x, LAYOUT["bottom"] * H), fill=(*INK, 150), width=3)
for y in LAYOUT["rules"]:
    d.line((LAYOUT["rule_x"][0] * W, y * H, LAYOUT["rule_x"][1] * W, y * H), fill=(*INK, 120), width=2)
pr.save(os.path.join(TEX, "print.png"))
print("stamps and print written to", TEX)

# the postmark, 44 x 28 mm at 10 px/mm; its ring is centred at RING (mm, in this picture)
PW, PH, RING, R1, R2 = 440, 280, (140, 140), 118, 80
font = ImageFont.truetype(os.path.join(HERE, "..", "assets", "fonts", "geist-mono.woff2"), 27)
pm = Image.new("L", (PW, PH), 0); d = ImageDraw.Draw(pm)
cx, cy = RING
d.ellipse((cx - R1, cy - R1, cx + R1, cy + R1), outline=255, width=5)
d.ellipse((cx - R2, cy - R2, cx + R2, cy + R2), outline=255, width=3)
r = (R1 + R2) / 2


def arc(word, centre, span, top):
    """Set a word round the ring: along the top it reads clockwise, along the bottom it stays upright."""
    for i, ch in enumerate(word):
        t = (i + 0.5) / len(word) - 0.5
        deg = centre + (t * span if top else -t * span)
        a = math.radians(deg)
        g = Image.new("L", (40, 40), 0); ImageDraw.Draw(g).text((20, 20), ch, fill=255, font=font, anchor="mm")
        g = g.rotate(-(deg + 90) if top else -(deg - 90), resample=Image.BICUBIC)
        pm.paste(255, (round(cx + r * math.cos(a)) - 20, round(cy + r * math.sin(a)) - 20), g)


arc("TEACHOMETRY", -90, 150, True)
arc("ARCHIVE", 90, 92, False)
for deg in (180, 0):                    # two stars between the words
    a = math.radians(deg); x, y = cx + r * math.cos(a), cy + r * math.sin(a)
    d.ellipse((x - 4, y - 4, x + 4, y + 4), fill=255)
for k in range(5):                      # wavy bars running right, across the stamp
    y0 = cy - 64 + k * 32
    pts = [(x, y0 + 7 * math.sin((x - cx) / 26)) for x in range(cx + R1 + 6, PW - 4, 3)]
    d.line(pts, fill=255, width=4)
rnd = random.Random(7)                  # a rubber stamp never inks evenly
ink = Image.effect_noise((PW, PH), 90).filter(ImageFilter.GaussianBlur(1.2))
ink = ink.point(lambda v: 255 if v > 118 else int(v * 1.6))
pm = Image.composite(pm, Image.new("L", (PW, PH), 0), ink).filter(ImageFilter.GaussianBlur(0.7))
out = Image.new("RGBA", (PW, PH), (58, 56, 84, 0)); out.putalpha(pm.point(lambda v: int(v * 0.85)))
out.rotate(-8, resample=Image.BICUBIC, center=RING).save(os.path.join(TEX, "postmark.png"))
