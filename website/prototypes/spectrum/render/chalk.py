# Journal cover, "Teaching and Supervision Are Different Jobs": a stick of chalk on the ledge of a green board, and in the
# patch of morning sun that lies across the board the shadow of the wall clock.
# usage: python chalk.py TEX_DIR OUT.png [W H SPP]      (board.png from board_texture.py, ledge.jpg from wood_texture.py; one unit is a metre)
import math, os, random, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, scanned, shade, sky, start, sun

a = sys.argv[1:]; T, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["900", "1100", "128"][len(a) - 2:]))
sc = start(W, H, SPP, OUT); rnd = random.Random(3)
SUN = Vector((-.62, -.70, .36)).normalized()

# ---------------------------------------------------------------- the board: green enamel, ground matt, and the chalk that is still on it
X0, X1, Z0, Z1 = -.60, .40, -.032, .568                                                         # what the chalk map covers
bd = Mat("board", Specular_IOR_Level=.28); uv = bd.coords("UV"); lies = bd.image(f"{T}/board.png", uv, color=False, ext="MIRROR")
grit = bd.noise(900, 3, .7, bd.coords("Object")); green = bd.mix(bd.noise(1.6, 4, .55), (.008, .040, .029), (.012, .054, .040))
bd.set(Base_Color=bd.mix(bd.math("MULTIPLY", bd.math("POWER", lies, 1.7), .82, clamp=True), green, (.80, .82, .80)), Roughness=bd.math("ADD", .50, bd.math("MULTIPLY", lies, .5)),
       Normal=bd.bump(lies, .10, .0006, bd.bump(grit, .22, .0003)))
P = [(-3, Z0), (3, Z0), (3, 1.6), (-3, 1.6)]
mesh("board", [(x, 0, z) for x, z in P], [(0, 1, 2, 3)], bd, smooth=False, uvs=[((x - X0) / (X1 - X0), (z - Z0) / (Z1 - Z0)) for x, z in P])

# ---------------------------------------------------------------- the ledge: oak, with a groove, and years of dust in it
TOP = -.032
def section(s):
    """the ledge cut across, from the board over the lip to the wall below: s 0..1 gives y, z"""
    pts = [(.004, TOP + .001), (-.012, TOP), (-.022, TOP - .0018), (-.036, TOP - .0052), (-.052, TOP - .0062), (-.068, TOP - .0050), (-.0795, TOP - .0010), (-.0840, TOP + .0034), (-.0868, TOP + .0050), (-.0900, TOP + .0053), (-.0935, TOP + .0050), (-.0958, TOP + .0036), (-.0968, TOP + .0012),
           (-.0970, TOP - .0060), (-.0970, TOP - .0125), (-.0966, TOP - .0165), (-.0948, TOP - .0184), (-.0920, TOP - .0190), (-.0903, TOP - .0196), (-.0897, TOP - .0215), (-.0893, TOP - .0262), (-.0878, TOP - .0284), (-.0850, TOP - .0290), (-.060, TOP - .0290), (-.020, TOP - .0290), (.004, TOP - .0290)]
    f = s * (len(pts) - 1); i = min(int(f), len(pts) - 2); t = f - i; q = [pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]]
    return tuple(.5 * (2 * q[1][k] + (q[2][k] - q[0][k]) * t + (2 * q[0][k] - 5 * q[1][k] + 4 * q[2][k] - q[3][k]) * t * t + (3 * q[1][k] - q[0][k] - 3 * q[2][k] + q[3][k]) * t ** 3) for k in (0, 1))
def ledge(name, x0, x1, nx, along, drop=0.0):
    """one length of the ledge; its surface dips and rises by tenths of a millimetre, and its lip has been knocked about"""
    ns = 200; ring = [section(j / ns) for j in range(ns + 1)]; run = [0]
    for p, q in zip(ring, ring[1:]): run.append(run[-1] + math.dist(p, q))
    vs, uv = [], []; knocks = [(rnd.uniform(x0, x1), rnd.uniform(.0025, .008), rnd.uniform(.0004, .0014)) for _ in range(int((x1 - x0) * 34))]
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx; hit = sum(d * math.exp(-((x - c) / w) ** 2) for c, w, d in knocks if abs(x - c) < 3 * w)
        for (y, z), s in zip(ring, run):
            n = noise.noise(Vector((x * 9, y * 30, z * 30 + along))) * .00045 + noise.noise(Vector((x * 60, y * 90, z * 90 + along))) * .00012
            edge = math.exp(-((y + .0955) / .003) ** 2 - ((z - TOP - .0040) / .003) ** 2); k = hit * edge * (.5 + .8 * abs(noise.noise(Vector((x * 700, y * 700, z * 700)))))
            end = min(x - x0, x1 - x); r = max(0, .0010 - end); o = r * r / .0020 + k; m = Vector((y + .060, z - TOP + .012)).normalized()
            vs.append((x, y - m.x * o + n * m.x, z - m.y * o + n * m.y - drop)); uv.append(((x + along) / 1.83, .97 - s / .1301))
    w = ns + 1; return mesh(name, vs, [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(nx) for j in range(ns)] + [tuple(range(ns, -1, -1)), tuple(nx * w + j for j in range(ns + 1))], oak, uvs=uv)
