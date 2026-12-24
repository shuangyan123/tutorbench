"""Downloads the ten CC0 rock photographs of Poly Haven at 2k and keeps only their fine detail (as archive_prep.py does),
its oak veneer, and the paper of ambientCG (Paper001, CC0) for the postcards.
usage: python rock.py OUT_DIR"""
import io, json, os, sys, urllib.request, zipfile
import numpy as np
from PIL import Image, ImageFilter
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=120).read()
for name in ["worn_rock_natural_01", "rock_surface", "rock_boulder_dry", "rock_01", "dry_river_pebbles", "dark_rock", "rock_08", "rock_05", "seaside_rock", "marble_cliff_05"]:
    to = os.path.join(OUT, f"detail-{name}.png")
    if os.path.exists(to): continue
    photo = get(json.loads(get(f"https://api.polyhaven.com/files/{name}"))["Diffuse"]["2k"]["jpg"]["url"])
    if name == "dry_river_pebbles":                      # the one rock whose own colours show
        with open(os.path.join(OUT, name + ".jpg"), "wb") as f: f.write(photo)
    lum = Image.open(io.BytesIO(photo)).convert("L"); w, h = lum.size
    big = Image.new("L", (w * 3, h * 3))
    for i in range(3):
        for j in range(3): big.paste(lum, (i * w, j * h))
    a = np.asarray(lum, np.float32) + 4; blur = np.asarray(big.filter(ImageFilter.GaussianBlur(28 * w / 1024)).crop((w, h, 2 * w, 2 * h)), np.float32) + 4
    Image.fromarray((np.clip(0.5 + (a / blur - 1) * 0.9, 0, 1) * 255).astype(np.uint8), "L").save(to); print(name, w, flush=True)
if not os.path.exists(os.path.join(OUT, "oak_diff_r.png")):
    oak = json.loads(get("https://api.polyhaven.com/files/white_oak_veneer"))
    for kind, name in (("Rough", "rough"), ("Diffuse", "diff")):
        Image.open(io.BytesIO(get(oak[kind]["2k"]["jpg"]["url"]))).transpose(Image.ROTATE_90).save(os.path.join(OUT, f"oak_{name}_r.png"))
if not os.path.exists(os.path.join(OUT, "Paper001_2K-JPG_Color.jpg")):
    z = zipfile.ZipFile(io.BytesIO(get("https://ambientcg.com/get?file=Paper001_2K-JPG.zip")))
    for name in ("Paper001_2K-JPG_NormalGL.jpg", "Paper001_2K-JPG_Color.jpg"):
        with open(os.path.join(OUT, name), "wb") as f: f.write(z.read(name))
