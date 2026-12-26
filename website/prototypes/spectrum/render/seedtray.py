# Evidence Matrix cover, "48 cases x 0 public runs": a 48-cell seed tray (6 x 8, the 24 public cases in English and
# Chinese) on a galvanised greenhouse bench. Every cell is filled, sown and watered, some are labelled, nothing has come
# up yet: the matrix is laid out, the runs are still to come. A low sun comes in through the glazing bars.
# usage: python seedtray.py TEX_DIR OUT.png [W H SPP]      (stakes from seedtray_tex.py; one unit is 10 cm)
# tuning (env): EXPO FSTOP CAM TGT LENS FOCUS CRUMBS
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, sky, start, sun

a = sys.argv[1:]; TEX, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["900", "1100", "128"][len(a) - 2:]))
env = os.environ.get; vec = lambda k, d: Vector([float(v) for v in env(k, d).split(",")])
sc = start(W, H, SPP, OUT); rnd = random.Random(5); rng = np.random.default_rng(5); MM = .01
smooth = lambda t: t * t * (3 - 2 * t)
NX, NY, P = 6, 8, 38.0; HX, HY = NX * P / 2, NY * P / 2; TOP, SOIL = 44.0, 38.6                    # millimetres
SUN = Vector((.74, .46, .47)).normalized()

# ---------------------------------------------------------------- the tray: one sheet of black plastic drawn into cells
pl = Mat("tray", Specular_IOR_Level=.5); wear = pl.noise(26, 6, .7); fine = pl.noise(320, 3, .6); chalky = pl.noise(9, 6, .68)
geo = pl.node("NewGeometry"); up = pl.node("SeparateXYZ", None, {0: geo.outputs["Normal"]}).outputs[2]
lime = pl.math("MULTIPLY", pl.step(chalky, .50, .80), .30); silt = pl.math("MULTIPLY", pl.math("MULTIPLY", pl.step(wear, .52, .74), pl.step(up, -.2, .6)), .45)
scratch = pl.step(pl.noise(16, 3, .5, pl.coords("Object", (1, 9, 1), (0, 0, .7))), .70, .74)
c = pl.mix(lime, (.016, .017, .019), (.17, .175, .18)); c = pl.mix(silt, c, (.085, .062, .044)); c = pl.mix(pl.math("MULTIPLY", scratch, .18), c, (.2, .2, .2))
pl.set(Base_Color=c, Roughness=pl.math("ADD", .30, pl.math("ADD", pl.math("MULTIPLY", lime, .7), pl.math("MULTIPLY", wear, .22))), Normal=pl.bump(fine, .10, .002, pl.bump(wear, .10, .006)))
cuts = [0, .35, .7, 1.0, 1.35, 1.8, 2.6, 4.2, 7, 11, 15, 19]; one = sorted({c for c in cuts} | {P - c for c in cuts})
def lines(n): return [i * P + c for i in range(n) for c in one[:-1]] + [n * P]
xs = [-7.0, -6.6, -6.0, -5.0, -3.4, -2.2, -1.2, -.6] + lines(NX) + [NX * P + d for d in (.6, 1.2, 2.2, 3.4, 5.0, 6.0, 6.6, 7.0)]
ys = [-7.0, -6.6, -6.0, -5.0, -3.4, -2.2, -1.2, -.6] + lines(NY) + [NY * P + d for d in (.6, 1.2, 2.2, 3.4, 5.0, 6.0, 6.6, 7.0)]
def tray_z(x, y):
    """how high the sheet stands here: level webs between the cells, walls that lean inwards, a rolled rim"""
    out = max(-x, x - NX * P, -y, y - NY * P)
    if out > 0:                                                       # the rim, turned down at its edge
        e = max(0, out - 5.0) / 2.0; return TOP + .5 - 3.4 * e ** 2.4 + .35 * math.sin(math.pi * min(1, out / 5))
    d = min(x % P, P - x % P, y % P, P - y % P); t = max(0, d - .55); return TOP + .5 - .55 * min(1, t / .9) ** 2 - (max(0, t - .5) / .20 if t > .5 else 0)
v_ = []; bow = lambda x, y: .9 * noise.noise(Vector((x / 120, y / 120, 2))) + .12 * noise.noise(Vector((x / 14, y / 14, 5)))
sag = lambda x, y: (.35 * noise.noise(Vector((x / 26, y / 26, 9))), .35 * noise.noise(Vector((x / 26, y / 26, 19))))
for y in ys:
    for x in xs: q = sag(x, y); v_.append(((x - HX + q[0]) * MM, (y - HY + q[1]) * MM, (max(SOIL - 9, tray_z(x, y)) + bow(x, y)) * MM))
