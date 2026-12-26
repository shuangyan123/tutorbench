"""The workbench's nursery: loose earth where a run has not started, and flowers just opening where it has ended but its record
is not read yet. The same light, scale and makers as the parts of specimen.py.
usage: python nursery.py OUT PX_PER_UNIT SAMPLES [part ...]        renders the parts      (the sheet in use: 200, 48)
       python nursery.py OUT PX_PER_UNIT sheet LOOK/nursery.webp   packs them, and prints the table for look/nursery.js"""
import math, os, random, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def earth(S, seed):
    """a low heap of crumbled earth, a hand wide"""
    k = S.N("soil"); u, v = k.uv(); n = k.n.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 26; n.inputs["Detail"].default_value = 8
    k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], n.inputs["Vector"])
    a = k.bsdf("ShaderNodeBsdfDiffuse", k.ramp(n.outputs[0], [(.28, (.050, .040, .046)), (.72, (.175, .145, .150))])); k.bump(n.outputs[0], .02, a); soil = k.out(a)
    random.seed(seed); R, T = np.meshgrid(np.linspace(.001, 1, 60), np.linspace(0, 2 * math.pi, 140, endpoint=False), indexing="ij")
    X, Y = R * np.cos(T), R * np.sin(T); out = 1 + .16 * (S.fbm(np.cos(T) * 1.7 + 4, np.sin(T) * 1.7 + 4, seed) - .5) * 2
    high = lambda x, y, r: .135 * (1 - r ** 2.2) * (.75 + .5 * S.fbm(x * 2 + 5, y * 2 + 5, seed + 3)) + .030 * (S.fbm(x * 9 + 9, y * 9 + 9, seed + 5) - .5) * (1 - r ** 6)
    S.sheet("heap", np.stack([X * .46 * out, Y * .30 * out, high(X, Y, R)], -1), soil, True)
    for i in range(210):      # crumbs, more of them at the foot, a few rolled away
        r = random.random() ** .5 * (1.16 if i % 7 == 0 else 1.0); t = random.uniform(0, 2 * math.pi); q = random.uniform(.008, .026) * (1 - .25 * r) * (1.5 if i % 23 == 0 else 1)
        x, y = r * math.cos(t), r * math.sin(t); z = float(high(np.array(x), np.array(y), np.array(min(r, 1.0)))) if r < 1 else 0
        th, ph = np.meshgrid(np.linspace(.01, math.pi - .01, 9), np.linspace(0, 2 * math.pi, 12, endpoint=False), indexing="ij"); w = .65 + .7 * S.vn(th * 1.9 + i, np.cos(ph) * 1.6 + 3 + i * .3, seed + i % 40)
        S.sheet("crumb", np.stack([x * .46 + q * w * np.sin(th) * np.cos(ph), y * .30 + q * w * np.sin(th) * np.sin(ph), z + q * .3 + q * .8 * w * np.cos(th)], -1), soil, True)

def opening(S, var):
    """a poppy an hour after its bud broke: the petals still stand like a cup and are creased from the bud"""
    side = 1 if var % 2 else -1; hue, inner = (("lilac", "lilac"), ("blush", "blush"), ("plum", "plum"), ("rose", "cream"))[var]; at = (.03 * side, -.02, .50)
    M = S.aim((.22 * side, -.40, .89), 20 + 55 * var, at)
    fold = dict(folds=13, pleat=.030, crum=.070, rim=.4, blush=.35, ruf=.09, bend=.42, claw=.80, frill=.03)
    rows = [(hue, .92, 86, 95, 2, 92, fold), (hue, .90, 86, 268, 4, 97, fold), (inner, .84, 78, 10, 8, 104, fold), (inner, .86, 78, 184, 8, 99, fold)]
    S.petals(rows, M, 1300 + var * 20, .05); S.ball(tuple(M @ S.Vector((0, 0, -.005))), .082, S.m_green(), (1, 1, .66)); S.stalk(S.neck(M, at, .02 * side), [S.RS, S.RS, S.RS, S.RS * .95, S.RS * .92, S.RS * 1.15])

PARTS = {**{f"soil{i}": ("earth", i, (-.62, -.16, .62, .30)) for i in range(3)}, **{f"half{i}": ("opening", i, (-.72, -.2, .72, 1.42)) for i in range(4)}}

DIM = dict(room=.80, window=640, sun=300, exposure=0)      # earth is dark: under the flowers' full light it turns to sand
def render(out, ppu, spp, only):
    import bpy, specimen as S
    S.OUT, S.PPU, S.SPP = out, ppu, spp; os.makedirs(out, exist_ok=True)
    for name, (kind, i, f) in PARTS.items():
        if only and name not in only: continue
        S.reset(DIM if kind == "earth" else S.SHADE["good4"] if i % 2 else S.LIGHT); globals()[kind](S, i * 11 + 3 if kind == "earth" else i); s = bpy.context.scene; cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o
        x0, y0, x1, y1 = f; W, H = x1 - x0, y1 - y0; cam.ortho_scale = max(W, H); t = math.radians(24 if kind == "earth" else 0)      # earth is seen a little from above
        up = np.array([0, math.sin(t), math.cos(t)]); c = np.array([(x0 + x1) / 2, 0, 0]) + up * (y0 + y1) / 2 + np.array([0, -math.cos(t), math.sin(t)]) * 20; o.location = tuple(c); o.rotation_euler = (math.radians(90) - t, 0, 0)
        s.render.resolution_x, s.render.resolution_y = round(W * ppu), round(H * ppu); s.render.filepath = os.path.join(out, name + ".png"); bpy.ops.render.render(write_still=True); print("done", name, flush=True)

def pack(out, ppu, to):
    from PIL import Image
    x, gap, table, ims = 0, 8, {}, []
    for name, (kind, _, f) in PARTS.items():
        a = np.asarray(Image.open(f"{out}/{name}.png").convert("RGBA")).copy(); a[..., 3] = np.where(a[..., 3] < 5, 0, a[..., 3]); h, w = a.shape[:2]
        if kind == "opening":      # its stalk starts at the joint, not below it
            up = (f[3] * ppu - np.arange(h)) / ppu; mid = np.abs(np.arange(w) / ppu + f[0]) < .09; a[..., 3] = np.where(mid[None], a[..., 3] * np.clip((up + .10) / .20, 0, 1)[:, None], a[..., 3])
        ims.append((x, Image.fromarray(a, "RGBA"))); table[name] = [x, 0, w, h, round(-f[0] * ppu), round(f[3] * ppu)]; x += w + gap
    s = Image.new("RGBA", (x, max(i.height for _, i in ims)))
    for px, i in ims: s.paste(i, (px, 0))
    s.save(to, "WEBP", quality=88, alpha_quality=92, method=5); print(s.size, "ppu", ppu, table)

if __name__ == "__main__":
    if sys.argv[3] == "sheet": pack(sys.argv[1], int(sys.argv[2]), sys.argv[4])
    else: render(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:])
