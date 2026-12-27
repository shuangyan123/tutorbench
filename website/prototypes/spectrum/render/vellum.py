"""Docs cover, "a map, not a replacement": the first page of docs/quickstart.md, printed, under a sheet of tracing paper on
which somebody has outlined its parts in pencil and numbered them. The site is that sheet: it lies over the repository's own
documents and shows the way through them. Morning sun through a window; the sheet still remembers the roll it came from.
usage: python vellum.py TEX_DIR OUT.png [W H SPP]      (page.jpg, trace.png from vellum_tex.py; one unit is 10 cm)"""
import math, os, random, sys
import bpy
from mathutils import Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, shade, sky, start, sun

a = sys.argv[1:]; T, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["1600", "560", "128"][len(a) - 2:]))
sc = start(W, H, SPP, OUT, 12); sc.cycles.transparent_max_bounces = 16; rnd = random.Random(4)
PW, PH = 2.10, 2.97
page_uv = lambda x, y: ((x + PW / 2) / PW, (y + PH / 2) / PH)
soft = lambda x, y, k: noise.noise(Vector((x * k, y * k, 3.1)))

# ---------------------------------------------------------------- the table: a cutting mat, its grid printed in a paler blue, cut and rubbed by use
mat = Mat("mat", Specular_IOR_Level=.35); p = mat.coords("Object"); xy = mat.node("SeparateXYZ", None, {0: p}).outputs
def lines(every, wide):
    out = None
    for ax in (0, 1):
        f = mat.math("PINGPONG", xy[ax], every / 2); l = mat.step(f, wide, wide * .35); out = l if out is None else mat.math("MAXIMUM", out, l)
    return out
speck = mat.noise(60, 6, .7); rub = mat.noise(1.7, 5, .62); cut = mat.step(mat.voronoi(1.3, mat.coords("Object", (1, .16, 1), (0, 0, .5)), "DISTANCE_TO_EDGE"), .004, .0015)
base = mat.mix(rub, (.115, .185, .315), (.155, .235, .375)); base = mat.mix(mat.math("MULTIPLY", mat.step(speck, .58, .8), .25), base, (.28, .36, .48))
mark = mat.math("ADD", mat.math("MULTIPLY", lines(.1, .0022), .32), mat.math("MULTIPLY", lines(.5, .0036), .5), clamp=True); base = mat.mix(mat.math("MULTIPLY", mark, mat.step(speck, .30, .52)), base, (.52, .62, .76))
mat.set(Base_Color=base, Roughness=mat.math("ADD", .5, mat.math("MULTIPLY", rub, .2)), Normal=mat.bump(cut, -.35, .003, mat.bump(speck, .25, .003)))
grid("mat", lambda u, v: ((u - .5) * 14, (v - .5) * 14, 0), 1, 1, mat)

# ---------------------------------------------------------------- the printed page, on two more like it
paper = Mat("page", Roughness=.72, Subsurface_Weight=.1, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.3, Specular_IOR_Level=.3); uv = paper.coords("UV")
fibre = paper.noise(190, 5, .62); paper.set(Base_Color=paper.image(f"{T}/page.jpg", uv), Normal=paper.bump(fibre, .14, .002))
def rest(x, y): return .014 + .012 * max(0, soft(x, y, .8)) + .030 * max(0, (abs(x) - .8) / .25) ** 2 * max(0, y / 1.5)      # laid down by hand: not flat to the last corner
grid("page", lambda u, v: ((u - .5) * PW, (v - .5) * PH, rest((u - .5) * PW, (v - .5) * PH)), 90, 120, paper)
under = Mat("under", Base_Color=(.80, .81, .83), Roughness=.8)
for k, (dx, dy, t) in enumerate(((.035, -.03, .012), (-.02, .045, -.010))):
    o = grid("under", lambda u, v: ((u - .5) * PW, (v - .5) * PH, .010 - .004 * k), 1, 1, under); o.location = (dx, dy, 0); o.rotation_euler[2] = t

# ---------------------------------------------------------------- the tracing paper: taped down over the page, its left edge lifting off the print
ROLL = float(os.environ.get("ROLL", .15)); BACK = math.radians(float(os.environ.get("BACK", 104))); N = Vector((-1, float(os.environ.get("LEAN", .30)))).normalized(); S0 = float(os.environ.get("FROM", 1.15))
X1, Y0, Y1 = 1.46, -1.95, 1.64
def lies(x, y):
    s = N.x * x + N.y * y - S0; z = .007 + rest(max(-1.04, min(1.04, x)), max(-1.48, min(1.48, y))) + .0035 * (1 + soft(x + 5, y, 1.1)) + .002 * soft(x, y, 4)
    if s <= 0: return Vector((x, y, z + .026 * math.exp(s / .16)))
    r = ROLL * (1 + .14 * soft(y, 1, .7)); t = s / r; q = Vector((x, y)) - N * s + N * (r * math.sin(t))
    return Vector((q.x, q.y, z + .026 + r * (1 - math.cos(t))))
