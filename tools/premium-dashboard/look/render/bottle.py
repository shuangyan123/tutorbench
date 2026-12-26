"""The glass a provider's credit stands in (the Quota view): one bottle, drawn empty, full and half full, on paper.
usage: python bottle.py OUT_DIR H SAMPLES      (in use: 960 160; needs bpy and numpy)
Writes OUT_DIR/bottle-<none|empty|half|full>.png and bottle.json: where the inside begins and ends and how tall the water's face is, in
shares of the picture's height. bottle-pack.py makes look/bottle.webp of them; the page cuts the full one at the level it needs."""
import bpy, json, math, os, sys
from mathutils import Vector
OUT, H, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); W = H * 5 // 8
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; C = s.collection
s.render.engine = "CYCLES"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .01
s.cycles.max_bounces = 16; s.cycles.transmission_bounces = 14; s.cycles.transparent_max_bounces = 16; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_refractive = True
s.render.resolution_x, s.render.resolution_y = W, H; s.view_settings.view_transform = "Standard"
R, TALL, FLOOR = .0125, .100, .0045          # the bottle: its radius, where the shoulder begins, how thick its foot is
def pane(name, col, ior, tint=None):
    """clear glass or water: the camera sees it bend the light, the sun passes through it"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Roughness"].default_value = .012; b.inputs["IOR"].default_value = ior; b.inputs["Transmission Weight"].default_value = 1
    lp = nt.nodes.new("ShaderNodeLightPath"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); tr.inputs[0].default_value = (*col, 1); mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Shadow Ray"], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes["Material Output"].inputs[0])
    if tint: v = nt.nodes.new("ShaderNodeVolumeAbsorption"); v.inputs["Color"].default_value = (*tint[0], 1); v.inputs["Density"].default_value = tint[1]; nt.links.new(v.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    return m
def turned(name, prof, m):
    """a shape turned on a wheel, from (radius, height); long straight parts get a ring near either end, or the light bends all along them"""
    held = [prof[0]]
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        n = math.hypot(r1 - r0, h1 - h0); held += [(r0 + (r1 - r0) * u, h0 + (h1 - h0) * u) for u in ((.0004 / n, 1 - .0004 / n) if n > .0016 else ())] + [(r1, h1)]
    prof = held; seg = 128; v = [(r * math.cos(a * 2 * math.pi / seg), r * math.sin(a * 2 * math.pi / seg), h) for r, h in prof for a in range(seg)]
    f = [(i * seg + a, i * seg + (a + 1) % seg, (i + 1) * seg + (a + 1) % seg, (i + 1) * seg + a) for i in range(len(prof) - 1) for a in range(seg)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); o = bpy.data.objects.new(name, me); C.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return o
def arc(cr, ch, r, a0, a1, n=8): return [(cr + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), ch + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
# outside: foot, wall, shoulder, neck, lip; then the inside, down again
outer = [(.00002, .0006), (R - .003, .0006)] + arc(R - .0016, .0016, .0016, -90, 0) + [(R, TALL)] + arc(R - .0052, TALL, .0052, 0, 62) + [(.0062, TALL + .0068), (.0060, TALL + .0115)] + arc(.0066, TALL + .0128, .0011, -100, 90)
wall = .0011; inner = [(.0052, TALL + .0136), (.0050, TALL + .0066)] + arc(R - .0052, TALL, .0052 - wall, 62, 0) + [(R - wall, FLOOR + .0018)] + arc(R - wall - .0018, FLOOR + .0018, .0018, 0, -90) + [(.00002, FLOOR + .0004)]
def water(level):
    """up to `level` of the straight part, its edge drawn up a little along the glass"""
    top = FLOOR + (TALL - FLOOR) * level; w = R - wall + .00012
    return turned("water", [(.00002, FLOOR + .0003)] + arc(w - .0018, FLOOR + .0018, .0018, -90, 0) + [(w, top + .0005), (w - .0004, top + .0002), (w - .0012, top), (.00002, top)], pane("water", (.66, .69, .90), 1.33, ((.25, .29, .68), 78)))
g = bpy.data.materials.new("paper"); g.use_nodes = True; b = g.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.93, .94, .97, 1); b.inputs["Roughness"].default_value = 1; b.inputs["Specular IOR Level"].default_value = 0
me = bpy.data.meshes.new("ground"); me.from_pydata([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [], [(0, 1, 2, 3)]); me.materials.append(g); C.objects.link(bpy.data.objects.new("ground", me))
w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.86, .90, 1, 1); bg.inputs[1].default_value = .62
def aim(o, loc, tgt): o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
d = bpy.data.lights.new("sun", "SUN"); d.energy = 2.6; d.color = (1, .95, .90); d.angle = math.radians(2.2); o = bpy.data.objects.new("sun", d); C.objects.link(o); aim(o, (-.60, -.40, 1.25), (0, 0, 0))
# a tall window to the left, whose light runs down the glass past the left one of two dark cloths that give the glass its edges
d = bpy.data.lights.new("window", "AREA"); d.shape = "RECTANGLE"; d.size, d.size_y = .10, .42; d.energy = 1.5; d.color = (.93, .96, 1); o = bpy.data.objects.new("window", d); C.objects.link(o); aim(o, (-.34, -.30, .20), (0, 0, .06)); o.visible_diffuse = False; o.visible_camera = False
dark = bpy.data.materials.new("cloth"); dark.use_nodes = True; dark.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.045, .05, .11, 1)
for x, y in ((-.048, -.028), (.048, -.07)):
    me = bpy.data.meshes.new("cloth"); me.from_pydata([(x, y, .0002), (x, .09, .0002), (x, .09, .26), (x, y, .26)], [], [(0, 1, 2, 3)]); me.materials.append(dark); o = bpy.data.objects.new("cloth", me); C.objects.link(o); o.visible_camera = o.visible_diffuse = o.visible_shadow = False
cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = .150; cam.clip_end = 20; c = bpy.data.objects.new("c", cam); C.objects.link(c); s.camera = c
EL = math.radians(9); mid = Vector((.0135, 0, .0535)); aim(c, mid + Vector((0, -math.cos(EL), math.sin(EL))) * 1.5, mid)
at = lambda h: .5 - ((h - mid.z) * math.cos(EL)) / .150       # a height on the bottle's axis, as a share of the picture from its top
os.makedirs(OUT, exist_ok=True); json.dump({"w": W, "h": H, "axis": .5 - mid.x / (.150 * W / H), "radius": R / (.150 * W / H), "top": at(TALL), "floor": at(FLOOR), "face": R * math.sin(EL) / .150, "foot": at(0)}, open(os.path.join(OUT, "bottle.json"), "w"))
s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_depth = "16"
def shoot(name): s.render.filepath = os.path.join(OUT, f"bottle-{name}.png"); bpy.ops.render.render(write_still=True); print("done", name, flush=True)
shoot("none"); turned("glass", outer + inner, pane("glass", (.90, .92, .96), 1.47)); shoot("empty")
for name, level in (("half", .5), ("full", 1)): o = water(level); shoot(name); bpy.data.objects.remove(o)
