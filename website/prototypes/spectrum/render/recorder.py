# Model Trials cover, "A transparent audit trail": a drum recorder on a mahogany base. Clockwork turns
# the drum under a pen on a long arm, and the pen writes whatever happens onto the chart. Here the
# chart (recorder_tex.py) is fresh and clipped on, the pen rests on its first line, and there is one
# speck of ink where it touches: ready, and nothing recorded, because no public trial has run yet.
# Light: late-morning sun through a round window to the left, an oval of it on the wall behind.
# usage: python recorder.py TEX_DIR OUT.png [W H SPP]
# tuning (env): EXPO FSTOP WIN SUN FILL SKY CAM TGT LENS
import math, sys, os
import bpy, bmesh, addon_utils
from mathutils import Vector

a = sys.argv[1:]; TEX = os.path.abspath(a[0]); OUT = os.path.abspath(a[1])
W = int(a[2]) if len(a) > 2 else 900; H = int(a[3]) if len(a) > 3 else 1100; SPP = int(a[4]) if len(a) > 4 else 256
env = lambda k, d: os.environ.get(k, d)
vec = lambda k, d: Vector([float(v) for v in env(k, d).split(",")])
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; MM = 0.001

def mat(name, col=(0.8, 0.8, 0.8), rough=0.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*col, 1); p.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): p.inputs[k].default_value = v
    return m, m.node_tree, p

def link(o): sc.collection.objects.link(o); return o

def revolve(name, prof, seg=96, at=(0, 0, 0)):
    bm = bmesh.new(); rings = []
    for r, z in prof:
        if r <= 1e-6: rings.append([bm.verts.new((0, 0, z * MM))])
        else: rings.append([bm.verts.new((r * MM * math.cos(2 * math.pi * k / seg), r * MM * math.sin(2 * math.pi * k / seg), z * MM)) for k in range(seg)])
    for A, B in zip(rings[:-1], rings[1:]):
        for k in range(seg):
            if len(A) == 1: bm.faces.new((A[0], B[k], B[(k + 1) % seg]))
            elif len(B) == 1: bm.faces.new((A[k], A[(k + 1) % seg], B[0]))
            else: bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = link(bpy.data.objects.new(name, me)); o.location = Vector(at) * MM; return o

def rod(name, p0, p1, r, m, verts=24):
    p0, p1 = Vector(p0) * MM, Vector(p1) * MM; d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(radius=r * MM, depth=d.length, vertices=verts, location=(p0 + p1) / 2)
    o = bpy.context.object; o.rotation_mode = "QUATERNION"; o.rotation_quaternion = d.to_track_quat("Z", "Y")
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o