oak = scanned("oak", f"{T}/ledge.jpg", 1, (.86, .79, .705), 1.24, .76, .44, .0, .45, .0009, uv=True)
o_ = oak.b.inputs["Base Color"].links[0].from_socket; r_ = oak.b.inputs["Roughness"].links[0].from_socket; n_ = oak.b.inputs["Normal"].links[0].from_socket
geo = oak.node("NewGeometry"); up = oak.node("SeparateXYZ", None, {0: geo.outputs["Normal"]}).outputs[2]; pos = oak.node("SeparateXYZ", None, {0: oak.node("TexCoord").outputs["Object"]}); py, pz = pos.outputs[1], pos.outputs[2]
cloud = oak.noise(26, 7, .68, oak.coords("Object", (.6, 1, 1))); fine = oak.noise(1500, 3, .7); wipe = oak.noise(9, 5, .6, oak.coords("Object", (.4, 3, 1))); spots = oak.noise(70, 5, .7)
# old varnish: gone from the top of the lip where sleeves and hands have rubbed it, darkened by the same hands just below, scratched along its length
lip = oak.math("MULTIPLY", oak.step(pz, TOP - .0045, TOP + .0030), oak.step(py, -.078, -.086)); bare = oak.step(oak.math("ADD", lip, oak.math("MULTIPLY", oak.math("SUBTRACT", spots, .5), 1.5)), .52, .86)
soil = oak.math("MULTIPLY", oak.step(oak.math("ADD", wipe, oak.math("MULTIPLY", spots, .5)), .62, .92), oak.math("SUBTRACT", 1.0, bare)); hair = oak.noise(1.0, 3, .7, oak.coords("Object", (9, 1400, 1400), (0, .02, .02))); hair = oak.math("MULTIPLY", oak.step(hair, .66, .74), oak.step(spots, .42, .62))
c = oak.mix(oak.math("MULTIPLY", soil, .62), o_, oak.mix(1, o_, (.42, .36, .31), "MULTIPLY")); c = oak.mix(oak.math("MULTIPLY", bare, .66), c, oak.mix(.30, o_, (.50, .43, .35))); c = oak.mix(oak.math("MULTIPLY", hair, .35), c, (.55, .48, .40))
deep = oak.math("ADD", oak.math("MULTIPLY", oak.step(py, -.092, -.045), .22), oak.math("MULTIPLY", oak.step(py, -.030, .0), .30))      # most of the dust by the board
dust = oak.math("MULTIPLY", oak.math("MULTIPLY", oak.step(up, .55, .97), oak.step(oak.math("ADD", oak.math("ADD", cloud, deep), oak.math("MULTIPLY", wipe, .3)), .62, 1.02)), oak.ramp(fine, (.25, .55), (.6, 1)), clamp=True)
# and it has filled the pores of the bare wood, and come off on the front from chalky fingers
fingers = oak.math("MULTIPLY", oak.step(oak.noise(34, 3, .6, oak.coords("Object", (1, 1.6, 1.6), (0, 0, 0), (3, 1, 2))), .56, .74), oak.step(pz, TOP - .020, TOP + .001)); lodged = oak.math("MULTIPLY", oak.step(oak.grain, .42, .24), oak.math("MULTIPLY", bare, .8))
film = oak.math("MULTIPLY", oak.math("ADD", oak.math("MULTIPLY", fingers, .34), oak.math("MULTIPLY", oak.step(cloud, .45, .75), .12)), oak.ramp(fine, (.3, .25), (.62, 1)))
dust = oak.math("MAXIMUM", dust, oak.math("MAXIMUM", oak.math("MULTIPLY", lodged, oak.step(py, -.099, -.080)), film), clamp=True)
oak.set(Base_Color=oak.mix(oak.math("MULTIPLY", dust, .9), c, (.78, .79, .77)), Roughness=oak.mix(oak.math("MAXIMUM", dust, oak.math("MULTIPLY", bare, .75)), oak.math("ADD", r_, oak.math("MULTIPLY", oak.math("SUBTRACT", spots, .5), .30)), (.93, .93, .93)),
        Coat_Weight=oak.math("MULTIPLY", oak.math("SUBTRACT", 1.0, oak.math("MAXIMUM", dust, bare)), .32), Coat_Roughness=.30, Coat_Normal=oak.bump(oak.math("ADD", spots, oak.math("MULTIPLY", oak.grain, .8)), .30, .0010),
        Normal=oak.bump(oak.math("MULTIPLY", oak.math("ADD", oak.math("MULTIPLY", cloud, 2.0), fine), dust), .5, .0012, oak.bump(hair, -.25, .0004, n_)))
