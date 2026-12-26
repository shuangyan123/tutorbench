# Journal cover, "Why Good Learning Resources Fail to Reach the People Who Need Them": a wall of library shelves and a
# rolling ladder hooked onto its brass rail. High up, one red book has been drawn half out of its row, and the last sun
# comes through a tall window off to the left and lies across that shelf in the shape of the panes.
# The books come from shelf_texture.py: every one has boards, a rounded spine, a page block, and wear of its own.
# usage: python ladder.py TEX_DIR OUT.png [W H SPP]      (shelf_texture.py, wood_texture.py)            tuning (env): EXPO SUN SKY SUNDIR CAM TGT LENS      1 unit = 1 m
import json, math, os, random, sys
import numpy as np
import bpy
from mathutils import Vector, Matrix
from matter import Mat, start, finish, mesh, grid, aim, sun, area, sky, camera, scanned

a = sys.argv[1:]; T, OUT = os.path.abspath(a[0]), os.path.abspath(a[1])
W, H, SPP = (int(a[i]) if len(a) > i else d for i, d in ((2, 900), (3, 1100), (4, 160)))
env = lambda k, d: float(os.environ.get(k, d)); vec = lambda k, d: Vector([float(v) for v in os.environ.get(k, d).split(",")])
sc = start(W, H, SPP, OUT, 8); rnd = random.Random(5); D = json.load(open(f"{T}/books.json")); X0, X1, Z0, Z1 = D["view"]

# ---------------------------------------------------------------- books, all of them in one mesh
V, FACES, UV, DYE, KIND, EDGE, SPINE = [], [], [], [], [], [], []                                                 # per corner point
PV, PF, PC, PU = [], [], [], []                                                                                   # page blocks: points, faces, tone, place across the leaves


