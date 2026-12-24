"""Teachometry, issue 2: the object chamber of the cover's kaleidoscope, one layer at a time.
Seen straight down the tube, without mirrors: scope.js holds the mirrors, and turns the layers.
LAYER back  = sheets of streaky art glass   mid = millefiori, filigree, veined petals   front = cut crystal, beads, bubbles
PASS  tint  = what white light looks like after the layer
      bend  = where the light came from: clear glass over a plane that shows its own coordinates
      own   = how much of its light a piece makes itself: opal glass glows and hides what lies under it
usage: python chamber.py OUT.exr SIZE SAMPLES   env: LAYER, PASS, SEED, TEX"""
import bpy, bmesh, math, random, sys, os, addon_utils
from mathutils import Vector, Matrix
OUT = os.path.abspath(sys.argv[1]); SIZE = int(sys.argv[2]); SPP = int(sys.argv[3])
LAYER = os.environ.get("LAYER", "front"); PASS = os.environ.get("PASS", "tint"); SEED = int(os.environ.get("SEED", 2))
TEX = os.path.abspath(os.environ.get("TEX", "tex"))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rnd = random.Random(SEED * 101 + dict(back=1, mid=2, front=3)[LAYER])
BEND = PASS == "bend"; OWN = PASS == "own"
C = dict(ice=(.93, .98, 1), aqua=(.58, .92, .95), peri=(.52, .60, 1), indigo=(.10, .13, .55), sea=(.16, .70, .68), teal=(.03, .34, .42), deep=(.015, .13, .27), mint=(.62, .93, .78),
         coral=(1, .34, .27), rose=(1, .60, .60), blush=(1, .82, .80), honey=(1, .70, .22), milk=(.86, .88, .95), lilac=(.72, .74, 1), clear=(.985, .995, 1))

# ---------------------------------------------------------------- glass
mats = {}
def glass(c=None, img=None, streak=None, rough=0.0, film=0.0, own=0.0):
    if OWN:
        if own not in mats:
            m = mats[own] = bpy.data.materials.new(f"own{own}"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
            e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (own, own, own, 1); nt.links.new(e.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
        return mats[own]
    key = ("bend",) if BEND else (c, img, streak, rough, film)
    if key in mats: return mats[key]
    m = bpy.data.materials.new(str(key)); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Transmission Weight"].default_value = 1; b.inputs["IOR"].default_value = 1.5; b.inputs["Roughness"].default_value = 0 if BEND else rough
    root = lambda v: tuple(x ** .5 for x in v)             # light crosses two faces
    if BEND: b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    elif img:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{TEX}/{img}.png", check_existing=True); t.extension = "EXTEND"
        g = nt.nodes.new("ShaderNodeGamma"); g.inputs[1].default_value = .5; o = nt.nodes.new("ShaderNodeUVMap")
        nt.links.new(o.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], g.inputs[0]); nt.links.new(g.outputs[0], b.inputs["Base Color"])
    elif streak:
        o = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (2.2, 9, 1)
        nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 1.7; nz.inputs["Detail"].default_value = 3; nz.inputs["Distortion"].default_value = 1.4
        oi = nt.nodes.new("ShaderNodeObjectInfo"); nz.noise_dimensions = "4D"; mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 40
        nt.links.new(oi.outputs["Random"], mul.inputs[0]); nt.links.new(mul.outputs[0], nz.inputs["W"])
        r = nt.nodes.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = .34; r.color_ramp.elements[1].position = .68
        r.color_ramp.elements[0].color = (*root(C[c]), 1); r.color_ramp.elements[1].color = (*root(C[streak]), 1)
        nt.links.new(o.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], nz.inputs["Vector"]); nt.links.new(nz.outputs["Fac"], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs["Base Color"])
    else: b.inputs["Base Color"].default_value = (*root(C[c]), 1)
    if film and not BEND: b.inputs["Thin Film Thickness"].default_value = film; b.inputs["Thin Film IOR"].default_value = 2.0
    mats[key] = m; return m

def put(me, mat, loc, rot=(0, 0, 0), scale=1.0):
    o = bpy.data.objects.new("p", me); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    o.scale = (scale,) * 3 if not isinstance(scale, tuple) else scale
    if len(me.materials) == 0: me.materials.append(mat)
    o.material_slots[0].link = "OBJECT"; o.material_slots[0].material = mat
    return o