# ---- materials
brass, _, _ = mat("brass", (0.80, 0.60, 0.33), 0.27, Metallic=1.0)
nickel, _, _ = mat("nickel", (0.72, 0.72, 0.70), 0.30, Metallic=1.0)
mah, mnt, mp = mat("mahogany", (0.2, 0.08, 0.04), 0.32, **{"Coat Weight": 0.55, "Coat Roughness": 0.12})
tc = mnt.nodes.new("ShaderNodeTexCoord"); mpn = mnt.nodes.new("ShaderNodeMapping"); mpn.inputs["Scale"].default_value = (2.0, 34.0, 34.0)
gn = mnt.nodes.new("ShaderNodeTexNoise"); gn.inputs["Scale"].default_value = 3.0; gn.inputs["Detail"].default_value = 6
wv = mnt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "Y"; wv.inputs["Scale"].default_value = 1.6
wv.inputs["Distortion"].default_value = 7.0; wv.inputs["Detail"].default_value = 4; wv.inputs["Detail Scale"].default_value = 1.6
fine = mnt.nodes.new("ShaderNodeTexNoise"); fine.inputs["Scale"].default_value = 900; fine.inputs["Detail"].default_value = 2
mx = mnt.nodes.new("ShaderNodeMix"); mx.data_type = "FLOAT"; mx.inputs["Factor"].default_value = 0.28
rp = mnt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.elements[0].color = (0.075, 0.022, 0.011, 1); rp.color_ramp.elements[1].color = (0.19, 0.058, 0.028, 1)
mnt.links.new(tc.outputs["Object"], mpn.inputs[0]); mnt.links.new(mpn.outputs[0], wv.inputs[0]); mnt.links.new(mpn.outputs[0], gn.inputs[0])
mnt.links.new(wv.outputs["Fac"], mx.inputs["A"]); mnt.links.new(gn.outputs["Fac"], mx.inputs["B"]); mnt.links.new(mx.outputs["Result"], rp.inputs[0])
mnt.links.new(rp.outputs[0], mp.inputs["Base Color"])
mb = mnt.nodes.new("ShaderNodeBump"); mb.inputs["Strength"].default_value = 0.04
mnt.links.new(fine.outputs["Fac"], mb.inputs["Height"]); mnt.links.new(mb.outputs["Normal"], mp.inputs["Normal"])
paper, pnt, pp = mat("paper", (1, 1, 1), 0.75)
pim = pnt.nodes.new("ShaderNodeTexImage"); pim.image = bpy.data.images.load(os.path.join(TEX, "chart.png")); pnt.links.new(pim.outputs["Color"], pp.inputs["Base Color"])
ink, _, _ = mat("ink", (0.30, 0.012, 0.05), 0.15)
bench, bnt, bp = mat("bench", (0.60, 0.61, 0.60), 0.62)
bn = bnt.nodes.new("ShaderNodeTexNoise"); bn.inputs["Scale"].default_value = 180; bn.inputs["Detail"].default_value = 8
br = bnt.nodes.new("ShaderNodeValToRGB"); br.color_ramp.elements[0].color = (0.50, 0.51, 0.51, 1); br.color_ramp.elements[1].color = (0.66, 0.66, 0.64, 1)
br.color_ramp.elements[0].position = 0.42; br.color_ramp.elements[1].position = 0.62
bnt.links.new(bn.outputs["Fac"], br.inputs[0]); bnt.links.new(br.outputs[0], bp.inputs["Base Color"])
wall, wnt, wp = mat("wall", tuple(float(v) for v in env("WALL", "0.34,0.38,0.44").split(",")), 0.92)
wn = wnt.nodes.new("ShaderNodeTexNoise"); wn.inputs["Scale"].default_value = 60; wn.inputs["Detail"].default_value = 6
wb = wnt.nodes.new("ShaderNodeBump"); wb.inputs["Strength"].default_value = 0.05
wnt.links.new(wn.outputs["Fac"], wb.inputs["Height"]); wnt.links.new(wb.outputs["Normal"], wp.inputs["Normal"])

# ---- the base: a mahogany case bottom with a moulded top edge
bpy.ops.mesh.primitive_cube_add(size=1, location=(-10 * MM, 0, 20 * MM)); base = bpy.context.object
base.scale = (290 * MM, 150 * MM, 40 * MM); bpy.ops.object.transform_apply(scale=True)
bv = base.modifiers.new("b", "BEVEL"); bv.width = 3.5 * MM; bv.segments = 5; base.data.materials.append(mah)
bpy.ops.mesh.primitive_cube_add(size=1, location=(-10 * MM, 0, 41.5 * MM)); top = bpy.context.object
top.scale = (276 * MM, 136 * MM, 3 * MM); bpy.ops.object.transform_apply(scale=True)
bv = top.modifiers.new("b", "BEVEL"); bv.width = 1.2 * MM; bv.segments = 3; top.data.materials.append(mah)
Z0 = 43.0

# ---- the drum: brass body, chart paper round it, flanges, a winding key on top
DC = Vector((62, 8, 0)); RD = 46.0
revolve("hub", [(0, Z0), (22, Z0), (22, Z0 + 3), (12, Z0 + 4), (0, Z0 + 4)], at=DC).data.materials.append(brass)
revolve("drum", [(0, Z0 + 4), (48, Z0 + 4), (48.4, Z0 + 5.5), (48, Z0 + 7), (RD, Z0 + 7), (RD, Z0 + 104), (48, Z0 + 104), (48.4, Z0 + 105.5), (47.6, Z0 + 107), (0, Z0 + 107)], seg=160, at=DC).data.materials.append(brass)
revolve("key", [(0, Z0 + 107), (7, Z0 + 107), (7, Z0 + 113), (5, Z0 + 114), (5, Z0 + 119), (8.5, Z0 + 120), (8.5, Z0 + 124), (0, Z0 + 124.5)], at=DC).data.materials.append(brass)
# the chart, wrapped once round the drum; the "00" line (36 mm into the sheet) sits under the pen
PZ0, PZ1 = Z0 + 9, Z0 + 101            # 92 mm of paper
TH_PEN = math.radians(float(env("PENANG", 242)))
TH0 = TH_PEN - 2 * math.pi * 36 / 292
bm = bmesh.new(); uv = bm.loops.layers.uv.new("UV"); SEG = 320; RP = RD + 0.25
cols = []
for k in range(SEG + 1):
    th = TH0 + 2 * math.pi * k / SEG
    x, y = DC.x + RP * math.cos(th), DC.y + RP * math.sin(th)
    cols.append((bm.verts.new((x * MM, y * MM, PZ0 * MM)), bm.verts.new((x * MM, y * MM, PZ1 * MM)), k / SEG))
