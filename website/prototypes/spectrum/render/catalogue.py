# Cases cover, "48 teaching situations. One benchmark.": a card-catalogue drawer pulled out of its
# cabinet. Forty-eight index cards on the brass rod, five pressboard guides (the five subjects), a
# follower block holding them up, most of the drawer still empty. One card stands proud of the
# others: fraction-misconception-001, typed as published. Low morning sun from the front left
# through a window (a wall with one opening, a mullion and a transom); a cool sky fills the shadows.
# needs the scans silver_oak_veneer_01 and Terrazzo001 (scans.py)
# usage: python catalogue.py TEX_DIR OUT.png [W H SPP]
# tuning (env, defaults are the published frame): EXPO FSTOP SUN SKY TINT STACK LIFT SUNDIR CROSS CAM TGT LENS
import math, sys, os, random
import bpy, addon_utils
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scans

a = sys.argv[1:]; TEX = os.path.abspath(a[0]); OUT = os.path.abspath(a[1])
W = int(a[2]) if len(a) > 2 else 900; H = int(a[3]) if len(a) > 3 else 1100; SPP = int(a[4]) if len(a) > 4 else 192
EXPO = float(os.environ.get("EXPO", -0.6)); FSTOP = float(os.environ.get("FSTOP", 4.0))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rnd = random.Random(7); wood = random.Random(11)

def mat(name, col, rough=0.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): b.inputs[k].default_value = v
    return m, b

def oak(name, tint=1.0):
    """oak veneer, oiled: the figure of a real one, a satin coat"""
    m, b = scans.scan("silver_oak_veneer_01", 0.50, [v * tint for v in (0.45, 0.315, 0.19)], calm=-0.7, rough=(0.30, 0.62), relief=0.8)
    m.name = name; b.inputs["Coat Weight"].default_value = 0.22; b.inputs["Coat Roughness"].default_value = 0.28; return m

def box(name, lo, hi, m, bevel=0.0008):
    c = [(lo[i] + hi[i]) / 2 for i in range(3)]; s = [hi[i] - lo[i] for i in range(3)]
    bpy.ops.mesh.primitive_cube_add(size=1, location=c); o = bpy.context.object; o.name = name; o.scale = s
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(m)
    if m.name.startswith("oak"): scans.lay(o, max(range(3), key=lambda i: s[i]), (wood.random() * 7, wood.random() * 7))      # the grain runs the long way
    if bevel: bv = o.modifiers.new("b", "BEVEL"); bv.width = bevel; bv.segments = 3
    return o

def turned(name, prof, at, m, seg=96):
    """turned brass standing out from a front (towards -Y): prof is (radius, distance from the front) in metres"""
    vs, fs = [], []
    for r, d in prof:
        for i in range(seg): t = 2 * math.pi * i / seg; vs.append((r * math.cos(t), -d, r * math.sin(t)))
    for k in range(len(prof) - 1):
        for i in range(seg): j = (i + 1) % seg; fs.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = at; me.materials.append(m)
    bpy.context.view_layer.objects.active = o
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(28)); return o

def pull(x, y, z, m):
    """a ring pull, y being the wood and z the middle of its plate: a round plate with an eye, and the ring that hangs
    from the eye and rests against the wood. Nothing else stands out of the front: the rod ends behind it"""
    turned("plate", [(0.0078, 0), (0.0078, 0.0009), (0.0071, 0.0015), (0.0044, 0.0016), (0.0036, 0.0021), (0.0032, 0.0048), (0.0024, 0.0056), (0.00001, 0.0057)], (x, y, z), m)
    R, r = 0.0108, 0.0016
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=120, minor_segments=28)
    ring = bpy.context.object; ring.name = "ring"; ring.data.materials.append(m); bpy.ops.object.shade_smooth()
    out, rest = 0.0033, r + 0.0002                                           # it goes through the eye, and its foot lies on the wood
    lean = math.asin((out - rest) / (2 * R)); ring.rotation_euler = (math.radians(90) + lean, 0, 0)
    ring.location = (x, y - (out + rest) / 2, z - 0.0006 - R * math.cos(lean))

