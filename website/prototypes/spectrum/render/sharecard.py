# The paper under a case's link preview (tools/build-share-cards.mjs, art kind "filecard"): one library card on
# a table by a window, seen from straight above, with its twin in the other language half under it. English cards
# are white and Chinese ones green, as in the drawer of the Benchmark page. The words are laid on afterwards.
# usage: python sharecard.py TEX_DIR OUT.png en|zh [W H SPP]   (TEX_DIR from catalogue_cards.py)
# tuning (env): EXPO SUN SKY
import math, os, sys
import bpy
from mathutils import Matrix, Vector

a = sys.argv[1:]; TEX, OUT, LANG = os.path.abspath(a[0]), os.path.abspath(a[1]), a[2]
W, H, SPP = (int(a[3]), int(a[4]), int(a[5])) if len(a) > 5 else (1200, 630, 128)
env = lambda k, d: float(os.environ.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
CW, CH = 0.127, 0.076
VIEW = CW * 1200 / 900                       # the picture is this wide: the card takes 900 of its 1200 px
WHITE, GREEN = (0.99, 0.99, 1.02), (0.78, 0.92, 0.885)

def paper(name, k, tint):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links
    pr = N["Principled BSDF"]; pr.inputs["Roughness"].default_value = 0.72
    tx = N.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(os.path.join(TEX, f"blank{k}.png")); tx.interpolation = "Cubic"
    tx.image.alpha_mode = "NONE"             # no hole for a drawer's rod: a long question is written down to there
    mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 1; mx.inputs["B"].default_value = (*tint, 1)
    L.new(tx.outputs["Color"], mx.inputs["A"]); L.new(mx.outputs["Result"], pr.inputs["Base Color"])
    co = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 2.2, 1); mp.inputs["Location"].default_value = (k * 3.1, 0, 0)
    ns = N.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 110; ns.inputs["Detail"].default_value = 9
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.10; bp.inputs["Distance"].default_value = 0.0004
    L.new(co.outputs["UV"], mp.inputs["Vector"]); L.new(mp.outputs["Vector"], ns.inputs["Vector"]); L.new(ns.outputs["Fac"], bp.inputs["Height"]); L.new(bp.outputs["Normal"], pr.inputs["Normal"])
    return m

def card(name, at, turn, lift, mat, k):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=36, size=1); o = bpy.context.object; o.name = name
    o.scale = (CW, CH, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in o.data.vertices:               # handled: one end and the far corner stand up a little, so the light finds an edge
        x, y = v.co.x / CW + 0.5, v.co.y / CH + 0.5
        v.co.z = 0.0042 * max(0, x * 2.4 - 1.4) ** 2 + 0.0030 * max(0, (y - 0.5) * 1.7) ** 2 * (1 - x) + 0.0006 * math.sin(x * 4.2 + k)
    bpy.ops.object.shade_smooth()
    sd = o.modifiers.new("s", "SOLIDIFY"); sd.thickness = 0.0004; sd.offset = 0
    o.modifiers.new("e", "EDGE_SPLIT")
    o.location = (at[0], at[1], lift); o.rotation_euler = (0, 0, math.radians(turn)); o.data.materials.append(mat)

own, twin = (WHITE, GREEN) if LANG == "en" else (GREEN, WHITE)
card("twin", (0.0125, -0.0035), 4.6, 0.0008, paper("twin", 2, twin), 2)
card("own", (0, 0), 1.8, 0.0022, paper("own", 0 if LANG == "en" else 1, own), 0)

# the table: matt lacquer in the site's misty blue
m = bpy.data.materials.new("table"); m.use_nodes = True; t = m.node_tree; pr = t.nodes["Principled BSDF"]
pr.inputs["Base Color"].default_value = (0.56, 0.63, 0.80, 1); pr.inputs["Roughness"].default_value = 0.55
ns = t.nodes.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 900; ns.inputs["Detail"].default_value = 3
bp = t.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.05; bp.inputs["Distance"].default_value = 0.0003
t.links.new(ns.outputs["Fac"], bp.inputs["Height"]); t.links.new(bp.outputs["Normal"], pr.inputs["Normal"])
bpy.ops.mesh.primitive_plane_add(size=3); bpy.context.object.data.materials.append(m)

# the sun, low from the upper left, through a window with bars: a sun lamp behind an opaque sheet with panes cut out
sun_from = Vector((-0.72, 0.52, 0.56)).normalized()
d = bpy.data.lights.new("sun", "SUN"); d.energy = env("SUN", 4.3); d.angle = math.radians(1.6); d.color = (1, 0.955, 0.90)
o = bpy.data.objects.new("sun", d); sc.collection.objects.link(o); o.rotation_euler = sun_from.to_track_quat("Z", "Y").to_euler()
black = bpy.data.materials.new("wall"); black.use_nodes = True; black.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.5, 0.55, 0.7, 1)
z = sun_from; x = Vector((0, 0, 1)).cross(z).normalized(); y = z.cross(x)
basis = Matrix((x, y, z)).transposed().to_4x4()
def bar(u0, u1, v0, v1):                     # in the plane of the window, metres
    me = bpy.data.meshes.new("bar"); me.from_pydata([(u0, v0, 0), (u1, v0, 0), (u1, v1, 0), (u0, v1, 0)], [], [(0, 1, 2, 3)])
    b = bpy.data.objects.new("bar", me); sc.collection.objects.link(b); b.matrix_world = Matrix.Translation(z * 0.62) @ basis; me.materials.append(black)
    b.visible_camera = False; b.visible_diffuse = False; b.visible_glossy = False
L_, R_, B_, T_ = -0.098, 0.060, -0.074, 0.060
bar(-2, L_, -2, 2); bar(R_, 2, -2, 2); bar(L_, R_, -2, B_); bar(L_, R_, T_, 2)
bar(0.0265, 0.0310, B_, T_); bar(L_, R_, 0.0275, 0.0315)

w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.70, 0.79, 1.0, 1); w.node_tree.nodes["Background"].inputs[1].default_value = env("SKY", 0.62)
cd = bpy.data.cameras.new("c"); cd.type = "ORTHO"; cd.sensor_fit = "HORIZONTAL"; cd.ortho_scale = VIEW; cd.clip_start = 0.01
cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0.004, 0, 0.5)
r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = SPP; sc.cycles.use_denoising = True
r.resolution_x, r.resolution_y = W, H; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"
sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = env("EXPO", -0.4)
r.filepath = OUT
bpy.ops.render.render(write_still=True)