n = len(xs); f_ = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(ys) - 1) for i in range(n - 1)]
mesh("tray", v_, f_, pl)
def side(u, v):                                                       # the outside of the cells, under the rim
    t = u * 4; k = int(t) % 4; s = t - int(t); hx, hy = HX - 2 - 3 * v, HY - 2 - 3 * v; p = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy), (-hx, -hy)]
    x, y = (p[k][i] + (p[k + 1][i] - p[k][i]) * s for i in (0, 1)); run = (x if k % 2 == 0 else y) + 1000 * P; w = abs(run % P - P / 2) / (P / 2); inn = 2.6 * max(0, w - .8) / .2 * v
    nx, ny = ((0, 1), (-1, 0), (0, -1), (1, 0))[k]; return ((x + nx * inn) * MM, (y + ny * inn) * MM, (TOP - 2 - (TOP - 2) * v) * MM)
grid("side", side, 4 * 160, 8, pl)

# ---------------------------------------------------------------- the compost: peat, bark, a little perlite; damp
earth = Mat("earth", Specular_IOR_Level=.35); own = earth.node("ObjectInfo").outputs["Random"]; e1 = earth.noise(60, 6, .7); e2 = earth.noise(300, 4, .7)
damp = earth.mix(earth.ramp(own, (0, 0), (.6, .45), (1, 1)), (.017, .0105, .007), (.070, .042, .026))
earth.set(Base_Color=earth.mix(earth.step(e1, .35, .75), damp, (.030, .019, .0125)), Roughness=earth.math("ADD", .62, earth.math("MULTIPLY", e1, .35)), Normal=earth.bump(e2, .6, .004, earth.bump(e1, .7, .012)))
bark = Mat("bark", Roughness=.8, Specular_IOR_Level=.3); o_ = bark.node("ObjectInfo").outputs["Random"]; ring = bark.noise(40, 5, .7, bark.coords("Object", (.3, 2, 2)))
bark.set(Base_Color=bark.mix(o_, bark.mix(ring, (.045, .024, .013), (.12, .066, .036)), bark.mix(ring, (.10, .062, .038), (.22, .145, .09))), Normal=bark.bump(ring, .7, .01))
perl = Mat("perlite", Roughness=.9, Subsurface_Weight=.4, Subsurface_Radius=(.02, .02, .018), Subsurface_Scale=.5, Specular_IOR_Level=.3)
pn = perl.noise(130, 5, .7); perl.set(Base_Color=perl.mix(perl.step(perl.noise(30, 5, .7), .45, .75), (.80, .79, .76), (.42, .35, .28)), Normal=perl.bump(pn, .7, .006, perl.bump(perl.voronoi(90), .5, .008)))

def lump(name, mat, seed, stretch=(1, 1, 1), rough=.55, sub=3, freq=1.5):
    """a crumb, one unit across; no two the same"""
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=.5); me = bpy.data.meshes.new(name)
    for v in bm.verts:
        p = v.co.normalized(); s = Vector((seed * 3.1, seed * 1.7, seed)); k = 1 + rough * noise.noise(p * freq + s) + rough * .55 * noise.noise(p * freq * 2.7 + s) + rough * .3 * noise.noise(p * freq * 6 + s)
        v.co = Vector((p.x * stretch[0], p.y * stretch[1], p.z * stretch[2])) * .5 * k
    bm.to_mesh(me); bm.free(); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.materials.append(mat.m); return me
crumbs = [lump(f"crumb{i}", earth, i, (1, rnd.uniform(.7, 1), rnd.uniform(.6, .9)), .62) for i in range(14)]
chips = [lump(f"chip{i}", bark, 40 + i, (1, rnd.uniform(.3, .5), rnd.uniform(.12, .22)), .4, 3, 1.1) for i in range(7)]
beads = [lump(f"bead{i}", perl, 80 + i, (1, rnd.uniform(.8, 1), rnd.uniform(.75, 1)), .34, 3, 1.8) for i in range(6)]
hair = []
for i in range(6):                                                     # fibres of peat
    n = 14; p = Vector((0, 0, 0)); d = 0; pts = []
    for k in range(n + 1): pts.append(p.copy()); d += rnd.gauss(0, .28); p = p + Vector((math.cos(d), math.sin(d), rnd.gauss(0, .18))) / n
    c = sum(pts, Vector()) / len(pts); vs = [(q - c) + Vector((0, math.cos(2.1 * g), math.sin(2.1 * g))) * .016 for q in pts for g in range(3)]
    me = bpy.data.meshes.new(f"hair{i}"); me.from_pydata([tuple(v) for v in vs], [], [(3 * k + g, 3 * k + (g + 1) % 3, 3 * k + 3 + (g + 1) % 3, 3 * k + 3 + g) for k in range(n) for g in range(3)]); me.materials.append(bark.m); hair.append(me)
