# The sheet the letter to learners is written on: folded twice to go in an envelope, opened and laid flat
# again, seen from straight above in low window light. The words are set on it by the page (about.css).
# usage: python letterpaper.py OUT.png SPP
import bpy, math, os, sys
from mathutils import Vector
OUT, SPP = os.path.abspath(sys.argv[1]), int(sys.argv[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
W, H = 0.76, 1.52                           # stretched by the page to the letter's own height
bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=1400, size=1); o = bpy.context.object
o.scale = (W, H, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
def crease(v, at, width=0.0016): return math.exp(-((v - at) / width) ** 2)
for v in o.data.vertices:
    x, y = v.co.x / W + 0.5, 0.5 - v.co.y / H   # from the upper left, 0 to 1
    # the middle panel lies low and the outer two lean on its creases
    z = 0.010 * abs(math.sin(math.pi * min(1, y * 3))) * (y < 1 / 3) + 0.006 * math.sin(math.pi * (y * 3 - 1)) * (1 / 3 <= y < 2 / 3) + 0.011 * abs(math.sin(math.pi * (y * 3 - 2))) * (y >= 2 / 3)
    z += 0.0013 * crease(y, 1 / 3) - 0.0013 * crease(y, 2 / 3)
    z += 0.0035 * max(0, x - 0.78) ** 2 * 20 * max(0, 0.2 - y) * 5 + 0.0012 * math.sin(x * 5 + y * 3)
    v.co.z = z
bpy.ops.object.shade_smooth()
m = bpy.data.materials.new("paper"); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links
pr = N["Principled BSDF"]; pr.inputs["Base Color"].default_value = (0.90, 0.92, 0.97, 1); pr.inputs["Roughness"].default_value = 0.85
co = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1.3, 1)
ns = N.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 420; ns.inputs["Detail"].default_value = 8
bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.35; bp.inputs["Distance"].default_value = 0.0012
L.new(co.outputs["Object"], mp.inputs["Vector"]); L.new(mp.outputs["Vector"], ns.inputs["Vector"]); L.new(ns.outputs["Fac"], bp.inputs["Height"]); L.new(bp.outputs["Normal"], pr.inputs["Normal"])
o.data.materials.append(m)
# the light comes through a window: the shadow of its bars falls across the sheet, soft at the edges
frame = bpy.data.materials.new("frame"); aim = Vector((-3.4, 2.6, 2.3)).normalized()
q = aim.to_track_quat("Z", "Y")
for where, size in [((0.06, 0, 0), (0.05, 3, 0.02)), ((0, 0.18, 0), (3, 0.05, 0.02)), ((0, -0.62, 0), (3, 0.05, 0.02)), ((-0.62, 0, 0), (0.05, 3, 0.02)), ((0.74, 0, 0), (0.05, 3, 0.02))]:
    bpy.ops.mesh.primitive_cube_add(size=1); bar = bpy.context.object; bar.scale = size; bar.rotation_mode = "QUATERNION"; bar.rotation_quaternion = q
    bar.location = aim * 1.5 + q @ Vector(where); bar.data.materials.append(frame); bar.visible_camera = False
d = bpy.data.lights.new("window", "AREA"); d.size = float(os.environ.get("SOFT", 0.42)); d.energy = float(os.environ.get("KEY", 260)); d.color = (1, 0.985, 0.96)
k = bpy.data.objects.new("window", d); sc.collection.objects.link(k); k.location = aim * 4.86; k.rotation_euler = (Vector((0, 0, 0)) - k.location).to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.80, 0.86, 1.0, 1); w.node_tree.nodes["Background"].inputs[1].default_value = float(os.environ.get("SKY", 0.62))
cd = bpy.data.cameras.new("c"); cd.type = "ORTHO"; cd.sensor_fit = "VERTICAL"; cd.ortho_scale = H * 0.998; cd.clip_start = 0.01
cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, 3)
r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = SPP; sc.cycles.use_denoising = False
r.resolution_x = int(os.environ.get("RW", 1400)); r.resolution_y = r.resolution_x * 2; r.image_settings.file_format = "PNG"
sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = float(os.environ.get("EXPO", 0.0))
r.filepath = OUT
bpy.ops.render.render(write_still=True)
