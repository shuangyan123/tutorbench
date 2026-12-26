# Journal cover, "Are We Seeking Truth, or Trying to Prove Ourselves Right?": a brass pocket compass on a printed map,
# set square to the map's north arrow. Beside it lies a red horseshoe magnet with iron filings on its poles, and the
# needle has swung away from N towards it. North has not moved; the needle has. Low afternoon sun from the left.
# usage: python compass.py TEX_DIR OUT.png [W H SPP]      (map and dial from map_texture.py, oak.jpg from wood_texture.py; one unit is 10 cm)
# tuning (env): EXPO DEFLECT
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, scanned, shade, sky, start, sun

a = sys.argv[1:]; TEX, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["900", "1100", "160"][len(a) - 2:]))
env = os.environ.get; sc = start(W, H, SPP, OUT, 10); rnd = random.Random(3); MM = .01
az, el = math.radians(166), math.radians(33); SUN = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)))

# ---------------------------------------------------------------- the map: folded in quarters each way, opened out again
MW = 620.0; TURN = math.radians(-6)                                                             # millimetres
def sheet(x, y):
    """height of the paper: each panel a little domed, the folds alternately up and down, some of the spring still in them"""
    z = 4.6                                                                                     # clear of the table everywhere, creases and all
    for k, (p, s) in enumerate(((-155, 1), (0, -1), (155, 1))):
        z += s * 1.5 * math.exp(-abs(x - p) / 15) * (.75 + .5 * noise.noise(Vector((y / 90, k, 1)))) + -s * 1.1 * math.exp(-abs(y - p) / 13) * (.75 + .5 * noise.noise(Vector((x / 90, k, 5))))
    return z + .8 * noise.noise(Vector((x / 70, y / 70, 3))) + .18 * noise.noise(Vector((x / 16, y / 16, 8)))
paper = Mat("map", Roughness=.58, Specular_IOR_Level=.34, Subsurface_Weight=.08, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.3)
uv = paper.coords("UV"); worn = paper.image(f"{TEX}/map-folds.png", uv, color=False)
paper.set(Base_Color=paper.image(f"{TEX}/map.jpg", uv), Roughness=paper.math("ADD", .74, paper.math("MULTIPLY", worn, -.32)), Normal=paper.bump(worn, .35, .012, paper.bump(paper.noise(210, 5, .65), .13, .002)))
o = grid("map", lambda u, v: ((u - .5) * MW * MM, (v - .5) * MW * MM, sheet((u - .5) * MW, (v - .5) * MW) * MM), 420, 420, paper); o.rotation_euler[2] = TURN
turn2 = lambda x, y: (x * math.cos(-TURN) - y * math.sin(-TURN), x * math.sin(-TURN) + y * math.cos(-TURN))
ground = lambda x, y: sheet(*turn2(x, y))                                                      # the paper under a point of the table, in mm
grid("table", lambda u, v: ((u - .5) * 40, (v - .5) * 40, 0), 1, 1, scanned("table", f"{TEX}/oak.jpg", 18.3, (.55, .42, .33), 1.3, .85, .38, .2, .4, .008))

# ---------------------------------------------------------------- the compass: spun brass that has been carried for years
def brass(name, turned=0.0, rough=.17):
    m = Mat(name, Metallic=1.0); n1 = m.noise(9, 6, .68); n2 = m.noise(60, 5, .7); hair = m.noise(28, 3, .6, m.coords("Object", (1, 14, 1), (0, 0, .5))); hair2 = m.noise(28, 3, .6, m.coords("Object", (14, 1, 1), (0, 0, -.3)))
    dull = m.step(m.math("ADD", n1, m.math("MULTIPLY", n2, .25)), .50, .82); c = m.mix(dull, (.93, .69, .36), (.56, .37, .17)); c = m.mix(m.math("MULTIPLY", m.step(n2, .62, .78), .5), c, (.25, .155, .08))
    scr = m.math("MAXIMUM", m.step(hair, .66, .72), m.step(hair2, .68, .73)); nor = m.bump(n2, .05, .003, m.bump(scr, -.10, .002))
    if turned: z = m.axis(2); nor = m.bump(m.math("SINE", m.math("MULTIPLY", z, turned)), .04, .002, nor)
    m.set(Base_Color=c, Roughness=m.math("ADD", rough, m.math("ADD", m.math("MULTIPLY", dull, .22), m.math("MULTIPLY", scr, .12))), Normal=nor); return m
