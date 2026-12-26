# Journal cover, "When Learning Starts to Feel Like Failure": a worn eraser on an exercise page. The first attempt has
# been rubbed out, its groove and its grey ghost are still there, and the second stands under it. Low sun from a window.
# usage: python eraser.py TEX_DIR OUT.png [W H SPP]      (page.jpg, page-press.png from page_texture.py, oak.jpg from wood_texture.py; one unit is 10 cm)
import math, os, random, sys
import numpy as np
import bpy
from mathutils import Matrix, Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, scanned, shade, sky, start, sun

a = sys.argv[1:]; T, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["900", "1100", "128"][len(a) - 2:]))
sc = start(W, H, SPP, OUT); rnd = random.Random(5); ss = lambda x, lo, hi: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - lo) / (hi - lo))))

# ---------------------------------------------------------------- the book: a pad of pages, the top one not quite flat
PW, PH, PAD = 2.1, 2.8, .055
def lift(x, y):
    """how far the top page stands off the pad"""
    far = ss(math.hypot(x + PW / 2, y - PH / 2), 1.0, 0); near = ss(math.hypot(x - .55, y + .2), .5, 1.3)
    return .055 * far ** 1.6 + near * .006 * (1 + noise.noise(Vector((x * 1.3, y * 1.1, 4)))) + .0012
paper = Mat("page", Roughness=.62, Subsurface_Weight=.12, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.4, Specular_IOR_Level=.32)
uv = paper.coords("UV"); press = paper.image(f"{T}/page-press.png", uv, color=False)
fibre = paper.noise(170, 5, .62, paper.coords("Object")); paper.set(Base_Color=paper.image(f"{T}/page.jpg", uv), Normal=paper.bump(press, .55, .006, paper.bump(fibre, .16, .003)))
grid("page", lambda u, v: ((u - .5) * PW, (v - .5) * PH, PAD + lift((u - .5) * PW, (v - .5) * PH)), 150, 200, paper)
leaf = Mat("leaves", Base_Color=(.82, .83, .85), Roughness=.8, Subsurface_Weight=.2, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.3)
leaf.set(Normal=leaf.bump(leaf.noise(1, 2, .5, leaf.coords("Object", (3, 3, 900))), .5, .004))
for k in range(11):                                                                            # the pages under it, never quite in line
    z = PAD * (k + .5) / 11; dx, dy, t = rnd.gauss(0, .004), rnd.gauss(0, .004), PAD / 11 * .42
    p = [(sx * PW / 2 + dx, sy * PH / 2 + dy, z + sz * t) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    mesh("leaf", p, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], leaf, smooth=False)

# ---------------------------------------------------------------- the desk: oak, oiled and used
grid("desk", lambda u, v: ((u - .5) * 30, (v - .5) * 30, 0), 1, 1, scanned("desk", f"{T}/oak.jpg", 18.3, (.80, .70, .60), 1.25, .85, .40, .22, .45, .008)).rotation_euler[2] = math.radians(-14)

