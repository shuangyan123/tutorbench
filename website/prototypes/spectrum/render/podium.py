# Journal cover, "After You've Beaten Everyone, Then What?": an empty wooden winners' podium in a wet meadow at dawn. A
# medal hangs from the top step on its ribbon; nobody is there to wear it. Behind it the meadow runs on into ground mist,
# and the trees are only darker places in it. The sun is low behind the mist, off to the right: the fronts are in soft
# shade, the wet tops and the rim of the medal catch the glow, the grass is lit through.
# usage: python podium.py TEX_DIR OUT.png [W H SPP]      (numerals.png, planks.jpg from podium_texture.py; dawn.hdr is Poly
#        Haven's belfast_sunset_puresky, CC0; one unit is a metre)           tuning (env): EXPO SUN SKY FOG BLADES CAM TGT LENS
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from matter import Mat, camera, finish, grid, mesh, start, sun

a = sys.argv[1:]; T, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["900", "1100", "192"][len(a) - 2:]))
env = lambda k, d: float(os.environ.get(k, d)); vec = lambda k, d: Vector([float(v) for v in os.environ.get(k, d).split(",")])
sc = start(W, H, SPP, OUT, 7); sc.cycles.volume_bounces = 1; sc.cycles.transparent_max_bounces = 12; rnd = random.Random(11); rng = np.random.default_rng(11)
AZ, EL = env("SUNAZ", 58), env("SUNEL", 6.5); S = Vector((math.cos(math.radians(EL)) * math.cos(math.radians(AZ)), math.cos(math.radians(EL)) * math.sin(math.radians(AZ)), math.sin(math.radians(EL))))


