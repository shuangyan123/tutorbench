# About cover, "A model can know the answer without being a good tutor.": a composing stick holding one line of lead type,
# ANSWERS ≠ TEACHING, set upside down as compositors set it; its proof, pulled split-fountain so that five inks run into each
# other across the line; and the brayer and its glass slab, still wet with the same five inks. Morning light over a pale stone.
# usage: python press.py TEX_DIR OUT.png [W H SPP]      (press_tex.py; oak.jpg from wood_texture.py; stone.jpg is ambientCG Marble012 and loft.hdr Poly Haven photo_studio_loft_hall, both CC0; one unit is 10 cm)
# tuning (env): EXPO CAM TGT LENS
import json, math, os, random, sys
import bpy
from mathutils import Matrix, Vector, noise
from matter import Mat, area, camera, finish, grid, mesh, room, scanned, start, sun

a = sys.argv[1:]; T, OUT = (os.path.abspath(p) for p in a[:2]); W, H, SPP = (int(v) for v in (a[2:5] + ["1600", "960", "160"][len(a) - 2:]))
env = lambda k, d: float(os.environ.get(k, d)); vec = lambda k, d: Vector([float(v) for v in os.environ.get(k, d).split(",")])
sc = start(W, H, SPP, OUT, 12); sc.cycles.transmission_bounces = 10; sc.cycles.sample_clamp_indirect = 12; rnd = random.Random(4); MM = .01; D = json.load(open(f"{T}/advances.json")); LINE, EM, ADV = D["line"], D["em"], D["adv"]; SPAN = sum(ADV)
INKS = [(190, 52, 34), (206, 134, 34), (30, 112, 82), (32, 62, 142), (88, 48, 132)]; lin = lambda c: tuple(((v / 255 + .055) / 1.055) ** 2.4 for v in c)
empty = lambda name, at, turn: (lambda o: (sc.collection.objects.link(o), setattr(o, "location", at), setattr(o, "rotation_euler", (0, 0, math.radians(turn))), o)[-1])(bpy.data.objects.new(name, None))


def fountain(m, t):
    """the five inks along t 0..1, each with a stretch of its own, darker where two of them mix"""
    n = m.node("ValToRGB", None, {0: t}); n.color_ramp.interpolation = "LINEAR"; e = n.color_ramp.elements; stops = []
    for i, c in enumerate(INKS):
        c = lin(c); stops += [(max(0, (i - .22) / 4), c), (min(1, (i + .22) / 4), c)]
        if i < 4: d = lin(INKS[i + 1]); stops.append(((i + .5) / 4, tuple((p * q) ** .5 * .45 + (p + q) / 2 * .55 for p, q in zip(c, d))))
    stops.sort(key=lambda s: s[0])
    while len(e) < len(stops): e.new(1)
    for el, (p, c) in zip(e, stops): el.position = p; el.color = (*c, 1)
    return n.outputs[0]


def body(o, parent, m=None):
    o.parent = parent; (m and o.data.materials.append(m.m)); return o