B = brass("brass", 900); B2 = brass("brass2", 0, .22)
CX, CY = -35.0, -18.0; ZB = ground(CX, CY) + .5; R = 34.0; AT = Matrix.Translation((CX * MM, CY * MM, ZB * MM)) @ Euler((math.radians(.8), math.radians(-.6), TURN)).to_matrix().to_4x4()
def lathe(name, prof, mat, K=220, at=None, knurl=None):
    """prof: (radius, height) in mm; knurl: (from, to, teeth, depth) along the profile's index"""
    v = []; n = len(prof)
    for i, (r, z) in enumerate(prof):
        for k in range(K):
            t = 2 * math.pi * k / K; rr = r
            if knurl and knurl[0] <= i <= knurl[1]: rr -= knurl[3] * abs(math.sin(t * knurl[2] / 2)) ** 1.5
            v.append((rr * math.cos(t) * MM, rr * math.sin(t) * MM, z * MM))
    f = [(i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k) for i in range(n - 1) for k in range(K)]
    o = mesh(name, v, f, mat); o.matrix_world = at or AT; return o
def rounded(pts, r=.35, k=4):
    """a profile with its corners eased"""
    out = [pts[0]]
    for p, q, s in zip(pts, pts[1:], pts[2:]):
        a_, b_ = (Vector(p) - Vector(q)), (Vector(s) - Vector(q)); e = min(r, a_.length / 2.1, b_.length / 2.1); A, C = Vector(q) + a_.normalized() * e, Vector(q) + b_.normalized() * e
        out += [tuple(A * (1 - t) ** 2 + Vector(q) * 2 * t * (1 - t) + C * t * t) for t in (i / k for i in range(k + 1))]
    return out + [pts[-1]]
lathe("case", rounded([(0, 0), (R - 3.2, 0), (R - 1.4, .5), (R - .3, 2.2), (R, 4.2), (R, 8.6), (R + .9, 8.9), (R + .9, 9.6), (R + .2, 9.9), (R + .2, 10.3)], .5), B)
rim = rounded([(R + .2, 10.3), (R + 1.1, 10.4), (R + 1.3, 11.0), (R + 1.3, 13.2), (R + 1.0, 13.9), (R + .1, 14.5), (R - 1.2, 14.6), (R - 2.4, 14.1), (R - 2.9, 13.1), (R - 3.0, 12.2)], .45)
lathe("bezel", rim, B, 1440, knurl=(9, 14, 150, .32))
lathe("wall", rounded([(R - 3.0, 12.4), (R - 2.6, 12.2), (R - 2.6, 3.4), (R - 3.4, 3.2)], .3), B2)
lathe("ring", rounded([(R - 2.6, 4.6), (R - 4.0, 4.7), (R - 4.3, 4.2), (R - 4.3, 3.4)], .25), B2)       # holds the dial down
dial = Mat("dial", Roughness=.40, Specular_IOR_Level=.4, Coat_Weight=.12, Coat_Roughness=.3); g = dial.image(f"{TEX}/dial.png", dial.coords("UV")); dial.set(Base_Color=g, Normal=dial.bump(g, .10, .003, dial.bump(dial.noise(60, 5), .04, .002)))
K = 160; Rd = R - 2.8; v = [(0, 0, 3.6 * MM)] + [(Rd * math.cos(2 * math.pi * k / K) * MM, Rd * math.sin(2 * math.pi * k / K) * MM, 3.6 * MM) for k in range(K)]
o = mesh("dial", v, [(0, 1 + k, 1 + (k + 1) % K) for k in range(K)], dial, smooth=False, uvs=[(.5, .5)] + [(.5 + .5 * math.cos(2 * math.pi * k / K), .5 + .5 * math.sin(2 * math.pi * k / K)) for k in range(K)]); o.matrix_world = AT
# crystal: a real lens of glass that bends what is under it; the sun gets through it, a little weaker at the edge
def clear(name, tint=(1, 1, 1)):
    m = Mat(name); g = m.node("BsdfGlass", None, Color=tint, IOR=1.5, Roughness=0.0); smear = m.noise(12, 6, .7, m.coords("Object", (1, 2.5, 1), (0, 0, .7)))
    m._put(g, "Roughness", m.math("MULTIPLY", m.step(smear, .55, .8), .035)); lp = m.node("LightPath"); t = m.node("BsdfTransparent", None, Color=(.94, .96, .95)); mx = m.node("MixShader", None, {0: lp.outputs["Is Shadow Ray"], 1: g.outputs[0], 2: t.outputs[0]}); return m.surface(mx.outputs[0])
