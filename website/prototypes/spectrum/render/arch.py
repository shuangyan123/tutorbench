# Issue 2, "How much should you give?": an architect's model of an arch. Nine blocks of cast glass, two piers,
# a timber centring (the scaffold an arch is built over) and the plan it follows. How much of it the tutor
# has put up is the time T: 0 the plan, 1 the centring, 2 six blocks laid, 3 the whole arch.
# usage: python arch.py OUT.png T [W H SPP]     env GPU=1, EXPO, PLAN=plan.png, SCALE (percentage)
import math, os, sys
import bpy, addon_utils
from mathutils import Vector, Euler, Quaternion, noise

a = sys.argv[1:]; OUT = os.path.abspath(a[0]); TS = [float(x) for x in a[1].split(",")]
W = int(a[2]) if len(a) > 2 else 1200; H = int(a[3]) if len(a) > 3 else 560; SPP = int(a[4]) if len(a) > 4 else 48
E = lambda k, d: float(os.environ.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene
R0, R1, DEP, N = 0.100, 0.146, 0.056, 9                     # intrados, extrados, depth of a block, blocks
PIER = 0.052                                                # how high the arch springs

def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)

def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree
    return m, t, t.nodes["Principled BSDF"], t.nodes["Material Output"]

def matte(name, col, rough=.7, grain=0.0, scale=400, spec=.35):
    m, t, b, o = nodes(name); b.inputs["Base Color"].default_value = (*lin(col), 1); b.inputs["Roughness"].default_value = rough; b.inputs["Specular IOR Level"].default_value = spec
    if grain:
        n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 6
        u = t.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = grain; u.inputs["Distance"].default_value = .001
        t.links.new(n.outputs[0], u.inputs["Height"]); t.links.new(u.outputs[0], b.inputs["Normal"])
    return m

def glass(name, col, deep, rough):
    """cast glass: clear at the skin, coloured by its depth; its shadow is a stain of its own colour"""
    m, t, b, o = nodes(name); L = t.links
    b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Transmission Weight"].default_value = 1; b.inputs["Roughness"].default_value = rough; b.inputs["IOR"].default_value = 1.47
    n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 26; n.inputs["Detail"].default_value = 2
    u = t.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .05; u.inputs["Distance"].default_value = .002; L.new(n.outputs[0], u.inputs["Height"]); L.new(u.outputs[0], b.inputs["Normal"])
    lp = t.nodes.new("ShaderNodeLightPath"); tr = t.nodes.new("ShaderNodeBsdfTransparent"); tr.inputs[0].default_value = (*[E("STAIN", .12) + (1.04 - E("STAIN", .12)) * x for x in lin(col)], 1)
    mx = t.nodes.new("ShaderNodeMixShader"); L.new(lp.outputs["Is Shadow Ray"], mx.inputs[0]); L.new(b.outputs[0], mx.inputs[1]); L.new(tr.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs["Surface"])
    v = t.nodes.new("ShaderNodeVolumeAbsorption"); v.inputs["Color"].default_value = (*lin(col), 1); v.inputs["Density"].default_value = deep; L.new(v.outputs[0], o.inputs["Volume"])
    return m

def wood(name, light, dark, axis):
    m, t, b, o = nodes(name); L = t.links; tc = t.nodes.new("ShaderNodeTexCoord"); mp = t.nodes.new("ShaderNodeMapping")
    s = [220, 220, 220]; s[axis] = 9; mp.inputs["Scale"].default_value = s; L.new(tc.outputs["Object"], mp.inputs[0])
    n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1; n.inputs["Detail"].default_value = 5; n.inputs["Distortion"].default_value = .5; L.new(mp.outputs[0], n.inputs[0])
    r = t.nodes.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .32; e[0].color = (*lin(dark), 1); e[1].position = .66; e[1].color = (*lin(light), 1); L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = .5; u = t.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = .12; u.inputs["Distance"].default_value = .0004; L.new(n.outputs[0], u.inputs["Height"]); L.new(u.outputs[0], b.inputs["Normal"])
    return m

def mesh(name, vs, fs, mats, bevel=0.0, seg=3):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); me.update()
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    for x in mats: me.materials.append(x)
    if bevel:
        b = ob.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"; b.angle_limit = math.radians(40); b.harden_normals = True
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(38))
    except Exception: pass
    return ob

