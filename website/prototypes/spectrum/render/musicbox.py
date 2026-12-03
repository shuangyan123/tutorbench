# Journal cover, "What If Knowledge Could Be Written Directly into the Brain?": the movement of a hand-cranked
# music box on a windowsill in winter. The tune has been written straight into the brass cylinder as steel
# pins, one track per tooth of the comb: turn the crank and it plays every note. It cannot write another.
# The pins are a real tune: the opening of the "Ode to Joy" melody (Beethoven, 1824), on an 18-note comb
# tuned to C major, with a bass note on the downbeats and an arpeggio on the off-beats. The light is a
# snowy window: soft, cool and bright from behind and to the left, with a little warmth from the room.
# The cover: CAMD=0.17 CAMEL=22 CAMAZ=-33 FOCAL=100 FSTOP=4 SNOW=1.4 KEY=1.4
# usage: python musicbox.py OUT.png [W H SPP]
#        the cover is 900 x 1100 at 160 spp, then render/photo_finish.py into assets/journal/musicbox.webp
# tuning (env): EXPO KEY SKY LOOK FOCAL FSTOP CAMD CAMEL CAMAZ LX LY LZ TURN
import math, os, random, sys
import bpy, bmesh, addon_utils
import numpy as np
from mathutils import Vector, Matrix, noise

a = sys.argv[1:]; OUT = os.path.abspath(a[0])
W = int(a[1]) if len(a) > 1 else 900; H = int(a[2]) if len(a) > 2 else 1100; SPP = int(a[3]) if len(a) > 3 else 160
E = os.environ.get
EXPO = float(E("EXPO", 0.0)); KEY = float(E("KEY", 1.0)); SKY = float(E("SKY", 1.0))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rnd = random.Random(9)
MM = 0.001


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items(): n.inputs[k].default_value = v
    return n


def principled(name, col, rough=.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): b.inputs[k].default_value = v
    return m, b