def fast(name, V, quads, tris, mat, smooth=True, **colour):
    """a large mesh straight from arrays; colour attributes are per point"""
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set("co", np.float32(V).ravel()); q, t = np.int32(quads).reshape(-1, 4), np.int32(tris).reshape(-1, 3)
    me.loops.add(q.size + t.size); me.loops.foreach_set("vertex_index", np.concatenate([q.ravel(), t.ravel()])); me.polygons.add(len(q) + len(t))
    me.polygons.foreach_set("loop_start", np.int32(np.concatenate([np.arange(len(q)) * 4, q.size + np.arange(len(t)) * 3]))); me.polygons.foreach_set("loop_total", np.int32(np.concatenate([np.full(len(q), 4), np.full(len(t), 3)])))
    if smooth: me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.update(calc_edges=True)
    for k, c in colour.items(): me.color_attributes.new(k, "FLOAT_COLOR", "POINT").data.foreach_set("color", np.float32(np.concatenate([c, np.ones((len(c), 1))], 1)).ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(mat.m); return o


def ground(x, y):
    """the meadow floor: flat round the podium, a slow swell further out"""
    far = np.clip((np.hypot(x, y) - 3) / 10, 0, 1); return far * (.18 * np.sin(x * .11 + 1.3) * np.cos(y * .07) + .10 * np.sin(y * .19 + x * .05))


# ---------------------------------------------------------------- old decking: every board another strip of a photographed deck
def timber(name, wet):
    m = Mat(name, Specular_IOR_Level=.4); g = m.node("NewGeometry").outputs; pos = m.node("SeparateXYZ", None, {0: g["Position"]}).outputs; uv = m.node("UVMap").outputs[0]
    c = m.image(f"{T}/planks.jpg", uv, ext="REPEAT"); b = m.node("RGBToBW", None, {0: c}).outputs[0]; age = m.node("ObjectInfo").outputs["Random"]
    c = m.node("HueSaturation", None, {4: m.node("Gamma", None, {0: c, 1: .80}).outputs[0]}, Saturation=1.15, Value=1.75).outputs[0]; c = m.mix(1, c, m.mix(age, (1.08, .98, .88), (.90, .93, .96)), "MULTIPLY")
    blot = m.noise(5, 5, .65, g["Position"]); fine = m.noise(120, 5, .65, g["Position"])
    if not wet:                                                                                                       # the paint has stayed where the wood is sound and gone from the grain
        at = m.node("CombineXYZ", None, {0: m.math("DIVIDE", m.math("ADD", pos[0], 1.4), 2.8), 1: m.math("DIVIDE", pos[2], .6)}).outputs[0]; paint = m.math("MULTIPLY", m.image(f"{T}/numerals.png", at, color=False, ext="CLIP"), m.math("LESS_THAN", pos[1], .006))
        holds = m.step(m.math("ADD", m.math("ADD", m.math("MULTIPLY", b, 2.6), m.math("MULTIPLY", blot, .55)), m.math("MULTIPLY", fine, .35)), .26, .56); paint = m.math("MULTIPLY", paint, holds); c = m.mix(m.math("MULTIPLY", paint, .93), c, m.mix(blot, (.60, .58, .53), (.72, .71, .67)))
        damp = m.math("MULTIPLY", m.step(m.math("ADD", pos[2], m.math("MULTIPLY", m.math("SUBTRACT", blot, .5), .22)), .20, .02), .75); c = m.mix(damp, c, m.mix(1, c, (.42, .44, .34), "MULTIPLY"))           # rain splash, and green near the grass
        m.set(Base_Color=c, Roughness=m.math("SUBTRACT", .78, m.math("MULTIPLY", damp, .25)), Normal=m.bump(b, .9, .0035, m.bump(paint, .4, .0006)))
    else:                                                                                                             # dew: dark wet wood, water standing in beads and small pools
        pool = m.step(m.math("ADD", m.noise(9, 4, .6, g["Position"]), m.math("MULTIPLY", b, .25)), .56, .66); bead = m.voronoi(150, g["Position"], "SMOOTH_F1"); beads = m.math("MULTIPLY", m.step(bead, .42, .12), m.math("SUBTRACT", 1.0, pool))
        c = m.mix(m.math("ADD", .45, m.math("MULTIPLY", pool, .35)), c, m.mix(1, c, (.50, .47, .45), "MULTIPLY"))
        m.set(Base_Color=c, Roughness=m.math("SUBTRACT", .55, m.math("MULTIPLY", pool, .30)), Normal=m.bump(b, m.math("SUBTRACT", .8, m.math("MULTIPLY", pool, .6)), .0032), Coat_Weight=m.math("ADD", .28, m.math("MULTIPLY", m.math("MAXIMUM", pool, beads), .72), clamp=True),
              Coat_Roughness=.05, Coat_IOR=1.33, Coat_Normal=m.bump(m.math("ADD", m.math("MULTIPLY", beads, 1.0), m.math("MULTIPLY", b, .3)), .5, .0016))
    return m
side, top = timber("side", False), timber("top", True); core = Mat("core", Base_Color=(.03, .025, .02), Roughness=.9)


def board(x0, x1, y0, y1, z0, z1, m, run="X", face="Z"):
    """a plank between these bounds, its edges worn round and not quite straight; run is the way its grain goes, face the side with the figure"""
    lo, hi = Vector((x0, y0, z0)), Vector((x1, y1, z1)); mid = (lo + hi) / 2; ax = {"X": 0, "Y": 1, "Z": 2}; L = ax[run]; N = ax[face]; B = 3 - L - N; n = 60; half = [(hi[i] - lo[i]) / 2 for i in range(3)]; r = min(.0045, half[N] * .7); sd = rnd.uniform(0, 99)
    prof = []                                                                                                         # its cross section, corners rounded
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)): prof += [((half[B] - r) * sx + r * math.cos(math.radians(a0 + q)), (half[N] - r) * sy + r * math.sin(math.radians(a0 + q)), sx, sy) for q in (0, 22, 45, 68, 90)]
    k = len(prof); vs, uv = [], []; plank = rnd.randrange(5) * .3; wide = half[B] * 2; off = rnd.uniform(.012, max(.013, .288 - wide)); shift = rnd.uniform(0, 1.5); cup = rnd.uniform(-.0012, .0018)
    for i in range(n + 1):
        s = (i / n * 2 - 1) * half[L]; end = max(0, 1 - (half[L] - abs(s)) / .004)
        for b, d, sx, sy in prof:
            w = noise.noise(Vector((s * 6, b * 14, sd))) * .0011 + noise.noise(Vector((s * 38, b * 38, sd))) * .0005; chip = max(0, noise.noise(Vector((s * 30, sx * 9, sd + sy * 5))) - .38) * .012 if abs(abs(b) - half[B]) < r else 0
            p = [0, 0, 0]; p[L] = s; p[B] = b - sx * (chip + end * .001); p[N] = d + w + cup * (1 - (b / half[B]) ** 2) - sy * (chip * .8 + end * .0014); vs.append(p); uv.append(((s + shift) / 1.5, (plank + off + b + half[B] + (.02 if sy < 0 else 0)) / 1.5))
    o = mesh("board", vs, [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n) for j in range(k)] + [tuple(range(k)), tuple(n * k + j for j in reversed(range(k)))], m, uvs=uv); o.location = mid
    o.rotation_euler = [rnd.gauss(0, .0016) for _ in range(3)]; bm_flip(o); return o