def card_mat(path, rough=0.7):
    m = bpy.data.materials.new(os.path.basename(path)); m.use_nodes = True; t = m.node_tree
    pr = t.nodes["Principled BSDF"]; pr.inputs["Roughness"].default_value = rough
    pr.inputs["Subsurface Weight"].default_value = 0.08; pr.inputs["Subsurface Radius"].default_value = (0.002, 0.002, 0.002)
    tx = t.nodes.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(path); tx.interpolation = "Cubic"; tx.extension = "EXTEND"      # not REPEAT: the tabs would come round again as a line along the top
    ink = t.nodes.new("ShaderNodeGamma"); ink.inputs[1].default_value = 2.0 if path.endswith("label.png") else 1.0      # the label stands in full sun: typed with a fresh ribbon
    t.links.new(tx.outputs["Color"], ink.inputs[0]); t.links.new(ink.outputs[0], pr.inputs["Base Color"]); t.links.new(tx.outputs["Alpha"], pr.inputs["Alpha"])
    return m

# ---- the drawer: oak, 134 mm inside, 330 mm deep, pulled out of the cabinet
TINT = float(os.environ.get("TINT", 0.72))
OAK = oak("oak", TINT); OAK2 = oak("oak2", TINT * 0.88)
IW, IL, SH = 0.134, 0.33, 0.052
box("bottom", (-IW / 2 - 0.008, -0.002, -0.008), (IW / 2 + 0.008, IL, 0.0), OAK2)
box("sideL", (-IW / 2 - 0.008, -0.002, 0.0), (-IW / 2, IL, SH), OAK2)
box("sideR", (IW / 2, -0.002, 0.0), (IW / 2 + 0.008, IL, SH), OAK2)
box("back", (-IW / 2, IL - 0.008, 0.0), (IW / 2, IL, SH), OAK)
box("front", (-0.076, -0.016, -0.01), (0.076, -0.002, 0.083), OAK, 0.0015)
brass, bb = mat("brass", (0.78, 0.6, 0.32), 0.28, Metallic=1.0)
bt = brass.node_tree; bn = bt.nodes.new("ShaderNodeTexNoise"); bn.inputs["Scale"].default_value = 160; bn.inputs["Detail"].default_value = 8; bc = bt.nodes.new("ShaderNodeTexCoord"); bt.links.new(bc.outputs["Object"], bn.inputs[0])
br = bt.nodes.new("ShaderNodeMapRange"); br.inputs["From Min"].default_value = 0.3; br.inputs["From Max"].default_value = 0.7; br.inputs["To Min"].default_value = 0.17; br.inputs["To Max"].default_value = 0.42; bt.links.new(bn.outputs["Fac"], br.inputs[0]); bt.links.new(br.outputs[0], bb.inputs["Roughness"])
lab, _ = mat("label", (0.9, 0.89, 0.85), 0.8)
def holder(x, y, z):
    """a label holder on a front, y being the wood and z its foot: a plate, the frame around it, and the paper that lies in the frame"""
    at = lambda *p: (x + p[0], y - p[1], z + p[2])
    box("holder", at(-0.026, 0.0012, 0), at(0.026, 0, 0.018), brass, 0.0006)
    for a, b in (((-0.026, 0), (0.026, 0.0015)), ((-0.026, 0.0165), (0.026, 0.018)), ((-0.026, 0), (-0.0245, 0.018)), ((0.0245, 0), (0.026, 0.018))):
        box("lip", at(a[0], 0.0026, a[1]), at(b[0], 0.0012, b[1]), brass, 0.0003)
    bpy.ops.mesh.primitive_plane_add(size=1, location=at(0, 0.0015, 0.009), rotation=(math.radians(90), 0, 0))
    paper = bpy.context.object; paper.scale = (0.05, 0.016, 1); return paper
