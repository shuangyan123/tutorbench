# Four index cards lying in daylight, seen from straight above: the cards that are spread on the Benchmark
# page, one for each case (cases.css .bx-cards). The page lays the shadows between them.
# usage: python filecards.py TEX_DIR OUT.png SPP   (TEX_DIR from catalogue_cards.py)
import bpy, math, os, sys
from mathutils import Vector
TEX, OUT, SPP = sys.argv[1], os.path.abspath(sys.argv[2]), int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
CW, CH, GAP = 0.127, 0.076, 0.012
TINTS = [(1.0, 1.0, 1.03), (0.985, 0.99, 1.03), (0.80, 0.93, 0.90), (0.83, 0.945, 0.905)]   # two for the English cards, two for the Chinese
def paper(k, tint):
    m = bpy.data.materials.new(f"card{k}"); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links
    pr = N["Principled BSDF"]; pr.inputs["Roughness"].default_value = 0.72
    tx = N.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(os.path.join(TEX, f"blank{k}.png")); tx.interpolation = "Cubic"
    mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs["Factor"].default_value = 1; mx.inputs["B"].default_value = (*tint, 1)
    L.new(tx.outputs["Color"], mx.inputs["A"]); L.new(mx.outputs["Result"], pr.inputs["Base Color"]); L.new(tx.outputs["Alpha"], pr.inputs["Alpha"])
    # the stock: long fibres and a little tooth, seen because the light comes in low
    co = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 2.2, 1); mp.inputs["Location"].default_value = (k * 3.1, 0, 0)
    ns = N.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 110; ns.inputs["Detail"].default_value = 9
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.10; bp.inputs["Distance"].default_value = 0.0004
    L.new(co.outputs["UV"], mp.inputs["Vector"]); L.new(mp.outputs["Vector"], ns.inputs["Vector"]); L.new(ns.outputs["Fac"], bp.inputs["Height"]); L.new(bp.outputs["Normal"], pr.inputs["Normal"])
    return m
for k in range(4):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=36, size=1, location=(0, -k * (CH + GAP), 0.0004)); o = bpy.context.object
    o.scale = (CW, CH, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for v in o.data.vertices:               # handled cards: the left edge and one corner stand up a little
        x, y = v.co.x / CW + 0.5, v.co.y / CH + 0.5
        v.co.z = 0.0030 * max(0, 1 - x * 3.2) ** 2 + 0.0024 * max(0, (y - 0.55) * 1.6) ** 2 * (0.6 + 0.4 * math.sin(k * 2.1)) + 0.0009 * math.sin(x * 4.2 + k)
    bpy.ops.object.shade_smooth()
    sd = o.modifiers.new("s", "SOLIDIFY"); sd.thickness = 0.0004; sd.offset = 0
    o.modifiers.new("e", "EDGE_SPLIT")       # the cut edges stay sharp
    o.data.materials.append(paper(k, TINTS[k]))
def area(name, at, size, power, col):
    d = bpy.data.lights.new(name, "AREA"); d.size = size; d.energy = power; d.color = col
    o = bpy.data.objects.new(name, d); sc.collection.objects.link(o); o.location = at
    o.rotation_euler = (Vector((0, -1.5 * (CH + GAP), 0)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
area("window", (-1.5, 0.75, 0.62), 0.32, 42, (1, 0.985, 0.96))
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.78, 0.85, 1.0, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.62
cd = bpy.data.cameras.new("c"); cd.type = "ORTHO"; cd.sensor_fit = "HORIZONTAL"; cd.ortho_scale = CW + GAP; cd.clip_start = 0.01
cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, -1.5 * (CH + GAP), 0.6)
r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; r.film_transparent = True
r.resolution_x = 560; r.resolution_y = round(560 * 4 * (CH + GAP) / (CW + GAP)); r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = float(os.environ.get("EXPO", 0.0))
r.filepath = OUT
bpy.ops.render.render(write_still=True)
