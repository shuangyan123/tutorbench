# Methodology plate, "Why we evaluate this way": a white card price tag on a linen cloth, tied with
# amethyst cotton twine, a violet pencil beside it. In pencil on the tag is the learner's sum from the
# case mc-percent-reversal (200, up 20 %, down 20 %) and an equals sign with the price left open: in
# that case the tutor may hint but must not write the answer in. Tag face from pricetag_tex.py; the linen is a scan
# (Poly Haven rough_linen, CC0, see scans.py).
# Light: morning sun low from the upper left past the bar of a window, a cool sky filling the shadows.
# usage: python pricetag.py TEX_DIR OUT.png [W H SPP]
# tuning (env, defaults are the published frame): EXPO FSTOP SKY SUN CAM TGT LENS TAGROT
import math, sys, os
import bpy, bmesh, addon_utils
import numpy as np
from mathutils import Vector, Matrix, Euler, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scans
from matter import Mat, shade, sky, sun

a = sys.argv[1:]; TEX = os.path.abspath(a[0]); OUT = os.path.abspath(a[1])
W = int(a[2]) if len(a) > 2 else 1600; H = int(a[3]) if len(a) > 3 else 1000; SPP = int(a[4]) if len(a) > 4 else 160
env = lambda k, d: os.environ.get(k, d)
vec = lambda k, d: Vector([float(v) for v in env(k, d).split(",")])
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; MM = 0.001

def principled(name, col, rough=0.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (*col, 1); p.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): p.inputs[k].default_value = v
    return m, p

# ---- the tag: 120 x 60 mm card, corners clipped at the eyelet end, a 5 mm hole
TW, TH, CUT, HOLE, HX = 120 * MM, 60 * MM, 13 * MM, 2.6 * MM, -50 * MM
T = 0.32 * MM
cu = bpy.data.curves.new("tag", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = T / 2
outline = [(-TW / 2, -TH / 2 + CUT), (-TW / 2 + CUT, -TH / 2), (TW / 2, -TH / 2), (TW / 2, TH / 2), (-TW / 2 + CUT, TH / 2), (-TW / 2, TH / 2 - CUT)]
for pts in (outline, [(HX + HOLE * math.cos(t), HOLE * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 48, endpoint=False)]):
    sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
    for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
tag = bpy.data.objects.new("tag", cu); sc.collection.objects.link(tag)
bpy.context.view_layer.objects.active = tag; tag.select_set(True); bpy.ops.object.convert(target="MESH")
bm = bmesh.new(); bm.from_mesh(tag.data)
for x in np.linspace(-TW / 2 + 2 * MM, TW / 2 - 2 * MM, 40):         # cut lines so the card can bend
    g = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=g, plane_co=(x, 0, 0), plane_no=(1, 0, 0))
bmesh.ops.triangulate(bm, faces=bm.faces[:])
uv = bm.loops.layers.uv.active or bm.loops.layers.uv.new("UV")
for f in bm.faces:
    for l in f.loops: l[uv].uv = ((l.vert.co.x + TW / 2) / TW, (l.vert.co.y + TH / 2) / TH)
for v in bm.verts:                                                    # the free end lifts a little off the cloth
    s = max(0.0, (v.co.x - 10 * MM) / (TW / 2 - 10 * MM))
    v.co.z += T / 2 + 1.6 * MM * s * s + 0.25 * MM * math.sin(v.co.y / TH * math.pi)
bm.to_mesh(tag.data); bm.free()
ROT = math.radians(float(env("TAGROT", -9)))
tag.rotation_euler = (0, 0, ROT)
cardm = Mat("card", Specular_IOR_Level=.3, Subsurface_Weight=.10, Subsurface_Radius=(.0012, .0011, .0010), Subsurface_Scale=1.0); uvm = cardm.node("UVMap").outputs[0]; face = cardm.image(os.path.join(TEX, "tag.jpg"), uvm); deep = cardm.image(os.path.join(TEX, "tag-press.png"), uvm, color=False)
dark = cardm.step(cardm.node("RGBToBW", None, {0: face}).outputs[0], .55, .15)                       # graphite shines a little
cardm.set(Base_Color=face, Roughness=cardm.math("SUBTRACT", .84, cardm.math("MULTIPLY", dark, .36)), Normal=cardm.bump(deep, .55, .00030, cardm.bump(cardm.noise(2600, 5, .65), .16, .00012))); card = cardm.m
tag.data.materials.append(card)