def metal(name, col, rough, scratch=0.0, brushed_axis=None):
    """a metal with a little roughness variation (handling, polish marks), optionally brushed along an axis"""
    m, b = principled(name, col, rough, **{"Metallic": 1.0})
    nt = m.node_tree; tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    if brushed_axis == "x": mp.inputs["Scale"].default_value = (2.0, 300.0, 300.0)
    elif brushed_axis == "y": mp.inputs["Scale"].default_value = (300.0, 2.0, 300.0)
    else: mp.inputs["Scale"].default_value = (60.0, 60.0, 60.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nz = node(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=8.0, Roughness=0.6); nt.links.new(mp.outputs[0], nz.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[3].default_value = rough * 0.7; mr.inputs[4].default_value = rough * 1.4 + scratch
    nt.links.new(nz.outputs["Fac"], mr.inputs[0]); nt.links.new(mr.outputs[0], b.inputs["Roughness"])
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.05; bp.inputs["Distance"].default_value = 0.0002
    nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m


def box(name, x0, x1, y0, y1, z0, z1, m, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object; o.name = name; o.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        md = o.modifiers.new("bv", "BEVEL"); md.width = bevel; md.segments = 3; md.limit_method = "ANGLE"
    o.data.materials.append(m)
    return o


def cyl(name, r, x0, x1, y, z, m, verts=96, axis="x"):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=x1 - x0, location=((x0 + x1) / 2, y, z))
    o = bpy.context.object; o.name = name
    if axis == "x": o.rotation_euler = (0, math.pi / 2, 0)
    o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    md = o.modifiers.new("bv", "BEVEL"); md.width = min(r * 0.08, 0.0004); md.segments = 2; md.limit_method = "ANGLE"
    return o


brass = metal("brass", (0.82, 0.6, 0.3), 0.22, 0.05)
brass_cast = metal("brass_cast", (0.66, 0.46, 0.22), 0.3, 0.08)     # the bedplate: cast, satin
steel = metal("steel", (0.6, 0.62, 0.65), 0.06, 0.03, brushed_axis="y")
pinm = metal("pins", (0.7, 0.71, 0.73), 0.12)
bluem = metal("blued", (0.1, 0.12, 0.2), 0.25)                    # blued screw heads
wood, wb = principled("knob", (0.3, 0.13, 0.05), 0.35)

# ---------------------------------------------------------------- dimensions (the cylinder's axis is x)
NT = 18; PITCH = 3.1 * MM; TW = 2.5 * MM
RC = 8.0 * MM; ZC = 13.5 * MM; YC = 0.0
X0 = -(NT - 1) / 2 * PITCH                         # the first (lowest) tooth
CL0, CL1 = X0 - 4 * MM, -X0 + 4 * MM               # the cylinder's ends

# the bedplate, with a raised rim where the comb is screwed down
box("bed", CL0 - 16 * MM, CL1 + 14 * MM, -34 * MM, 12 * MM, 0, 3 * MM, brass_cast, bevel=0.6 * MM)
# the bearing brackets at each end of the cylinder
for x in (CL0 - 3.5 * MM, CL1 + 3.5 * MM):
    box("bracket", x - 1.5 * MM, x + 1.5 * MM, -6 * MM, 6 * MM, 3 * MM, ZC + 5 * MM, brass_cast, bevel=0.4 * MM)
    cyl("boss", 2.6 * MM, x - 2.2 * MM, x + 2.2 * MM, YC, ZC, brass)

# ---------------------------------------------------------------- the cylinder, its arbor and gear, and the crank
cylo = cyl("cylinder", RC, CL0, CL1, YC, ZC, brass, verts=160)
cyl("arbor", 1.1 * MM, CL0 - 9 * MM, CL1 + 9 * MM, YC, ZC, steel)
# the great wheel at the left end: a thin brass disc with fine teeth
GW = 11.5 * MM; gx = CL0 - 6.5 * MM
v, f = [], []
NTH = 72
for i in range(NTH * 2):
    th = math.pi * i / NTH; r_ = GW if i % 2 == 0 else GW - 0.55 * MM
    for xx in (gx - 0.6 * MM, gx + 0.6 * MM): v.append((xx, YC + r_ * math.cos(th), ZC + r_ * math.sin(th)))
for i in range(NTH * 2):
    j = (i + 1) % (NTH * 2)
    f.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
v.append((gx - 0.6 * MM, YC, ZC)); v.append((gx + 0.6 * MM, YC, ZC)); c0, c1 = len(v) - 2, len(v) - 1
for i in range(NTH * 2):
    j = (i + 1) % (NTH * 2); f.append((c0, 2 * j, 2 * i)); f.append((c1, 2 * i + 1, 2 * j + 1))
me = bpy.data.meshes.new("wheel"); me.from_pydata(v, [], f); me.update()
wo = bpy.data.objects.new("wheel", me); sc.collection.objects.link(wo); wo.data.materials.append(brass)
# the crank on the right: arm, and a turned wooden knob
cx = CL1 + 10 * MM
box("crank", cx - 0.8 * MM, cx + 0.8 * MM, YC - 1.6 * MM, YC + 1.6 * MM, ZC - 2 * MM, ZC + 17 * MM, steel, bevel=0.5 * MM)
cyl("pivot", 1.8 * MM, cx - 1.5 * MM, cx + 1.5 * MM, YC, ZC, brass)
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=3.2 * MM, location=(cx + 5 * MM, YC, ZC + 16 * MM))
kn = bpy.context.object; kn.scale = (1.6, 1.0, 1.0); kn.data.materials.append(wood)
for p in kn.data.polygons: p.use_smooth = True
cyl("knobpin", 0.8 * MM, cx, cx + 2.5 * MM, YC, ZC + 16 * MM, steel)

# ---------------------------------------------------------------- the pins: the tune, written into the brass
# comb (low to high): G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5 C6
NOTE = {n: i for i, n in enumerate("G3 A3 B3 C4 D4 E4 F4 G4 A4 B4 C5 D5 E5 F5 G5 A5 B5 C6".split())}
MEL = "E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 E5 - D5 D5 E5 E5 F5 G5 G5 F5 E5 D5 C5 C5 D5 E5 D5 - C5 C5".split()
BASS = {0: "C4", 4: "G3", 8: "C4", 12: "G3", 16: "C4", 20: "G3", 24: "C4", 28: "G3"}
STEP = 2 * math.pi / 34; TURN = math.radians(float(E("TURN", 205)))   # TURN: where the tune starts, round the drum
pins = []
for t, n in enumerate(MEL):
    if n != "-": pins.append((NOTE[n], t))
for t, n in BASS.items(): pins.append((NOTE[n], t)); pins.append((NOTE[n] + 7 if NOTE[n] + 7 < NT else NOTE[n], t))
# a second voice a third below the melody, on the half-beats it holds
for t, n in enumerate(MEL):
    if n != "-" and t % 2 == 0 and NOTE[n] - 2 >= 0: pins.append((NOTE[n] - 2, t))
# and an arpeggio on the off-beats, through the chord of each bar (C, G, C, G ...), as movements of this size do
ARP = {"C4": ["E4", "G4", "C5", "G4"], "G3": ["D4", "G4", "B4", "G4"]}
for t in range(32):
    chord = BASS[(t // 4) * 4]
    pins.append((NOTE[ARP[chord][t % 4]], t + 0.5))
bm = bmesh.new()
for (k, t) in pins:
    th = TURN + t * STEP
    x = X0 + k * PITCH + 0.35 * MM          # a pin lifts the tooth near its tip, slightly off its centre
    d = Vector((0, math.cos(th), math.sin(th)))
    base = Vector((x, YC, ZC)) + d * (RC - 0.2 * MM)
    geom = bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.32 * MM, radius2=0.27 * MM, depth=1.3 * MM)
    q = d.to_track_quat("Z", "X").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(base + d * 0.65 * MM) @ q, verts=geom["verts"])
me = bpy.data.meshes.new("pins"); bm.to_mesh(me); bm.free()
po = bpy.data.objects.new("pins", me); sc.collection.objects.link(po); po.data.materials.append(pinm)
for p in me.polygons: p.use_smooth = True

# ---------------------------------------------------------------- the comb: one steel plate, eighteen teeth
# the teeth reach the drum from the front (−y), level with its axis less a little, so pins pluck them as it turns
TIPY = YC - RC - 0.9 * MM; ZT = ZC - 1.2 * MM; CT = 1.1 * MM
LEN = lambda k: (31 - 13 * k / (NT - 1)) * MM      # the bass teeth are the longest, so the plate's front edge slants
BASEY = TIPY - LEN(0)
XA, XB = X0 - TW / 2 - 1.5 * MM, -X0 + TW / 2 + 1.5 * MM
edge = lambda x: TIPY - LEN((x - X0) / PITCH) + 1.2 * MM
pv = [(XA, BASEY - 9 * MM), (XB, BASEY - 9 * MM), (XB, edge(XB)), (XA, edge(XA))]
v = [(x, y, ZT - CT - 3.2 * MM) for x, y in pv] + [(x, y, ZT) for x, y in pv]
me = bpy.data.meshes.new("comb_base"); me.from_pydata(v, [], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]); me.update()
pl = bpy.data.objects.new("comb_base", me); sc.collection.objects.link(pl); pl.data.materials.append(steel)
md = pl.modifiers.new("bv", "BEVEL"); md.width = 0.3 * MM; md.segments = 3; md.limit_method = "ANGLE"
box("comb_post", XA, XB, BASEY - 8 * MM, BASEY - 1 * MM, 3 * MM, ZT - CT - 3.2 * MM, brass_cast, bevel=0.3 * MM)
for k in range(NT):
    x = X0 + k * PITCH
    y0 = TIPY - LEN(k)
    th_ = CT * (0.7 + 0.3 * k / (NT - 1))
    box(f"tooth{k}", x - TW / 2, x + TW / 2, y0, TIPY, ZT - th_, ZT, steel, bevel=0.15 * MM)
    if k < 6:   # lead weights under the bass teeth, near their tips
        box(f"lead{k}", x - TW / 2 + 0.2 * MM, x + TW / 2 - 0.2 * MM, TIPY - 11 * MM, TIPY - 4 * MM, ZT - th_ - 2.2 * MM, ZT - th_, principled("lead", (0.22, 0.22, 0.24), 0.55, Metallic=1.0)[0], bevel=0.2 * MM)