for (b0, t0, u0), (b1, t1, u1) in zip(cols[:-1], cols[1:]):
    f = bm.faces.new((b0, b1, t1, t0))
    for lp, (u, v) in zip(f.loops, ((u0, 0), (u1, 0), (u1, 1), (u0, 1))): lp[uv].uv = (u, v)
me = bpy.data.meshes.new("chart"); bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
chart = link(bpy.data.objects.new("chart", me)); chart.data.materials.append(paper)
# the clip that holds the sheet where its two ends meet
th = TH0; cx, cy = DC.x + (RD + 0.9) * math.cos(th), DC.y + (RD + 0.9) * math.sin(th)
bpy.ops.mesh.primitive_cube_add(size=1, location=(cx * MM, cy * MM, (Z0 + 55) * MM)); clip = bpy.context.object
clip.scale = (0.9 * MM, 5.5 * MM, 99 * MM); clip.rotation_euler = (0, 0, th); bpy.ops.object.transform_apply(scale=True)
bv = clip.modifiers.new("b", "BEVEL"); bv.width = 0.3 * MM; bv.segments = 2; clip.data.materials.append(brass)

# ---- the aneroid stack that moves the pen: seven nickel capsules on a pillar
SC = Vector((-78, -2, 0))
revolve("pillar", [(0, Z0), (16, Z0), (16, Z0 + 3), (5, Z0 + 4), (5, Z0 + 10), (0, Z0 + 10)], at=SC).data.materials.append(brass)
zc = Z0 + 10
for i in range(7):
    prof = [(0, zc)]
    for j in range(13):
        t = j / 12; r = 4 + 25 * t
        prof.append((r, zc + 0.6 + 0.35 * math.sin(t * 7 * math.pi) * t))
    prof += [(29.3, zc + 2.6), (29.3, zc + 3.4)]
    for j in range(12, -1, -1):
        t = j / 12; r = 4 + 25 * t
        prof.append((r, zc + 5.4 - 0.35 * math.sin(t * 7 * math.pi) * t))
    prof += [(3.5, zc + 6.0), (3.5, zc + 6.8), (0, zc + 6.8)]
    revolve(f"cap{i}", prof, seg=128, at=SC).data.materials.append(nickel)
    zc += 6.8
STACK_TOP = zc

# ---- the pen arm: a pivot post at the back, a fine arm across to the drum, the nib on the "00" line
PIV = Vector((-112, 34, 0)); ZA = 96.0
revolve("post", [(0, Z0), (9, Z0), (9, Z0 + 2.5), (3.2, Z0 + 4), (2.6, ZA - 4), (3.4, ZA - 2), (3.4, ZA + 2), (0, ZA + 3)], at=PIV).data.materials.append(brass)
NIB = Vector((DC.x + (RP + 0.1) * math.cos(TH_PEN), DC.y + (RP + 0.1) * math.sin(TH_PEN), ZA - 2))
arm0 = Vector((PIV.x, PIV.y, ZA)); d = (NIB - arm0).normalized()
rod("arm", arm0 - d * 22, NIB - d * 11, 0.75, brass)
rod("weight", arm0 - d * 30, arm0 - d * 18, 3.6, brass, 32)
# the pen: a small V-shaped brass trough that carries the ink, its point on the paper
pen = revolve("pen", [(0, 0), (0.25, 0.3), (1.8, 6), (2.0, 11), (0, 11.2)], seg=32)
pen.location = NIB * MM; pen.rotation_mode = "QUATERNION"; pen.rotation_quaternion = (-d).to_track_quat("Z", "Y")
pen.scale = (1.0, 0.55, 1.0); pen.data.materials.append(brass)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.62 * MM, location=(NIB - d * 0.35) * MM, segments=24, ring_count=12)
bpy.context.object.scale = (1, 1, 0.8); bpy.context.object.data.materials.append(ink)
# the link from the capsules up to the arm
lk = arm0 + d * 46
rod("link", (SC.x + 3, SC.y, STACK_TOP + 1), (lk.x, lk.y, lk.z - 1), 0.55, nickel)
revolve("eye", [(0, -1.5), (1.6, -1.5), (1.6, 1.5), (0, 1.5)], seg=24, at=(lk.x, lk.y, lk.z)).data.materials.append(brass)