def block(c, s, m, parent, r=.3, seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = [v * MM for v in s]; bpy.ops.object.transform_apply(scale=True); o.location = [v * MM for v in c]
    if r: k = o.modifiers.new("b", "BEVEL"); k.width = r * MM; k.segments = seg; o.data.shade_smooth(); k.harden_normals = True
    return body(o, parent, m)

# ---------------------------------------------------------------- the imposing stone: a slab of grey-veined marble (photographed), honed, scratched by years of steel
st = Mat("stone", Specular_IOR_Level=.45); pic = st.image(f"{T}/stone.jpg", st.coords("Object", (1 / 7.4,) * 3, (0, 0, math.radians(env("STONEROT", 14))), (env("STONEX", .30), env("STONEY", .12), 0)), ext="REPEAT"); cloud, grit = st.noise(.9, 6, .62), st.noise(140, 4, .7)
hair = st.noise(1, 3, .7, st.coords("Object", (2.2, 260, 1), (0, 0, .5))); hair2 = st.noise(1, 3, .7, st.coords("Object", (240, 2.6, 1), (0, 0, .2))); far = st.noise(2.2, 3, .5); cut = st.math("MULTIPLY", st.math("MAXIMUM", st.step(hair, .69, .76), st.step(hair2, .71, .78)), st.step(far, .45, .62))
c = st.mix(env("VEINS", .50), (.545, .555, .60), pic); c = st.mix(1, c, (1.12, 1.15, 1.22), "MULTIPLY"); c = st.mix(st.math("MULTIPLY", cut, .22), c, (.30, .31, .35))
st.set(Base_Color=c, Roughness=st.math("ADD", .26, st.math("ADD", st.math("MULTIPLY", cloud, .22), st.math("MULTIPLY", cut, .2))), Normal=st.bump(grit, .06, .0012, st.bump(cut, -.35, .0012, st.bump(cloud, .06, .02))))
grid("stone", lambda u, v: ((u - .5) * 30, (v - .5) * 30, 0), 1, 1, st)

# ---------------------------------------------------------------- the stick: nickelled steel, handled for years
stick = empty("stick", vec("STICK", "-.05,.27,0"), env("STICKROT", -8)); FL = 1.7; LEN = SPAN + 34; X0 = -SPAN / 2 - 3.2
def steel(name, base=(.60, .60, .60), rough=.24, rule=False):
    m = Mat(name, Metallic=1.0); v = m.node("TexCoord", None).outputs["Object"]; m_ = m.node("Mapping", None, {0: v}, Scale=(1, 1, 1)).outputs[0]
    brushed = m.noise(1, 4, .7, m.node("Mapping", None, {0: v}, Scale=(3, 330, 330)).outputs[0]); worn = m.noise(3.2, 6, .66, m_, .4); touch = m.noise(9, 4, .6, m_); pit = m.noise(60, 4, .7, m_); rust = m.step(m.math("ADD", worn, m.math("MULTIPLY", pit, .4)), .82, .95)
    c = m.mix(m.ramp(worn, (.35, 0), (.70, 1)), base, tuple(v * .74 for v in (base[0] * 1.03, base[1] * .98, base[2] * .90))); c = m.mix(m.math("MULTIPLY", rust, .7), c, (.17, .10, .06)); r = m.math("ADD", rough, m.math("ADD", m.math("MULTIPLY", brushed, .14), m.math("ADD", m.math("MULTIPLY", m.step(touch, .5, .7), .13), m.math("MULTIPLY", rust, .4)))); h = m.bump(brushed, .10, .0010, m.bump(pit, .06, .002))
    if rule:                                                                                                          # the engraved scale, its cuts gone dark
        q = m.node("SeparateXYZ", None, {0: v}).outputs; at = m.node("CombineXYZ", None, {0: m.math("DIVIDE", m.math("ADD", q[0], LEN / 2 * MM), 250 * MM), 1: m.math("DIVIDE", m.math("ADD", q[1], 20 * MM), 42 * MM)}).outputs[0]; g = m.math("MULTIPLY", m.image(f"{T}/rule.png", at, color=False, ext="CLIP"), m.math("GREATER_THAN", q[2], 0)); c = m.mix(m.math("MULTIPLY", g, .85), c, (.05, .05, .055)); r = m.math("ADD", r, m.math("MULTIPLY", g, .3)); h = m.bump(g, -.6, .003, h)
    m.set(Base_Color=c, Roughness=r, Normal=h); return m
nickel, scaled = steel("nickel"), steel("scaled", rule=True); knee_m = steel("knee", (.52, .52, .53), .30)
block((0, 0, FL / 2), (LEN, 40, FL), scaled, stick, .45, 3); block((0, 20 - FL / 2, 11), (LEN, FL, 22), nickel, stick, .5, 3); block((-LEN / 2 + FL / 2, 0, 11), (FL, 40, 22), nickel, stick, .5, 3)
KX = SPAN / 2 - 3.2 + 4.6; block((KX, 1.4, 9.6), (8.6, 36, 15.6), knee_m, stick, .8, 3); block((KX + 1.2, 15.6, 13), (11, 5.2, 21), knee_m, stick, .8, 3)
def turned(name, prof, m, parent, n=96, ridges=0, depth=0.0, lo=0, hi=0, at=None):
    """a lathe piece: prof is (length along x, radius) in mm; ridges cut a knurl between lo and hi"""
    o = grid(name, lambda u, v: (lambda i, f, t: (lambda x, r: Vector((x * MM, r * math.cos(t) * MM, r * math.sin(t) * MM)))(prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, (prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f) - (depth * (.5 + .5 * math.cos(t * ridges)) ** 2 if ridges and lo < prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f < hi else 0)))(min(int(v * (len(prof) - 1)), len(prof) - 2), v * (len(prof) - 1) - min(int(v * (len(prof) - 1)), len(prof) - 2), u * 2 * math.pi), n * (8 if ridges else 1), (len(prof) - 1) * 4, m, closed_u=True)
    o.data.set_sharp_from_angle(angle=math.radians(35)); o.parent = parent
    if at is not None: o.matrix_local = at
    return o
screw = [(0, 0), (0, 3.2), (3.6, 3.2), (3.6, 5.0), (4.0, 5.5), (9.6, 5.5), (10.1, 5.0), (10.1, 2.2), (9.7, 1.9), (9.7, 0)]
turned("screw", screw, nickel, stick, 40, 36, .55, 4.3, 9.3, Matrix.Translation((KX * MM, -16.4 * MM, 10.5 * MM)) @ Matrix.Rotation(math.radians(-90), 4, "Z"))

# ---------------------------------------------------------------- the type: lead, tin and antimony, cast, trimmed, printed from and washed a few hundred times
def along(m, o, i=0): n = m.node("TexCoord"); n.object = o; return m.node("SeparateXYZ", None, {0: n.outputs["Object"]}).outputs[i]
lead = Mat("type metal", Metallic=1.0); own = lead.node("ObjectInfo").outputs["Random"]; v = lead.node("VectorMath", {"operation": "ADD"}, {0: lead.coords(), 1: lead.math("MULTIPLY", own, 41.0)}).outputs[0]; ox, fine, rub = lead.noise(4, 6, .68, v), lead.noise(75, 5, .7, v), lead.noise(1, 3, .7, lead.node("Mapping", None, {0: v}, Scale=(260, 260, 9)).outputs[0])
grime = lead.math("SUBTRACT", 1.0, lead.node("AmbientOcclusion", {"samples": 8, "only_local": False}, None, Distance=1.6 * MM).outputs[1]); dirt = lead.math("MULTIPLY", lead.step(lead.math("ADD", grime, lead.math("MULTIPLY", lead.math("SUBTRACT", ox, .5), .5)), .42, .85), .8)
c = lead.mix(lead.ramp(ox, (.32, 0), (.68, 1)), lead.mix(own, (.40, .405, .42), (.52, .52, .53)), (.27, .275, .29)); c = lead.mix(dirt, c, (.05, .045, .055))
lead.set(Base_Color=c, Roughness=lead.math("ADD", .34, lead.math("ADD", lead.math("MULTIPLY", ox, .22), lead.math("ADD", lead.math("MULTIPLY", fine, .12), lead.math("MULTIPLY", dirt, .3)))), Metallic=lead.math("SUBTRACT", 1.0, lead.math("MULTIPLY", dirt, .7)), Normal=lead.bump(fine, .16, .0012, lead.bump(rub, .10, .0008)))
face = Mat("face", Roughness=.24, Coat_Weight=.35, Coat_Roughness=.12); fx, fz = along(face, stick), along(face, stick, 2); tack = face.noise(130, 4, .65); blot = face.noise(16, 4, .65)
hold = face.math("MULTIPLY", face.step(face.math("ADD", fz, face.math("MULTIPLY", face.math("SUBTRACT", blot, .5), .9 * MM)), (FL + 22.98) * MM, (FL + 23.16) * MM), face.step(face.math("ADD", blot, face.math("MULTIPLY", tack, .3)), .24, .34)); t = face.math("DIVIDE", face.math("ADD", fx, (SPAN / 2 + 3.2) * MM), SPAN * MM)
face.set(Base_Color=face.mix(hold, (.40, .40, .41), face.mix(1, fountain(face, t), (.66, .66, .66), "MULTIPLY")), Metallic=face.math("SUBTRACT", 1.0, hold), Roughness=face.math("ADD", .42, face.math("SUBTRACT", face.math("MULTIPLY", tack, .12), face.math("MULTIPLY", hold, .20))), Coat_Weight=face.math("MULTIPLY", hold, .25), Normal=face.bump(tack, .30, .0022, face.bump(blot, .2, .003)))
font = bpy.data.fonts.load(f"{T}/type.ttf"); YB = 20 - FL - EM / 2 - .15
def sort(cx, w, h, m):
    """the body of one piece: nicks on its belly, a groove across its foot, corners a little rounded by use"""
    g = EM / 2 - .02; nick = lambda z: [(-g, z - .55), (-g + .42, z - .38), (-g + .55, z), (-g + .42, z + .38), (-g, z + .55)]
    prof = [(-g + .15, 0), (-g, .15)] + (nick(6.6) + nick(8.4) if h > 20 else []) + [(-g, h - .18), (-g + .18, h), (g - .18, h), (g, h - .18), (g, .15), (g - .15, 0), (1.2, 0), (.7, 1.0), (-.7, 1.0), (-1.2, 0)]; n = len(prof); hw = w / 2 - .02; my = 0
    vs = [(sx * (hw - (.10 if edge else 0)) * MM, (y * (1 - (.012 if edge else 0))) * MM, (h / 2 + (z - h / 2) * (1 - (.008 if edge else 0))) * MM) for sx, edge in ((-1, 1), (-1, 0), (1, 0), (1, 1)) for y, z in prof]
    o = mesh("sort", vs, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)] + [tuple(range(n))[::-1], tuple(3 * n + i for i in range(n))], m); o.data.set_sharp_from_angle(angle=math.radians(28))
    j = (rnd.gauss(0, .035), rnd.gauss(0, .05), max(0, rnd.gauss(.03, .03))); o.location = ((cx + j[0]) * MM, (YB + j[1]) * MM, (FL + j[2]) * MM); o.rotation_euler = (rnd.gauss(0, .0022), 0, rnd.gauss(0, .0025)); o.parent = stick; return o, j