col = bpy.data.collections.new("compost"); sc.collection.children.link(col)
def put(me, x, y, z, size, flat=False, turn=None):
    o = bpy.data.objects.new("g", me); r = Euler((rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), rnd.uniform(0, 6.3)) if flat else tuple(rnd.uniform(0, 6.3) for _ in range(3)))
    o.matrix_world = Matrix.Translation((x * MM, y * MM, z * MM)) @ r.to_matrix().to_4x4() @ Matrix.Scale(size * MM, 4); col.objects.link(o)

STAKES = {(0, 6): 0, (1, 3): 1, (2, 7): 2, (3, 1): 3, (4, 4): 4, (5, 6): 5}; COUNT = int(env("CRUMBS", 420)); INNER = P / 2 - 2.0
def bed(i, j):
    """the surface of the compost in this cell: heaped a little, pressed in the middle where the seed went, up against the walls"""
    lvl = SOIL + rng.normal(0, .7); hx, hy = rnd.uniform(-3, 3), rnd.uniform(-3, 3); deep = rnd.uniform(1.6, 3.0)
    def z(x, y):
        r = math.hypot(x - hx, y - hy); return lvl + 1.7 * noise.noise(Vector((x / 9 + i * 7, y / 9 + j * 5, 0))) + 1.0 * noise.noise(Vector((x / 3.4 + i * 9, y / 3.4, j * 3.0))) - deep * math.exp(-(r / 4.6) ** 2) + .9 * math.exp(-((r - 7.5) / 2.6) ** 2)
    return z
for i in range(NX):
    for j in range(NY):
        cx, cy = (i + .5) * P - HX, (j + .5) * P - HY; z = bed(i, j); K = 34
        grid("bed", lambda u, v: ((cx + (u - .5) * (P - 2.6)) * MM, (cy + (v - .5) * (P - 2.6)) * MM, (z((u - .5) * P, (v - .5) * P) - .5) * MM), K, K, earth)
        for _ in range(COUNT):
            x, y = rnd.uniform(-INNER, INNER), rnd.uniform(-INNER, INNER); s = min(5.2, rnd.lognormvariate(math.log(1.75), .48)); lim = P / 2 - .9 - s * .45; x = max(-lim, min(lim, x)); y = max(-lim, min(lim, y))
            put(rnd.choice(crumbs), cx + x, cy + y, z(x, y) + s * rnd.uniform(-.05, .30), s)
        for _ in range(int(rng.poisson(9))): x, y = rnd.uniform(-14, 14), rnd.uniform(-14, 14); put(rnd.choice(chips), cx + x, cy + y, z(x, y) + 1.0, rnd.uniform(3, 7.5), True)
        for _ in range(int(rng.poisson(4))): x, y = rnd.uniform(-15, 15), rnd.uniform(-15, 15); s = rnd.uniform(1.2, 3.4); put(rnd.choice(beads), cx + x, cy + y, z(x, y) + s * .42, s)
        for _ in range(int(rng.poisson(9))): x, y = rnd.uniform(-12, 12), rnd.uniform(-12, 12); put(rnd.choice(hair), cx + x, cy + y, z(x, y) + 1.5, rnd.uniform(6, 14), True)
        if (i, j) in STAKES:                                           # pushed aside where a label went in
            for _ in range(46): x = rnd.uniform(-11, 11); y = -8 + rnd.choice([-1, 1]) * abs(rnd.gauss(1.4, 1.1)); s = rnd.uniform(1.0, 3.6); put(rnd.choice(crumbs), cx + x, cy + y, z(x, y) + 1.0 + rnd.uniform(0, 1.5) * math.exp(-(x / 8) ** 2), s)
# spilt over the webs, the rim and the bench
for _ in range(230):
    x = rnd.uniform(-HX, HX); y = rnd.uniform(-HY, HY)
    if rnd.random() < .5: x = round((x + HX) / P) * P - HX
    else: y = round((y + HY) / P) * P - HY
    s = rnd.uniform(.35, 1.5); put(rnd.choice(crumbs), x, y, TOP + .5 + s * .3 + bow(x + HX, y + HY), s)