# ---- the room: a pale stone bench, a plaster wall, a tall window to the left
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, 0)); bpy.context.object.data.materials.append(bench)
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0.36, 1.0), rotation=(math.radians(90), 0, 0)); bpy.context.object.data.materials.append(wall)
# The window: a wall with one round opening, out of shot to the front left, as in an old
# laboratory. The sun comes through it and lays a soft oval of light on the wall behind the
# recorder; the sky in the same opening is the soft light on the drum.
SD = vec("SUNDIR", "-0.6,-0.7,0.5").normalized()          # towards the sun
TW = vec("PATCH", "-0.16,0.36,0.285")                       # where the sun lands on the wall
O = TW + SD * 0.75                                          # the window opening, along the sunbeam
q = SD.to_track_quat("Z", "Y")
RWIN = float(env("RWIN", 0.11))
fr, _, _ = mat("frame", (0.05, 0.05, 0.05), 0.8)
bpy.ops.mesh.primitive_cube_add(size=1, location=O); plate = bpy.context.object
plate.rotation_mode = "QUATERNION"; plate.rotation_quaternion = q; plate.scale = (6, 6, 0.02)
bpy.ops.mesh.primitive_cylinder_add(radius=RWIN, depth=0.2, vertices=96, location=O); hole = bpy.context.object
hole.rotation_mode = "QUATERNION"; hole.rotation_quaternion = q; hole.hide_render = True; hole.hide_viewport = True
bo = plate.modifiers.new("hole", "BOOLEAN"); bo.operation = "DIFFERENCE"; bo.object = hole
plate.data.materials.append(fr); plate.visible_camera = False; plate.visible_glossy = False
bpy.ops.object.light_add(type="SUN", location=O + SD); sun = bpy.context.object
sun.data.energy = float(env("SUN", 1.9)); sun.data.angle = math.radians(0.8); sun.data.color = (1.0, 0.93, 0.83)
sun.rotation_mode = "QUATERNION"; sun.rotation_quaternion = (-SD).to_track_quat("-Z", "Y")
bpy.ops.object.light_add(type="AREA", location=O - SD * 0.02); win = bpy.context.object
win.data.shape = "DISK"; win.data.size = 2 * RWIN - 0.01; win.data.energy = float(env("WIN", 45)); win.data.color = (0.95, 0.97, 1.0)
win.rotation_mode = "QUATERNION"; win.rotation_quaternion = q @ __import__("mathutils").Quaternion((0, 1, 0), math.pi)
bpy.ops.object.light_add(type="AREA", location=(0.7, -0.6, 0.35)); fill = bpy.context.object
fill.data.size = 1.0; fill.data.energy = float(env("FILL", 4)); fill.data.color = (0.86, 0.9, 1.0)
fill.rotation_mode = "QUATERNION"; fill.rotation_quaternion = (Vector((0, 0, 0.09)) - fill.location).to_track_quat("-Z", "Y")
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.67, 0.76, 1); w.node_tree.nodes["Background"].inputs[1].default_value = float(env("SKY", 0.06))

# ---- camera: close, from the front right, the pen and the chart's first line in focus
cd = bpy.data.cameras.new("c"); cd.lens = float(env("LENS", 54)); cd.clip_start = 0.01
cam = link(bpy.data.objects.new("c", cd)); sc.camera = cam
cam.location = vec("CAM", "0.066,-0.25,0.172")
ct = link(bpy.data.objects.new("ct", None)); ct.location = vec("TGT", "0.036,-0.012,0.099")
tr = cam.constraints.new("TRACK_TO"); tr.target = ct; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
cd.dof.use_dof = True; cd.dof.focus_distance = (cam.location - NIB * MM).length; cd.dof.aperture_fstop = float(env("FSTOP", 3.2))

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True
cy.max_bounces = 12; cy.glossy_bounces = 6; cy.sample_clamp_indirect = 12
sc.render.resolution_x = W; sc.render.resolution_y = H
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = float(env("EXPO", 0.2))
sc.render.image_settings.file_format = "PNG"; sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