def bm_flip(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()


D = .72; BLOCKS = [(-1.38, -.46, .40), (-.46, .46, .58), (.46, 1.38, .28)]; GAP, TH = .007, .024
iron = Mat("screw", Base_Color=(.16, .10, .07), Roughness=.7, Metallic=.6)
def screw(x, y, z, ny):
    bpy.ops.mesh.primitive_cylinder_add(radius=.0042, depth=.002, vertices=16, location=(x, y, z), rotation=(math.radians(90), 0, 0) if ny else (0, 0, 0)); bpy.context.object.data.materials.append(iron.m)
for x0, x1, h in BLOCKS:
    mesh("core", [(x, y, z) for z in (0, h - TH - .002) for x, y in ((x0 + .024, .024), (x1 - .024, .024), (x1 - .024, D - .02), (x0 + .024, D - .02))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], core, smooth=False)
    n = max(2, round(h / .135)); bh = (h - TH) / n
    for k in range(n):
        z0, z1 = k * bh + GAP / 2, (k + 1) * bh - GAP / 2; board(x0 + rnd.uniform(.001, .005), x1 - rnd.uniform(.001, .005), 0, .022, z0, z1, side, "X", "Y")
        for sx in (x0 + .045, x1 - .045):
            for sz in (z0 + .028, z1 - .028): screw(sx + rnd.uniform(-.004, .004), -.0012, sz + rnd.uniform(-.004, .004), True)
        for xs in (x0, x1): board(xs - .011 if xs == x0 else xs - .013, xs + .013 if xs == x0 else xs + .011, .024, D - .004, z0, z1, side, "Y", "X")
    tw = (D + .03) / 5
    for k in range(5):
        y0, y1 = -.020 + k * tw + GAP / 2, -.020 + (k + 1) * tw - GAP / 2; e = .010 if h > .5 else .004; board(x0 - e + rnd.uniform(-.002, .002), x1 + e + rnd.uniform(-.002, .002), y0, y1, h - TH, h, top, "X", "Z")
        for sx in (x0 + .05, x1 - .05):
            for sy in (y0 + .03, y1 - .03): screw(sx, sy, h + .0006, False)
TOP = .58

# ---------------------------------------------------------------- the medal: struck brass, gilt, on a ribbon laid over the edge
silk = Mat("silk", Roughness=.42, Sheen_Weight=.6, Sheen_Roughness=.35, Specular_IOR_Level=.35); su = silk.node("SeparateXYZ", None, {0: silk.node("UVMap").outputs[0]}).outputs
rib = silk.node("TexWave", {"wave_type": "BANDS", "bands_direction": "Y"}, {0: silk.node("UVMap").outputs[0]}, Scale=70.0).outputs[1]; stripe = silk.math("MULTIPLY", silk.step(su[0], .36, .39), silk.step(su[0], .64, .61))
silk.set(Base_Color=silk.mix(stripe, (.32, .012, .018), (.72, .69, .62)), Normal=silk.bump(rib, .35, .0004))
gold = Mat("gold", Metallic=1.0); rubbed = gold.noise(90, 4, .6); gold.set(Base_Color=gold.mix(rubbed, (.95, .66, .26), (.80, .50, .18)), Roughness=gold.math("ADD", .18, gold.math("MULTIPLY", rubbed, .22)), Normal=gold.bump(gold.noise(420, 3, .6), .08, .0004))
RW, RX, R = .026, .24, .043; MZ = TOP - .205; EY = -.020
def ribbon(s):
    pts = [(RX + s * (.075 - .045 * u), .235 - .245 * u, TOP + .0016 + .0035 * math.sin(u * 7 + s) ** 2 * (1 - u)) for u in np.linspace(0, 1, 16)]
    pts += [(RX + s * .030, EY + .004 + .0085 * math.cos(t), TOP - .0065 + .0085 * math.sin(t)) for t in np.linspace(math.radians(80), math.radians(180), 9)]; y = EY - .0045
    pts += [(RX + s * (.030 * (1 - u) + .003 * u), y - .003 * u - .0014 * s, TOP - .0065 - (TOP - .0065 - (MZ + R + .010)) * u) for u in np.linspace(.04, 1, 18)]; n = len(pts); run = [0]
    for p, q in zip(pts, pts[1:]): run.append(run[-1] + math.dist(p, q))
    vs = [(x + (j / 6 - .5) * RW, yy + .0008 * math.sin(j * 1.3 + i * .5), z + (.0008 * math.sin(j + i * .7) if i < 15 else 0)) for i, (x, yy, z) in enumerate(pts) for j in range(7)]
    o = mesh("ribbon", vs, [(i * 7 + j, i * 7 + j + 1, i * 7 + j + 8, i * 7 + j + 7) for i in range(n - 1) for j in range(6)], silk, uvs=[(j / 6, run[i] / RW) for i in range(n) for j in range(7)]); k = o.modifiers.new("t", "SOLIDIFY"); k.thickness = .0007
for s in (-1, 1): ribbon(s)
def relief(u, v):
    """the face of the medal: a rim of beads, a laurel wreath, a star"""
    t, r = u * 2 * math.pi, v; z = .0022
    if r > .985: z -= (r - .985) / .015 * .0022
    elif r > .90: z += .0010
    elif r > .84: z += .0007 * abs(math.sin(t * 36)) - .0002
    elif r > .56 and abs(((t + math.pi / 2) % (2 * math.pi)) - math.pi) < 2.65: z += .0013 * max(0, 1 - ((r - .70) / .12) ** 2) * (.35 + .65 * abs(math.sin(t * 11 + (r - .70) * 26)))
    else: q = (t - math.pi / 2) % (2 * math.pi / 5) - math.pi / 5; edge = .44 * math.cos(math.pi / 5 * 2) / math.cos(2 * math.pi / 5 - 0) * (.42 + .58 * (abs(q) / (math.pi / 5)) ** 1.0); z += .0016 * max(0, 1 - r / max(.05, edge)) ** .7
    return Vector((R * r * math.cos(t), R * r * math.sin(t), z))
Mx = Matrix.Translation((RX, EY - .0105, MZ)) @ Matrix.Rotation(math.radians(env("MEDALTURN", 15)), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "X")
o = grid("medal", lambda u, v: relief(u, max(.001, v)), 360, 90, gold, closed_u=True); o.matrix_world = Mx
o = grid("rim", lambda u, v: Vector((R * math.cos(u * 2 * math.pi), R * math.sin(u * 2 * math.pi), -.0025 + .0025 * v)), 180, 2, gold, closed_u=True); o.matrix_world = Mx
bpy.ops.mesh.primitive_torus_add(major_radius=.0085, minor_radius=.0013, major_segments=40, minor_segments=10); o = bpy.context.object; o.matrix_world = Matrix.Translation((RX, EY - .0095, MZ + R + .007)) @ Matrix.Rotation(math.radians(90), 4, "X"); o.data.materials.append(gold.m); o.data.shade_smooth()

# ---------------------------------------------------------------- the camera comes first: grass grows only where it looks
cam = camera(vec("CAM", "-1.5,-4.5,.74"), vec("TGT", ".1,.3,.72"), env("LENS", 45), env("FSTOP", 5.0), (0, -.05, .35)); C, A = cam.location, vec("TGT", ".1,.3,.72"); head = math.atan2(A.y - C.y, A.x - C.x); hfov = 2 * math.atan(18 * W / H / cam.data.lens)
earth = Mat("earth", Roughness=.95); en = earth.noise(3, 6, .65); earth.set(Base_Color=earth.ramp(en, (.3, (.018, .020, .010)), (.7, (.050, .052, .022)))); xs, ys = np.meshgrid(np.linspace(-90, 90, 260), np.linspace(-12, 150, 260)); n = 260; q = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None]).ravel()
fast("ground", np.stack([xs.ravel(), ys.ravel(), ground(xs, ys).ravel()], 1), np.stack([q, q + 1, q + n + 1, q + n], 1), [], earth)