for _ in range(620):
    g = rnd.uniform(0, 6.3); far = abs(rnd.gauss(0, 60)); x = max(-HX - 6, min(HX + 6, math.cos(g) * 400)) + math.cos(g) * far; y = max(-HY - 6, min(HY + 6, math.sin(g) * 400)) + math.sin(g) * far
    if abs(x) > HX + 4 or abs(y) > HY + 4: s = min(4.5, rnd.lognormvariate(math.log(.9), .7)); put(rnd.choice(crumbs + chips[:2] + beads[:1]), x, y, s * .28, s)

# ---------------------------------------------------------------- the labels: white plastic, light comes through a little
for (i, j), k in STAKES.items():
    tag = Mat(f"stake{k}", Roughness=.42, Subsurface_Weight=.22, Subsurface_Radius=(.06, .06, .055), Subsurface_Scale=.3, Specular_IOR_Level=.42)
    tag.set(Base_Color=tag.image(f"{TEX}/stake_{k}.png", tag.coords("UV")), Normal=tag.bump(tag.noise(90, 4), .05, .004)); V_, F_, U_ = [], [], []
    def outline(z):                                                    # half the width at this height above the point
        if z < 12: return 8 * z / 12
        e = 100 - z; return 8 - (2.2 - math.sqrt(max(0, 2.2 ** 2 - (2.2 - e) ** 2)) if e < 2.2 else 0)
    hs = [0.01, 1, 3, 6, 9, 12] + list(range(16, 97, 4)) + [97.8, 98.5, 99.1, 99.6, 99.9, 100]; ws = [-1, -.95, -.8, -.5, 0, .5, .8, .95, 1]; bend = rnd.uniform(-1.6, 1.6)
    for s in (-1, 1):
        for z in hs:
            for w in ws: x = w * outline(z); V_.append((x * MM, (s * (.42 - .16 * (abs(w) > .97)) + bend * (z / 100) ** 2 * 2 + .012 * x * x) * MM, z * MM)); U_.append((1 - z / 100, .5 + x / 16 * (1 if s < 0 else -1)))
    m, q = len(ws), len(hs) * len(ws); F = lambda s: [(s * q + r * m + c, s * q + r * m + c + 1, s * q + (r + 1) * m + c + 1, s * q + (r + 1) * m + c) for r in range(len(hs) - 1) for c in range(m - 1)]
    rim = [r * m for r in range(len(hs))] + [(len(hs) - 1) * m + c for c in range(1, m)] + [r * m + m - 1 for r in range(len(hs) - 2, -1, -1)]
    F_ = F(0) + [t[::-1] for t in F(1)] + [(x, y, y + q, x + q) for x, y in zip(rim[1:], rim)]
    o = mesh("stake", V_, F_, tag, uvs=U_); o.matrix_world = Matrix.Translation((((i + .5) * P - HX) * MM, ((j + .5) * P - HY - 8) * MM, (SOIL - 31) * MM)) @ Euler((math.radians(rnd.uniform(-8, 3)), math.radians(rnd.uniform(-5, 5)), math.radians(rnd.uniform(-13, 13)))).to_matrix().to_4x4()

# ---------------------------------------------------------------- the bench: hot-dip zinc, its fine spangle, old water marks
zn = Mat("zinc", Metallic=1.0); warp = zn.node("VectorMath", {"operation": "ADD"}, {0: zn.coords("Object"), 1: zn.node("VectorMath", {"operation": "SCALE"}, {0: zn.node("TexNoise", None, Scale=9, Detail=3).outputs[1], "Scale": .10}).outputs[0]}).outputs[0]
flake = zn.node("TexVoronoi", None, {"Vector": warp}, Scale=9, Randomness=1.0).outputs[1]; tone = zn.node("SeparateColor", None, {0: flake}).outputs[0]; feather = zn.noise(30, 5, .7, zn.coords("Object", (1, 5, 1), (0, 0, .4)))
mark = zn.noise(1.1, 7, .62, None, .7); tide = zn.math("MULTIPLY", zn.step(mark, .50, .56), zn.step(mark, .62, .57)); white = zn.math("MULTIPLY", zn.step(zn.noise(3.2, 8, .72), .55, .75), .55)
c = zn.mix(tone, (.45, .455, .465), (.545, .55, .56)); c = zn.mix(zn.math("MULTIPLY", feather, .3), c, (.40, .41, .44)); c = zn.mix(white, c, (.66, .67, .68)); c = zn.mix(zn.math("MULTIPLY", tide, .5), c, (.30, .29, .28))
zn.set(Base_Color=c, Metallic=zn.math("SUBTRACT", 1.0, zn.math("MULTIPLY", white, .8)), Roughness=zn.math("ADD", zn.math("ADD", .50, zn.math("MULTIPLY", tone, .05)), zn.math("MULTIPLY", white, .4)), Normal=zn.bump(feather, .06, .004, zn.bump(tone, .02, .002, zn.bump(zn.noise(.8, 3), .06, .05))))
grid("bench", lambda u, v: ((u - .5) * 40, (v - .5) * 40, 0), 1, 1, zn)