def book(b):
    x, z, w, h, d = (b[k] for k in "xzwhd"); y0 = .034 - b["pull"]; kind = b["kind"]; th = .0009 if kind == "paper" else .0028; r = w * b["round"]
    n = 12; j = r + (.0 if kind == "paper" else .0075); dip = 0 if kind == "paper" else .0013; piv = Vector((x + (w if b["lean"] > 0 else 0), 0, z)); R = Matrix.Rotation(b["lean"], 3, "Y")
    put = lambda px, py, pz: piv + R @ (Vector((x + px, y0 + py, z + pz)) - piv)
    # the outside of the case, seen from above: fore edge, joint, round of the spine, joint, fore edge; and how rubbed each place is
    side = [(0, d, .7), (0, d * .5, 0), (0, j + .004, 0), (dip, j, 0), (dip * .4, j - .003, .1), (.0002, r + .0008, .75)] if kind != "paper" else [(0, d, .5), (0, d * .5, 0), (0, .001, .4)]
    arc = [(w / 2 - w / 2 * math.cos(math.pi * i / n) * .985, r - r * math.sin(math.pi * i / n) ** .75, .12) for i in range(1, n)] if r > .001 else [(w * i / n, 0, .05) for i in range(1, n)]
    out = side + arc + [(w - px, py, e) for px, py, e in reversed(side)]; m = len(out); spine = range(len(side) - 1, len(side) + len(arc) + 1)
    pts = np.array([(p[0], p[1]) for p in out]); q = pts.copy(); c = np.array([w / 2, d * .5])                       # the inside of the case
    q[:, 0] = np.clip(pts[:, 0], th, w - th); q[:, 1] = np.where(pts[:, 1] < r + .002, pts[:, 1] + th * .8, pts[:, 1])
    lv = [(0, .0007, .8), (.0009, 0, .9), (.010, 0, .12)]
    for t in sorted(b.get("at", [])): lv += [(t * h - .0030, 0, 0), (t * h - .0012, -.0019, .35), (t * h + .0012, -.0019, .35), (t * h + .0030, 0, 0)]
    if not b.get("at"): lv += [(h * .33, 0, 0), (h * .66, 0, 0)]
    lv += [(h - .010, 0, .12), (h - .0009, 0, 1), (h, .0007, .9)]; s0 = len(V); dye = b["dye"]; code = {"cloth": 0.0, "leather": .5, "paper": 1.0}[kind]
    for z1, off, e in lv:
        for i, (px, py, rub) in enumerate(out):
            on = i in spine; k = abs(px / w - .5) * 2 if on else 1; o = off * (1 if on or off > 0 else 0) * (1 - .5 * k * k if off < 0 else 1)
            V.append(put(px + (o if px < w / 2 else -o) * (0 if off < 0 else 1), py + o * (1 if on else 0), z1)); UV.append(((b["x"] + px - X0) / (X1 - X0), (z + z1 - Z0) / (Z1 - Z0))); DYE.append((*dye, b["age"])); KIND.append(code); EDGE.append(min(1, max(rub, e * (1 if on or rub > .5 else .8)))); SPINE.append(1.0 if on else 0.0)
    L = len(lv)
    for l in range(L - 1):
        for i in range(m - 1): FACES.append((s0 + l * m + i, s0 + l * m + i + 1, s0 + (l + 1) * m + i + 1, s0 + (l + 1) * m + i))
    for top in (0, 1):                                                                                                 # the thickness of boards and spine, then a little of the inside
        zz = lv[-1][0] if top else 0; s1 = len(V)
        for dz in (0, -.006 if top else .006):
            for i, (px, py) in enumerate(q): V.append(put(px, py, zz + dz)); UV.append((-1, -1)); DYE.append((*(v * .8 for v in dye), b["age"])); KIND.append(code); EDGE.append(.55); SPINE.append(0.0)
        o0 = s0 + (L - 1) * m if top else s0
        for i in range(m - 1): FACES.append((o0 + i, o0 + i + 1, s1 + i + 1, s1 + i)); FACES.append((s1 + i, s1 + i + 1, s1 + m + i + 1, s1 + m + i))
    # the leaves: a block set in from the boards, rounded at the back, hollow at the fore edge, never quite flat on top
    in_, s2, tone = (.0 if kind == "paper" else .003), len(PV), rnd.uniform(0, 1); u0 = rnd.uniform(0, 50); N = 10
    for z1 in (in_, h - in_):
        for i in range(N + 1):
            f = i / N; px = th + (w - 2 * th) * f; yb = r * (1 - math.sin(math.pi * f) ** .75) + th + .001; yf = d - in_ - .5 * r * math.sin(math.pi * f); up = (rnd.uniform(-.0004, .0002) if z1 > .01 and 0 < i < N else 0)
            for py in (yb, yf): PV.append(put(px, py, z1 + up)); PC.append((tone, .0, 0, 1)); PU.append((u0 + px, py))
    m2 = 2 * (N + 1)
    for i in range(N):
        k = s2 + 2 * i; PF.extend([(k + m2, k + m2 + 2, k + m2 + 3, k + m2 + 1), (k + 1, k + 3, k + 3 + m2, k + 1 + m2), (k, k + 2, k + 2 + m2, k + m2)])
    PF.extend([(s2, s2 + 1, s2 + 1 + m2, s2 + m2), (s2 + 2 * N, s2 + 2 * N + 1, s2 + 2 * N + 1 + m2, s2 + 2 * N + m2)])
    if kind != "paper":                                                                                                # the headband: a coloured cord worked over the end of the back
        s3 = len(PV); col = rnd.choice([(.25, .02, .02), (.5, .42, .2), (.03, .06, .14), (.5, .47, .4)])
        for i in range(N + 1):
            f = .06 + .88 * i / N; px = w * f; yb = r * (1 - math.sin(math.pi * f) ** .75) + th
            for dy, dz in ((.0002, 0), (.0002, .0022), (.0024, .0026), (.0030, 0)): PV.append(put(px, yb + dy, h - in_ + dz - .0004)); PC.append((*col, 0)); PU.append((px * 1.0, 0))
        for i in range(N):
            for q1 in range(3): k = s3 + 4 * i + q1; PF.append((k, k + 1, k + 5, k + 4))