# ---------------------------------------------------------------- the meadow: three grasses, some of last year's straw among them, seed heads, dew
def living(name, attr, shine=.4, through=.45, gain=1.7):
    """a leaf: glossy, and lit through from behind"""
    m = Mat(name, Roughness=shine, Specular_IOR_Level=.45); c = m.node("Attribute", {"attribute_name": attr}).outputs[0]; m.set(Base_Color=c); t = m.node("BsdfTranslucent", None, {0: m.node("HueSaturation", None, {4: c}, Hue=.485, Saturation=1.15, Value=gain).outputs[0]})
    return m.surface(m.node("MixShader", None, {0: through, 1: m.b.outputs[0], 2: t.outputs[0]}).outputs[0])
blade = living("blade", "col"); NB = int(env("BLADES", 520000)); R0, R1 = .7, 80; rr = np.linspace(R0, R1, 5000); cdf = np.cumsum(rr * np.where(rr < 6, 1, (6 / rr) ** 1.2)); r = np.interp(rng.random(NB), cdf / cdf[-1], rr); ph = head + (rng.random(NB) - .5) * (hfov + .45)
bx, by = C.x + r * np.cos(ph), C.y + r * np.sin(ph); keep = ~((bx > -1.395) & (bx < 1.395) & (by > -.006) & (by < D + .02)); bx, by, r = bx[keep], by[keep], r[keep]; nb = len(bx)
clump = .5 + .5 * np.sin(bx * 1.9 + np.sin(by * 1.1) * 2.1 + .4) * np.cos(by * 1.5 + np.sin(bx * .9) * 1.6); patch = .5 + .5 * np.sin(bx * .45 + 1.1 + np.sin(by * .31) * 1.5) * np.sin(by * .38 + .6)
near = np.clip(np.hypot(np.clip(np.abs(bx) - 1.38, 0, None), np.clip(np.abs(by - D / 2) - D / 2, 0, None)) / .9, 0, 1); kind = rng.random(nb)                             # fine leaves, broad leaves, tall stalks
hgt = (.06 + .17 * rng.random(nb) ** 1.5) * (.55 + .85 * clump) * (.80 + .20 * near); broad = kind > .80; tall = (kind < .030) & (r > 1.8); hgt[broad] *= .85; hgt[tall] = .34 + .24 * rng.random(tall.sum())
wd = np.where(broad, .0052, .0022) * (.75 + .6 * rng.random(nb)) * np.maximum(1, r / 9); wd[tall] = .0017 * np.maximum(1, r[tall] / 6); yaw = rng.random(nb) * 2 * np.pi; lean = np.where(tall, .16, .20 + .85 * rng.random(nb) ** 1.6); go = np.where(rng.random(nb) < .5, 2.4 + .8 * np.sin(bx * .4 + by * .2) + rng.normal(0, .5, nb), rng.random(nb) * 2 * np.pi)
droop = np.where(tall, .1, .2 + .9 * rng.random(nb) ** 2); TT = np.array([0, .25, .5, .72, .88, 1.0]); P = np.zeros((nb, 6, 3)); bz = ground(bx, by) - .008
for k, t in enumerate(TT): P[:, k, 0] = bx + np.cos(go) * lean * hgt * t ** 1.8; P[:, k, 1] = by + np.sin(go) * lean * hgt * t ** 1.8; P[:, k, 2] = bz + hgt * (t - .40 * lean * t * t - .32 * droop * t ** 4)
side_ = np.stack([np.cos(yaw), np.sin(yaw), .12 * np.sin(yaw * 3)], 1); V = np.zeros((nb, 11, 3))
for k in range(5): half = (wd * np.array([.8, 1, .92, .68, .36])[k] / 2)[:, None]; tw = side_ * half; V[:, 2 * k] = P[:, k] - tw; V[:, 2 * k + 1] = P[:, k] + tw
V[:, 10] = P[:, 5]; off = (np.arange(nb) * 11)[:, None]; quads = (off[:, None] + np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6], [6, 7, 9, 8]])[None]).reshape(-1, 4); tris = off + np.array([[8, 9, 10]])
mixc = lambda a_, b_, t: np.array(a_)[None] * (1 - t[:, None]) + np.array(b_)[None] * t[:, None]
col = mixc((.040, .100, .018), (.115, .185, .034), rng.random(nb)) * (.8 + .45 * patch[:, None]); old = rng.random(nb) < .06 + .08 * patch; col[old] = mixc((.27, .21, .10), (.38, .31, .17), rng.random(old.sum())); col[tall] = mixc((.20, .19, .08), (.34, .27, .14), rng.random(tall.sum()))
fade = np.array([.45, .45, .75, .75, .95, .95, 1.05, 1.05, 1.1, 1.1, 1.1]); fast("grass", V.reshape(-1, 3), quads, tris, blade, col=(col[:, None] * fade[None, :, None]).reshape(-1, 3))
# seed heads: loose panicles, each a stem with short side stalks and spikelets
SV, SF, SC = [], [], []
def spike(p, d, L, w, c):
    e = d.orthogonal().normalized(); f = d.cross(e); s = len(SV)
    for u, k in ((0, .15), (.35, 1), (.7, .75), (1, .05)): SV.extend([p + d * L * u + (e * math.cos(g) + f * math.sin(g)) * w * k for g in (0, 2.09, 4.19)]); SC.extend([c] * 3)
    for i in range(3): SF.extend([(s + 3 * i + j, s + 3 * i + (j + 1) % 3, s + 3 * i + 3 + (j + 1) % 3, s + 3 * i + 3 + j) for j in range(3)])
