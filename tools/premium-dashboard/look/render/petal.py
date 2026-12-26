"""One petal on its way down: it stands beside a pass rate that fell (app/04-overview.js). Its own picture, look/petal.webp.
    python petal.py OUT_DIR PIXELS SAMPLES      (Blender's Python; writes petal.png and petal.webp there)"""
import math, os, sys
import numpy as np
import specimen as S      # brings Blender with it, which mathutils needs
from mathutils import Matrix

def falling():
    P = S.paper(.95, 66, 40, -55, 2111, ruf=.12, pleat=.020, crum=.040, bend=1.2, claw=.50, cup=.42, rag=.8, folds=9, frill=.05); P[..., 0] -= .45
    M = Matrix.Rotation(math.radians(25), 4, "Y") @ Matrix.Rotation(math.radians(-35), 4, "X") @ Matrix.Rotation(math.radians(160), 4, "Z")
    S.sheet("p", P @ np.array(M.to_3x3()).T + np.array((0, 0, .5)), S.m_paper(S.picture("lilac", 2112, rim=.40, blush=.5)))

if __name__ == "__main__":
    S.OUT, size, S.SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(S.OUT, exist_ok=True)
    S.PPU = size / 1.9; S.shot("petal", falling, (-.95, -.4, .95, 1.5))
    try:
        from PIL import Image
        im = Image.open(os.path.join(S.OUT, "petal.png")); im = im.crop(im.getbbox()); im.save(os.path.join(S.OUT, "petal.webp"), quality=90, method=6); print(im.size)
    except ImportError: print("pack petal.png by hand: no Pillow here")
