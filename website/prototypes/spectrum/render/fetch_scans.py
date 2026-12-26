"""Fetches the scanned materials some of the scenes use (scans.py) into SCANS, one folder each. All of them are CC0:
Poly Haven (polyhaven.com/license): silver_oak_veneer_01, washed_grey_oak_veneer, sapele_veneer, oak_veneer_01, rough_linen
ambientCG (docs.ambientcg.com/license): Terrazzo001, Marble012, Plaster001, Paper001
They are only needed to render; nothing of them is shipped with the site but the pictures themselves.
usage: python fetch_scans.py [SCANS]      (no argument: the folder named by SCANS, or render/scans)"""
import io, json, os, sys, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("SCANS", os.path.join(HERE, "scans"))
POLY_HAVEN = {"silver_oak_veneer_01": "4k", "washed_grey_oak_veneer": "4k", "sapele_veneer": "4k", "oak_veneer_01": "8k", "rough_linen": "4k"}      # the last is seen from a hand's breadth
AMBIENT_CG = ("Terrazzo001", "Marble012", "Plaster001", "Paper001")


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "teachometry-render/1.0"}), timeout=300).read()


def write(folder, name, data):
    with open(os.path.join(folder, name), "wb") as f: f.write(data)


for n in (*POLY_HAVEN, *AMBIENT_CG):
    d = os.path.join(OUT, n)
    if os.path.isdir(d) and os.listdir(d): print(n, "is there"); continue
    os.makedirs(d, exist_ok=True)
    if n in AMBIENT_CG:
        z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={n}_4K-JPG.zip")))
        for m in z.namelist():
            b = os.path.basename(m)
            if b.lower().endswith(".jpg") and "NormalDX" not in b: write(d, b, z.read(m))
    else:
        files = json.loads(get(f"https://api.polyhaven.com/files/{n}"))
        for k in ("Diffuse", "Rough", "nor_gl", "Displacement"):
            u = files[k][POLY_HAVEN[n]].get("jpg") or files[k][POLY_HAVEN[n]]["png"]; write(d, k + os.path.splitext(u["url"])[1], get(u["url"]))
    print(n, flush=True)