for i in np.where(tall & (r < 26))[0][:4200]:
    tip, low = Vector(P[i, 5]), Vector(P[i, 3]); d = (tip - low).normalized(); L = rnd.uniform(.05, .10); c = tuple(v * rnd.uniform(.8, 1.2) for v in (.36, .27, .16)); m_ = 15 if r[i] < 9 else 6; big = 1 if r[i] < 9 else 1.8
    for k in range(m_): u = k / m_; g = k * 2.4; e = d.orthogonal().normalized(); f = d.cross(e); o_ = (e * math.cos(g) + f * math.sin(g)); spike(tip - d * L * (1 - u) + o_ * .006 * (1 - u) * rnd.uniform(.3, 1.3), (d + o_ * .55 * (1 - u * .6)).normalized(), rnd.uniform(.007, .012) * big, .0012 * big, c)
fast("seeds", [tuple(v) for v in SV], SF, [], living("seed", "col", .6, .4, 1.4), col=np.array(SC))
drop = Mat("dew", Base_Color=(1, 1, 1), Roughness=0, IOR=1.33, Transmission_Weight=1.0); pick = np.where((r > 1.7) & (r < 5.2) & ~tall)[0]; pick = rng.permutation(pick)[:int(env("DEW", 9000))]                                                        # beads of dew hang near the tips
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1); s0 = bpy.context.object; sv = np.array([v.co for v in s0.data.vertices]); sf = np.array([p.vertices[:] for p in s0.data.polygons]); bpy.data.objects.remove(s0)
at = P[pick, 4] * .5 + P[pick, 5] * .5; size = (.0006 + .0008 * rng.random(len(pick)) ** 2)[:, None, None]; fast("dew", (at[:, None] + sv[None] * size - np.array([0, 0, .0005])).reshape(-1, 3), [], (np.arange(len(pick))[:, None, None] * len(sv) + sf[None]).reshape(-1, 3), drop)