ledge("ledge", -.2412, 1.10, 900, .62); ledge("ledge", -1.60, -.2420, 500, 2.05, .0005)                                    # two lengths, butted; the joint has opened a hair
grid("under", lambda u, v: (-1.6 + 3.2 * u, -.012 - .003 * math.sin(math.pi * v), TOP - .029 - .030 * v), 4, 12, oak)

# ---------------------------------------------------------------- the wall under it: plaster, rolled on, painted a pale blue-grey
wall = Mat("wall", Roughness=.82, Specular_IOR_Level=.25); roll = wall.noise(230, 4, .6); flat = wall.noise(3, 4)
wall.set(Base_Color=wall.mix(flat, (.52, .58, .68), (.58, .635, .72)), Normal=wall.bump(roll, .35, .0012, wall.bump(flat, .2, .01)))
mesh("wall", [(-3, .002, -2), (3, .002, -2), (3, .002, TOP - .03), (-3, .002, TOP - .03)], [(0, 1, 2, 3)], wall, smooth=False)

# ---------------------------------------------------------------- the chalk: pressed gypsum, a little tapered, worn to a slant at the writing end
ck = Mat("chalk", Roughness=.96, Specular_IOR_Level=.12, Subsurface_Weight=.25, Subsurface_Radius=(.004, .0037, .0034), Subsurface_Scale=.35, Sheen_Weight=.25, Sheen_Roughness=.6)
g1 = ck.noise(900, 5, .75); g2 = ck.noise(160, 5, .65); hole = ck.voronoi(520); scrape = ck.noise(70, 4, .7, ck.coords("Object", (9, 9, .5)))
ck.set(Base_Color=ck.mix(g2, (.80, .80, .775), (.90, .90, .885)), Normal=ck.bump(g1, .5, .0005, ck.bump(ck.step(hole, .22, .05), -.6, .0006, ck.bump(ck.math("ADD", g2, ck.math("MULTIPLY", scrape, .6)), .5, .0011))))
def stick(length, r, at, turn, slant, seed, tip=.0022, mat=ck):
    """lying on the ledge at `at`; the far end is as it came from the mould, the near one has been written with"""
    N, K = 150, 128
    def pt(u, v):
        t = 2 * math.pi * u; s = v * 1.12 - .06; z = max(0, min(1, s)) * length; rr = r * (1 - .10 * s)
        if s < 0: rr *= max(0, 1 + s / .06) ** .5 if s > -.06 else 0
        if s > 1: rr *= max(0, 1 - (s - 1) / .06)
        e = min(z, length - z); rr -= max(0, tip - e) ** 2 / (2 * tip)                             # softened edges
        x, y = rr * math.cos(t), rr * math.sin(t); n = noise.noise(Vector((x * 260, y * 260, z * 210 + seed))); m = noise.noise(Vector((x * 70 + seed, y * 70, z * 40)))
        top = length - max(0, (x * .8 + y * .6 + r) * slant) - .0010 * abs(noise.noise(Vector((x * 420, y * 420, seed))))
        z = min(z, top) + .00025 * n; k = 1 + .022 * n + .03 * m - (.10 * max(0, m - .25) if e < .006 else 0); return (x * k, y * k, z)
    o = grid("chalk", pt, K, N, mat, closed_u=True); o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "Y") @ Matrix.Rotation(1.1, 4, "Z"); return o
R = .0088; G = TOP - .0060
stick(.078, R, (.018, -.0585, G + R), math.radians(9), .55, 1.0)
stick(.019, R * .97, (-.135, -.047, G + R * .98), math.radians(-38), .35, 7.0)