def slab(outline, th, bevel, smooth=True, seg=3):
    """a plate cut to an outline, its edge rounded by hand; its face is mapped straight down for the drawings"""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, -th / 2)) for x, y in outline]); f.normal_update()
    e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, th), verts=[v for v in e["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    rims = [ed for ed in bm.edges if abs(ed.verts[0].co.z - ed.verts[1].co.z) < 1e-6]
    bmesh.ops.bevel(bm, geom=rims, offset=th * bevel, segments=seg, profile=.5, affect="EDGES")
    uv = bm.loops.layers.uv.new("uv"); R = max(math.hypot(x, y) for x, y in outline)
    for fc in bm.faces:
        fc.smooth = smooth
        for l in fc.loops: l[uv].uv = (l.vert.co.x / R / 2 + .5, l.vert.co.y / R / 2 + .5)
    me = bpy.data.meshes.new("slab"); bm.to_mesh(me); bm.free()
    if smooth: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(24))
    return me
def hull(points, smooth=False):
    bm = bmesh.new(); [bm.verts.new(p) for p in points]; r = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[g for g in r["geom_interior"] if isinstance(g, bmesh.types.BMVert)], context="VERTS")
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("cut"); bm.to_mesh(me); bm.free(); return me
def ball(seg=40, rings=20):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1)
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new("ball"); bm.to_mesh(me); bm.free(); return me
circle = lambda n, r=1: [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]

# pieces keep their distance from their own kind: the best of a few throws
def scatter(count, size, tries=14, reach=1.02):
    pts = []
    for _ in range(count):
        best, bd = None, -1
        for _ in range(tries):
            a = rnd.uniform(0, 2 * math.pi); q = reach * math.sqrt(rnd.random()); p = (q * math.cos(a), q * math.sin(a))
            d = min((math.hypot(p[0] - u, p[1] - v) for u, v in pts), default=9)
            if d > bd: best, bd = p, d
        pts.append(best)
    return pts
spin = lambda: rnd.uniform(0, 2 * math.pi)
def lean(t=.12): return (rnd.uniform(-t, t), rnd.uniform(-t, t), spin())
def pick(table): return rnd.choices([t[0] for t in table], [t[1] for t in table])[0]

# ---------------------------------------------------------------- the layers
if LAYER == "back":
    def shard(s):                                      # a hand-cut piece; slivers go back to the tray
        while True:
            o = cut(s); area = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(o, o[1:] + o[:1]))) / 2; edge = sum(math.dist(p, q) for p, q in zip(o, o[1:] + o[:1]))
            if area / edge ** 2 > .046: return o
    def cut(s):                                        # a few long soft sides
        n = rnd.choice([3, 4, 4, 5]); A = sorted(2 * math.pi * (k + rnd.uniform(-.28, .28)) / n for k in range(n)); ex = rnd.uniform(.5, .95)
        P = [Vector((s * math.cos(t) * rnd.uniform(.8, 1.1), s * ex * math.sin(t))) for t in A]; out = []
        for i in range(n):                             # corners rounded, sides bowed a little
            p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % n]; u = p1 + (p0 - p1) * .16; v = p1 + (p2 - p1) * .16
            for k in range(9): t = k / 8; q = u.lerp(p1, t).lerp(p1.lerp(v, t), t); out.append((q.x, q.y))
            nx = p2 + (p1 - p2) * .16; m = (v + nx) / 2 + m_bow(v, nx)
            for k in range(1, 20): t = k / 20; q = v.lerp(m, t).lerp(m.lerp(nx, t), t); out.append((q.x, q.y))
        return out
    def m_bow(a, b): d = b - a; return Vector((-d.y, d.x)) * BOW
    pale = [(("ice", "aqua"), 5), (("ice", "mint"), 2.4), (("ice", "blush"), 3), (("aqua", "ice"), 2.4), (("blush", "ice"), 2), (("lilac", "ice"), 3)]
    deep = [(("sea", "aqua"), 3.4), (("teal", "sea"), 3.4), (("deep", "teal"), 2.4), (("coral", "rose"), 4.2), (("rose", "blush"), 1.6), (("peri", "lilac"), 2.6), (("indigo", "peri"), 1.4), (("honey", "blush"), 1.3)]
    for i, (x, y) in enumerate(scatter(120, .1)):
        BOW = rnd.uniform(-.10, .13); s = rnd.uniform(.12, .27); c = pick(pale)
        put(slab(shard(s), .016, .4), glass(*[c[0], None, c[1]]), (x, y, rnd.uniform(.02, .22)), lean(.05))
    for i, (x, y) in enumerate(scatter(124, .1)):
        BOW = rnd.uniform(-.10, .13); s = rnd.uniform(.06, .15); c = pick(deep)
        put(slab(shard(s), .016, .4), glass(*[c[0], None, c[1]]), (x, y, rnd.uniform(.02, .22)), lean(.05))
