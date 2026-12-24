"""The desk of the Observatory's first page: as many dossiers in the pile as things that wait, a glass specimen, window light.
usage: python desk.py OUT.png N HOUR(morning|day|evening|night) W H SPP"""
import bpy, sys, math, random
from mathutils import Vector, Matrix
import specimen as sp
OUT, N, HOUR, W, H, SPP = sys.argv[1], int(sys.argv[2]), sys.argv[3], *map(int, sys.argv[4:7])
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; C = s.collection
s.render.engine = "CYCLES"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03
s.cycles.max_bounces = 10; s.cycles.transparent_max_bounces = 24; s.cycles.transmission_bounces = 10; s.cycles.sample_clamp_indirect = 4
s.render.resolution_x, s.render.resolution_y = W, H; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
L = {  # sun: azimuth it comes from (deg), height, strength, colour; the sky's colour and strength; exposure
    "morning": (142, 19, 7.5, (1, .78, .60), (.62, .73, 1.0), .50, .45), "day": (118, 40, 6.0, (1, .95, .90), (.74, .82, 1.0), .72, .18),
    "evening": (160, 12, 11.0, (1, .56, .34), (.62, .64, 1.0), .46, .48), "night": (0, 0, 0, (1, 1, 1), (.38, .45, .92), .42, .55)}[HOUR]