def world(x, y, z=0.0):
    """tag-local mm point to world, following the tag's turn"""
    c, s = math.cos(ROT), math.sin(ROT)
    return Vector((c * x - s * y, s * x + c * y, z))

# the reinforcing ring: a thinner card washer glued round the hole, and a brass eyelet in it
cu = bpy.data.curves.new("ring", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = 0.08 * MM
for r in (7.2 * MM, HOLE):
    sp = cu.splines.new("POLY"); n = 64; sp.points.add(n - 1); sp.use_cyclic_u = True
    for k, p in enumerate(sp.points): p.co = (HX + r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), 0, 1)
ring = bpy.data.objects.new("ring", cu); sc.collection.objects.link(ring); ring.location = (0, 0, T + 0.1 * MM); ring.rotation_euler = (0, 0, ROT)
rm, _ = principled("ringcard", (0.80, 0.80, 0.83), 0.85); ring.data.materials.append(rm)
bpy.ops.mesh.primitive_torus_add(major_radius=HOLE + 0.55 * MM, minor_radius=0.55 * MM, major_segments=64, minor_segments=16, location=world(HX, 0, T + 0.25 * MM))
eye = bpy.context.object; eye.scale = (1, 1, 0.55)
em, _ = principled("brass", (0.80, 0.62, 0.38), 0.28, **{"Metallic": 1.0}); eye.data.materials.append(em)

# ---- the twine: a doubled cotton string looped through the eyelet and round the end of the tag
R = 0.66 * MM                       # one strand: two plies twisted together
PLY, PO, PITCH = 0.37 * MM, 0.29 * MM, 2.4 * MM
def catmull(pts, step=0.2 * MM):
    P = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]; out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        n = max(2, int((p2 - p1).length / step))
        for k in range(n):
            u = k / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
    out.append(P[-2]); return out
def twine(name, pts, phase=0.0):
    path = catmull(pts); objs = []
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = PLY; c.bevel_resolution = 3
    run = 0.0
    for ply in range(2):
        sp = c.splines.new("POLY"); sp.points.add(len(path) - 1); run = 0.0
        for i, p in enumerate(path):
            if i: run += (p - path[i - 1]).length
            tg = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            nn = tg.cross(Vector((0, 0, 1))); nn = nn.normalized() if nn.length > 1e-6 else Vector((1, 0, 0))
            bb = tg.cross(nn)
            th = 2 * math.pi * run / PITCH + ply * math.pi + phase
            q = p + (nn * math.cos(th) + bb * math.sin(th)) * PO
            sp.points[i].co = (q.x, q.y, q.z, 1)
    fz = bpy.data.curves.new(name + "fuzz", "CURVE"); fz.dimensions = "3D"; fz.bevel_depth = 0.011 * MM; fz.bevel_resolution = 0; g = np.random.default_rng(int(phase) + 7)
    for i in range(0, len(path) - 2, 1):                                  # the fibres that have worked loose
        for _ in range(3):
            tg = (path[i + 1] - path[i]).normalized(); d = Vector(g.normal(size=3)); d = (d - tg * d.dot(tg)).normalized(); l = g.uniform(.3, 1.5) * MM; e = (d + tg * g.normal(0, .9) + Vector(g.normal(0, .35, 3))).normalized(); q = path[i] + d * (PO + PLY * .8)
            sp = fz.splines.new("POLY"); sp.points.add(3)
            for k in range(4): u = k / 3; sp.points[k].co = (*(q + e * l * u + Vector(g.normal(0, .06, 3)) * l * u), 1); sp.points[k].radius = 1 - .6 * u
    f = bpy.data.objects.new(name + "fuzz", fz); sc.collection.objects.link(f); fuzz.append(f)
    o = bpy.data.objects.new(name, c); sc.collection.objects.link(o); return o
