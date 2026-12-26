# Journal, "When Learning Starts to Feel Like Failure", figure: the essay's quadratic example on a sheet of graph paper,
# a cedar pencil laid across it, on the same oak desk as the eraser and in the same morning sun.
# usage: python graphpaper.py TEX_DIR OUT.png [W H SPP]      (graph.jpg, graph-press.png from graph_texture.py, oak.jpg from
#        wood_texture.py; one unit is 10 cm)                 tuning (env): EXPO CAM TGT LENS
import math, os, random, sys
import bpy
from mathutils import Matrix, Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, scanned, shade, sky, start, sun

a = sys.argv[1:]; T, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["1800", "1000", "128"][len(a) - 2:]))
vec = lambda k, d: Vector([float(v) for v in os.environ.get(k, d).split(",")]); sc = start(W, H, SPP, OUT); rnd = random.Random(7)

# ---------------------------------------------------------------- the desk and the sheet, which has been carried about in a bag
desk = grid("desk", lambda u, v: ((u - .5) * 30, (v - .5) * 30, 0), 1, 1, scanned("desk", f"{T}/oak.jpg", 18.3, (.58, .47, .375), 1.3, .85, .40, .22, .45, .008)); desk.rotation_euler[2] = math.radians(-7); desk.location = (3.1, 1.3, 0)
PW, PH = 2.97, 2.10
def lift(x, y):
    """how far the paper stands off the desk: one corner has curled, an old fold runs down the middle, the rest is nearly flat"""
    c = max(0, 1 - math.hypot(x - PW / 2, y - PH / 2) / .95); d = max(0, 1 - math.hypot(x + PW / 2, y + PH / 2) / .6)
    return .007 + .20 * c ** 2.4 + .05 * d ** 2 + .016 * math.exp(-abs(x + .012 * math.sin(y * 3)) / .10) + .007 * (1 + noise.noise(Vector((x * 1.6, y * 1.4, 2)))) + .0016 * noise.noise(Vector((x * 9, y * 9, 5)))
page = Mat("sheet", Specular_IOR_Level=.34, Subsurface_Weight=.12, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.3); uv = page.coords("UV"); c = page.image(f"{T}/graph.jpg", uv); press = page.image(f"{T}/graph-press.png", uv, color=False)
dark = page.node("RGBToBW", None, {0: c}).outputs[0]; page.set(Base_Color=c, Roughness=page.math("ADD", .36, page.math("MULTIPLY", page.step(dark, .1, .6), .28)), Normal=page.bump(press, .5, .006, page.bump(page.noise(170, 5, .62), .16, .003)))                                       # graphite has a sheen
sheet = grid("sheet", lambda u, v: ((u - .5) * PW, (v - .5) * PH, lift((u - .5) * PW, (v - .5) * PH)), 260, 190, page); sheet.modifiers.new("t", "SOLIDIFY").thickness = .0011

# ---------------------------------------------------------------- the pencil: a six-sided cedar slip, oiled, cut to a cone by a blade that left its marks
wood = scanned("cedar", f"{T}/oak.jpg", 4.2, (1.02, .76, .58), 1.2, .82, .46, .22, .35, .002); lead = Mat("lead", Base_Color=(.045, .046, .052), Metallic=.35, Roughness=.30); lead.set(Normal=lead.bump(lead.noise(700, 3, .6), .3, .0008))
raw = scanned("raw", f"{T}/oak.jpg", 2.6, (1.25, 1.0, .80), 1.05, .80, .62, 0, .5, .003); ring = raw.noise(1.0, 2, .5, raw.coords("Object", (210, 14, 14))); keep = raw.b.inputs["Normal"].links[0].from_socket; raw.set(Normal=raw.bump(ring, .35, .003, keep))
R, LONG, CONE, CORE = .0365, 1.52, .205, .0108
def hexagon(t): f = math.pi / 3; q = (t % f) - f / 2; r = R * math.cos(f / 2) / math.cos(q); return r - max(0, r - R * .965) * .8                                       # its corners rounded
def pencil(at, turn, roll):
    Mx = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(roll, 4, "X"); objs = []
    def lathe(name, s0, s1, ns, nt, r, m):
        o = grid(name, lambda u, v: (lambda s, t: Vector((s, r(s, t) * math.cos(t), r(s, t) * math.sin(t))))(s0 + (s1 - s0) * v, u * 2 * math.pi), nt, ns, m, closed_u=True); o.matrix_world = Mx; objs.append(o)
    wob = lambda s, t: .0007 * noise.noise(Vector((s * 34, math.cos(t) * 2.2, math.sin(t) * 2.2)))
    cone = lambda s: CORE + (R * 1.04 - CORE) * (s / CONE)                                                          # s runs from where the wood starts back along the pencil
    lathe("slip", 0, LONG, 700, 180, lambda s, t: min(hexagon(t), cone(s) + (wob(s, t) if s < CONE * 1.1 else 0)) if s < LONG - .004 else hexagon(t) - (s - LONG + .004) * .5, wood)
    lathe("cut", 0, CONE * 1.02, 90, 180, lambda s, t: min(cone(s) + wob(s, t), hexagon(t)) + (.00035 if cone(s) < hexagon(t) - .0002 else -.0012), raw)
    lathe("core", -.066, .004, 60, 64, lambda s, t: max(.0012, CORE * .97 * (1 + s / .070) ** .9 + .0012 * noise.noise(Vector((s * 90, math.cos(t), math.sin(t))))) if s < 0 else CORE * .97, lead)
    end = [Vector((LONG, 0, 0))] + [Vector((LONG, (hexagon(t) - .002) * math.cos(t), (hexagon(t) - .002) * math.sin(t))) for t in [2 * math.pi * k / 60 for k in range(60)]]; o = mesh("end", end, [(0, 1 + k, 1 + (k + 1) % 60) for k in range(60)], raw, smooth=False); o.matrix_world = Mx
    o = mesh("point", [Vector((-.0664, 0, 0))] + [Vector((-.066, .0012 * math.cos(t), .0012 * math.sin(t))) for t in [2 * math.pi * k / 16 for k in range(16)]], [(0, 1 + (k + 1) % 16, 1 + k) for k in range(16)], lead); o.matrix_world = Mx
    t = bpy.data.curves.new("mark", "FONT"); t.body = "HB"; t.size = .030; t.extrude = .00006; t.align_y = "CENTER"; o = bpy.data.objects.new("mark", t); sc.collection.objects.link(o); ink = Mat("foil", Base_Color=(.10, .095, .09), Roughness=.4); t.materials.append(ink.m)
    o.matrix_world = Mx @ Matrix.Rotation(-roll, 4, "X") @ Matrix.Translation((LONG - .30, 0, R * math.cos(math.pi / 6) + .0002))