Rg = R - 2.7; cap = lambda r, top, h: (r, top - h * (r / Rg) ** 2)
lathe("crystal", [cap(Rg * i / 40, 12.7, .9) for i in range(1, 41)][::1] + [cap(Rg * i / 40, 11.4, .7) for i in range(40, 0, -1)], clear("crystal"))
for z, flip in ((12.7, 0), (11.4, 1)):                                                         # its middle, which the turned surface leaves open
    r = Rg / 40; c_ = [(r * math.cos(2 * math.pi * k / 220) * MM, r * math.sin(2 * math.pi * k / 220) * MM, cap(r, z, .9 if not flip else .7)[1] * MM) for k in range(220)]
    o = mesh("crystal_c", c_, [tuple(range(220))[:: -1 if flip else 1]], bpy.data.materials["crystal"]); o.matrix_world = AT
# crown and bow, at north
north = lambda y, z, rot=(0, 0, 0): AT @ Matrix.Translation((0, y * MM, z * MM)) @ Euler(rot).to_matrix().to_4x4()
lathe("stem", rounded([(0, -1.5), (3.0, -1.5), (3.0, 1.2), (2.4, 1.8), (2.4, 3.0), (3.6, 3.6), (3.9, 5.0), (3.6, 6.6), (2.2, 7.6), (0, 7.8)], .5), B2, 72, north(R + .2, 7.0, (math.radians(-90), 0, 0)))
def torus(name, R1, r1, mat, at, squash=1.0):
    A, C = 120, 24; v = [((R1 + r1 * math.cos(2 * math.pi * j / C)) * math.cos(2 * math.pi * i / A) * MM, (R1 + r1 * math.cos(2 * math.pi * j / C)) * math.sin(2 * math.pi * i / A) * squash * MM, r1 * math.sin(2 * math.pi * j / C) * MM) for i in range(A) for j in range(C)]
    o = mesh(name, v, [(i * C + j, ((i + 1) % A) * C + j, ((i + 1) % A) * C + (j + 1) % C, i * C + (j + 1) % C) for i in range(A) for j in range(C)], mat); o.matrix_world = at
torus("bow", 9.6, 1.35, B2, north(R + 13.6, 3.2, (math.radians(-9), 0, 0)), .94)
# the needle: spring steel, blued at the south half, the north half enamelled red, on a jewelled point
DEF = math.radians(float(env("DEFLECT", -38))); NZ = 7.4; NL = 27.0
red = Mat("needle red", Base_Color=(.50, .018, .016), Roughness=.34, Coat_Weight=.35, Coat_Roughness=.12); red.set(Normal=red.bump(red.noise(60, 4), .05, .003))
blued = Mat("needle blue", Metallic=1.0, Roughness=.24); blued.set(Base_Color=blued.mix(blued.noise(9, 3), (.055, .085, .24), (.12, .10, .22)), Normal=blued.bump(blued.noise(40, 4, .6, blued.coords("Object", (12, 1, 1))), .05, .002))
for sgn, m in ((1, red), (-1, blued)):
    pts = []; n = 24
    for i in range(n + 1): t = i / n; w = (3.0 * (1 - t) ** 1.0 + .22) * (1 if t > .02 else 1); pts.append((t * NL * sgn, w))
    v = []; f = []
    for y, w in pts: v += [(-w * MM, y * MM, 0), (-w * .55 * MM, y * MM, .42 * MM), (0, y * MM, .62 * MM), (w * .55 * MM, y * MM, .42 * MM), (w * MM, y * MM, 0), (0, y * MM, -.35 * MM)]
    for i in range(n):
        for k in range(6): f.append((i * 6 + k, i * 6 + (k + 1) % 6, (i + 1) * 6 + (k + 1) % 6, (i + 1) * 6 + k)[:: sgn])
    f.append(tuple(n * 6 + k for k in range(6))[:: -sgn]); o = mesh("needle", v, f, m); o.matrix_world = AT @ Matrix.Translation((0, 0, NZ * MM)) @ Euler((math.radians(1.2), 0, DEF)).to_matrix().to_4x4()