elif LAYER == "mid":
    def leaf(k, h=.10):                                # a petal, thickest along its middle, thin at the edge: it bends light softly
        bm = bmesh.new(); uv = bm.loops.layers.uv.new("uv"); V, U = 44, 12; W = lambda t: k * max(1e-4, math.sin(math.pi * t ** .80)) ** .95
        side = {}
        for sg in (1, -1):
            for i in range(V + 1):
                t = i / V
                for j in range(U + 1):
                    q = -1 + 2 * j / U
                    if sg < 0 and j in (0, U): side[sg, i, j] = side[1, i, j]; continue
                    side[sg, i, j] = bm.verts.new((W(t) * math.sin(q * math.pi / 2), 2 * t - 1, sg * (h * math.cos(q * math.pi / 2) ** .8 * min(1, 5 * min(t, 1 - t) + .12))))
        for sg in (1, -1):
            for i in range(V):
                for j in range(U):
                    f = [side[sg, i, j], side[sg, i, j + 1], side[sg, i + 1, j + 1], side[sg, i + 1, j]]
                    if sg < 0: f.reverse()
                    try: f = bm.faces.new(f)
                    except ValueError: continue
                    f.smooth = True
                    for l in f.loops: l[uv].uv = (l.vert.co.x / 2 + .5, l.vert.co.y / 2 + .5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new("leaf"); bm.to_mesh(me); bm.free(); return me
    leaves = [leaf(k) for k in (.30, .38, .46)]
    disc = slab(circle(72), .30, .38, seg=5); thin = slab(circle(80), .16, .4, seg=4)
    ringm = None
    for i, (x, y) in enumerate(scatter(120, .1)):
        s = rnd.uniform(.055, .105); put(leaves[i % 3], glass(img=f"pet{pick([(0, 4), (1, 4), (2, 3), (3, 3), (4, 3), (5, 1.8), (6, 2), (7, 3)])}", own=.12), (x, y, rnd.uniform(.02, .2)), lean(.1), s)
    for i, (x, y) in enumerate(scatter(74, .1)):
        s = rnd.uniform(.036, .066); put(disc, glass(img=f"mur{i % 12}", own=.86), (x, y, rnd.uniform(.03, .2)), lean(.05), s)
    for i, (x, y) in enumerate(scatter(26, .1)):
        s = rnd.uniform(.06, .095); put(thin, glass(img=f"fil{pick([(0, 3), (1, 2), (2, 3), (3, 1.6), (4, 1.4), (5, 2)])}", own=.30), (x, y, rnd.uniform(.02, .2)), lean(.05), s)
else:
    def brilliant(depth=.62, table=.55):
        ring = lambda n, r, z, o=0: [(r * math.cos(2 * math.pi * (k + o) / n), r * math.sin(2 * math.pi * (k + o) / n), z) for k in range(n)]
        return hull(ring(8, table, .30) + ring(8, .80, .185, .5) + ring(16, 1, .03) + ring(16, 1, -.03) + ring(8, .52, -depth * .62, .5) + [(0, 0, -depth)])
    def step(ax=.62):                                  # an emerald cut
        def oct(s, z): c = .34; X, Y = s, s * ax / .62 * .62; q = c * min(X, Y); return [(X, Y - q, z), (X - q, Y, z), (-X + q, Y, z), (-X, Y - q, z), (-X, -Y + q, z), (-X + q, -Y, z), (X - q, -Y, z), (X, -Y + q, z)]
        return hull(oct(.62, .28) + oct(.84, .18) + oct(1, .03) + oct(1, -.03) + oct(.74, -.30) + oct(.40, -.48))
    def drop():                                        # a pear cut
        P = []
        for r, z in ((.55, .28), (.82, .17), (1, .03), (1, -.03), (.62, -.36), (.18, -.52)):
            for k in range(14):
                t = 2 * math.pi * (k + (.5 if r in (.82, .62) else 0)) / 14; q = 1 + .55 * max(0, math.cos(t)) ** 5
                P.append((r * q * math.cos(t), r * .82 * math.sin(t), z))
        return hull(P)
    cuts = [brilliant(.62), brilliant(.42, .5), step(), drop(), brilliant(.5, .6)]
    tint = [("clear", 7), ("ice", 3), ("aqua", 2), ("blush", 1.6), ("lilac", 1.2), ("rose", .8), ("honey", .5)]
    for i, (x, y) in enumerate(scatter(120, .1)):
        put(cuts[i % 5], glass(pick(tint), film=rnd.choice([0, 0, 420, 560])), (x, y, rnd.uniform(.04, .16)), lean(.22), rnd.uniform(.024, .050))
    b = ball()
    seed = [("clear", 5), ("aqua", 3), ("coral", 3.2), ("sea", 2), ("honey", 1.3), ("teal", 1.4), ("milk", 1), ("peri", 1.4)]
    for i, (x, y) in enumerate(scatter(150, .1)):      # single beads
        put(b, glass(pick(seed), own=.5), (x, y, rnd.uniform(.03, .16)), (0, 0, 0), rnd.uniform(.007, .019))
    for i, (x, y) in enumerate(scatter(20, .1)):       # beads still on their thread, in an arc
        R = rnd.uniform(.06, .15); t0 = spin(); s = rnd.uniform(.0062, .0092); n = rnd.randrange(7, 16); c = pick(seed); z = rnd.uniform(.03, .15)
        for k in range(n): t = t0 + k * 2.16 * s / R; put(b, glass(c if k % 4 else "clear", own=.5), (x + R * (math.cos(t) - math.cos(t0)), y + R * (math.sin(t) - math.sin(t0)), z), (0, 0, 0), s * (1.12 if k % 4 == 0 else .94))
    small = ball(20, 10)
    for x, y in scatter(520, .1, 3): put(small, glass("clear"), (x, y, rnd.uniform(.02, .2)), (0, 0, 0), .0022 + .0050 * rnd.random() ** 2.2)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=1, radius2=1, depth=2); me = bpy.data.meshes.new("rod")
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6], offset=.35, segments=3, affect="EDGES", profile=.5)
    bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(40))
    for x, y in scatter(34, .1):                       # thin glass rods
        s = rnd.uniform(.0042, .0062); o = put(me, glass(pick([("clear", 2), ("honey", 2), ("sea", 1), ("coral", 1.4), ("aqua", 1)])), (x, y, rnd.uniform(.03, .16)), (math.pi / 2 + rnd.uniform(-.06, .06), 0, spin()), 1); o.scale = (s, s, rnd.uniform(.035, .075))

