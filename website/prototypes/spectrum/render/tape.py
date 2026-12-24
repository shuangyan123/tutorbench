# Work with us, "how we work": forty centimetres of the tailor's tape of the page's cover (measure.py),
# laid straight across the page, with a glass-headed pin at each of the four steps. Only the tape, the pins
# and their shadows are in the picture; the cloth is the page itself.
# usage: python tape.py TEX_DIR OUT.png [W SPP]      TEX_DIR from measure_tex.py
import math, os, sys
import bpy
from mathutils import Vector
TEX, OUT = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
RW, SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 2880, int(sys.argv[4]) if len(sys.argv) > 4 else 96
env = lambda k, d: os.environ.get(k, d)
MM = 0.001
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
FROM, TO, TW, TT, TL = -6, 420, 16, 0.42, 760      # mm; the picture runs from just before the brass end to 42 cm
PINS = [14, 119, 224, 329]                          # a step every ten and a half centimetres, over the start of its words
def principled(name, base, rough, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*base, 1); p.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): p.inputs[k].default_value = v
    return m, p
# the tape does not lie quite flat or quite straight: slow waves in height, a sideways drift, and the curl
# across its width that a tape keeps from its roll
def lie(s):
    z = 1.2 + 3.4 * (0.5 + 0.5 * math.sin(s / 41.0 + 0.8)) * (0.25 + 0.75 * min(1, abs(s - 190) / 200))
    return z, 2.2 * math.sin(s / 88.0 + 0.4) + 0.9 * math.sin(s / 33.0)
N, M, CURL = 700, 14, 2.1
verts, faces, uvs, mats = [], [], [], []
for i in range(N + 1):
    s = 520 * i / N; z, y = lie(s)
    for j in range(M + 1):
        v = j / M; up = CURL * (1 - (2 * v - 1) ** 2)
        for top in (1, 0): verts.append((s * MM, (y + (v - .5) * TW) * MM, (z + up + top * TT) * MM))
R = (M + 1) * 2
for i in range(N):
    u0, u1 = 520 * i / N / TL, 520 * (i + 1) / N / TL
    for j in range(M):
        a, b = i * R + j * 2, (i + 1) * R + j * 2; v0, v1 = j / M, (j + 1) / M
        faces.append((a, b, b + 2, a + 2)); uvs.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)]); mats.append(0)
        faces.append((a + 1, a + 3, b + 3, b + 1)); uvs.append([(0, 0)] * 4); mats.append(1)
    for q in ((i * R, i * R + 1, (i + 1) * R + 1, (i + 1) * R), (i * R + 2 * M, (i + 1) * R + 2 * M, (i + 1) * R + 2 * M + 1, i * R + 2 * M + 1)): faces.append(q); uvs.append([(0, 0)] * 4); mats.append(1)
me = bpy.data.meshes.new("tape"); me.from_pydata(verts, [], faces); uv = me.uv_layers.new(name="UV")
for p, coords, mat in zip(me.polygons, uvs, mats):
    p.material_index = mat; p.use_smooth = mat == 0
    for l, c in zip(p.loop_indices, coords): uv.data[l].uv = c
o = bpy.data.objects.new("tape", me); sc.collection.objects.link(o)
m, p = principled("tape_cm", (.9, .9, .88), .38, **{"Coat Weight": .25, "Coat Roughness": .25})
tx = m.node_tree.nodes.new("ShaderNodeTexImage"); tx.image = bpy.data.images.load(os.path.join(TEX, "tape_cm.png")); tx.interpolation = "Cubic"
m.node_tree.links.new(tx.outputs["Color"], p.inputs["Base Color"])
me.materials.append(m); me.materials.append(principled("edge", (.80, .70, .42), .5)[0])
# the brass end, folded over the tape, with its rivets
brass, _ = principled("brass", (.72, .50, .22), .26, Metallic=1.0)
def box(loc, size, mat, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=[v * MM for v in loc]); b = bpy.context.object
    b.scale = [v * MM for v in size]; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = b.modifiers.new("b", "BEVEL"); mod.width = bevel * MM; mod.segments = 3; b.data.materials.append(mat); bpy.ops.object.shade_smooth()
z0, y0 = lie(3)
box((3, y0, z0 + TT / 2 + CURL * .5), (8, TW + .7, TT + CURL + .4), brass, .3)
for dy in (-4, 4):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.95 * MM, location=(3 * MM, (y0 + dy) * MM, (z0 + TT + CURL + .2) * MM)); r = bpy.context.object
    r.scale = (1, 1, .45); r.data.materials.append(brass); bpy.ops.object.shade_smooth()
# the four pins, straight through the tape: steel shafts, glass heads in one colour
steel, _ = principled("steel", (.72, .74, .78), .22, Metallic=1.0)
tint = [float(v) for v in env("HEAD", "0.10,0.13,0.62").split(",")]
glass, _ = principled("head", tint, .08, **{"Coat Weight": .6})
for x in PINS:
    z, y = lie(x); foot = Vector((x * MM, (y - 0.4) * MM, 0)); lean = Vector((.30, .42, 1)).normalized(); top = foot + lean * 21 * MM
    bpy.ops.mesh.primitive_cylinder_add(radius=.32 * MM, depth=21 * MM, location=(foot + top) / 2); c = bpy.context.object
    c.rotation_euler = lean.to_track_quat("Z", "Y").to_euler(); c.data.materials.append(steel); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=2.5 * MM, location=top); h = bpy.context.object
    h.data.materials.append(glass); bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_plane_add(size=4); g = bpy.context.object; g.is_shadow_catcher = True
g.data.materials.append(principled("cloth", (.80, .84, .93), .9)[0])
d = bpy.data.lights.new("window", "AREA"); d.size = float(env("SOFT", .22)); d.energy = float(env("KEY", 9)); d.color = (1, .975, .94)
k = bpy.data.objects.new("window", d); sc.collection.objects.link(k); k.location = (-0.45, .62, .5); k.rotation_euler = (Vector((.21, 0, 0)) - k.location).to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.82, .88, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = float(env("SKY", .5))
cd = bpy.data.cameras.new("c"); cd.type = "ORTHO"; cd.sensor_fit = "HORIZONTAL"; cd.ortho_scale = (TO - FROM) * MM; cd.clip_start = .01
cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
aim = Vector(((FROM + TO) / 2 * MM, float(env("AIMY", 1.5)) * MM, 0)); cam.location = aim + Vector((0, -math.sin(math.radians(24)), math.cos(math.radians(24)))) * 1.2
cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
r = sc.render; r.engine = "CYCLES"; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; r.film_transparent = True
r.resolution_x = RW; r.resolution_y = round(RW * .105); r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = float(env("EXPO", 0))
r.filepath = OUT
bpy.ops.render.render(write_still=True)