def left(y): return (S0 + ROLL * BACK * (1 + .05 * soft(y, 2, .5)) - N.y * y) / N.x                       # where the sheet was cut
film = Mat("tracing", Base_Color=(.90, .925, .96), Roughness=.46, Specular_IOR_Level=.42); t, n = film.t, film.node
crinkle = film.noise(3.2, 5, .6); cloud = film.noise(26, 5, .65); normal = film.bump(crinkle, .30, .012, film.bump(film.noise(260, 3), .10, .001)); film.set(Normal=normal)
through = n("BsdfTranslucent", None, {0: (.93, .95, .98, 1)}); clear = n("BsdfTransparent", None, {0: (.95, .97, 1.0, 1)})
body = n("MixShader", None, {0: .46, 1: film.b.outputs[0], 2: through.outputs[0]})
sheet = n("MixShader", None, {0: film.math("ADD", .75, film.math("MULTIPLY", cloud, .12)), 1: body.outputs[0], 2: clear.outputs[0]})
lead = n("BsdfPrincipled", None, Base_Color=(.052, .056, .072, 1), Roughness=.44, Metallic=.28, Normal=normal)
drawn = n("MixShader", None, {0: film.image(f"{T}/trace.png", film.coords("UV"), color=False, ext="CLIP"), 1: sheet.outputs[0], 2: lead.outputs[0]}); film.surface(drawn.outputs[0])
nu, nv = 320, 180; vs, us = [], []
for j in range(nv + 1):
    for i in range(nu + 1): y = Y0 + (Y1 - Y0) * j / nv; x = left(y) + (X1 - left(y)) * i / nu; vs.append(lies(x, y)); us.append(page_uv(x, y))
mesh("tracing", vs, [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)], film, uvs=us)

# ---------------------------------------------------------------- the pencil: six flats, turned to a point in a sharpener, which is what scallops the paint
R, CONE, LONG = .0375, .235, 1.55
lac = Mat("lacquer", Coat_Weight=.7, Coat_Roughness=.12, Roughness=.35); wear = lac.noise(14, 6, .7); lac.set(Base_Color=lac.mix(lac.step(wear, .66, .82), (.020, .105, .125), (.05, .17, .19)), Normal=lac.bump(lac.noise(30, 4), .06, .002))
cedar = Mat("cedar", Roughness=.62, Specular_IOR_Level=.3); ring = cedar.noise(26, 5, .6, cedar.coords("Object", (.5, 5, 5))); cedar.set(Base_Color=cedar.mix(ring, (.50, .30, .17), (.74, .53, .35)), Normal=cedar.bump(ring, .3, .003))
core = Mat("lead", Base_Color=(.045, .047, .055), Roughness=.34, Metallic=.5); NA, NL = 480, 260; pv, pf, kinds = [], [], []
for j in range(NL + 1):
    s = CONE * 1.35 * (j / NL) if j < NL else LONG                                                       # finely where it is cut, then one long flat
    for i in range(NA):
        g = 2 * math.pi * i / NA; flat = R * math.cos(math.pi / 6) / math.cos((g % (math.pi / 3)) - math.pi / 6); flat = min(flat, R * .985)
        cone = .0016 + (R * .97 - .0016) * s / CONE + .0006 * noise.noise(Vector((g * 3, s * 40, 2))); rr = min(flat, cone); kinds.append((cone < flat, s)); pv.append((s, rr * math.cos(g), rr * math.sin(g)))
for j in range(NL):
    for i in range(NA): k = (i + 1) % NA; pf.append((j * NA + i, j * NA + k, (j + 1) * NA + k, (j + 1) * NA + i))
pf.append(tuple(range(NA))[::-1]); pencil = mesh("pencil", pv, pf, lac)
for m in (cedar, core): pencil.data.materials.append(m.m)
for f, poly in zip(pf, pencil.data.polygons): cone, s = kinds[f[0]]; poly.material_index = (2 if s < CONE * .27 else 1) if cone and kinds[f[2 if len(f) == 4 else 0]][0] else 0
px, py = (float(v) for v in os.environ.get("PENCIL", ".42,.52").split(",")); pencil.location = (px, py, .056 + R * .9); pencil.rotation_euler = (math.radians(12), math.radians(1.2), math.radians(float(os.environ.get("TURN", -27))))

# ---------------------------------------------------------------- light: a low sun from the left through a window, a blue room behind
SUN = tuple(float(v) for v in os.environ.get("SUN", "-.88,.55,.36").split(","))
sun(SUN, float(os.environ.get("KEY", 13)), (1, .83, .64), 1.0); sky((.56, .68, .96), (.36, .36, .40), float(os.environ.get("SKY", .38)))
shade([[(-6, 2.35), (6, 1.35), (6, 6), (-6, 6)], [(-1.62, -4), (-1.42, -4), (-.42, 4), (-.62, 4)], [(.80, -4), (1.00, -4), (2.0, 4), (1.8, 4)], [(-6, -.62), (6, -1.62), (6, -1.80), (-6, -.80)]], SUN, 9)
area((-3.0, 2.0, 2.6), (0, .4, 0), 2.6, float(os.environ.get("FILL", 18)), (.86, .92, 1.0))
CAM = [tuple(float(v) for v in os.environ.get(k, d).split(",")) for k, d in (("CAM", "-.55,-2.35,3.0"), ("AT", "-.02,.74,0"), ("SHARP", ".05,.78,.04"))]
camera(CAM[0], CAM[1], float(os.environ.get("LENS", 58)), float(os.environ.get("FSTOP", 5.6)), CAM[2])
finish(sc, float(os.environ.get("EXPO", -.16)), os.environ.get("LOOK", "AgX - High Contrast"))