# ---------------------------------------------------------------- the light behind, the eye above
FAR = -.16                                             # the next layer lies this far under the pieces
bpy.ops.mesh.primitive_plane_add(size=2 * (1.6 if BEND else 1.5), location=(0, 0, FAR)); pl = bpy.context.object
m = bpy.data.materials.new("light"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission")
nt.links.new(e.outputs[0], o.inputs[0]); pl.data.materials.append(m)
if OWN: e.inputs[1].default_value = 0
if BEND:
    g = nt.nodes.new("ShaderNodeNewGeometry"); vm = nt.nodes.new("ShaderNodeVectorMath"); vm.operation = "MULTIPLY_ADD"; vm.inputs[1].default_value = (.25, .25, 0); vm.inputs[2].default_value = (.5, .5, 1)
    nt.links.new(g.outputs["Position"], vm.inputs[0]); nt.links.new(vm.outputs[0], e.inputs[0])
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]
bg.inputs[0].default_value = (.42, .60, .74, 1) if LAYER == "back" else (.20, .38, .56, 1); bg.inputs[1].default_value = 0 if BEND or OWN else .8     # what a facet sees when it looks past the light: the tube, sea blue
cd = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
cd.type = "ORTHO"; cd.ortho_scale = 2; cam.location = (0, 0, 3)
if PASS == "tint":                                           # and a small window behind the reader, for the sparkle on the facets
    for loc, size, en in (((1.6, 1.9, 2.6), .9, 26), ((-2.2, -.6, 2.4), .5, 9)):
        bpy.ops.object.light_add(type="AREA", location=loc); l = bpy.context.object; l.data.size = size; l.data.energy = en; l.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = PASS == "tint"
cy.max_bounces = 20; cy.transmission_bounces = 18; cy.glossy_bounces = 6; cy.diffuse_bounces = 0
cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015; cy.adaptive_min_samples = 12; cy.caustics_reflective = False; cy.caustics_refractive = False; cy.blur_glossy = 0
sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.film_transparent = False; sc.render.filter_size = 1.2
sc.view_settings.view_transform = "Raw"; sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_mode = "RGB"; sc.render.image_settings.color_depth = "16"; sc.render.image_settings.exr_codec = "ZIP"
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