for b in D["books"]: book(b)
cv = Mat("bindings", Specular_IOR_Level=.35, Sheen_Roughness=.4); at = lambda n, o=0: cv.node("Attribute", {"attribute_name": n}).outputs[o]
dye, age, kind, rub, front = at("dye"), at("dye", 3), at("kind", 2), at("rub", 2), at("front", 2); uv = cv.node("UVMap").outputs[0]
obj = cv.coords("Object"); m3 = cv.node("SeparateColor", None, {0: cv.image(f"{T}/spines-mask.png", uv, color=False)}).outputs; gilt, stuck = cv.math("MULTIPLY", m3[0], front), cv.math("MULTIPLY", m3[1], front)
leather, paper = cv.math("COMPARE", kind, .5, .2), cv.math("GREATER_THAN", kind, .8); cloth = cv.math("LESS_THAN", kind, .2)
fine, mid, wide = cv.noise(900, 3, .6, obj), cv.noise(130, 5, .62, obj), cv.noise(24, 4, .6, obj)
base = cv.mix(front, dye, cv.image(f"{T}/spines.png", uv)); base = cv.mix(.9, base, cv.ramp(wide, (.3, .62), (.7, 1.25)), "MULTIPLY")
base = cv.mix(cv.math("MULTIPLY", leather, .75), base, cv.mix(1, base, cv.ramp(mid, (.32, .34), (.62, 1.4)), "MULTIPLY"))                      # calf is never one brown
wear = cv.step(cv.math("ADD", cv.math("MULTIPLY", rub, cv.math("ADD", .52, cv.math("MULTIPLY", age, .34))), cv.math("MULTIPLY", cv.math("SUBTRACT", mid, .5), 1.1)), .52, .74)
wear = cv.math("MULTIPLY", wear, cv.math("SUBTRACT", 1.0, stuck)); base = cv.mix(cv.math("MULTIPLY", wear, .72), base, cv.mix(.62, base, (.36, .25, .15)))
base = cv.mix(gilt, base, (.82, .58, .27)); up = cv.node("SeparateXYZ", None, {0: cv.node("NewGeometry").outputs["Normal"]}).outputs[2]
base = cv.mix(cv.math("MULTIPLY", cv.step(up, .5, .95), .35), base, (.32, .30, .28))                                                                   # dust on what faces up
weave = cv.math("ADD", cv.math("MULTIPLY", cv.noise(1.0, 1, .5, cv.coords("Object", (260, 260, 2400))), .5), cv.math("MULTIPLY", cv.noise(1.0, 1, .5, cv.coords("Object", (2400, 2400, 260))), .5))
grain = cv.voronoi(620, obj, "SMOOTH_F1"); hi = cv.node("Mix", {"data_type": "FLOAT"}, {0: leather, 2: weave, 3: grain}).outputs[0]
rough = cv.math("ADD", cv.math("SUBTRACT", .74, cv.math("MULTIPLY", leather, .30)), cv.math("MULTIPLY", wear, .22)); rough = cv.math("ADD", rough, cv.math("MULTIPLY", cv.math("SUBTRACT", mid, .5), .3))
rough = cv.node("Mix", {"data_type": "FLOAT"}, {0: gilt, 2: rough, 3: .30}).outputs[0]
hgt = cv.math("ADD", cv.math("MULTIPLY", hi, .30), cv.math("SUBTRACT", cv.math("MULTIPLY", stuck, .8), cv.math("MULTIPLY", gilt, .5)))
cv.set(Base_Color=base, Roughness=rough, Metallic=gilt, Sheen_Weight=cv.math("MULTIPLY", cloth, .12), Coat_Weight=cv.math("MULTIPLY", leather, .22), Coat_Roughness=.35, Normal=cv.bump(hgt, .55, .0005, cv.bump(mid, .25, .0016)))
o = mesh("books", V, FACES, cv); me = o.data; me.uv_layers.new(name="uv"); li = np.empty(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", li); me.uv_layers[0].data.foreach_set("uv", np.float32(UV)[li].ravel())
def give(me, name, kind, data): t = me.attributes.new(name, kind, "POINT"); t.data.foreach_set("color" if "COLOR" in kind else "value", np.float32(data).ravel())
give(me, "dye", "FLOAT_COLOR", DYE); give(me, "kind", "FLOAT", KIND); give(me, "rub", "FLOAT", EDGE); give(me, "front", "FLOAT", SPINE)
me.set_sharp_from_angle(angle=math.radians(48))
pg = Mat("leaves", Roughness=.9, Specular_IOR_Level=.2); pu = pg.node("UVMap").outputs[0]; pc = pg.node("Attribute", {"attribute_name": "tone"}); one = pg.node("SeparateColor", None, {0: pc.outputs[0]}).outputs[0]
leaf = pg.noise(1.0, 3, .7, pg.node("Mapping", None, {0: pu}, Scale=(2600, 5, 1)).outputs[0]); sig = pg.noise(1.0, 2, .5, pg.node("Mapping", None, {0: pu}, Scale=(260, 2, 1)).outputs[0])
page = pg.mix(1, pg.ramp(one, (0, (.50, .40, .26)), (.5, (.60, .52, .38)), (1, (.38, .27, .15))), pg.ramp(pg.math("ADD", pg.math("MULTIPLY", leaf, .6), pg.math("MULTIPLY", sig, .4)), (.32, .42), (.62, 1.08)), "MULTIPLY"); page = pg.mix(pg.math("MULTIPLY", pg.noise(60, 4, .6), .5), page, (.24, .21, .18))
pg.set(Base_Color=pg.mix(pc.outputs[3], pc.outputs[0], page), Normal=pg.bump(leaf, .5, .0006)); p = mesh("leaves", PV, PF, pg, smooth=False); me = p.data; me.uv_layers.new(name="uv"); li = np.empty(len(me.loops), np.int64); me.loops.foreach_get("vertex_index", li)
me.uv_layers[0].data.foreach_set("uv", np.float32(PU)[li].ravel()); give(me, "tone", "FLOAT_COLOR", PC)

# ---------------------------------------------------------------- joinery: every board its own piece of oak
oak = scanned("oak", f"{T}/oak.jpg", 1.83, (.66, .49, .355), 1.25, .95, .40, .28, .45, .0010, apart=True); back = scanned("back", f"{T}/oak.jpg", 1.83, (.34, .23, .15), 1.2, .9, .5, .08, .4, .001, apart=True)
def board(loc, size, m=oak, r=.003, rot=(0, 0, 0), run="X"):
    """a planed board, its edges just broken; run is the way the grain goes"""
    ax = "XYZ".index(run); s = [size[ax]] + [size[i] for i in range(3) if i != ax]; bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(scale=True)
    B = Matrix(((1, 0, 0), (0, 1, 0), (0, 0, 1))) if run == "X" else (Matrix(((0, 1, 0), (1, 0, 0), (0, 0, 1))) if run == "Y" else Matrix(((0, 1, 0), (0, 0, 1), (1, 0, 0))))
    o.matrix_world = Matrix.Translation(loc) @ Matrix.Rotation(rot[0], 4, "X") @ Matrix.Rotation(rot[1], 4, "Y") @ B.to_4x4(); o.data.materials.append(m.m)
    if r: k = o.modifiers.new("b", "BEVEL"); k.width = r; k.segments = 3; o.data.shade_smooth(); k.harden_normals = True
    return o


DEPTH, TOP = .34, 3.40; SHELF = [.08 + .33 * i for i in range(11)]; BAYS = [-2.7, -1.8, -.9, 0.0, .9, 1.8]
for i in range(-30, 20): board((i * .09 + .02, DEPTH + .008, 1.9), (.0885, .016, 3.4), back, .0025, run="Z")                                        # tongued boards at the back
for x in BAYS: board((x, DEPTH / 2, TOP / 2), (.036, DEPTH, TOP), oak, .004, run="Z"); board((x, -.0035, TOP / 2), (.022, .010, TOP), oak, .0035, run="Z")
for x in BAYS[:-1]:
    for z in SHELF[1:]: board((x + .45, DEPTH / 2 + .003, z - .012), (.866, DEPTH - .006, .024), oak, .0045)
def moulding(pts, m, x0=-2.9, x1=2.2):
    """a planed profile run along the wall; pts are (y, z)"""
    o = mesh("moulding", [(x, y, z) for x in (x0, x1) for y, z in pts], [(i, i + 1, i + 1 + len(pts), i + len(pts)) for i in range(len(pts) - 1)], m); o.data.set_sharp_from_angle(angle=math.radians(25)); return o
board((-.35, -.002, 3.485), (5.1, .024, .17), oak, .003)
ogee = [(-.014, 3.560), (-.022, 3.560), (-.022, 3.572)] + [(-.022 - .050 * (1 - math.cos(t * math.pi / 2 / 8)), 3.572 + .050 * math.sin(t * math.pi / 2 / 8)) for t in range(9)] + [(-.078, 3.622), (-.078, 3.632)] + [(-.078 - .030 * math.sin(t * math.pi / 2 / 8), 3.632 + .030 * (1 - math.cos(t * math.pi / 2 / 8))) for t in range(9)] + [(-.112, 3.662), (-.112, 3.684), (.34, 3.684)]
moulding(ogee, oak); moulding([(-.014, 3.418), (-.020, 3.418)] + [(-.020 - .007 * math.sin(t * math.pi / 8), 3.4245 - .0065 * math.cos(t * math.pi / 8)) for t in range(9)] + [(-.020, 3.431), (-.014, 3.431)], oak)

# ---------------------------------------------------------------- brass: the rail, its brackets, the ladder's hooks
brass = Mat("brass", Base_Color=(.78, .53, .23), Metallic=1.0); tar = brass.noise(9, 5, .65); fine = brass.noise(90, 4, .6)
brass.set(Base_Color=brass.mix(brass.step(tar, .42, .72), (.80, .55, .25), (.36, .21, .09)), Roughness=brass.math("ADD", .16, brass.math("ADD", brass.math("MULTIPLY", tar, .22), brass.math("MULTIPLY", fine, .14))), Normal=brass.bump(fine, .05, .0006))
def rod(p, q, r, m=brass, n=32):
    p, q = Vector(p), Vector(q); bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(q - p).length, vertices=n, location=(p + q) / 2); o = bpy.context.object; o.rotation_euler = (q - p).to_track_quat("Z", "Y").to_euler(); o.data.materials.append(m.m); o.data.shade_smooth()
    k = o.modifiers.new("b", "BEVEL"); k.width = min(r * .25, .0015); k.segments = 2; k.limit_method = "ANGLE"; o.modifiers.new("n", "WEIGHTED_NORMAL"); return o