lathe("hub", rounded([(0, 9.9), (1.0, 9.8), (2.5, 8.9), (3.1, 8.0), (3.1, 7.2), (0, 7.0)], .35), B2, 64)
lathe("jewel", [(.01, 10.35), (.5, 10.25), (.85, 9.95), (.95, 9.6)], Mat("jewel", Base_Color=(.35, .01, .03), Roughness=.08, Transmission_Weight=.4), 32)
lathe("post", [(.9, 3.6), (.5, 5.0), (.12, 7.2)], B2, 24)

# ---------------------------------------------------------------- the magnet: cast steel, red enamel chipped at its edges, the poles ground bright
MX, MY, MT = 66.0, 26.0, math.radians(158); MZ = ground(MX + 6, MY) + .35; T, D, R0, ARM = 11.5, 10.5, 18.0, 41.0
steel = Mat("steel", Metallic=1.0); ground_ = steel.noise(24, 3, .6, steel.coords("UV", (1, 60, 1))); rust = steel.noise(14, 7, .7); spots = steel.step(rust, .60, .74)
enam = steel.node("Attribute", {"attribute_name": "along"}).outputs["Fac"]; corner = steel.node("Attribute", {"attribute_name": "corner"}).outputs["Fac"]; ragged = steel.noise(16, 7, .74); fine = steel.noise(70, 5, .7)
line = steel.math("ADD", enam, steel.math("MULTIPLY", steel.math("SUBTRACT", ragged, .5), .9)); painted = steel.step(line, 27.6, 27.2)                       # the enamel ends in an uneven brushed line
chip = steel.step(steel.math("ADD", steel.math("MULTIPLY", corner, .42), steel.math("ADD", steel.math("MULTIPLY", ragged, .8), steel.math("MULTIPLY", fine, .22))), .93, .955); coat = steel.math("MULTIPLY", painted, steel.math("SUBTRACT", 1.0, chip), clamp=True)
bare = steel.mix(ground_, (.50, .505, .52), (.70, .705, .72)); bare = steel.mix(steel.math("MULTIPLY", spots, .7), bare, (.20, .105, .06)); bare = steel.mix(steel.math("MULTIPLY", painted, .75), bare, (.10, .095, .10))
enamel = steel.mix(steel.noise(5, 5), (.36, .014, .013), (.45, .022, .018)); enamel = steel.mix(steel.math("MULTIPLY", steel.step(steel.noise(30, 6, .75), .60, .8), .5), enamel, (.22, .012, .012))
steel.set(Base_Color=steel.mix(coat, bare, enamel), Metallic=steel.math("SUBTRACT", 1.0, coat), Roughness=steel.mix(coat, steel.math("ADD", .24, steel.math("MULTIPLY", spots, .4)), steel.math("ADD", .30, steel.math("MULTIPLY", fine, .14))), Coat_Weight=steel.math("MULTIPLY", coat, .35), Coat_Roughness=.14,
          Normal=steel.bump(coat, .7, .012, steel.bump(steel.noise(34, 2, .5), .07, .010, steel.bump(ragged, .16, .012, steel.bump(steel.math("MULTIPLY", ground_, steel.math("SUBTRACT", 1.0, painted)), .10, .003)))))