def mat(name, col, rough=.6, bump=0, scale=400, sheen=0, stretch=None, bdist=.0004):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Sheen Weight"].default_value = sheen
    if bump:
        tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch or (1, 1, 1)
        no = nt.nodes.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = scale; no.inputs["Detail"].default_value = 6
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = bdist
        nt.links.new(tc.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], no.inputs["Vector"]); nt.links.new(no.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m
def box(cx, cy, z, w, d, h, m, bevel=.0015, rot=0, rc=0):
    """a slab with rounded corners (rc) lying at height z"""
    pts = []; rc = max(rc, .0005)
    for k, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(7): a = (k * 90 + i * 15) * math.pi / 180; pts.append((sx * (w / 2 - rc) + rc * math.cos(a), sy * (d / 2 - rc) + rc * math.sin(a)))
    n = len(pts); v = [(x, y, 0) for x, y in pts] + [(x, y, h) for x, y in pts]
    f = [list(range(n))[::-1], list(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new("b"); me.from_pydata(v, [], f); o = bpy.data.objects.new("b", me); C.objects.link(o); me.materials.append(m)
    o.location = (cx, cy, z); o.rotation_euler = (0, 0, rot)
    if bevel: k = o.modifiers.new("bv", "BEVEL"); k.width = min(bevel, h * .45); k.segments = 3; k.limit_method = "ANGLE"
    return o
# the desk: painted wood, pale
desk = mat("desk", (.47, .55, .77), .52, .35, 14, 0, (1, 14, 1), .0012); box(0, 0, -.03, 4, 3, .03, desk, 0)
page = mat("page", (.90, .91, .95), .8, .5, 60, 0, (1, 1, 60), .0006)
cov = [mat("c%d" % i, c, .72, .5, 900, .25) for i, c in enumerate([(.20, .27, .58), (.62, .70, .90), (.36, .38, .66), (.80, .83, .93), (.085, .115, .33), (.80, .56, .60), (.42, .54, .82)])]
label = mat("label", (.93, .94, .97), .75, .3, 500)
random.seed(21); z = 0; px, py = .075, -.030; order = [4, 1, 0, 3, 6, 2, 5, 4, 1, 0, 3, 6]
for i in range(N):
    t = random.uniform(.006, .0125); r = math.radians(random.uniform(-5, 5) - 7); x, y = px + random.uniform(-.008, .008), py + random.uniform(-.007, .007); c = cov[order[i % 12]]
    box(x, y, z, .215, .290, .0022, c, .0008, r, .007)
    R = Matrix.Rotation(r, 3, "Z")
    for k in range(3):        # the sheets, three gatherings that do not quite agree
        q = R @ Vector((random.uniform(-.002, .003), random.uniform(-.003, .003), 0)); box(x + q.x, y + q.y, z + .0022 + t * k / 3, .204, .278, t / 3 - .0002, page, .0004, r + math.radians(random.uniform(-.5, .5)), .002)
    box(x, y, z + .0022 + t, .215, .290, .0022, c, .0008, r, .007)
    q = R @ Vector((-.1075, 0, 0)); box(x + q.x, y + q.y, z, .0022, .290, t + .0044, c, .0008, r, .0008)      # the spine
    if random.random() < .75:   # a tab at the fore edge
        q = R @ Vector((.113, random.choice([-.10, -.03, .04, .11]), 0)); box(x + q.x, y + q.y, z + .0022 + t * .5, .022, .040, .0008, label, .0003, r, .004)
    z += t + .0046
if N: q = R @ Vector((0, .075, 0)); box(x + q.x, y + q.y, z - .0002, .105, .055, .0006, label, .0002, r, .003)
# the specimen in a tall glass, its colour passing into its shadow
def tint(o, col, k=.75):
    for sl in o.material_slots:
        m = sl.material; nt = m.node_tree
        if nt.nodes.get("tint"): continue
        out = nt.nodes["Material Output"]; b = nt.nodes["Principled BSDF"]; lp = nt.nodes.new("ShaderNodeLightPath"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mx = nt.nodes.new("ShaderNodeMixShader"); tr.name = "tint"
        bc = b.inputs["Base Color"].default_value; tr.inputs[0].default_value = (*[min(1, .25 + .8 * c ** .5) * k + (1 - k) for c in bc[:3]], 1)
        nt.links.new(lp.outputs["Is Shadow Ray"], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
before = set(bpy.data.objects)
vx, vy = -.140, .085; U = .050
grp = bpy.data.objects.new("plant", None); C.objects.link(grp)
def add(fn, zz, rz=0):
    a = set(bpy.data.objects); fn(); new = set(bpy.data.objects) - a; e = bpy.data.objects.new("e", None); C.objects.link(e)
    for o in new:
        if o.parent is None: o.parent = e
    e.location = (0, 0, zz); e.rotation_euler = (0, 0, rz); e.parent = grp
for i in range(4): add(sp.stem, i); add(sp.node, i + .5)
add(lambda: sp.leaf(1, 2), 2.0, .5); add(lambda: sp.leaf(-1, 2), 2.7, .3); add(lambda: sp.leaf(1, 1), 3.4, -.4); add(sp.bloom, 4)
grp.scale = (U, U, U); grp.location = (vx, vy, .03); grp.rotation_euler = (math.radians(-3), math.radians(4), math.radians(14))
gl = sp.glass("vase", (.86, .91, .98), .02, trans=1, coat=0); prof = [(.0, .000), (.024, .000), (.026, .004), (.0235, .03), (.0155, .08), (.0115, .115), (.0125, .140), (.016, .150)]
seg = 64; v = []; f = []
for r, zz in prof: v += [(r * math.cos(a * 2 * math.pi / seg), r * math.sin(a * 2 * math.pi / seg), zz) for a in range(seg)]
for i in range(len(prof) - 1):
    for a in range(seg): f.append((i * seg + a, i * seg + (a + 1) % seg, (i + 1) * seg + (a + 1) % seg, (i + 1) * seg + a))
o = sp.obj("vase", v, f, gl, solid=.0022, sub=2); o.location = (vx, vy, .0012)
for o in set(bpy.data.objects) - before: tint(o, None)
# a pen beside the pile
ink = mat("ink", (.035, .04, .07), .18); steel = mat("steel", (.75, .78, .85), .22); steel.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1
def rod(a, b, r0, r1, m):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=r0, radius2=r1, depth=(b - a).length, location=(a + b) / 2); o = bpy.context.object; o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler(); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = len(p.vertices) < 5
P, D = Vector((-.115, -.165, .0056)), Vector((math.cos(.62), math.sin(.62), 0))
rod(P - D * .070, P + D * .012, .0045, .0055, ink); rod(P + D * .012, P + D * .016, .0057, .0057, steel); rod(P + D * .016, P + D * .066, .0056, .0048, ink); rod(P - D * .088, P - D * .070, .0008, .0042, steel)
# light
w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (*L[4], 1); bg.inputs[1].default_value = L[5]
az, el = math.radians(L[0]), math.radians(L[1])
if L[2]:
    d = bpy.data.lights.new("sun", "SUN"); d.energy = L[2]; d.color = L[3]; d.angle = math.radians(.9); o = bpy.data.objects.new("sun", d); C.objects.link(o)
    dirn = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))); o.rotation_euler = dirn.to_track_quat("Z", "Y").to_euler()
    # the window: bars, and a branch outside, standing in the sun's way 1.1 m off
    black = mat("bar", (.02, .02, .03)); M = dirn.to_track_quat("Z", "Y").to_matrix().to_4x4(); M.translation = dirn * 1.1 + Vector((0, 0, .02))
    def pane(x, y, ww, hh, rot=0):
        me = bpy.data.meshes.new("p"); me.from_pydata([(-ww / 2, -hh / 2, 0), (ww / 2, -hh / 2, 0), (ww / 2, hh / 2, 0), (-ww / 2, hh / 2, 0)], [], [(0, 1, 2, 3)]); me.materials.append(black)
        q = bpy.data.objects.new("p", me); C.objects.link(q); q.matrix_world = M @ Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, "Z"); q.visible_camera = q.visible_glossy = q.visible_transmission = q.visible_diffuse = False
    for x in (-.62, -.19, .24, .67): pane(x, 0, .035, 3)
    for y in (-.19, .10, .39): pane(0, y, 3, .026)
    pane(-1.72, 0, 2.2, 4); pane(1.80, 0, 2.2, 4); pane(0, 1.10, 4, 1.4)
    random.seed(5)
    for b in range(5):      # the branch
        bx, by, ang = random.uniform(-.55, .1), .36 - b * .05, random.uniform(-.5, .1)
        for k in range(16):
            u = k * .034; lx, ly = bx + math.cos(ang) * u, by + math.sin(ang) * u - u * u * .35; me = bpy.data.meshes.new("l"); ll = random.uniform(.040, .062); vv = [(0, 0, 0)] + [(ll * j / 6, .36 * ll * math.sin(math.pi * j / 6), 0) for j in range(1, 6)] + [(ll, 0, 0)] + [(ll * j / 6, -.36 * ll * math.sin(math.pi * j / 6), 0) for j in range(5, 0, -1)]
            me.from_pydata(vv, [], [list(range(len(vv)))]); me.materials.append(black); q = bpy.data.objects.new("l", me); C.objects.link(q)
            q.matrix_world = M @ Matrix.Translation((lx, ly, random.uniform(-.2, .25))) @ Matrix.Rotation(ang + (1 if k % 2 else -1) * random.uniform(.5, 1.0), 4, "Z"); q.visible_camera = q.visible_glossy = q.visible_transmission = q.visible_diffuse = False
def area(loc, tgt, size, power, col):
    d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = power; d.color = col; o = bpy.data.objects.new("a", d); C.objects.link(o); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False
area((-1.2, 1.4, 1.1), (0, 0, 0), 1.0, 9 if HOUR != "night" else 4, L[4])
if HOUR == "night": area((-.42, .28, .52), (.02, -.02, 0), .10, 5.2, (1, .74, .50))
cam = bpy.data.cameras.new("c"); cam.lens = 62; cam.dof.use_dof = True; cam.dof.aperture_fstop = 7; c = bpy.data.objects.new("c", cam); C.objects.link(c); s.camera = c
c.location = (.03, -1.0, .60); tgt = Vector((-.012, .030, .075)); c.rotation_euler = (tgt - c.location).to_track_quat("-Z", "Y").to_euler(); cam.dof.focus_distance = (Vector((.0, -.05, .08)) - c.location).length
s.view_settings.exposure = L[6]; s.render.image_settings.file_format = "PNG"; s.render.filepath = OUT; bpy.ops.render.render(write_still=True)