# ---------------------------------------------------------------- trees, grown branch by branch; the mist has most of them
bark = Mat("bark", Base_Color=(.045, .038, .032), Roughness=.9); leafy = living("leafy", "col", .5, .4, 1.6)
def tree(seed, height, leaves, spread=1.0):
    """a broadleaf tree of this height standing at the origin: returns its two meshes"""
    g = random.Random(seed); BV, BF, tips = [], [], []
    def tube(p, q, r0, r1):
        d = (q - p).normalized(); e = d.orthogonal().normalized(); f = d.cross(e); s = len(BV)
        for c, rad in ((p, r0), (q, r1)): BV.extend([c + (e * math.cos(t * math.pi / 3) + f * math.sin(t * math.pi / 3)) * rad for t in range(6)])
        BF.extend([(s + t, s + (t + 1) % 6, s + 6 + (t + 1) % 6, s + 6 + t) for t in range(6)])
    def grow(p, d, L, rad, depth):
        n = 4 if depth < 3 else 3
        for i in range(n):
            d = (d + Vector((g.gauss(0, 1), g.gauss(0, 1), g.gauss(0, .7))) * (.035 if depth == 0 else .09 + .045 * depth) + Vector((0, 0, .045 if depth < 5 else -.03))).normalized(); q = p + d * L / n; r2 = rad * (1 - .22 / n * (i + 1) ** .5); tube(p, q, rad, r2); p, rad = q, r2
            if 2 <= depth < 6 and i < n - 1 and g.random() < .55: grow(p, (d + Vector((g.gauss(0, 1), g.gauss(0, 1), g.gauss(.1, .6))) * .95).normalized(), L * g.uniform(.45, .7), rad * .5, depth + 1)
            if depth >= 5: tips.append((p.copy(), d.copy()))
        if depth >= 6 or rad < .008: tips.append((p, d)); return
        k = 4 if depth < 1 else 3 if depth < 3 else 2; t0 = g.uniform(0, 6.28)
        for i in range(k):
            t = t0 + i * 6.283 / k + g.gauss(0, .3); e = d.orthogonal().normalized(); f = d.cross(e); o_ = e * math.cos(t) + f * math.sin(t); grow(p, (d * g.uniform(.7, 1.0) + o_ * g.uniform(.45, 1.15) * spread + Vector((0, 0, .16))).normalized(), L * g.uniform(.70, .96), rad * g.uniform(.58, .74), depth + 1)
    grow(Vector((0, 0, -.2)), Vector((g.gauss(0, .03), g.gauss(0, .03), 1)).normalized(), height * .21, height * .036, 0)
    TP = np.array([t[0] for t in tips]); r2 = np.random.default_rng(seed); wt = r2.random(len(TP)) ** 2.2; k = r2.choice(len(TP), leaves, p=wt / wt.sum()); c = TP[k] + r2.normal(0, .20, (leaves, 3)) * np.array([1, 1, .8]); z = TP[:, 2].max(); u = r2.normal(0, 1, (leaves, 3)); u /= np.linalg.norm(u, axis=1)[:, None]; v = np.cross(u, r2.normal(0, 1, (leaves, 3))); v /= np.linalg.norm(v, axis=1)[:, None]
    s = (.055 + .055 * r2.random(leaves))[:, None] * height / 9; LV = np.stack([c - u * s, c + v * s * .55, c + u * s, c - v * s * .55], 1).reshape(-1, 3); hue = r2.random(leaves); col = mixc((.030, .055, .014), (.075, .095, .026), hue); return BV, BF, LV, np.arange(leaves * 4).reshape(-1, 4), np.repeat(col, 4, 0), len(tips)