# ---------------------------------------------------------------- water, just given: beads of it on the plastic, the labels' feet and the bench
wet = Mat("water", Base_Color=(1, 1, 1), Roughness=.0, Transmission_Weight=1.0, IOR=1.333); wv, wf = [], []
def bead(x, y, z, r, h):
    s = len(wv); K, J = 14, 5; ph = rnd.uniform(0, 6); e = rnd.uniform(0, .18)
    for q in range(J + 1):
        t = q / J * math.pi / 2; wv.extend(((x + r * math.cos(t) * math.cos(g) * (1 + e * math.sin(2 * g + ph))) * MM, (y + r * math.cos(t) * math.sin(g) * (1 + e * math.cos(2 * g + ph))) * MM, (z + h * math.sin(t)) * MM) for g in (2 * math.pi * k / K for k in range(K)))
    wf.extend((s + q * K + k, s + q * K + (k + 1) % K, s + (q + 1) * K + (k + 1) % K, s + (q + 1) * K + k) for q in range(J) for k in range(K)); wf.append(tuple(s + k for k in range(K))[::-1])
for _ in range(520):
    x = rnd.uniform(-HX - 4, HX + 4); y = rnd.uniform(-HY - 4, HY + 4); r = min(1.1, rnd.lognormvariate(math.log(.42), .5))
    if rnd.random() < .55:
        side_ = rnd.random() < .5; x, y = (rnd.choice([-1, 1]) * (HX + rnd.uniform(1.4, 4.2)), y) if side_ else (x, rnd.choice([-1, 1]) * (HY + rnd.uniform(1.4, 4.2)))
    elif rnd.random() < .5: x = round((x + HX) / P) * P - HX; r = min(r, .6)
    else: y = round((y + HY) / P) * P - HY; r = min(r, .6)
    bead(x, y, TOP + .62 + bow(x + HX, y + HY), r, r * .72)
for _ in range(560):
    g = rnd.uniform(0, 6.3); far = abs(rnd.gauss(12, 90)); x = max(-HX - 8, min(HX + 8, math.cos(g) * 400)) + math.cos(g) * far; y = max(-HY - 8, min(HY + 8, math.sin(g) * 400)) + math.sin(g) * far; r = min(4.2, rnd.lognormvariate(math.log(1.0), .65)); bead(x, y, .02, r, min(1.1, r * .5))
o = mesh("water", wv, wf, wet); o.visible_shadow = False

# ---------------------------------------------------------------- light: low sun between the glazing bars, the sky through old glass
sun(SUN, float(env("SUN", 13)), (1, .80, .56), .5); sky((.70, .78, .92), (.46, .48, .50), float(env("SKY", .6)))
across = Vector((-SUN.y, SUN.x, 0)).normalized(); along = Vector((SUN.x, SUN.y, 0)).normalized(); bars = []
for k in range(-6, 9):                                                 # each bar's shadow is a strip across the bench
    m = along * (k * 1.5 - .55); w_ = .22 if k % 3 else .42; q = [m + across * 20 - along * w_ / 2, m - across * 20 - along * w_ / 2, m - across * 20 + along * w_ / 2, m + across * 20 + along * w_ / 2]; bars.append([p + SUN * 14 for p in q])
for q in bars: o = mesh("bar", q, [(0, 1, 2, 3)], None, smooth=False); o.visible_camera = o.visible_glossy = o.visible_diffuse = False
area((-6, -3, 6), (0, 0, 0), 7, 200, (.88, .93, 1.0)); area((3, 9, 5), (0, 0, .3), 8, 420, (.90, .95, 1.0))
s10 = 10
camera(vec("CAM", "-0.12,-0.31,0.25") * s10, vec("TGT", "0.02,0.04,0.03") * s10, float(env("LENS", 50)), float(env("FSTOP", 5.6)) * .8, vec("FOCUS", "-0.01,-0.02,0.05") * s10)
finish(sc, float(env("EXPO", .05)), "AgX - Medium High Contrast")