line_ = [(ARM - 1.0 * i, R0, ARM - i) for i in range(int(ARM) + 1)] + [(-R0 * math.sin(math.pi * i / 60), R0 * math.cos(math.pi * i / 60), -1) for i in range(1, 60)] + [(i * 1.0, -R0, i) for i in range(int(ARM) + 1)]
sec = []; rc = 1.5
for k in range(4):
    cx_, cy_ = ((1, 1), (-1, 1), (-1, -1), (1, -1))[k]
    for i in range(7): t = math.radians(90 * k + 15 * i); sec.append((cx_ * (T / 2 - rc) + rc * math.cos(t), cy_ * (D / 2 - rc) + rc * math.sin(t), 1.0))
    nx_, ny_ = ((-1, 1), (-1, -1), (1, -1), (1, 1))[k]; p, q = sec[-1], ((nx_ * (T / 2 - rc) + rc * math.cos(math.radians(90 * k + 90)), ny_ * (D / 2 - rc) + rc * math.sin(math.radians(90 * k + 90))))
    for i in range(1, 6): f = i / 6; e = min(f, 1 - f) * math.hypot(q[0] - p[0], q[1] - p[1]); sec.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, max(0, 1 - e / 1.6)))
v, f, alo, cor, uvs = [], [], [], [], []; M = len(sec)
rows = [(0, .6), (0, .25), (0, .06)] ; path = [(p, 0.0) for p in line_]
def station(i, inset=0.0, push=0.0):
    x, y, s = line_[i]; x2, y2, _ = line_[min(i + 1, len(line_) - 1)]; x1, y1, _ = line_[max(i - 1, 0)]; t = Vector((x2 - x1, y2 - y1)).normalized(); n = Vector((-t.y, t.x))
    for j, (u, w, c) in enumerate(sec): k = 1 - inset / (T / 2); p = Vector((x, y)) + n * u * k + t * push; cast = .10 * noise.noise(Vector((p.x / 6, p.y / 6, w / 6))); v.append((p.x * MM, p.y * MM, (D / 2 + w * k + cast) * MM)); alo.append(s); cor.append(max(c, 1.0 if inset else 0)); uvs.append((p.x / 40, p.y / 40 + w / 40))
station(0, .9, -.9); station(0, .35, -.65); station(0, .08, -.3)
for i in range(len(line_)): station(i)
e = len(line_) - 1; station(e, .08, .3); station(e, .35, .65); station(e, .9, .9); N = len(v) // M
for i in range(N - 1):
    for j in range(M): f.append((i * M + j, i * M + (j + 1) % M, (i + 1) * M + (j + 1) % M, (i + 1) * M + j))
f.append(tuple(range(M))); f.append(tuple((N - 1) * M + j for j in range(M))[::-1]); MAG = Matrix.Translation((MX * MM, MY * MM, MZ * MM)) @ Matrix.Rotation(MT, 4, "Z")
o = mesh("magnet", v, f, steel, uvs=uvs); o.matrix_world = MAG
import bmesh
bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
for name, val in (("along", alo), ("corner", cor)): o.data.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", val)

# ---------------------------------------------------------------- iron filings: standing along the field at the poles, a few strays on the map
iron = Mat("iron", Metallic=1.0, Roughness=.5); iron.set(Base_Color=iron.mix(iron.island(), (.12, .12, .13), (.36, .36, .38))); iv, if_ = [], []
def sliver(p, d, l, r):
    d = d.normalized(); s = d.orthogonal().normalized(); t = d.cross(s); k = len(iv); tw = rnd.uniform(0, 6)
    for e, w in ((-.5, .3), (-.1, 1), (.25, .8), (.5, .1)): iv.extend(p + d * l * e + (s * math.cos(tw + 2.1 * g) + t * math.sin(tw + 2.1 * g)) * r * w for g in range(3))
    if_.extend((k + 3 * e + g, k + 3 * e + (g + 1) % 3, k + 3 * e + 3 + (g + 1) % 3, k + 3 * e + 3 + g) for e in range(3) for g in range(3))
