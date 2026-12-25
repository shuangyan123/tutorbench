"""The desk of the Observatory's first page: as many dossiers in the pile as things that wait, poppies in a glass, window light.
usage: python desk.py OUT_DIR PILES HOURS W H SAMPLES      (in use: 0,1,2,3,4,5,6,7,8,9,10,11,12 morning,day,evening,night 1760 1440 32; needs bpy and numpy)
Writes OUT_DIR/desk-<hour>-<pile>.png. The flowers are built once, so ask for several pictures in one run.
With the word "pull" after the samples it draws, for every dossier, the part of the picture that changes when that dossier is drawn
out of the pile towards the reader: OUT_DIR/pull-<hour>-<which, from the bottom>-<how many lie on it: 0, 1 or 2 for more>.png, and
OUT_DIR/pull.json, where everything stands. PILES is then not read."""
import bpy, json, sys, math, os, random, time
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector, Matrix
import specimen as sp
from goods import linen, mat, box
OUT, PILES, HOURS, W, H, SPP = sys.argv[1], [int(x) for x in sys.argv[2].split(",")], sys.argv[3].split(","), *map(int, sys.argv[4:7])
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; C = s.collection
s.render.engine = "CYCLES"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03
s.cycles.max_bounces = 10; s.cycles.transparent_max_bounces = 64; s.cycles.transmission_bounces = 10; s.cycles.sample_clamp_indirect = 4
s.render.resolution_x, s.render.resolution_y = W, H; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
LIGHT = {  # sun: azimuth it comes from (deg), height, strength, colour; the sky's colour and strength; exposure
    "morning": (142, 19, 7.5, (1, .78, .60), (.62, .73, 1.0), .50, .45), "day": (118, 40, 6.0, (1, .95, .90), (.74, .82, 1.0), .72, .18),
    "evening": (160, 12, 11.0, (1, .56, .34), (.62, .64, 1.0), .46, .48), "night": (0, 0, 0, (1, 1, 1), (.38, .45, .92), .42, .55)}