tip = (.845, -.265); th = math.radians(-29); mid = Vector((tip[0] + math.cos(th) * .8, tip[1] + math.sin(th) * .8)); hgt = lift(tip[0] + .5, tip[1] - .28) + R * math.cos(math.pi / 6) + .004; pencil((tip[0], tip[1], hgt), th, 0)

# ---------------------------------------------------------------- what the eraser left: a few rolled crumbs, not all of them blown away
crumb = Mat("crumb", Roughness=.85, Specular_IOR_Level=.2); own = crumb.island(); tw = crumb.noise(70, 4, .7); crumb.set(Base_Color=crumb.mix(crumb.step(tw, .46, .72), crumb.mix(own, (.17, .175, .19), (.56, .565, .58)), (.09, .092, .105)), Normal=crumb.bump(tw, .7, .006)); cv, cf = [], []
def roll(x, y, length, r):
    n = max(6, int(length / .005)); p = Vector((x, y, 0)); d = rnd.uniform(0, 6.3); curl = rnd.gauss(0, 14); s = len(cv); ph = rnd.uniform(0, 9); K = 9
    for i in range(n + 1):
        t = i / n; rr = r * max(.16, math.sin(math.pi * (.07 + .88 * t)) ** .4) * (1 + .3 * noise.noise(Vector((i * .55, ph, 0)))); f = Vector((-math.sin(d), math.cos(d), 0)); z = lift(p.x, p.y) + rr * .9 + abs(noise.noise(Vector((t * 2.4, ph, 7)))) * r
        cv.extend([p + f * rr * math.cos(g) + Vector((0, 0, z + rr * math.sin(g))) for g in [2 * math.pi * k / K for k in range(K)]]); d += curl * length / n + rnd.gauss(0, .12); p = p + Vector((math.cos(d), math.sin(d), 0)) * length / n
    cf.extend([(s + i * K + k, s + i * K + (k + 1) % K, s + (i + 1) * K + (k + 1) % K, s + (i + 1) * K + k) for i in range(n) for k in range(K)])
for _ in range(30): sx = rnd.choice((-1, 1)); t = rnd.uniform(.9, 2.2); x, y = (1.40 - 1.485 + sx * t * .2 + rnd.gauss(0, .10)), 1.05 - 1.80 + 1.35 * t * t * .2 + rnd.gauss(0, .08); roll(x, y, rnd.choice((.014, .02, .03, .05)) * rnd.uniform(.8, 1.2), rnd.uniform(.0018, .0042))
for _ in range(120): x, y = rnd.gauss(-.1, .5), rnd.gauss(-.05, .4); r = rnd.uniform(.0008, .0018); roll(x, y, r * rnd.uniform(3, 5), r)
mesh("crumbs", cv, cf, crumb)

# ---------------------------------------------------------------- light: the low sun from the left, a window bar across the sheet, a blue room behind
SUN = (-.86, .50, .44); sun(SUN, 8.5, (1, .885, .74), 1.1); sky((.56, .68, .96), (.34, .33, .36), .46); area((-3.2, 1.0, 2.6), (0, .2, 0), 2.4, 42, (.86, .92, 1.0))
shade([[(-4, 1.02), (4, .62), (4, 4), (-4, 4)], [(1.16, -3), (1.40, -3), (.62, 3), (.38, 3)], [(-4, -1.22), (4, -1.62), (4, -5), (-4, -5)]], SUN, 9)
camera(vec("CAM", ".36,-3.62,3.62"), vec("TGT", ".06,-.10,0"), float(os.environ.get("LENS", 66)), 6.3, (.2, -.15, .02)); finish(sc, float(os.environ.get("EXPO", -.10)), "AgX - High Contrast")