# ---------------------------------------------------------------- grains and splinters of chalk on the ledge, more of them where it was put down
v_, f_ = [], []
def grain(x, y, r):
    s = len(v_); n = 10 if r > .0004 else 6; z = section(0)[1]; zz = floor(y) + r * .55; ax = [rnd.uniform(.55, 1.5) for _ in range(3)]
    for j in range(n // 2 + 1):
        for i in range(n):
            th, ph = math.pi * j / (n // 2), 2 * math.pi * i / n; p = Vector((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th))); q = noise.noise(p * 1.7 + Vector((x * 900, y * 900, 1)))
            p *= r * (1 + .75 * q); v_.append((x + p.x * ax[0], y + p.y * ax[1], zz + p.z * .8 * ax[2]))
    for j in range(n // 2):
        for i in range(n): f_.append((s + j * n + i, s + (j + 1) * n + i, s + (j + 1) * n + (i + 1) % n, s + j * n + (i + 1) % n))
TABLE = sorted((section(k / 900) for k in range(0, 500))); TY = [p[0] for p in TABLE]; TZ = [p[1] for p in TABLE]
floor = lambda y: float(np.interp(y, TY, TZ))
for _ in range(2600):
    x = rnd.gauss(*rnd.choice([(.05, .07), (-.13, .06), (-.02, .22), (.0, .3)])); y = rnd.choice([rnd.gauss(-.052, .012), rnd.gauss(-.010, .007), rnd.uniform(-.084, -.003)])
    if -.086 < y < -.001: grain(x, y, min(.0019, rnd.lognormvariate(math.log(.00030), .62)))
mesh("grains", v_, f_, ck, smooth=False)

# ---------------------------------------------------------------- the wall clock hangs somewhere behind us; only its shadow is here
hung = Mat("clock", Base_Color=(.02, .02, .02)); CX, CZ, FAR = -.105, .225, 1.0
right = Vector((1, 0, 0)); upz = Vector((0, 0, 1)); c0 = Vector((CX, 0, CZ)) + SUN * (FAR / -SUN.y)
def bar(p, q, w0, w1): d = (Vector(q) - Vector(p)).normalized(); n = Vector((-d.y, d.x)); return [Vector(p) + n * w0, Vector(q) + n * w1, Vector(q) - n * w1, Vector(p) - n * w0]
def hang(flat):
    o = mesh("clock", [c0 + right * p[0] + upz * p[1] for p in flat], [tuple(range(len(flat)))], hung, smooth=False); o.visible_camera = o.visible_glossy = o.visible_diffuse = False
RIM = .158; K = 160; ang = [2 * math.pi * k / K for k in range(K)]
o = mesh("rim", [c0 + right * (r * math.cos(t)) + upz * (r * math.sin(t)) for r in (RIM, RIM - .0185) for t in ang], [(k, (k + 1) % K, K + (k + 1) % K, K + k) for k in range(K)], hung, smooth=False); o.visible_camera = o.visible_glossy = o.visible_diffuse = False
spot = lambda deg, r: (r * math.sin(math.radians(deg)), r * math.cos(math.radians(deg)))
for k in range(12): hang(bar(spot(30 * k, RIM - .027 - (.012 if k % 3 == 0 else 0)), spot(30 * k, RIM - .010), .0050 if k % 3 == 0 else .0032, .0050 if k % 3 == 0 else .0032))
hang(bar(spot(232 + 180, .026), spot(232, .092), .0066, .0050)); hang(bar(spot(114 + 180, .032), spot(114, .134), .0048, .0032))                     # nearly ten to eight... or twenty to
hang([spot(20 * k, .0125) for k in range(18)])

# ---------------------------------------------------------------- light: early sun through a window, a blue sky in the room
sun(SUN, 7.5, (1, .86, .66), .40); sky((.50, .64, .98), (.34, .37, .46), .42); area((-1.8, -1.6, 1.4), (0, 0, .1), 1.2, 9, (.80, .89, 1.0))
def pane(x, z, y=0.0):
    """where a point of the window's edge lies outside, seen along the sun from this point of the board"""
    return Vector((x, y, z)) + SUN * 6
for quad in ([(-3, .52), (3, .74), (3, 3), (-3, 3)], [(-3, -3), (-.47, -3), (-.37, 3), (-3, 3)], [(.245, -3), (3, -3), (3, 3), (.345, 3)], [(-3, -.30), (3, -.08), (3, -3), (-3, -3)]):
    o = mesh("window", [pane(*p) for p in quad], [(0, 1, 2, 3)], hung, smooth=False); o.visible_camera = o.visible_glossy = o.visible_diffuse = False
camera((.26, -.50, .26), (-.06, 0, .06), 42, 3.2, (.05, -.058, TOP + .008))
finish(sc, float(os.environ.get("EXPO", -.18)), "AgX - Medium High Contrast")