# label and pull on the drawer front
lc = holder(0, -0.016, 0.05); lc.scale = (0.046, 0.014, 1)
pull(0, -0.016, 0.036, brass)
# the rod, through every card: both of its ends stay in the wood, one behind the front, one in the follower
bpy.ops.mesh.primitive_cylinder_add(radius=0.0021, depth=0.082, location=(0, 0.037, 0.006), rotation=(math.radians(90), 0, 0))
bpy.context.object.data.materials.append(brass)

# ---- the cards: five guides, forty-eight cards, leaning back a little against the follower
CW, CH, LEAN = 0.127, 0.076, math.radians(7)
blanks = [card_mat(os.path.join(TEX, f"blank{k}.png")) for k in range(4)]
featured = card_mat(os.path.join(TEX, "featured.png"))
lc.data.materials.append(card_mat(os.path.join(TEX, "label.png"), 0.8))
guides = [card_mat(os.path.join(TEX, f"guide{k}.png"), 0.85) for k in range(5)]
def card(y, m, h=CH, lift=0.0, thick=0.00028, jitter=0.0):
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.scale = (CW, h, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    lean = LEAN + jitter
    o.rotation_euler = (math.radians(90) - lean, 0, rnd.uniform(-0.004, 0.004))
    o.location = (rnd.uniform(-0.0006, 0.0006), y + math.sin(lean) * (h / 2 + lift), math.cos(lean) * (h / 2) + lift)
    sd = o.modifiers.new("s", "SOLIDIFY"); sd.thickness = thick; sd.offset = 0
    sd.use_rim = h == CH                 # a guide is mostly see-through above its tab: its rim would stand there as two dark lines
    o.data.materials.append(m); return o
GROUPS = [18, 6, 6, 10, 8]              # mathematics, history or social studies, language, programming, science
y = float(os.environ.get("STACK", 0.03)); n = 0
for g, count in enumerate(GROUPS):
    card(y, guides[g], CH + 0.012, thick=0.0007); y += 0.0012
    for k in range(count):
        is_feat = g == 0 and k == 2          # fraction-misconception-001: third card behind the mathematics guide
        card(y, featured if is_feat else blanks[rnd.randrange(4)], lift=float(os.environ.get("LIFT", 0.058)) if is_feat else 0.0, jitter=rnd.uniform(-0.004, 0.004))
        y += 0.00042 + rnd.uniform(0, 0.00018); n += 1
assert n == 48
# the follower block holds the stack up; it rides the rod
FB = y + 0.0045
blk = box("follower", (-IW / 2 + 0.003, FB, 0.0), (IW / 2 - 0.003, FB + 0.026, 0.05), OAK, 0.0015)
blk.rotation_euler = (-LEAN * 0.6, 0, 0)

# ---- the cabinet the drawer came out of: a grid of fronts, one slot open
CAB_Y = 0.255
WIDE = int(os.environ.get("WIDE", 2))   # fronts to each side of the open one
dark, _ = mat("inside", (0.03, 0.022, 0.016), 0.8)
box("carcass", (-0.1 - WIDE * 0.155, CAB_Y + 0.014, -0.13), (0.1 + WIDE * 0.155, 0.7, 0.42), dark, 0)
for col in range(-WIDE, WIDE + 1):
    for row in range(-1, 4):
        if col == 0 and row == 0: continue
        x0 = col * 0.155; z0 = -0.01 + row * 0.097
        box(f"f{col}{row}", (x0 - 0.075, CAB_Y, z0), (x0 + 0.075, CAB_Y + 0.014, z0 + 0.093), OAK, 0.0015)
        holder(x0, CAB_Y, z0 + 0.06).data.materials.append(lab)
        pull(x0, CAB_Y, z0 + 0.046, brass)
# the rail under the open drawer, set back in the gap between two rows of fronts
box("rail", (-0.1 - WIDE * 0.155, CAB_Y + 0.003, -0.0135), (0.1 + WIDE * 0.155, CAB_Y + 0.014, -0.0105), OAK, 0.0005)
# the floor it stands on
fl, _ = scans.scan("Terrazzo001", float(os.environ.get("CHIPS", 0.72)), [float(v) for v in os.environ.get("FLOOR", "0.32,0.31,0.3").split(",")], calm=float(os.environ.get("CALM", 0.62)), rough=(0.05, 0.30), relief=0.12)
fl.name = "floor"; bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, -0.13)); scans.lay(bpy.context.object, 0, (0.3, 0.2)); bpy.context.object.data.materials.append(fl)
# the room behind: a plaster wall, mostly out of the sun
pl, _ = mat("plaster", (0.62, 0.62, 0.6), 0.9)
box("wall", (-2, 0.72, -0.13), (2, 0.74, 1.5), pl, 0)