RZ, RY = 3.47, -.085; rod((-2.8, RY, RZ), (2.0, RY, RZ), .0145)
for x in (-1.8, -.9, 0.0, .9):
    rod((x, -.013, RZ), (x, -.021, RZ), .032); rod((x, -.02, RZ), (x, RY + .012, RZ), .009); rod((x - .012, RY, RZ), (x + .012, RY, RZ), .0205)
    for k in range(3): t = math.radians(90 + 120 * k); rod((x + .023 * math.cos(t), -.020, RZ + .023 * math.sin(t)), (x + .023 * math.cos(t), -.0235, RZ + .023 * math.sin(t)), .0042, n=16)
def strap(x, path, w=.026, t=.0045):
    """a flat bar bent along path (y, z)"""
    P = [Vector((0, y, z)) for y, z in path]; vs = []
    for i, p in enumerate(P): d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); n = Vector((0, -d.z, d.y)) * t / 2; vs += [p + n + Vector((x - w / 2, 0, 0)), p + n + Vector((x + w / 2, 0, 0)), p - n + Vector((x + w / 2, 0, 0)), p - n + Vector((x - w / 2, 0, 0))]
    n = len(P); f = [(4 * i + a, 4 * i + (a + 1) % 4, 4 * i + 4 + (a + 1) % 4, 4 * i + 4 + a) for i in range(n - 1) for a in range(4)] + [(0, 1, 2, 3), (4 * n - 4, 4 * n - 3, 4 * n - 2, 4 * n - 1)]
    o = mesh("strap", vs, f, brass); o.data.set_sharp_from_angle(angle=math.radians(30)); k = o.modifiers.new("b", "BEVEL"); k.width = .0009; k.segments = 2; return o