def box(name, size, loc, m, bevel=.0008, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    vs = [(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    o = mesh(name, vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], [m], bevel); o.location = loc; o.rotation_euler = rot
    return o

def sector(name, r0, r1, a0, a1, y0, y1, mats, bevel, seg=10, centre=True):
    """a ring's piece in the x-z plane, between two angles, from y0 to y1"""
    ring = [(r1 * math.cos(a0 + (a1 - a0) * i / seg), r1 * math.sin(a0 + (a1 - a0) * i / seg)) for i in range(seg + 1)]
    ring += [(r0 * math.cos(a1 + (a0 - a1) * i / seg), r0 * math.sin(a1 + (a0 - a1) * i / seg)) for i in range(seg + 1)]
    n = len(ring); c = (sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n) if centre else (0, 0)
    vs = [(p[0] - c[0], y0, p[1] - c[1]) for p in ring] + [(p[0] - c[0], y1, p[1] - c[1]) for p in ring]
    # the two flat faces are strips of quads, so that the bevel and the light have clean faces to work with
    fs = [(i, i + 1, 2 * seg + 1 - i - 1, 2 * seg + 1 - i) for i in range(seg)] + [(n + i, n + 2 * seg + 1 - i, n + 2 * seg + 1 - i - 1, n + i + 1) for i in range(seg)]
    fs += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh(name, vs, fs, mats, bevel), Vector((c[0], 0, c[1]))

# ---------------------------------------------------------------- what stands there from the start
paperwhite = matte("table", os.environ.get("TABLE", "cbd6f0"), .62, .10, 900)
stone = matte("pier", "eef2f8", .55, .25, 260)
sweep_pts = [(-.62 + 0, 0)]
prof = [(-1.4, 0.0), (.34, 0.0)] + [(.34 + .30 * math.sin(t * math.pi / 2 / 14), .30 - .30 * math.cos(t * math.pi / 2 / 14)) for t in range(1, 15)] + [(.64, 1.8)]
vs = [(x, y, z) for x in (-3, 3) for (y, z) in prof]; n = len(prof)
sw = mesh("sweep", vs, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], [paperwhite])

for s in (-1, 1):
    box("base", (.078, .086, .010), (s * (R0 + R1) / 2, 0, .005), stone, .0012)
    box("pier", (.060, .070, PIER - .010 - .006), (s * (R0 + R1) / 2, 0, .010 + (PIER - .016) / 2), stone, .0012)
    box("cap", (.070, .078, .006), (s * (R0 + R1) / 2, 0, PIER - .003), stone, .0010)

# ---------------------------------------------------------------- the blocks
air, at_, ab_, ao_ = nodes("air"); ab_.inputs["Base Color"].default_value = (1, 1, 1, 1); ab_.inputs["Transmission Weight"].default_value = 1; ab_.inputs["Roughness"].default_value = 0; ab_.inputs["IOR"].default_value = 1 / 1.47
def bubbles(o, i, c):
    """the few small bubbles that casting leaves, most of them near the top"""
    import random; r = random.Random(40 + i); vs, fs = [], []
    a0, a1 = math.pi - i * step, math.pi - (i + 1) * step
    for k in range(34):
        an = a0 + (a1 - a0) * r.uniform(.1, .9); rr_ = R0 + (R1 - R0) * r.uniform(.12, .9) ; y = r.uniform(-.42, .42) * DEP; s = .00022 + .0011 * r.random() ** 4
        p = Vector((rr_ * math.cos(an) - c.x, y, rr_ * math.sin(an) - c.z)); b = len(vs); m_, n_ = 10, 6
        vs.append(p + Vector((0, 0, s)))
        for q in range(1, n_):
            for w_ in range(m_): f, g_ = math.pi * q / n_, 2 * math.pi * w_ / m_; vs.append(p + Vector((s * math.sin(f) * math.cos(g_), s * math.sin(f) * math.sin(g_), s * math.cos(f))))
        vs.append(p - Vector((0, 0, s))); e = len(vs) - 1
        for w_ in range(m_):
            fs.append((b, b + 1 + w_, b + 1 + (w_ + 1) % m_)); fs.append((e, e - m_ + (w_ + 1) % m_, e - m_ + w_))
            for q in range(n_ - 2): A = b + 1 + q * m_; fs.append((A + w_, A + m_ + w_, A + m_ + (w_ + 1) % m_, A + (w_ + 1) % m_))
    x = mesh("air%d" % i, vs, fs, [air]); x.parent = o; x.visible_shadow = False
cols = ["57c4cc", "8ad8dc", "6fb2e6", "b9b4f2", "f58296", "b9b4f2", "6fb2e6", "8ad8dc", "57c4cc"]
step = math.pi / N; blocks = []
for i in range(N):
    g = glass("glass%d" % i, cols[i], E("DEEP", 20), .012); jt = math.radians(.14)
    o, c = sector("block%d" % i, R0, R1, math.pi - i * step - jt, math.pi - (i + 1) * step + jt, -DEP / 2, DEP / 2, [g], 0)
    # cut like crystal: a flat chamfer round every face, its edges just broken
    for nm, wd, sg in (("cut", E("CUT", .0042), 1), ("edge", .00045, 2)):
        b_ = o.modifiers.new(nm, "BEVEL"); b_.width = wd; b_.segments = sg; b_.limit_method = "ANGLE"; b_.angle_limit = math.radians(26 if sg > 1 else 40); b_.harden_normals = sg > 1
    bubbles(o, i, c)
    o["mid"] = math.pi - (i + .5) * step; o["c"] = list(c); blocks.append(o)
# where each block waits on the table: standing on its hollow face, in two loose rows in front and to the left
WAIT = {3: (-.252, -.030, 14), 5: (-.326, .012, -11), 4: (-.386, -.052, 24),
        0: (-.172, -.140, -8), 8: (-.244, -.176, 17), 1: (-.318, -.134, -21), 7: (-.388, -.182, 9), 2: (-.452, .022, -16), 6: (-.452, -.108, 12)}
ORDER = [0, 8, 1, 7, 2, 6, 3, 5, 4]                         # from both piers up, the keystone last

# ---------------------------------------------------------------- the centring
ash, ashx, ashz = wood("ash", "edd3ad", "cfa877", 1), wood("ashx", "ecd1a9", "cda574", 0), wood("ashz", "ecd1a9", "cba16f", 2)
centring = bpy.data.objects.new("centring", None); sc.collection.objects.link(centring); parts = []
def part(o): o.parent = centring; parts.append(o); return o
rr = R0 - .0052
for y in (-.0185, .0185):
    o, _ = sector("rib", rr - .015, rr, math.radians(2), math.radians(178), y - .003, y + .003, [ashx], .0006, 48, centre=False); o.location.z = PIER; part(o)
    part(box("tie", (2 * rr - .010, .0058, .011), (0, y, PIER + .0055), ashx, .0006))
    part(box("king", (.0095, .0056, rr - .011 - .012), (0, y, PIER + .011 + (rr - .023) / 2), ashz, .0006))
    # the struts stand in the foot of the king post and are let into the rib: no end of one hangs free
    an = math.radians(47); dx, dz = math.cos(an), math.sin(an); x0, z0 = .0030, .0125; b_ = x0 * dx + z0 * dz
    L = -b_ + math.sqrt(b_ * b_ - (x0 * x0 + z0 * z0) + .0868 ** 2)
    for s in (-1, 1): part(box("strut", (L, .0052, .008), (s * (x0 + dx * L / 2), y, PIER + z0 + dz * L / 2), ashx, .0006, (0, -s * an, 0)))
for k in range(25):                                         # the slats the blocks lie on
    t = math.radians(4 + 172 * k / 24); rm = (rr + R0 - .0002) / 2
    o = part(box("slat", (.0088, .050, R0 - .0002 - rr), (rm * math.cos(t), 0, PIER + rm * math.sin(t)), ash, .0004, (0, math.pi / 2 - t, 0)))
for s in (-1, 1):                                           # posts from the table to the tie, on folding wedges
    for y in (-.0185, .0185):
        part(box("post", (.011, .0085, PIER - .008), (s * .062, y, .008 + (PIER - .008) / 2), ashz, .0006))
    part(box("sole", (.024, .058, .0040), (s * .062, 0, .0020), ash, .0005)); part(box("wedge", (.022, .046, .0040), (s * .062, 0, .0060), ash, .0005))

# ---------------------------------------------------------------- the plan on the table
if os.path.exists(os.environ.get("PLAN", "plan.png")):
    m, t, b, o = nodes("plan"); im = t.nodes.new("ShaderNodeTexImage"); im.image = bpy.data.images.load(os.path.abspath(os.environ.get("PLAN", "plan.png"))); t.links.new(im.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = .8
    pw, ph, nx, ny = .30, .20, 40, 26; vs, fs, uv = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny; lift = .010 * max(0, (u - .80) / .20) ** 2 * (v ** 1.5) + .0005 + .0004 * noise.noise((u * 3, v * 3, 1))
            vs.append(((u - .5) * pw, (v - .5) * ph, lift)); uv.append((u, v))
    fs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    pl = mesh("plan", vs, fs, [m]); l = pl.data.uv_layers.new(name="u")
    for p in pl.data.polygons:
        for li in p.loop_indices: l.data[li].uv = uv[pl.data.loops[li].vertex_index]
    pl.location = (.045, -.170, 0); pl.rotation_euler = (0, 0, math.radians(-7))

# ---------------------------------------------------------------- where things are at a time
dg = None
def lowest(o):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); z = min((o.matrix_world @ v.co).z for v in me.vertices); e.to_mesh_clear(); return z
rest = {}
for i, o in enumerate(blocks):
    x, y, r = WAIT[i]; q = Euler((0, 0, math.radians(r))).to_quaternion() @ Euler((0, o["mid"] - math.pi / 2, 0)).to_quaternion()
    o.rotation_mode = "QUATERNION"; o.location = (x, y, .2); o.rotation_quaternion = q; bpy.context.view_layer.update()
    rest[i] = (Vector((x, y, .2 - lowest(o))), q)
def smooth(x): x = max(0, min(1, x)); return x * x * x * (x * (6 * x - 15) + 10)
def pose(T):
    u = smooth(T); centring.location = (0, .16 * (1 - u) ** 1.2 * 0, .30 * (1 - u)); hide = T <= .02
    for o in parts: o.hide_render = hide
    for k, i in enumerate(ORDER):
        o = blocks[i]; c = Vector(o["c"]); home = Vector((c.x, 0, c.z + PIER)); r, q = rest[i]
        if k < 6: s = (T - 1 - k * .132) / .34                 # six go up one after another between 1 and 2 …
        else: s = (T - 2 - (k - 6) * .24) / .52                # … and the last three between 2 and 3
        s = max(0, min(1, s)); out = Vector((math.cos(o["mid"]), 0, math.sin(o["mid"])))
        # up off the table, over, and down onto its bed along the line it will press on
        hang = home + out * .045 + Vector((0, 0, .012)); top = PIER + R1 + .035 if i > 4 else max(r.z, hang.z) + .02
        if i == 4: hang = home + Vector((0, 0, .05))
        e = smooth(s / .80); p = r.lerp(hang, e); p.z = r.z + (hang.z - r.z) * smooth(min(1, s / .52)) + (top - max(r.z, hang.z)) * math.sin(math.pi * min(1, s / .8)) ** 1.5
        if i > 4: p.y += (.145 if i == 6 else .085) * math.sin(math.pi * min(1, s / .8)) ** 2    # the far side's blocks pass behind the near side's
        if s > .8: p = hang.lerp(home, smooth((s - .8) / .2))
        o.location = home if s >= 1 else r if s <= 0 else p; o.rotation_quaternion = q.slerp(Quaternion(), smooth(s / .74))

# ---------------------------------------------------------------- light: a tall window on the left, its bars on the wall
def look(o, at):
    o.rotation_euler = (Vector(at) - o.location).to_track_quat("-Z", "Y").to_euler()
def area(loc, at, w, h, e, col):
    l = bpy.data.lights.new("a", "AREA"); l.shape = "RECTANGLE"; l.size = w; l.size_y = h; l.energy = e; l.color = lin(col); o = bpy.data.objects.new("a", l); o.location = loc; sc.collection.objects.link(o); look(o, at); return o
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = E("SUN", 4.6); sun.angle = math.radians(1.1); sun.color = lin("ffe6d6"); so = bpy.data.objects.new("sun", sun); so.location = (-1.0, -.62, .92); sc.collection.objects.link(so); look(so, (.05, .05, .05))
d = (Vector((.05, .05, .05)) - so.location).normalized(); side = d.cross(Vector((0, 0, 1))).normalized(); up = side.cross(d)
bar = matte("bar", "8090a8"); wc = Vector((.05, .05, .08)) - d * 1.6
def leaf(u, v, w, h):
    o = mesh("leaf", [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 1, 2, 3)], [bar]); o.location = wc + side * u + up * v; o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False; o.visible_glossy = False; o.visible_transmission = False; o.visible_diffuse = False
