# The numbers on the winners' podium, painted through stencils long ago: OUT_DIR/numerals.png, the front of the three
# blocks seen square on (x -1.40 to 1.40 m, z 0 to .60 m), white where there was paint. Also OUT_DIR/planks.jpg, weathered decking laid
# with its grain across (Poly Haven wood_planks_grey, CC0; DOWNLOADS holds its diffuse JPG at 4k; one sheet is 1.5 m, five boards)
# usage: python3 podium_texture.py DOWNLOADS OUT_DIR [FONT_DIR]
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC, OUT = sys.argv[1:3]; F = sys.argv[3] if len(sys.argv) > 3 else "/usr/share/fonts/truetype/liberation"; K = 1600; W, H = round(2.8 * K), round(.6 * K)
im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im); rng = np.random.default_rng(4)
for x, top, label in ((-.92, .40, "2"), (0.0, .58, "1"), (.92, .28, "3")):
    s = min(.33, top * .74); f = ImageFont.truetype(f"{F}/LiberationSerif-Bold.ttf", round(s * 1.36 * K)); cx, cy = (x + 1.4) * K, H - (top * .485) * K
    b = d.textbbox((0, 0), label, font=f); d.text((cx - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2), label, font=f, fill=255)
    bridge = round(.011 * K); w = round(s * .5 * K)                                                                        # the bars that hold a stencil together
    if label == "1": d.rectangle([cx - w, cy + s * .30 * K, cx + w, cy + s * .30 * K + bridge], fill=0)
    else: d.rectangle([cx - bridge / 2, cy - w * 1.4, cx + bridge / 2, cy - s * .22 * K], fill=0); d.rectangle([cx - bridge / 2, cy + s * .22 * K, cx + bridge / 2, cy + w * 1.4], fill=0)
soft = np.asarray(im.filter(ImageFilter.GaussianBlur(2.2)), np.float32); mist = np.asarray(im.resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(3)).resize((W, H), Image.BICUBIC), np.float32)
Image.fromarray(np.uint8(np.clip(soft + mist * .10 * rng.random((H, W)), 0, 255))).save(f"{OUT}/numerals.png")
Image.open(f"{SRC}/wood_planks_grey_diff_4k.jpg").convert("RGB").transpose(Image.ROTATE_90).save(f"{OUT}/planks.jpg", quality=93)