# ---------------------------------------------------------------- the ladder
LX, LW, FOOT, HEAD = .22, .46, -1.05, RY - .050; ZT = 3.44; tilt = math.atan2(HEAD - FOOT, ZT); on = lambda z, y=0: Vector((0, FOOT + (HEAD - FOOT) * z / ZT + y * math.cos(tilt), z - y * math.sin(tilt)))
ash = scanned("ash", f"{T}/oak.jpg", 1.83, (.95, .74, .53), 1.2, .95, .40, .24, .45, .001, apart=True); worn = scanned("worn", f"{T}/oak.jpg", 1.83, (1.0, .80, .60), 1.2, .9, .42, .12, .5, .001, apart=True)
rub2 = worn.step(worn.math("ADD", worn.math("ABSOLUTE", worn.axis(0)), worn.math("MULTIPLY", worn.math("SUBTRACT", worn.noise(24, 4, .6), .5), .10)), .19, .09); link = worn.b.inputs["Base Color"].links[0].from_socket
worn.set(Base_Color=worn.mix(rub2, worn.mix(1, link, (.72, .66, .60), "MULTIPLY"), worn.mix(.35, link, (.46, .33, .20))), Coat_Weight=worn.math("MULTIPLY", worn.math("SUBTRACT", 1.0, rub2), .22))                        # feet have taken the varnish off the middle
for s in (-1, 1):
    x = LX + s * LW / 2; o = board(on(ZT / 2) + Vector((x, 0, 0)), (.032, .078, ZT / math.cos(tilt)), ash, .007, (-tilt, 0, 0), "Z")
    p = on(ZT - .13, -.0415); c = Vector((0, RY, RZ)); arc = [(c.y + .0195 * math.cos(t), c.z + .0195 * math.sin(t)) for t in [math.radians(v) for v in range(205, -41, -12)]]; strap(x, [(p.y, p.z), (on(ZT - .02, -.0415).y, on(ZT - .02, -.0415).z), ((on(ZT, -.0415).y + arc[0][0]) / 2 - .004, ZT + .006)] + arc)
    for z in (ZT - .11, ZT - .05): q = on(z, -.0435); rod(q + Vector((x, 0, 0)), on(z, -.0480) + Vector((x, 0, 0)), .0058, n=20)