for u in (-.44, -.15, .15, .44): leaf(u, 0, .020 if abs(u) < .2 else .03, 2.4)
for v in (-.30, .02, .34): leaf(0, v, 2.4, .020)
leaf(-1.24, 0, 1.6, 3); leaf(1.24, 0, 1.6, 3)
area((-1.1, -.5, 1.0), (0, 0, .08), 1.0, 1.3, E("KEY", 11), "e6eefc"); area((.9, -.7, .8), (0, 0, .08), .8, .8, E("FILL", 3.0), "f6e3ea"); area((.1, .30, .95), (0, .1, .05), 1.2, .3, E("BACK", 5), "eef4ff")
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (*lin("c4d2ee"), 1); w.node_tree.nodes["Background"].inputs[1].default_value = E("AMB", .42)

cd = bpy.data.cameras.new("c"); cd.lens = E("LENS", 78); cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (E("CX", -.10), E("CY", -1.55), E("CZ", .36)); look(cam, (E("AX", -.150), 0, E("AZ", .086)))
cd.dof.use_dof = True; cd.dof.focus_distance = (cam.location - Vector((0, -.03, .1))).length; cd.dof.aperture_fstop = E("FSTOP", 9)

def on_the_card():                                          # GPU=1: an NVIDIA card through OptiX
    if not os.environ.get("GPU"): return False
    p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices: d.use = d.type == "OPTIX"
    assert any(d.use for d in p.devices), "no OptiX card"; return True


sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "GPU" if on_the_card() else "CPU"; cy.samples = SPP; cy.use_denoising = True; cy.use_adaptive_sampling = True; cy.adaptive_threshold = E("NOISE", .03)
cy.max_bounces = 14; cy.transmission_bounces = 14; cy.glossy_bounces = 6; cy.diffuse_bounces = 3; cy.transparent_max_bounces = 16; cy.sample_clamp_indirect = 6; cy.caustics_reflective = False; cy.caustics_refractive = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.use_persistent_data = True
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = E("EXPO", .1)
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_depth = "8"
if os.environ.get("CHECK"):                                 # nothing may pass through anything else on the way
    from mathutils.bvhtree import BVHTree
    solid = [o for o in sc.objects if o.type == "MESH" and not o.name.startswith(("air", "leaf", "plan", "sweep"))]; seen = {}
    for q in range(0, 301, 2):
        T = q / 100; pose(T); bpy.context.view_layer.update(); trees = {}
        for o in solid:
            if o.hide_render: continue
            me = o.data; M = o.matrix_world; trees[o.name] = BVHTree.FromPolygons([M @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
            if o.name.startswith("block") and min((M @ v.co).z for v in me.vertices) < -.0005: seen.setdefault((o.name, "table"), []).append(T)
        nm = list(trees)
        for x in range(len(nm)):
            for y in range(x + 1, len(nm)):
                if (nm[x].startswith("block") or nm[y].startswith("block")) and trees[nm[x]].overlap(trees[nm[y]]): seen.setdefault((nm[x], nm[y]), []).append(T)
    for k, v in seen.items(): print("HIT", k, v[0], v[-1], len(v))
    print("checked"); sys.exit()
if os.environ.get("ONLY"):                                  # the keystone alone, on nothing: the handle of the page's dial
    for o in sc.objects:
        if o.type == "MESH" and o is not blocks[4] and o.parent is not blocks[4]: o.hide_render = True
    b4 = blocks[4]; b4.location = (0, 0, 0); b4.rotation_quaternion = Quaternion(); em = nodes("wall")[0]; t = em.node_tree; e_ = t.nodes.new("ShaderNodeEmission"); e_.inputs[0].default_value = (*lin("e3e8f8"), 1); t.links.new(e_.outputs[0], t.nodes["Material Output"].inputs["Surface"])
    if os.environ["ONLY"] == "mask":                          # its outline
        sc.render.film_transparent = True; b4.data.materials[0] = em; sc.render.image_settings.color_mode = "RGBA"
    else: box("back", (2, .01, 2), (0, .5, 0), em)            # its glass, before a lit wall
    cd.type = "ORTHO"; cd.ortho_scale = .070; cam.location = (0, -1.2, .16); look(cam, (0, 0, .0005)); cd.dof.use_dof = False
    sc.render.filepath = OUT; bpy.ops.render.render(write_still=True); sys.exit()
for k, T in enumerate(TS):
    pose(T); sc.render.filepath = OUT if len(TS) == 1 else OUT.replace(".png", "-%05d.png" % round(T * 10000)); bpy.ops.render.render(write_still=True)