kinds = []
for seed, hh, n, sp in ((3, 9.0, int(env("LEAVES", 120000)), 1.05), (8, 9.5, 45000, .85), (21, 8.0, 45000, 1.1), (34, 10.0, 45000, .75)):
    BV, BF, LV, LF, LC, nt = tree(seed, hh, n, sp); kinds.append((fast("wood", [tuple(v) for v in BV], BF, [], bark), fast("leaves", LV, LF, [], leafy, col=LC))); print("tree", seed, len(BV), "points", nt, "tips", "top", round(max(v[2] for v in LV), 1))
def plant(k, x, y, s, turn, sink=0.0, wide=1.0):
    for i, src in enumerate(kinds[k]): o = bpy.data.objects.new("tree", src.data); sc.collection.objects.link(o); o.location = (x, y, float(ground(np.float64(x), np.float64(y))) - sink); o.scale = (s * wide, s * wide, s); o.rotation_euler[2] = turn
for pair in kinds:
    for o in pair: o.hide_render = True; o.location.z = -50
plant(0, env("TX", 4.2), env("TY", 44), env("TS", .95), env("TR", 1.0))
x = -46.0
while x < 78: plant(rnd.choice((1, 2, 3)), x, 96 + rnd.uniform(-9, 9), rnd.uniform(.55, 1.12), rnd.uniform(0, 6.28), rnd.uniform(.4, 2.2), rnd.uniform(1.0, 1.35)); x += rnd.uniform(1.6, 5.5)
for _ in range(16): plant(rnd.choice((1, 2, 3)), rnd.uniform(-10, 70), rnd.uniform(84, 92), rnd.uniform(.20, .42), rnd.uniform(0, 6), .8, 1.5)                                                                       # scrub along the edge