for xs in (X0 + 2.5 * PITCH, -X0 - 2.5 * PITCH):
    cyl("screw", 2.0 * MM, BASEY - 5 * MM, BASEY - 5 * MM + 0.001, xs, 0, bluem, axis="z")
    o = bpy.context.object; o.rotation_euler = (0, 0, 0); o.location = (xs, BASEY - 4.5 * MM, ZT + 0.5 * MM); o.scale = (1, 1, 1.2)

# ---------------------------------------------------------------- the windowsill: painted wood, and the window behind
sill, sb = principled("sill", (0.3, 0.18, 0.09), 0.38)
snt = sill.node_tree; stc = snt.nodes.new("ShaderNodeTexCoord")
smp = snt.nodes.new("ShaderNodeMapping"); smp.inputs["Scale"].default_value = (4.0, 160.0, 4.0); snt.links.new(stc.outputs["Object"], smp.inputs["Vector"])
sno = node(snt, "ShaderNodeTexNoise", Scale=1.0, Detail=8.0, Roughness=0.65); snt.links.new(smp.outputs[0], sno.inputs["Vector"])
sgr = snt.nodes.new("ShaderNodeValToRGB"); sgr.color_ramp.elements[0].color = (0.07, 0.04, 0.02, 1); sgr.color_ramp.elements[1].color = (0.17, 0.1, 0.05, 1)
snt.links.new(sno.outputs["Fac"], sgr.inputs[0]); snt.links.new(sgr.outputs[0], sb.inputs["Base Color"])
sbp = snt.nodes.new("ShaderNodeBump"); sbp.inputs["Strength"].default_value = 0.05
snt.links.new(sno.outputs["Fac"], sbp.inputs["Height"]); snt.links.new(sbp.outputs[0], sb.inputs["Normal"])
box("sill", -0.4, 0.4, -0.25, 0.12, -0.03, 0, sill, bevel=0.002)
# the window: frame bars and the bright snowy world beyond the glass (an emitting backdrop, blurred by the lens)
snow = bpy.data.materials.new("snow"); snow.use_nodes = True
wn = snow.node_tree; wn.nodes.remove(wn.nodes["Principled BSDF"])
em = wn.nodes.new("ShaderNodeEmission"); wtc = wn.nodes.new("ShaderNodeTexCoord")
wno = node(wn, "ShaderNodeTexNoise", Scale=3.0, Detail=6.0); wn.links.new(wtc.outputs["Object"], wno.inputs["Vector"])
wr = wn.nodes.new("ShaderNodeValToRGB"); wrr = wr.color_ramp
wrr.elements[0].position = 0.35; wrr.elements[0].color = (0.55, 0.62, 0.75, 1)
wrr.elements[1].position = 0.65; wrr.elements[1].color = (1.0, 1.0, 1.0, 1)
wn.links.new(wno.outputs["Fac"], wr.inputs[0]); wn.links.new(wr.outputs[0], em.inputs["Color"])
em.inputs["Strength"].default_value = float(E("SNOW", 2.2)) * SKY
wn.links.new(em.outputs[0], wn.nodes["Material Output"].inputs["Surface"])
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0.6, 0.15)); bk = bpy.context.object
bk.rotation_euler = (math.pi / 2, 0, 0); bk.scale = (1.6, 0.9, 1); bk.data.materials.append(snow)
frame_m, _ = principled("frame", (0.5, 0.5, 0.49), 0.4)
box("mullion", -0.012, 0.012, 0.14, 0.16, 0, 0.5, frame_m)
box("transom", -0.5, 0.5, 0.14, 0.16, 0.19, 0.21, frame_m)
box("jamb", -0.5, 0.5, 0.12, 0.15, 0, 0.012, frame_m)

