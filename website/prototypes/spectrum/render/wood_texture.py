# Real oak for the pictures that come close to it: cut from a photographed sheet of veneer (Poly Haven, CC0).
# DOWNLOADS holds https://polyhaven.com/a/oak_veneer_01, the diffuse JPG at 8k (one sheet is 1.83 m on a side).
# OUT_DIR/ledge.jpg: 1.83 m by 13 cm of straight grain; OUT_DIR/oak.jpg: the whole sheet at half size, grain across
# usage: python3 wood_texture.py DOWNLOADS OUT_DIR
import os, sys
from PIL import Image

SRC, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); Image.MAX_IMAGE_PIXELS = None
im = Image.open(f"{SRC}/oak_veneer_01_diff_8k.jpg").convert("RGB").transpose(Image.ROTATE_90); mm = im.width / 1830
im.crop((0, round(556 * mm), im.width, round(686 * mm))).save(f"{OUT}/ledge.jpg", quality=95, subsampling=0)
im.resize((4096, 4096), Image.BOX).save(f"{OUT}/oak.jpg", quality=92)