# the desk: painted wood, pale
desk = mat("desk", (.60, .62, .74), .52, .35, 14, 0, (1, 14, 1), .0012); box(0, 0, -.03, 4, 3, .03, desk, 0)
page = mat("page", (.90, .91, .95), .8, .5, 60, 0, (1, 1, 60), .0006)
cov = [linen(c) for c in [(.235, .235, .47), (.66, .69, .84), (.40, .33, .50), (.83, .83, .89), (.085, .080, .20), (.78, .57, .63), (.55, .50, .70)]]
label = mat("label", (.93, .94, .97), .75, .3, 500)
PULL = .036     # how far a dossier comes out
def pile(N, out=None):
    """N dossiers, one on another, the same ones from the bottom whatever N is; `out` is the one drawn out. Gives back where each one's corners stand."""
    corners = []
    random.seed(21); z = 0; px, py = .075, -.030; order = [4, 1, 0, 3, 6, 2, 5, 4, 1, 0, 3, 6]
    for i in range(N):
        t = random.uniform(.006, .0125); r = math.radians(random.uniform(-5, 5) - 7); x, y = px + random.uniform(-.008, .008), py + random.uniform(-.007, .007); c = cov[order[i % 12]]
        R = Matrix.Rotation(r, 3, "Z"); at = [[tuple(Vector((x, y, 0)) + R @ Vector((sx * .1075, sy * .145 - off, z + h))) for h in (0, t + .0044) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for off in (0, PULL)]; corners.append(at)
        if i == out: d = R @ Vector((0, -PULL, 0)); x, y = x + d.x, y + d.y
        box(x, y, z, .215, .290, .0022, c, .0008, r, .007)
        for k in range(3):        # the sheets, three gatherings that do not quite agree
            q = R @ Vector((random.uniform(-.002, .003), random.uniform(-.003, .003), 0)); box(x + q.x, y + q.y, z + .0022 + t * k / 3, .204, .278, t / 3 - .0002, page, .0004, r + math.radians(random.uniform(-.5, .5)), .002)
        box(x, y, z + .0022 + t, .215, .290, .0022, c, .0008, r, .007)
        q = R @ Vector((-.1075, 0, 0)); box(x + q.x, y + q.y, z, .0022, .290, t + .0044, c, .0008, r, .0008)      # the spine
        if random.random() < .75:   # a tab at the fore edge
            q = R @ Vector((.113, random.choice([-.10, -.03, .04, .11]), 0)); box(x + q.x, y + q.y, z + .0022 + t * .5, .022, .040, .0008, label, .0003, r, .004)
        z += t + .0046
    if N: q = R @ Vector((0, .075, 0)); box(x + q.x, y + q.y, z - .0002, .105, .055, .0006, label, .0002, r, .003)
    return corners
# poppies in a glass of water: one open, one half turned away, one still a bud
def pane(name, col, ior, rough=.02):
    """clear glass or water: the camera sees it bend the light, the sun passes through it"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; b.inputs["IOR"].default_value = ior; b.inputs["Transmission Weight"].default_value = 1
    lp = nt.nodes.new("ShaderNodeLightPath"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); tr.inputs[0].default_value = (*[.55 + .40 * c for c in col], 1); mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Shadow Ray"], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes["Material Output"].inputs[0]); return m
def turned(name, prof, m, sub=2):
    """a shape turned on a wheel, from (radius, height)"""
    seg = 64; v = [(r * math.cos(a * 2 * math.pi / seg), r * math.sin(a * 2 * math.pi / seg), h) for r, h in prof for a in range(seg)]; f = [(i * seg + a, i * seg + (a + 1) % seg, (i + 1) * seg + (a + 1) % seg, (i + 1) * seg + a) for i in range(len(prof) - 1) for a in range(seg)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); o = bpy.data.objects.new(name, me); C.objects.link(o); me.materials.append(m); o.location = (vx, vy, .0004)
    for p in me.polygons: p.use_smooth = True
    k = o.modifiers.new("s", "SUBSURF"); k.levels = k.render_levels = sub; return o
vx, vy, U = -.140, .085, .049
plants = bpy.data.collections.new("plants")      # what the soft light from the front falls on
def grow(top, lean, build, leaves=(), scale=U):
    """one flower: its head at `top` (metres from the vase's foot), leaning by `lean`, on a bent stalk that stands in the water"""
    a = set(bpy.data.objects); build(); head = bpy.data.objects.new("head", None); C.objects.link(head)
    for o in set(bpy.data.objects) - a - {head}: o.parent = head
    head.scale = (scale,) * 3; head.location = (vx + top[0], vy + top[1], top[2]); head.rotation_euler = [math.radians(x) for x in lean]; bpy.context.view_layer.update()
    e = head.matrix_world @ Vector((0, 0, -.42)); e2 = head.matrix_world @ Vector((0, 0, -.80)); foot = Vector((vx - top[0] * .14, vy - top[1] * .14, .008)); mid = Vector((vx + top[0] * .13, vy + top[1] * .13, .150)); pts = [foot, foot.lerp(mid, .5), mid, mid.lerp(e2, .52) + Vector((0, 0, .003)), e2, e]
    q = [((p - Vector((vx, vy, 0))) / scale) for p in pts]; a = set(bpy.data.objects); sp.tube([tuple(p) for p in q], [sp.RS] * len(q), sp.m_green()); sp.hairs([tuple(p) for p in sp.smooth([tuple(p) for p in q[2:]], 12)], sp.RS, 150, .050, 5)
    for side, level, t, rz in leaves:
        b0 = set(bpy.data.objects); sp.leaf(side, level, False, False, 0); lf = bpy.data.objects.new("leaf", None); C.objects.link(lf)
        for o in set(bpy.data.objects) - b0 - {lf}: o.parent = lf
        lf.location = q[2].lerp(q[4], t); lf.rotation_euler = (0, 0, rz)
    st = bpy.data.objects.new("stalk", None); C.objects.link(st)
    for o in set(bpy.data.objects) - a - {st}:
        if o.parent is None: o.parent = st
    st.scale = (scale,) * 3; st.location = (vx, vy, 0)
    for o in [*head.children_recursive, *st.children_recursive]:
        if o.type == "MESH": plants.objects.link(o)
grow((-.006, -.012, .243), (2, -4, 8), lambda: sp.bloom(2), ((1, 1, .10, .5), (-1, 1, .34, -.4)))
grow((.079, .022, .220), (2, 25, -6), lambda: sp.bloom(3), ((1, 1, .24, .2),), U * .90)
grow((-.062, .022, .226), (0, -17, 0), sp.bud, (), U)
glass = [(.0, .000), (.026, .000), (.029, .003), (.0290, .02), (.0265, .06), (.0205, .100), (.0175, .128), (.0190, .150), (.0225, .160)]
turned("vase", glass + [(r - .0016, h + (.0030 if i < 2 else 0)) for i, (r, h) in reversed(list(enumerate(glass)))], pane("glass", (.93, .95, .97), 1.45))
turned("water", [(.0, .0036), (.0262, .0036), (.0270, .02), (.0246, .06), (.0202, .090), (.0, .090)], pane("water", (.93, .96, .97), 1.33), 1)
# a pen beside the pile
ink = mat("ink", (.035, .04, .07), .18); steel = mat("steel", (.75, .78, .85), .22); steel.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1
def rod(a, b, r0, r1, m):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=r0, radius2=r1, depth=(b - a).length, location=(a + b) / 2); o = bpy.context.object; o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler(); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = len(p.vertices) < 5
P, D = Vector((-.115, -.165, .0056)), Vector((math.cos(.62), math.sin(.62), 0))
rod(P - D * .070, P + D * .012, .0045, .0055, ink); rod(P + D * .012, P + D * .016, .0057, .0057, steel); rod(P + D * .016, P + D * .066, .0056, .0048, ink); rod(P - D * .088, P - D * .070, .0008, .0042, steel)
def light(HOUR):
    L = LIGHT[HOUR]; s.view_settings.exposure = L[6]
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (*L[4], 1); bg.inputs[1].default_value = L[5]
    az, el = math.radians(L[0]), math.radians(L[1])
    if L[2]:
        d = bpy.data.lights.new("sun", "SUN"); d.energy = L[2]; d.color = L[3]; d.angle = math.radians(.9); o = bpy.data.objects.new("sun", d); C.objects.link(o)
        dirn = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))); o.rotation_euler = dirn.to_track_quat("Z", "Y").to_euler()
        # the window: bars, and a branch outside, standing in the sun's way 1.1 m off
        black = mat("bar", (.02, .02, .03)); M = dirn.to_track_quat("Z", "Y").to_matrix().to_4x4(); M.translation = dirn * 1.1 + Vector((0, 0, .02))
        def bar(x, y, ww, hh, rot=0):
            me = bpy.data.meshes.new("p"); me.from_pydata([(-ww / 2, -hh / 2, 0), (ww / 2, -hh / 2, 0), (ww / 2, hh / 2, 0), (-ww / 2, hh / 2, 0)], [], [(0, 1, 2, 3)]); me.materials.append(black)
            q = bpy.data.objects.new("p", me); C.objects.link(q); q.matrix_world = M @ Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, "Z"); q.visible_camera = q.visible_glossy = q.visible_transmission = q.visible_diffuse = False
        for x in (-.62, -.19, .24, .67): bar(x, 0, .035, 3)
        for y in (-.19, .10, .39): bar(0, y, 3, .026)
        bar(-1.72, 0, 2.2, 4); bar(1.80, 0, 2.2, 4); bar(0, 1.10, 4, 1.4)
        random.seed(5)
        for b in range(5):      # the branch
            bx, by, ang = random.uniform(-.55, .1), .36 - b * .05, random.uniform(-.5, .1)
            for k in range(16):
                u = k * .034; lx, ly = bx + math.cos(ang) * u, by + math.sin(ang) * u - u * u * .35; me = bpy.data.meshes.new("l"); ll = random.uniform(.040, .062); vv = [(0, 0, 0)] + [(ll * j / 6, .36 * ll * math.sin(math.pi * j / 6), 0) for j in range(1, 6)] + [(ll, 0, 0)] + [(ll * j / 6, -.36 * ll * math.sin(math.pi * j / 6), 0) for j in range(5, 0, -1)]
                me.from_pydata(vv, [], [list(range(len(vv)))]); me.materials.append(black); q = bpy.data.objects.new("l", me); C.objects.link(q)
                q.matrix_world = M @ Matrix.Translation((lx, ly, random.uniform(-.2, .25))) @ Matrix.Rotation(ang + (1 if k % 2 else -1) * random.uniform(.5, 1.0), 4, "Z"); q.visible_camera = q.visible_glossy = q.visible_transmission = q.visible_diffuse = False
    def area(loc, tgt, size, power, col):
        d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = power; d.color = col; o = bpy.data.objects.new("a", d); C.objects.link(o); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False; return o
    area((-1.2, 1.4, 1.1), (0, 0, 0), 1.0, 9 if HOUR != "night" else 4, L[4])
    area((-.55, -.75, .55), (vx, vy, .27), .5, {"night": 3.2, "day": 6.5}.get(HOUR, 5.2), (1, .95, .92)).light_linking.receiver_collection = plants
    if HOUR == "night": area((-.42, .28, .52), (.02, -.02, 0), .10, 5.2, (1, .74, .50))
