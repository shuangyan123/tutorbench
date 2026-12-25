"""Turns the renders of desk.py, covers.py and rulers.py into the pictures the page loads.
The pictures of a dossier drawn out (pull-*, desk.py "pull") go to OUT_DIR/pull/, their edges melted into nothing.
usage: python pack.py RENDERS_DIR OUT_DIR      (needs pillow)
A desk picture that holds only the part a pile can change is laid over the empty desk of its hour, its edges melted in."""
import os, re, sys
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1:3]
for f in sorted(os.listdir(SRC)):
    m = re.fullmatch(r"pull-(\w+-\d+-\d)\.png", f)
    if m:
        a = Image.open(os.path.join(SRC, f)).convert("RGB"); e = 26; soft = Image.new("L", a.size, 0); soft.paste(255, (e, e, a.width - e, a.height - e)); a.putalpha(soft.filter(ImageFilter.GaussianBlur(e / 2.6)))
        os.makedirs(os.path.join(OUT, "pull"), exist_ok=True); a.save(os.path.join(OUT, "pull", m[1] + ".webp"), quality=80, method=6); continue
    m = re.fullmatch(r"(desk-(\w+)-(\d+)|(?:cover|board|rule)-\w+)\.png", f)
    if not m: continue
    a = Image.open(os.path.join(SRC, f)).convert("RGBA")
    if m[2]:
        if a.getextrema()[3][0] < 255:
            hole = a.getchannel("A").point(lambda v: 255 if v > 250 else 0); soft = Image.new("L", a.size, 0); x0, y0, x1, y1 = hole.getbbox(); e = 24
            soft.paste(255, (x0 + e, y0 + e, a.width if x1 >= a.width - 1 else x1 - e, a.height if y1 >= a.height - 1 else y1 - e)); soft = soft.filter(ImageFilter.GaussianBlur(e / 3))
            base = Image.open(os.path.join(SRC, f"desk-{m[2]}-0.png")).convert("RGB"); base.paste(a.convert("RGB"), (0, 0), soft); a = base
        a.convert("RGB").save(os.path.join(OUT, m[1] + ".webp"), quality=88, method=6)
    else: a.save(os.path.join(OUT, m[1] + ".webp"), quality=82 if f.startswith("board") else 88, method=6)
    print(m[1], os.path.getsize(os.path.join(OUT, m[1] + ".webp")) // 1024, "KB")