for pole, sg in ((R0, 1), (-R0, -1)):
    c_ = Vector((ARM + .8, pole, D / 2)); other = Vector((ARM + .8, -pole, D / 2))
    for _ in range(950):
        g1, g2 = rnd.uniform(-T / 2, T / 2), rnd.uniform(-D / 2, D / 2); edge = max(abs(g1) / (T / 2), abs(g2) / (D / 2))
        if rnd.random() > .15 + .85 * edge ** 3: continue
        p = Vector((ARM + .9, pole + g1, D / 2 + g2)); d = Vector((1.0, g1 / T * 2.2 - sg * .35, g2 / D * 2.0)).normalized(); reach = abs(rnd.gauss(0, 1.5)) * (1 + 1.2 * edge); d += Vector((rnd.gauss(0, .22), rnd.gauss(0, .22), rnd.gauss(0, .22)))
        q = p + d.normalized() * reach + (other - p).normalized() * reach * .12; q.z = max(q.z, .25); sliver(q, d, rnd.uniform(.9, 2.4), rnd.uniform(.06, .13))
    for _ in range(260):                                                                       # over the last millimetres of the arm
        g = rnd.uniform(-1, 1); x = ARM + .5 - abs(rnd.gauss(0, 2.2)); top = rnd.random() < .6; p = Vector((x, pole + g * T / 2, D + .1)) if top else Vector((x, pole + sg * (T / 2 + .1) * rnd.choice([-1, 1]), rnd.uniform(.5, D - .5)))
        sliver(p, Vector((rnd.uniform(.5, 1.4), rnd.gauss(0, .5), rnd.gauss(.5, .5) if top else rnd.gauss(0, .4))), rnd.uniform(.8, 2.0), rnd.uniform(.06, .12))
M3 = MAG.copy(); iv = [M3 @ (p * MM) for p in iv]
for _ in range(620):                                                                           # on the paper, lying the way the field runs
    x, y = MX + 0, MY + 0; g = rnd.gauss(0, 1); far = abs(rnd.gauss(0, 15)); lp = Vector((ARM + 3 + far, rnd.gauss(0, 19), 0)); w = M3 @ (lp * MM); X, Y = w.x / MM, w.y / MM; z = ground(X, Y) + .16
    if math.hypot(X - CX, Y - CY) < R + 4: continue
    n_, s_ = Vector((ARM, R0, 0)), Vector((ARM, -R0, 0)); fd = (lp - n_) / max(4, (lp - n_).length) ** 3 - (lp - s_) / max(4, (lp - s_).length) ** 3; fd = M3.to_3x3() @ (fd.normalized() + Vector((rnd.gauss(0, .25), rnd.gauss(0, .25), 0))); fd.z = 0
    sliver(Vector((X, Y, z)) * MM, fd, rnd.uniform(.6, 2.0) * MM, rnd.uniform(.05, .12) * MM)
n0 = len(iv)
# the slivers above were made in millimetres and moved as points; those on the paper are in place already
mesh("filings", iv, if_, iron, smooth=False)

# ---------------------------------------------------------------- light, camera
sun(SUN, 8.0, (1, .84, .62), .55); sky((.55, .67, .95), (.40, .41, .45), .5); area((-4.5, 5.0, 4.5), (0, 0, 0), 3.2, 110, (.86, .92, 1.0)); area((5, -1, 3), (0, 0, 0), 3, 16, (1, .93, .85))
shade([[(-9, 2.05), (9, 2.9), (9, 9), (-9, 9)], [(-9, .86), (9, 1.71), (9, 1.93), (-9, 1.08)]], SUN, 11)
ct = Vector((float(env("TX", .013)), float(env("TY", .012)), .003)) * 10; d_ = float(env("CAMD", .452)) * 10; e_, z_ = math.radians(float(env("CAMEL", 56))), math.radians(float(env("CAMAZ", -62)))
camera(ct + d_ * Vector((math.cos(e_) * math.cos(z_), math.cos(e_) * math.sin(z_), math.sin(e_))), ct, float(env("FOCAL", 70)), 3.6, ((CX + 4) * MM, (CY - 6) * MM, .085))
finish(sc, float(env("EXPO", -.1)), "AgX - Medium High Contrast")