# ---------------------------------------------------------------- light: a real dawn turned to put its sun behind the mist, and the sun itself
sun(S, env("SUN", 8.0), (1, .70, .46), 1.6); w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; t = w.node_tree; mp = t.nodes.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (0, 0, math.radians(142.3 - AZ)); tx = t.nodes.new("ShaderNodeTexEnvironment"); tx.image = bpy.data.images.load(f"{T}/dawn.hdr")
t.links.new(t.nodes.new("ShaderNodeTexCoord").outputs["Generated"], mp.inputs[0]); t.links.new(mp.outputs[0], tx.inputs[0]); dot = t.nodes.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"; dot.inputs[1].default_value = S; t.links.new(mp.inputs[0].links[0].from_socket, dot.inputs[0]); lit = tx.outputs[0]
for power, gain, c in ((26000, env("DISC", 90), (1, .82, .62)), (420, env("HALO", 2.6), (1, .70, .46)), (30, env("GLOW", .8), (1, .62, .44))):                    # its disc, pale through the mist, and the light round it
    up = t.nodes.new("ShaderNodeMath"); up.operation = "POWER"; up.use_clamp = True; up.inputs[1].default_value = power; t.links.new(dot.outputs["Value"], up.inputs[0]); k = t.nodes.new("ShaderNodeVectorMath"); k.operation = "SCALE"; k.inputs[0].default_value = tuple(v * gain for v in c); t.links.new(up.outputs[0], k.inputs["Scale"])
    ad = t.nodes.new("ShaderNodeVectorMath"); t.links.new(lit, ad.inputs[0]); t.links.new(k.outputs[0], ad.inputs[1]); lit = ad.outputs[0]
t.links.new(lit, t.nodes["Background"].inputs[0]); t.nodes["Background"].inputs[1].default_value = env("SKY", .42)
def mist(y0, z1, density, ahead=.55):
    """one layer of ground mist; several, each lower and thicker than the last, make it thin out upwards"""
    m = bpy.data.materials.new("mist"); m.use_nodes = True; t = m.node_tree; t.nodes.remove(t.nodes["Principled BSDF"]); v = t.nodes.new("ShaderNodeVolumeScatter"); v.inputs["Color"].default_value = (.95, .96, 1, 1); v.inputs["Density"].default_value = density; v.inputs["Anisotropy"].default_value = ahead; t.links.new(v.outputs[0], t.nodes["Material Output"].inputs["Volume"])
    mesh("mist", [(x, y, z) for z in (-1, z1) for x, y in ((-120, y0), (120, y0), (120, 140), (-120, 140))], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, smooth=False)
F = env("FOG", .0085)
for y0, z1, k in ((7, .9, 1.6), (5, 1.9, 1.0), (2.5, 3.6, .6), (-8, 7.5, .35)): mist(y0, z1, F * k)
finish(sc, env("EXPO", .20), os.environ.get("LOOK", "AgX - High Contrast"))