# ---------------------------------------------------------------- light: the window behind-left (a big soft area), the room to the right
bpy.ops.object.light_add(type="AREA", location=(-0.12, 0.35, 0.2)); win = bpy.context.object
win.data.shape = "RECTANGLE"; win.data.size = 0.5; win.data.size_y = 0.4
win.data.energy = 6.0 * KEY; win.data.color = (0.86, 0.92, 1.0)
win.rotation_euler = (Vector((0, -0.01, 0.012)) - win.location).to_track_quat("-Z", "Y").to_euler()
bpy.ops.object.light_add(type="AREA", location=(0.35, -0.25, 0.18)); room = bpy.context.object
room.data.size = 0.6; room.data.energy = float(E("ROOM", 0.35)); room.data.color = (1.0, 0.82, 0.62)
room.rotation_euler = (Vector((0, 0, 0.012)) - room.location).to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.65, 0.72, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.03 * SKY

# ---------------------------------------------------------------- camera: in front and to the right, low, across the comb to the drum
cam = bpy.data.cameras.new("cam"); c = bpy.data.objects.new("cam", cam); sc.collection.objects.link(c); sc.camera = c
cam.lens = float(E("FOCAL", 90)); cam.sensor_width = 36
CAMD = float(E("CAMD", 0.27)); CAMEL = math.radians(float(E("CAMEL", 17))); CAMAZ = math.radians(float(E("CAMAZ", -56)))
target = Vector((float(E("LX", 0.002)), float(E("LY", -0.012)), float(E("LZ", 0.01))))
c.location = target + CAMD * Vector((math.cos(CAMEL) * math.cos(CAMAZ), math.cos(CAMEL) * math.sin(CAMAZ), math.sin(CAMEL)))
c.rotation_euler = (target - c.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.use_dof = True; cam.dof.focus_distance = (Vector((0.004, YC - RC, ZC)) - c.location).length; cam.dof.aperture_fstop = float(E("FSTOP", 5.6))

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True
cy.max_bounces = 12; cy.glossy_bounces = 8; cy.transparent_max_bounces = 8
cy.caustics_refractive = False; cy.caustics_reflective = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = E("LOOK", "AgX - Base Contrast"); sc.view_settings.exposure = EXPO
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("wrote", OUT)