for k in range(1, 12):
    z = k * .295; q = on(z)
    if z > ZT - .1: break
    o = board((LX, q.y - .006, z), (LW - .032 + .012, .104, .026), worn, .006); rod((LX - LW / 2 - .017, q.y, z - .032), (LX + LW / 2 + .017, q.y, z - .032), .0045, n=20)                                                    # an iron rod under each tread holds the sides together
    for s in (-1, 1): rod((LX + s * (LW / 2 + .015), q.y, z - .032), (LX + s * (LW / 2 + .021), q.y, z - .032), .0095, n=6)

# ---------------------------------------------------------------- the room: plaster, a tall window off to the left, the low sun in it
pl = Mat("plaster", Roughness=.95, Specular_IOR_Level=.2); pn = pl.noise(7, 6, .6); pl.set(Base_Color=pl.mix(pn, (.60, .59, .57), (.68, .67, .65)), Normal=pl.bump(pl.noise(160, 4, .6), .10, .002))
def wall(p): mesh("plaster", p, [(0, 1, 2, 3)], pl, smooth=False).visible_shadow = False                                # they are there to be seen and to give light back, not to keep the sun out
wall([(-4, .4, 3.86), (4, .4, 3.86), (4, -7, 3.86), (-4, -7, 3.86)]); wall([(-4, .36, 3.2), (4, .36, 3.2), (4, .36, 3.86), (-4, .36, 3.86)]); wall([(3.2, .4, 0), (3.2, -7, 0), (3.2, -7, 3.86), (3.2, .4, 3.86)])
S = vec("SUNDIR", "-.62,-.72,.30").normalized()
# the window as the sun throws it on the books: panes of the wall's own plane (x, z), pushed out along the light
gx, gz, bar = env("PANEW", .39), env("PANEH", .47), .055; xs = [env("PX", -.98) + i * gx for i in range(5)]; zs = [env("PZ", 1.16) + i * gz for i in range(6)]; far = 3.2
def cut(x0, x1, z0, z1):
    q = [Vector((x, 0, z)) + S * far for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]; o = mesh("frame", q, [(0, 1, 2, 3)], None, smooth=False); o.visible_camera = o.visible_glossy = o.visible_diffuse = False
cut(-9, xs[0], -3, 9); cut(xs[-1], 9, -3, 9); cut(xs[0], xs[-1], -3, zs[0]); cut(xs[0], xs[-1], zs[-1], 9)
for x in xs[1:-1]: cut(x - bar / 2, x + bar / 2, zs[0], zs[-1])
for z in zs[1:-1]: cut(xs[0], xs[-1], z - bar / 2, z + bar / 2)
sun(S, env("SUN", 7.2), (1, .74, .47), env("SOFT", .55)); sky((.34, .40, .52), (.30, .26, .22), env("SKY", .42))
area((-2.75, -1.5, 2.6), (.2, .2, 2.3), 1.5, env("WIN", 40), (.70, .82, 1.0), 2.4); area((2.2, -2.8, 1.4), (-.3, 0, 2.2), 2.4, env("FILL", 5), (1, .84, .66))

red = next(b for b in D["books"] if b["pull"] > .05)
camera(vec("CAM", "1.55,-2.75,2.62"), vec("TGT", "-.30,.10,2.62"), env("LENS", 52), env("FSTOP", 5.6), (red["x"] + .02, -.05, red["z"] + .13))
finish(sc, env("EXPO", .80), os.environ.get("LOOK", "AgX - Medium High Contrast"))