x = X0
for ch, w in zip(LINE, ADV):
    if ch == " ": sort(x + w / 2, w, 18.6 + rnd.uniform(-.2, .2), lead)
    else:
        o, j = sort(x + w / 2, w, 22.0, lead); cu = bpy.data.curves.new(ch, "FONT"); cu.body = ch; cu.font = font; cu.size = EM * D["size"] * MM; cu.align_x = "CENTER"; cu.extrude = .55 * MM; cu.bevel_depth = .30 * MM; cu.bevel_resolution = 1; cu.resolution_u = 24
        q = bpy.data.objects.new(ch, cu); sc.collection.objects.link(q); cu.materials.append(face.m); q.parent = o; q.location = (0, (-YB + YB + EM * .29) * MM, (22.0 + .42) * MM); q.scale = (1, -1, 1)                                               # cast upside down and the wrong way round, as type is
    x += w

# ---------------------------------------------------------------- the proof: cotton paper, bitten by the type, not quite flat
pr = Mat("proof", Roughness=.86, Specular_IOR_Level=.25, Subsurface_Weight=.12, Subsurface_Radius=(.02, .02, .02), Subsurface_Scale=.3); uv = pr.node("UVMap").outputs[0]; inked = pr.image(f"{T}/proof.png", uv); s_ = pr.node("SeparateColor", {"mode": "HSV"}, {0: inked}).outputs[1]
pr.set(Base_Color=inked, Roughness=pr.math("SUBTRACT", .88, pr.math("MULTIPLY", pr.step(s_, .10, .4), .34)), Normal=pr.bump(pr.image(f"{T}/proof-press.png", uv, color=False), .55, .009, pr.bump(pr.noise(120, 5, .66), .22, .004)))
PW, PH = 224, 58
def leaf(u, v):
    x, y = (u - .5) * PW, (v - .5) * PH; e = min(u, 1 - u) * PW, min(v, 1 - v) * PH; tear = 1.3 * noise.noise(Vector((x / 5, y / 5, 1))) + .8 * noise.noise(Vector((x / 1.4, y / 1.4, 4)))                                                     # torn, not cut
    if e[0] < 2: x -= math.copysign(1, x) * (1 - e[0] / 2) * max(0, tear + .7)
    if e[1] < 2: y -= math.copysign(1, y) * (1 - e[1] / 2) * max(0, tear + .7)
    return x * MM, y * MM, (.25 + 5.5 * max(0, u - .80) ** 2 * 22 * (v * .6 + .4) + 9 * max(0, .16 - u) ** 2 * 8 + .35 * noise.noise(Vector((x / 34, y / 30, 2))) + .35) * MM