# ---------------------------------------------------------------- the eraser: white vinyl, one end worn to a slope and grey with lead
TOP = PAD + lift(.3, -.25)
E = np.array([.31, .125, .078]); AT = Matrix.Translation((.3, -.25, TOP + E[2] + .006)) @ Matrix.Rotation(math.radians(-28), 4, "Z")
rubber = Mat("rubber", Roughness=.5, Subsurface_Weight=.55, Subsurface_Radius=(.05, .042, .036), Subsurface_Scale=.55, Specular_IOR_Level=.4)
x = rubber.axis(0); z = rubber.axis(2); y = rubber.axis(1)
drag = rubber.noise(9, 6, .66, rubber.coords("Object", (3.2, .7, 1.2), (0, 0, .35)), .5); fine = rubber.noise(60, 5, .7, rubber.coords("Object", (1.5, .4, 1)))
end = rubber.step(rubber.math("ADD", x, rubber.math("MULTIPLY", rubber.math("SUBTRACT", drag, .5), .34)), .155, .315)              # nearer the end, more lead
worn = rubber.math("MULTIPLY", end, rubber.step(rubber.math("ADD", z, rubber.math("MULTIPLY", drag, .1)), -.03, .07))
lead = rubber.math("MULTIPLY", worn, rubber.ramp(drag, (.3, .25), (.52, .95), (.75, .6)), clamp=True)
stain = rubber.math("MULTIPLY", rubber.step(rubber.noise(7, 5, .7), .56, .8), .22)                                                     # thumb marks
base = rubber.mix(stain, (.86, .865, .86), (.60, .61, .64)); base = rubber.mix(lead, base, (.115, .12, .135))
pit = rubber.voronoi(70, rubber.coords("Object", (1, 1, 1))); crack = rubber.voronoi(16, rubber.coords("Object", (.5, 1.6, 1)), "DISTANCE_TO_EDGE")
wear = rubber.bump(rubber.math("MULTIPLY", rubber.math("ADD", drag, rubber.math("MULTIPLY", fine, .5)), end), .55, .02)
wear = rubber.bump(rubber.math("MULTIPLY", rubber.step(crack, .035, 0), end), -.5, .008, wear)
rubber.set(Base_Color=base, Roughness=rubber.math("ADD", .44, rubber.math("MULTIPLY", rubber.noise(20, 4), .22)), Normal=rubber.bump(rubber.step(pit, .16, .05), -.25, .003, wear))

def block(u):
    """a point of the cube, rounded off; the working end has been rounded by use, and its top corner rubbed to a slope"""
    p = np.array(u) * E; s = ss(u[0], .2, 1); r = .014 + s * (.036 + .010 * noise.noise(Vector(p * 9)))
    q = np.clip(p, -(E - r), E - r); d = p - q; n = np.linalg.norm(d); o = q + (d / n * r if n > 1e-9 else 0)
    for normal, off, k in (((.52, -.20, .83), .176, 1), ((.80, .52, .30), .262, .8), ((.62, -.74, .12), .232, .7)):
        m = np.array(normal) / np.linalg.norm(normal); e = float(o @ m) - off - .006 * noise.noise(Vector(o * 14)); o = o - m * k * .012 * math.log1p(math.exp(e / .012))
    return o + .0016 * np.array(noise.noise_vector(Vector(o * 11))) * (.4 + s)
N = 90; verts, faces, seen = [], [], {}
def vert(c):
    k = tuple(round(v * 1e5) for v in c)
    if k not in seen: seen[k] = len(verts); verts.append(block(c))
    return seen[k]
for ax in range(3):
    for sg in (-1, 1):
        for i in range(N):
            for j in range(N):
                f = []
                for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    c = [0, 0, 0]; c[ax] = sg; c[(ax + 1) % 3] = 2 * (i + di) / N - 1; c[(ax + 2) % 3] = 2 * (j + dj) / N - 1; f.append(vert(c))
                faces.append(f if sg > 0 else f[::-1])
o = mesh("eraser", verts, faces, rubber); o.matrix_world = AT