cam = bpy.data.cameras.new("c"); cam.lens = 62; cam.dof.use_dof = True; cam.dof.aperture_fstop = 7; c = bpy.data.objects.new("c", cam); C.objects.link(c); s.camera = c
c.location = (.03, -1.0, .60); tgt = Vector((-.012, .030, .084)); c.rotation_euler = (tgt - c.location).to_track_quat("-Z", "Y").to_euler(); cam.dof.focus_distance = (Vector((.0, -.05, .08)) - c.location).length
s.render.image_settings.file_format = "PNG"; os.makedirs(OUT, exist_ok=True)
made = [None]
def only(build, *a):
    """what build() adds to the scene, to be taken out again"""
    b = set(bpy.data.objects); made[0] = build(*a); return set(bpy.data.objects) - b
def away(made):
    for o in made: bpy.data.objects.remove(o)
def px(p):
    """a point of the desk in the picture's own pixels, from its top left corner"""
    q = world_to_camera_view(s, c, Vector(p)); return round(q.x * W, 1), round((1 - q.y) * H, 1)
def pulled(hour):
    bpy.context.view_layer.update(); spots = []
    for i in range(12):
        for above in range(3):
            n = min(12, i + 1 + (4 if above == 2 else above))
            if n - i - 1 < above: continue
            books = only(pile, n, i); rest, moved = ([px(p) for p in at] for at in made[0][i])
            # the part of the picture to draw: the front of the dossier where it now lies, its shadow; all of the topmost one
            see = moved + rest if above == 0 else [*moved[:2], *moved[4:6], *rest[4:6]]
            x0, x1, y0, y1 = max(0, min(p[0] for p in see) - 46), min(W, max(p[0] for p in see) + 46), max(0, min(p[1] for p in see) - 34), min(H, max(p[1] for p in see) + 92)
            box_ = [math.floor(x0 / 2) * 2, math.floor(y0 / 2) * 2, math.ceil(x1 / 2) * 2, math.ceil(y1 / 2) * 2]
            if above == 0: spots.append({"rest": rest, "out": moved, "box": []})
            spots[i]["box"].append(box_); f = os.path.join(OUT, f"pull-{hour}-{i}-{above}.png")
            if not os.path.exists(f):
                s.render.use_border = s.render.use_crop_to_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = box_[0] / W, box_[2] / W, 1 - box_[3] / H, 1 - box_[1] / H
                t0 = time.time(); s.render.filepath = f; bpy.ops.render.render(write_still=True); print("done", hour, i, above, round(time.time() - t0, 1), flush=True)
            away(books)
    json.dump({"w": W, "h": H, "spots": spots}, open(os.path.join(OUT, "pull.json"), "w"))
for hour in HOURS:
    lamps = only(light, hour)
    if sys.argv[7:8] == ["pull"]: pulled(hour); away(lamps); continue
    for i, n in enumerate(PILES):
        if os.path.exists(os.path.join(OUT, f"desk-{hour}-{n}.png")): continue      # a run that was cut off goes on where it stopped
        # after the first picture only the part of the desk that a pile and its shadow can change (pack.py joins them)
        s.render.use_border = i > 0; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = .35, 1, 0, .80
        t0 = time.time(); books = only(pile, n); s.render.filepath = os.path.join(OUT, f"desk-{hour}-{n}.png"); bpy.ops.render.render(write_still=True); away(books); print("done", hour, n, round(time.time() - t0), "s", flush=True)
    away(lamps)