o = grid("proof", leaf, 620, 170, pr); o.modifiers.new("t", "SOLIDIFY").thickness = .28 * MM; o.location = vec("PROOF", ".30,-.66,0"); o.rotation_euler[2] = math.radians(env("PROOFROT", 3))

# ---------------------------------------------------------------- the slab, the film on it, and the brayer where it stopped
slab = empty("slab", vec("SLAB", "1.24,1.44,0"), env("SLABROT", 8)); GT = 8.0
gl = Mat("glass", Base_Color=(.90, .965, .945), Roughness=.02, IOR=1.52, Transmission_Weight=1.0); path = gl.node("LightPath").outputs[1]; clear = gl.node("BsdfTransparent", None, {0: (.80, .87, .86, 1)}).outputs[0]; side = gl.math("LESS_THAN", gl.math("ABSOLUTE", gl.node("SeparateXYZ", None, {0: gl.node("TexCoord").outputs["Normal"]}).outputs[2]), .4); milk = gl.node("BsdfDiffuse", None, {0: (.20, .46, .40, 1)}).outputs[0]      # plate glass is green seen through its edge
gl.surface(gl.node("MixShader", None, {0: path, 1: gl.node("MixShader", None, {0: gl.math("MULTIPLY", side, .38), 1: gl.b.outputs[0], 2: milk}).outputs[0], 2: clear}).outputs[0])
block((0, 0, .4 + GT / 2), (196, 128, GT), gl, slab, .9, 3)
fl = Mat("film", Coat_Weight=.5, Coat_Roughness=.08, Roughness=.30); uv = fl.node("UVMap").outputs[0]; f = fl.node("SeparateColor", None, {0: fl.image(f"{T}/film.png", uv, color=False)}).outputs; wv = fl.node("SeparateXYZ", None, {0: uv}).outputs[1]; tk = fl.noise(120, 4, .7); tk2 = fl.noise(38, 3, .6)
fl.set(Base_Color=fl.mix(1, fl.node("HueSaturation", None, {4: fountain(fl, fl.math("DIVIDE", fl.math("SUBTRACT", wv, .06), .88))}, Saturation=.86).outputs[0], fl.ramp(f[1], (.25, .80), (.95, .42)), "MULTIPLY"), Normal=fl.bump(fl.math("ADD", f[1], fl.math("ADD", fl.math("MULTIPLY", tk, .28), fl.math("MULTIPLY", tk2, .12))), .60, .0045))
fl.surface(fl.node("MixShader", None, {0: f[0], 1: fl.node("BsdfTransparent").outputs[0], 2: fl.b.outputs[0]}).outputs[0]); FX = -12
o = grid("film", lambda u, v: (((u - .5) * 170 + FX) * MM, (v - .5) * 112 * MM, (.4 + GT + .06) * MM), 1, 1, fl); o.parent = slab
bray = empty("brayer", (0, 0, 0), 0); bray.parent = slab; RR = 16.0; bray.location = ((FX + env("ROLLAT", 22)) * MM, 0, (.4 + GT + RR + .1) * MM)
rl = Mat("roller", Roughness=.30, Coat_Weight=.4, Coat_Roughness=.10); ry = along(rl, bray, 1); rt = rl.noise(110, 4, .7, rl.coords("Object", (.6, 1, 1))); rt2 = rl.noise(30, 4, .6); ring = rl.noise(1, 2, .5, rl.coords("Object", (90, .6, .6))); edge = rl.step(rl.math("ADD", rl.math("ABSOLUTE", ry), rl.math("MULTIPLY", rl.math("SUBTRACT", rt2, .5), 2.2 * MM)), 49.2 * MM, 47.6 * MM)
rl.set(Base_Color=rl.mix(edge, (.030, .026, .026), rl.mix(1, rl.node("HueSaturation", None, {4: fountain(rl, rl.math("ADD", rl.math("DIVIDE", ry, 99 * MM), .5))}, Saturation=.88).outputs[0], (.62, .62, .62), "MULTIPLY")), Roughness=rl.math("SUBTRACT", .55, rl.math("MULTIPLY", edge, .26)), Coat_Weight=rl.math("MULTIPLY", edge, .45), Normal=rl.bump(rl.math("ADD", rt, rl.math("ADD", rl.math("MULTIPLY", rt2, .5), rl.math("MULTIPLY", ring, .8))), .50, .0045))
core = steel("axle", (.56, .56, .57), .28); Y = Matrix.Rotation(math.radians(90), 4, "Z")
turned("roller", [(-50, 0), (-50, RR - 1.2), (-49.6, RR - .3), (-48.8, RR), (48.8, RR), (49.6, RR - .3), (50, RR - 1.2), (50, 0)], rl, bray, 160, at=Y); turned("axle", [(-60, 0), (-60, 2.6), (-59.4, 3.0), (59.4, 3.0), (60, 2.6), (60, 0)], core, bray, 48, at=Y)
def rod(pts, r, m, parent):
    cu = bpy.data.curves.new("rod", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r * MM; cu.bevel_resolution = 6; cu.use_fill_caps = True; cu.resolution_u = 16; s = cu.splines.new("NURBS"); s.points.add(len(pts) - 1); s.order_u = 3; s.use_endpoint_u = True
    for p, c in zip(s.points, pts): p.co = (c[0] * MM, c[1] * MM, c[2] * MM, 1)
    o = bpy.data.objects.new("rod", cu); sc.collection.objects.link(o); cu.materials.append(m.m); o.parent = parent
for s in (-1, 1): rod([(0, s * 56, 0), (3, s * 56, 1), (30, s * 56, 13), (46, s * 55, 20), (58, s * 46, 25), (62, s * 24, 27), (63, 0, 27.5)], 2.6, core, bray); turned("washer", [(-1.4, 0), (-1.4, 5.2), (1.4, 5.2), (1.4, 0)], core, bray, 48, at=Matrix.Translation((0, s * 53.4 * MM, 0)) @ Y); turned("nut", [(-1.6, 0), (-1.6, 4.4), (1.6, 4.4), (1.6, 0)], core, bray, 6, at=Matrix.Translation((0, s * 60.0 * MM, 0)) @ Y)
tilt = Matrix.Translation((62 * MM, 0, 27 * MM)) @ Matrix.Rotation(math.radians(-20), 4, "Y"); brass = steel("ferrule", (.72, .52, .26), .22); turned("ferrule", [(-2, 0), (-2, 4.5), (0, 7.4), (15, 8.4), (15.6, 8.0), (15.6, 0)], brass, bray, 96, at=tilt)
wood = scanned("handle", f"{T}/oak.jpg", 6.5, (.62, .36, .20), 1.2, 1.0, .30, .55, .3, .002); turned("handle", [(15, 0), (15, 7.8), (18, 8.8), (24, 10.2), (36, 12.4), (52, 13.6), (70, 13.2), (88, 11.0), (100, 10.2), (108, 11.4), (114, 11.0), (117, 8.2), (118.4, 4), (118.6, 0)], wood, bray, 128, at=tilt)
wood.b.inputs["Normal"].default_value = (0, 0, 0)

# ---------------------------------------------------------------- light: a low morning sun from the upper left, a wide cool window behind it
SUN = vec("SUNDIR", "-.80,.62,.90"); sun(SUN, env("SUN", 4.5), (1, .90, .78), 2.4); room(f"{T}/{os.environ.get('ROOM', 'loft')}.hdr", env("SKY", .5), env("TURN", 180), env("SAT", .35), (.90, .95, 1.08)); area((-2.4, 4.2, 3.4), (.2, .2, 0), 3.2, env("WIN", 40), (.86, .92, 1.0)); area((3.6, -2.2, 2.6), (.4, 0, 0), 2.2, env("FILL", 14), (1, .95, .90))
camera(vec("CAM", ".30,-2.10,2.90"), vec("TGT", ".40,.22,0"), env("LENS", 40), env("FSTOP", 8), (0, .25, .24)); finish(sc, env("EXPO", 0.0), os.environ.get("LOOK", "AgX - Medium High Contrast"))