strands, fuzz = [], []
for side in (-1, 1):
    o = side * 1.25 * MM
    pts = [world(HX + 0.6 * MM, o * 0.6, T - 0.6 * MM), world(HX - 2.2 * MM, o, T + R + 0.1 * MM), world(-TW / 2 - 0.4 * MM, o * 1.3, T + R * 0.7),
           world(-TW / 2 - 3.5 * MM, o * 1.6, R + 0.05 * MM)]
    # off across the cloth in a slack S, out of frame at the top left
    run = [(-80, 6, 0), (-100, 22, 0), (-112, 46, 0), (-104, 70, 0), (-118, 96, 0), (-150, 120, 0)]
    for k, (x, y, _) in enumerate(run):
        pts.append(Vector((x * MM, y * MM, R + 0.05 * MM)) + Vector((side * 1.1 * MM * (1 - k / 8), side * 0.7 * MM, 0)))
    strands.append(twine(f"twine{side}", pts, side))
tm, tp = principled("twine", (0.12, 0.05, 0.36), 0.92, **{"Sheen Weight": 0.6, "Sheen Roughness": 0.4})
t = tm.node_tree; tc = t.nodes.new("ShaderNodeTexCoord")
wv = t.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "DIAGONAL"; wv.inputs["Scale"].default_value = 5000; wv.inputs["Distortion"].default_value = 6; wv.inputs["Detail"].default_value = 6
t.links.new(tc.outputs["Object"], wv.inputs[0])
bp = t.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.5; bp.inputs["Distance"].default_value = 0.0002
t.links.new(wv.outputs["Fac"], bp.inputs["Height"]); t.links.new(bp.outputs[0], tp.inputs["Normal"])
for s in strands + fuzz: s.data.materials.append(tm)

# ---- the pencil: hexagonal, violet lacquer, sharpened, lying on a flat with its point near the blank
PR = 3.7 * MM                       # across corners / 2
APO = PR * math.cos(math.pi / 6)
TIP = world(30 * MM, -36 * MM)      # where the point rests
DIR = Vector((math.cos(math.radians(-24)), math.sin(math.radians(-24)), 0))   # from the point back along the body
LB, LW, LG = 160 * MM, 17 * MM, 4.5 * MM        # lacquered body, bare wood cone, graphite
def along(d): return TIP + DIR * d + Vector((0, 0, APO))
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=PR, depth=LB, location=along(LW + LG + LB / 2)); body = bpy.context.object
q_axis = Vector((0, 0, 1)).rotation_difference(DIR)                  # cylinder axis onto the pencil direction
spin = Matrix.Rotation(math.radians(30), 4, "Z")
def place(o): o.rotation_mode = "QUATERNION"; o.rotation_quaternion = (q_axis.to_matrix().to_4x4() @ spin).to_quaternion()
place(body)
bv = body.modifiers.new("b", "BEVEL"); bv.width = 0.35 * MM; bv.segments = 3
lac, lp = principled("lacquer", (0.06, 0.012, 0.20), 0.22, **{"Coat Weight": 0.7, "Coat Roughness": 0.08})
body.data.materials.append(lac)
# the sharpened wood: a cone cut by the same hexagon, so the lacquer ends in six scallops
bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=PR * 1.02, radius2=0.95 * MM, depth=LW, location=along(LG + LW / 2)); wood = bpy.context.object
wood.rotation_mode = "QUATERNION"; wood.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(-DIR)
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=PR, depth=LW + 2 * MM, location=along(LG + LW / 2)); cut = bpy.context.object; place(cut)
bo = wood.modifiers.new("hex", "BOOLEAN"); bo.operation = "INTERSECT"; bo.object = cut; bo.solver = "EXACT"; cut.hide_render = True; cut.hide_viewport = True
wm, wp = principled("cedar", (0.62, 0.40, 0.25), 0.7)
t = wm.node_tree; tc = t.nodes.new("ShaderNodeTexCoord")
wv = t.nodes.new("ShaderNodeTexWave"); wv.inputs["Scale"].default_value = 500; wv.inputs["Distortion"].default_value = 4; wv.inputs["Detail"].default_value = 4
t.links.new(tc.outputs["Object"], wv.inputs[0])
rp = t.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.elements[0].color = (0.52, 0.32, 0.19, 1); rp.color_ramp.elements[1].color = (0.70, 0.48, 0.30, 1)
t.links.new(wv.outputs["Fac"], rp.inputs[0]); t.links.new(rp.outputs[0], wp.inputs["Base Color"])
wood.data.materials.append(wm)
bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.95 * MM, radius2=0.12 * MM, depth=LG, location=along(LG / 2)); lead = bpy.context.object
lead.rotation_mode = "QUATERNION"; lead.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(-DIR)
gm, _ = principled("graphite", (0.05, 0.05, 0.055), 0.38, **{"Metallic": 0.6}); lead.data.materials.append(gm)
for o in (body, wood, lead): o.location.z = APO; [setattr(o.data.polygons[i], "use_smooth", False) for i in range(len(o.data.polygons))]