# ---- light: low morning sun from the left through a window (its cross bar casts the shadow)
bpy.ops.object.light_add(type="SUN"); sun = bpy.context.object
sun.data.energy = float(os.environ.get("SUN", 11.0)); sun.data.angle = math.radians(0.5); sun.data.color = (1.0, 0.975, 0.95)
d = Vector([float(v) for v in os.environ.get("SUNDIR", "0.75,0.55,-0.55").split(",")]).normalized()                 # the direction the light travels
sun.rotation_mode = "QUATERNION"; sun.rotation_quaternion = d.to_track_quat("-Z", "Y")
# the window: a wall with one opening, a mullion and a transom. It only casts shadow (camera, diffuse
# and gloss rays pass through it), so the sun lands as a pane-shaped patch and the sky still fills.
bar, _ = mat("bar", (0.1, 0.1, 0.1), 0.9)
dh = Vector((d.x, d.y, 0)).normalized(); U = dh.cross(Vector((0, 0, 1))).normalized(); V = Vector((0, 0, 1))
X = Vector([float(v) for v in os.environ.get("CROSS", "-0.075,0.03,0.035").split(",")])     # where the cross's shadow lands
C = X - d * (0.9 / max(0.2, -d.z) * 0.6)                                                  # the cross itself, up-sun
N = U.cross(V)
def slab(cu, cv, su, sv):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (su, sv, 0.02)
    o.rotation_mode = "QUATERNION"
    from mathutils import Matrix
    o.rotation_quaternion = Matrix((U, V, N)).transposed().to_quaternion()
    o.location = C + U * cu + V * cv; o.data.materials.append(bar)
    o.visible_camera = False; o.visible_diffuse = False; o.visible_glossy = False; o.visible_transmission = False
L0, L1, B0, B1, MW = -0.16, 0.34, -0.3, 0.22, 0.028        # the opening, measured from the cross; bar width
slab(0, (B0 + B1) / 2, MW, B1 - B0 + 0.02)                                          # mullion
slab((L0 + L1) / 2, 0, L1 - L0 + 0.02, MW)                                          # transom
slab(L0 - 1.0, 0, 2.0, 6.0); slab(L1 + 1.0, 0, 2.0, 6.0)         # wall left and right of the opening
slab((L0 + L1) / 2, B1 + 1.0, L1 - L0, 2.0); slab((L0 + L1) / 2, B0 - 1.0, L1 - L0, 2.0)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.63, 0.8, 1); w.node_tree.nodes["Background"].inputs[1].default_value = float(os.environ.get("SKY", 0.22))

cd = bpy.data.cameras.new("c"); cd.lens = float(os.environ.get("LENS", 48)); cd.clip_start = 0.01
cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = Vector([float(v) for v in os.environ.get("CAM", "0.15,-0.18,0.30").split(",")])
ct = bpy.data.objects.new("ct", None); sc.collection.objects.link(ct); ct.location = [float(v) for v in os.environ.get("TGT", "0,0.085,0.055").split(",")]
tr = cam.constraints.new("TRACK_TO"); tr.target = ct; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"
cd.dof.use_dof = True; cd.dof.focus_distance = (cam.location - Vector((0, y - 0.015, 0.09))).length; cd.dof.aperture_fstop = FSTOP

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True
cy.max_bounces = 10; cy.sample_clamp_indirect = 10; cy.transparent_max_bounces = 32      # the guides are clear above their tabs, five behind each other
sc.render.resolution_x = W; sc.render.resolution_y = H
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = EXPO
sc.render.image_settings.file_format = "PNG"; sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