# ---------------------------------------------------------------- its sleeve: printed card, a white line round it, the edges rubbed to the fibre
X0, X1 = -.335, .035; HY, HZ, RC, TH = E[1] + .0065, E[2] + .0060, .0135, .0048
card = Mat("card", Specular_IOR_Level=.38, Coat_Weight=.10, Coat_Roughness=.35)
geo = card.node("Attribute", {"attribute_name": "edge"}).outputs["Fac"]; cx = card.axis(0); grainy = card.noise(17, 7, .74); fleck = card.noise(230, 4, .7)
rubbed = card.math("MULTIPLY", card.step(card.math("ADD", geo, card.math("MULTIPLY", card.math("SUBTRACT", grainy, .5), 1.9)), .92, 1.12), card.step(fleck, .36, .5))
band = card.math("MULTIPLY", card.step(cx, -.040, -.0385), card.step(cx, -.0165, -.018)); band2 = card.math("MULTIPLY", card.step(cx, -.0555, -.0545), card.step(cx, -.0495, -.0505))
blue = card.mix(card.noise(3, 4), (.060, .085, .235), (.082, .112, .285)); blue = card.mix(card.math("MULTIPLY", card.step(card.noise(12, 6, .7), .5, .85), .3), blue, (.16, .19, .36))
face = card.mix(card.math("MAXIMUM", band, band2), blue, (.80, .81, .83)); inner = card.node("Attribute", {"attribute_name": "raw"}).outputs["Fac"]
face = card.mix(rubbed, face, (.74, .74, .73)); face = card.mix(inner, face, (.70, .70, .69))
card.set(Base_Color=face, Roughness=card.math("ADD", .38, card.math("MULTIPLY", rubbed, .4)), Normal=card.bump(card.noise(120, 4, .6, card.coords("Object", (.35, 1, 1))), .10, .003, card.bump(rubbed, -.35, .0025)))
def ring(off, n=26):
    """round the section: points and how near each is to a corner"""
    out = []; r = RC + off; hy, hz = HY + off, HZ + off
    for k, (sy, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(13): t = math.radians(90 * k + 90 * i / 12); out.append((sy * (hy - r) + r * math.cos(t), sz * (hz - r) + r * math.sin(t), 1.0))
        y1, z1, _ = out[-1]; ny, nz = ((-1, 1), (-1, -1), (1, -1), (1, 1))[k]; t = math.radians(90 * (k + 1)); y2 = ny * (hy - r) + r * math.cos(t); z2 = nz * (hz - r) + r * math.sin(t)
        for i in range(1, n): f = i / n; out.append((y1 + (y2 - y1) * f, z1 + (z2 - z1) * f, max(0, 1 - min(f, 1 - f) * math.hypot(y2 - y1, z2 - z1) / .010)))
    return out
OUTER, INNER = ring(TH), ring(0); M = len(OUTER); NX = 60; vs, fs, near, raw = [], [], [], []
def soft(x, y, z):
    """handled card is never quite straight"""
    v = noise.noise_vector(Vector((x * 7, y * 9, z * 9))); w = .0011 + .0022 * ss(x, X1 - .09, X1); return (x + v.x * .0012, y + v.y * w, z + v.z * w)
def rows(sec, xs, r):
    s = len(vs)
    for xv in xs:
        rim = max(0, 1 - min(X1 - xv, xv - X0) / .011)
        for (y_, z_, c) in sec: vs.append(soft(xv, y_, z_)); near.append(max(c, rim)); raw.append(r)
    return s
xs = [X0 + (X1 - X0) * i / NX for i in range(NX + 1)]; o0 = rows(OUTER, xs, 0.0); i0 = rows(INNER, xs, 1.0); e1 = rows(OUTER, [X1, ], 1.0); e2 = rows(INNER, [X1, ], 1.0); b1 = rows(OUTER, [X0], 1.0); b2 = rows(INNER, [X0], 1.0)
for j in range(NX):
    for i in range(M): k = (i + 1) % M; fs.append((o0 + j * M + i, o0 + (j + 1) * M + i, o0 + (j + 1) * M + k, o0 + j * M + k)[::-1]); fs.append((i0 + j * M + i, i0 + (j + 1) * M + i, i0 + (j + 1) * M + k, i0 + j * M + k))
for i in range(M): k = (i + 1) % M; fs.append((e1 + i, e1 + k, e2 + k, e2 + i)); fs.append((b1 + i, b2 + i, b2 + k, b1 + k))
s = mesh("sleeve", vs, fs, card); s.matrix_world = AT
for name, val in (("edge", near), ("raw", raw)): s.data.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", val)

# ---------------------------------------------------------------- crumbs: rubber rolled up with the lead it took off, thin and curled
crumb = Mat("crumb", Roughness=.85, Specular_IOR_Level=.2, Subsurface_Weight=.15, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.2)
own = crumb.island(); tw = crumb.noise(70, 4, .7)
c = crumb.mix(crumb.ramp(own, (.0, .05), (.5, .45), (1, 1)), (.15, .153, .17), (.62, .625, .64)); crumb.set(Base_Color=crumb.mix(crumb.step(tw, .46, .72), c, (.085, .088, .10)), Normal=crumb.bump(tw, .7, .006))
cv, cf = [], []
def roll(x, y, length, r, curl, turn, up=0.0):
    """one crumb: a thread rolled between eraser and paper, twisted, thinner towards its ends"""
    n = max(7, int(length / .006)); p = Vector((x, y, 0)); d = turn; pts = []
    for i in range(n + 1): pts.append(p.copy()); d += curl * length / n + rnd.gauss(0, .10); p = p + Vector((math.cos(d), math.sin(d), 0)) * (length / n)
    s = len(cv); ph = rnd.uniform(0, 6); K = 10; z0 = PAD + lift(x, y)
    for i, q in enumerate(pts):
        t = i / n; rr = r * max(.16, math.sin(math.pi * min(1, max(0, .07 + .88 * t))) ** .38) * (1 + .34 * noise.noise(Vector((i * .55, ph, 0)))); fwd = (pts[min(n, i + 1)] - pts[max(0, i - 1)]).normalized(); side = Vector((-fwd.y, fwd.x, 0))
        z = z0 + rr * .86 + up * math.sin(math.pi * t) + abs(noise.noise(Vector((t * 2.4, ph, 7)))) * r * 1.3
        for k in range(K): g = 2 * math.pi * k / K; f = rr * (1 + .24 * math.sin(2 * g + i * .8 + ph)); cv.append(q + side * (f * math.cos(g)) + Vector((0, 0, z + f * math.sin(g))))
    for i in range(n):
        for k in range(K): cf.append((s + i * K + k, s + i * K + (k + 1) % K, s + (i + 1) * K + (k + 1) % K, s + (i + 1) * K + k))
    cf.append(tuple(s + k for k in range(K))[::-1]); cf.append(tuple(s + n * K + k for k in range(K)))
def free(x, y):
    if x < .02 and -.12 < y < .33 or x < .30 and .10 < y < .36: return False                       # the second attempt stays readable
    v = AT.inverted() @ Vector((x, y, TOP)); return not (abs(v.x) < E[0] + .03 and abs(v.y) < E[1] + .02)
spots = [(-.12, .66, .26, .10, 34), (.30, .46, .20, .12, 34), (.62, .30, .16, .16, 18), (.66, -.12, .10, .12, 12), (-.02, -.50, .2, .08, 5), (-.35, .98, .3, .16, 16), (.05, .1, .5, .4, 14)]
for sx, sy, wx, wy, k in spots:
    for _ in range(k):
        x, y = rnd.gauss(sx, wx), rnd.gauss(sy, wy)
        if free(x, y): roll(x, y, min(.17, rnd.lognormvariate(math.log(.044), .62)), rnd.uniform(.0018, .0046), rnd.gauss(0, 15), rnd.gauss(.45, .8), max(0, rnd.gauss(0, .003)))
for _ in range(520):                                                                          # and the dust between them
    sx, sy, wx, wy, _k = rnd.choice(spots); x, y = rnd.gauss(sx, wx * 1.3), rnd.gauss(sy, wy * 1.4)
    if free(x, y): r = rnd.uniform(.0007, .0016); roll(x, y, r * rnd.uniform(2, 5), r, 0, rnd.uniform(0, 6))
mesh("crumbs", cv, cf, crumb)

# ---------------------------------------------------------------- light: a low sun from the left through a window, a blue room behind
SUN = (-.86, .50, .47)
sun(SUN, 9.5, (1, .885, .74), 1.3); sky((.56, .68, .96), (.34, .33, .36), .42)
shade([[(-3, 1.62), (3, .92), (3, 4), (-3, 4)], [(1.30, -3), (1.52, -3), (.42, 3), (.20, 3)], [(-3, -1.05), (3, -2.1), (3, -5), (-3, -5)]], SUN, 9)
area((-3.2, 1.0, 2.6), (0, .2, 0), 2.4, 40, (.86, .92, 1.0))
camera((1.1, -2.4, 2.9), (.1, .25, PAD), 85, 3.6, (.33, -.33, TOP + .09))
finish(sc, float(os.environ.get("EXPO", -.12)), "AgX - High Contrast")