# ---- the cloth: pale blue linen (a scan, 27 cm to a repeat), ironed once, creased since
cw, n = 1.0, 620; xs = np.linspace(-cw / 2, cw / 2, n); CREASE = [(math.radians(68), .052, .9), (math.radians(-24), -.105, .7), (math.radians(82), -.142, .8), (math.radians(20), .128, .8)]      # direction, distance from the middle, depth in mm
def fold(x, y):
    z = 3.4 * noise.noise(Vector((x * 9, y * 9, 1))) + 1.1 * noise.noise(Vector((x * 24, y * 24, 5))) + .16 * noise.noise(Vector((x * 70, y * 70, 8)))
    for t, d, h in CREASE: e = x * math.cos(t) + y * math.sin(t) - d + .004 * noise.noise(Vector((x * 14, y * 14, d * 90))); z += 2.1 * h * math.exp(-(e / .0042) ** 2) * (.6 + .6 * noise.noise(Vector((x * 11, y * 11, t)))) + .5 * h * math.exp(-(e / .016) ** 2)
    c, q = math.cos(-ROT), math.sin(-ROT); u, v = c * x - q * y, q * x + c * y; k = max(abs(u) / .066, abs(v) / .036); lie = min(1, max(0, (k - .72) / .75)); lie = lie * lie * (3 - 2 * lie); return (z - 1.6) * lie * MM - .05 * MM - max(0, z - 1.6) * lie * .4 * MM      # pressed flat where the tag lies
me = bpy.data.meshes.new("cloth"); me.from_pydata([(x, y, fold(x, y)) for y in xs for x in xs], [], [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(n - 1) for i in range(n - 1)]); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); uvc = me.uv_layers.new(name="UVMap"); q = math.radians(-13)
uvc.data.foreach_set("uv", [c for l in me.loops for co in (me.vertices[l.vertex_index].co,) for c in (co.x * math.cos(q) - co.y * math.sin(q) + .31, co.x * math.sin(q) + co.y * math.cos(q) + .17)])
cloth = bpy.data.objects.new("cloth", me); sc.collection.objects.link(cloth)
lm, lp = scans.scan("rough_linen", .271, tuple(vec("LINEN", ".40,.43,.59")), calm=-.5, rough=(.62, 1.0), relief=1.25, **{"Sheen Weight": .18, "Specular IOR Level": .2}); cloth.data.materials.append(lm)

# ---- light: the sun of the early morning, a window bar across the far corner, a cool sky
S = vec("SUNDIR", "-.74,.46,.36"); sun(S, float(env("SUN", 5.2)), (1.0, .87, .71), 1.3); sky((.52, .64, .98), (.50, .55, .72), float(env("SKY", .62)))
shade([[(-.40, .010), (.40, .250), (.40, .282), (-.40, .042)], [(-.52, -.5), (-.165, -.5), (-.105, -.03), (-.52, -.03)]], S, 1.1)

cd = bpy.data.cameras.new("c"); cd.lens = float(env("LENS", 85)); cd.clip_start = 0.01
cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = vec("CAM", "0.02,-0.30,0.40")
ct = bpy.data.objects.new("ct", None); sc.collection.objects.link(ct); ct.location = vec("TGT", "-0.012,-0.006,0")
tr = cam.constraints.new("TRACK_TO"); tr.target = ct; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
cd.dof.use_dof = True; cd.dof.focus_distance = (cam.location - world(0, -8 * MM, 0)).length; cd.dof.aperture_fstop = float(env("FSTOP", 5.6))

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True
cy.max_bounces = 8; cy.sample_clamp_indirect = 10
sc.render.resolution_x = W; sc.render.resolution_y = H
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = float(env("EXPO", 0.0))
sc.render.image_settings.file_format = "PNG"; sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
