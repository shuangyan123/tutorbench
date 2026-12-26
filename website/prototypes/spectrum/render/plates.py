# Essays, the wide plates between the sections of the two longest pieces. Four scenes, one picture each:
#   fence   "After You've Beaten Everyone", section 1: a board fence round a lit pitch in the mist, and a
#           row of identical crates along it. Everyone has brought one to stand on.
#   maze    the same essay, section 4: a small hedge maze at dawn; its way out leads to a far larger one.
#   marks   "Arrogance Is Not What You Need", section 3: pencil marks up a door frame, each with a height.
#   city    the same essay, section 6: a paper city on a table in late sun, still being made.
# usage: python plates.py SCENE OUT.png [W H SPP]
# tuning (env): CAM=x,y,z TGT=x,y,z LENS FSTOP FOCUS=x,y,z EXPO SUN SKY SEED
import math, os, random, sys, tempfile
import bpy, addon_utils
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scans

SCENE, OUT = sys.argv[1], os.path.abspath(sys.argv[2])
W, H, SPP = [int(v) for v in (sys.argv[3:6] + ["2400", "1000", "96"][len(sys.argv) - 3:])]
E = os.environ.get
vec = lambda k, d: Vector([float(v) for v in E(k, d).split(",")])
num = lambda k, d: float(E(k, str(d)))
R = random.Random(int(E("SEED", "5")))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; col = sc.collection
TMP = tempfile.mkdtemp()


# ---------------------------------------------------------------- materials
def mat(name, rgb, rough=0.7, vary=0.0, scale=(20, 20, 20), bump=0.0, coords="Object", **kw):
    """a principled surface whose colour (and height) drifts with a stretched noise"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): b.inputs[k.replace("_", " ")].default_value = v
    if vary or bump:
        tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = scale
        inf = nt.nodes.new("ShaderNodeObjectInfo"); nz = nt.nodes.new("ShaderNodeTexNoise"); nz.noise_dimensions = "4D"
        nz.inputs["Detail"].default_value = 8; nz.inputs["Scale"].default_value = 1; nz.inputs["Roughness"].default_value = .62
        mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 90
        nt.links.new(tc.outputs[coords], mp.inputs[0]); nt.links.new(mp.outputs[0], nz.inputs["Vector"])
        nt.links.new(inf.outputs["Random"], mul.inputs[0]); nt.links.new(mul.outputs[0], nz.inputs["W"])
        if vary:
            rp = nt.nodes.new("ShaderNodeValToRGB"); a, z = rp.color_ramp.elements
            a.position, z.position = .3, .72
            a.color = (*[max(0, c * (1 - vary)) for c in rgb], 1); z.color = (*[min(1, c * (1 + vary)) for c in rgb], 1)
            nt.links.new(nz.outputs[0], rp.inputs[0])
            # and each piece a little lighter or darker than the next
            hsv = nt.nodes.new("ShaderNodeHueSaturation"); mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs[3].default_value, mr.inputs[4].default_value = 1 - vary * .5, 1 + vary * .5
            nt.links.new(inf.outputs["Random"], mr.inputs[0]); nt.links.new(mr.outputs[0], hsv.inputs["Value"])
            nt.links.new(rp.outputs[0], hsv.inputs["Color"]); nt.links.new(hsv.outputs[0], b.inputs["Base Color"])
        if bump:
            bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = .01
            nt.links.new(nz.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m


def leaf(m, rgb, amount=.45):
    """let light through: thin things seen against it"""
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]; out = nt.nodes["Material Output"]
    tr = nt.nodes.new("ShaderNodeBsdfTranslucent"); tr.inputs[0].default_value = (*rgb, 1)
    mx = nt.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = amount
    nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
    return m


# ---------------------------------------------------------------- shapes
def mesh(name, V, F, m, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); me.update()
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); col.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m: me.materials.append(m)
    return o


def box(size, loc, m, rot=(0, 0, 0), bevel=0.0):
    x, y, z = [s / 2 for s in size]
    V = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh("box", V, F, m, loc, rot)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 2
    return o


def rod(p, q, r, m, n=20, r2=None):
    p, q = Vector(p), Vector(q); d = q - p; ax = d.to_track_quat("Z", "Y")
    V, F = [], []
    for k, (z, rr) in enumerate(((0, r), (d.length, r if r2 is None else r2))):
        V += [p + ax @ Vector((rr * math.cos(2 * math.pi * i / n), rr * math.sin(2 * math.pi * i / n), z)) for i in range(n)]
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    o = mesh("rod", V, F, m); o.data.polygons.foreach_set("use_smooth", [len(f) == 4 for f in F]); return o


def tuft(m, n=26, tall=.28, wide=.12, seed=0):
    """a clump of grass, one mesh used thousands of times"""
    r = random.Random(seed); V, F = [], []
    for _ in range(n):
        a, d = r.random() * 6.283, r.random() ** .6 * wide; x, y = d * math.cos(a), d * math.sin(a)
        h = tall * r.uniform(.45, 1.1); lean, la = r.uniform(.05, .5) * h, r.random() * 6.283; w = r.uniform(.0022, .0042); wa = r.random() * 3.14
        k = len(V)
        for t in (0, .4, .75, 1):
            cx, cy = x + lean * t * t * math.cos(la), y + lean * t * t * math.sin(la); ww = w * (1 - t) ** .6
            V += [(cx - ww * math.cos(wa), cy - ww * math.sin(wa), h * t), (cx + ww * math.cos(wa), cy + ww * math.sin(wa), h * t)]
        F += [(k + 2 * i, k + 2 * i + 1, k + 2 * i + 3, k + 2 * i + 2) for i in range(3)]
    o = mesh("tuft", V, F, m, smooth=True); col.objects.unlink(o); return o.data


def strew(datas, n, where, scale=(.7, 1.3)):
    for _ in range(n):
        p = where()
        if p is None: continue
        o = bpy.data.objects.new("i", R.choice(datas)); col.objects.link(o); o.location = p
        o.rotation_euler = (0, 0, R.random() * 6.283); s = R.uniform(*scale); o.scale = (s, s, s * R.uniform(.85, 1.15))


# ---------------------------------------------------------------- air and light
def picture(name, fn):
    """an image painted by fn(u, v), v up"""
    w, h = 480, 200; u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    px = np.ones((h, w, 4), np.float32); px[..., :3] = fn(u[..., None], v[..., None])
    im = bpy.data.images.new(name, w, h, float_buffer=True); im.colorspace_settings.name = "Non-Color"; im.pixels.foreach_set(px.ravel()); return im


def sky(amount, rgb, seen=None):
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]
    bg.inputs[0].default_value = (*rgb, 1); bg.inputs[1].default_value = amount
    if seen:   # what the camera sees where nothing stands
        tc = nt.nodes.new("ShaderNodeTexCoord"); im = nt.nodes.new("ShaderNodeTexImage"); im.image = seen; im.extension = "EXTEND"
        b2 = nt.nodes.new("ShaderNodeBackground"); lp = nt.nodes.new("ShaderNodeLightPath"); mx = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(tc.outputs["Window"], im.inputs[0]); nt.links.new(im.outputs[0], b2.inputs[0])
        nt.links.new(lp.outputs["Is Camera Ray"], mx.inputs[0]); nt.links.new(bg.outputs[0], mx.inputs[1]); nt.links.new(b2.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nt.nodes["World Output"].inputs[0])


def mist(im, depth, start=0.0, low=0.0):
    """everything fades into the picture `im` with its distance (and, with `low`, sooner near the ground)"""
    for m in bpy.data.materials:
        nt = m.node_tree; out = nt.nodes["Material Output"]; src = out.inputs[0].links[0].from_socket
        cd = nt.nodes.new("ShaderNodeCameraData"); tc = nt.nodes.new("ShaderNodeTexCoord"); ti = nt.nodes.new("ShaderNodeTexImage"); ti.image = im; ti.extension = "EXTEND"
        em = nt.nodes.new("ShaderNodeEmission"); mx = nt.nodes.new("ShaderNodeMixShader"); lp = nt.nodes.new("ShaderNodeLightPath")
        def op(kind, a, b):
            n = nt.nodes.new("ShaderNodeMath"); n.operation = kind
            for i, x in enumerate((a, b)):
                if isinstance(x, (int, float)): n.inputs[i].default_value = x
                else: nt.links.new(x, n.inputs[i])
            return n.outputs[0]
        d = op("MAXIMUM", op("SUBTRACT", cd.outputs["View Distance"], start), 0.0); t = op("DIVIDE", d, depth)
        if low:
            ge = nt.nodes.new("ShaderNodeNewGeometry"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(ge.outputs["Position"], sp.inputs[0])
            t = op("MULTIPLY", t, op("ADD", 1.0, op("MULTIPLY", 1.6, op("POWER", 2.718, op("DIVIDE", op("MULTIPLY", sp.outputs[2], -1.0), low)))))
        f = op("MULTIPLY", op("SUBTRACT", 1.0, op("POWER", 2.718, op("MULTIPLY", t, -1.0))), lp.outputs["Is Camera Ray"])
        nt.links.new(tc.outputs["Window"], ti.inputs[0]); nt.links.new(ti.outputs[0], em.inputs[0])
        nt.links.new(f, mx.inputs[0]); nt.links.new(src, mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])


def sun(power, direction, rgb, soft):
    l = bpy.data.lights.new("s", "SUN"); l.energy = power; l.color = rgb; l.angle = math.radians(soft)
    o = bpy.data.objects.new("s", l); col.objects.link(o); o.rotation_euler = (-Vector(direction)).to_track_quat("-Z", "Y").to_euler()


def area(loc, tgt, w, h, power, rgb):
    l = bpy.data.lights.new("a", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = w, h; l.energy = power; l.color = rgb
    o = bpy.data.objects.new("a", l); col.objects.link(o); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); return o


def camera(loc, tgt, lens, fstop, focus):
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); col.objects.link(o); sc.camera = o
    loc, tgt, focus = vec("CAM", loc), vec("TGT", tgt), vec("FOCUS", focus)
    o.location = loc; o.rotation_euler = (tgt - loc).to_track_quat("-Z", "Y").to_euler()
    c.lens = num("LENS", lens); c.dof.use_dof = True; c.dof.aperture_fstop = num("FSTOP", fstop); c.dof.focus_distance = (focus - loc).length
    c.clip_start = .01; c.clip_end = 500


# ---------------------------------------------------------------- the four scenes
def fence():
    # a pale dawn, brighter over the pitch; the floodlights themselves are only in the sky, never on what stands before it
    dawn = lambda u, v: np.array([.80, .76, .84]) * (1 - v) + np.array([.62, .72, .94]) * v + np.exp(-(((u - .62) * 2.4) ** 2 + (v - .72) ** 2) / .22) * np.array([.34, .20, .10])
    lamps = lambda u, v: dawn(u, v) + sum(np.exp(-(((u - x) * 2.4) ** 2 + (v - y) ** 2) / s) * np.array(c) for x, y, s, c in
                                          ((.56, .84, .012, (.5, .44, .36)), (.80, .74, .008, (.4, .35, .28)), (.56, .84, .0002, (5, 4.6, 4.0)), (.80, .74, .0001, (5, 4.6, 4.0))))
    air, seen = picture("air", dawn), picture("seen", lamps)
    board, bb = scans.scan("washed_grey_oak_veneer", .85, (.30, .33, .39), calm=-1.1, rough=(.55, 1), relief=2.6); nt = board.node_tree      # old boards, no two of one shade
    inf = nt.nodes.new("ShaderNodeObjectInfo"); mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[3].default_value, mr.inputs[4].default_value = .76, 1.14; hs = nt.nodes.new("ShaderNodeHueSaturation")
    nt.links.new(inf.outputs["Random"], mr.inputs[0]); nt.links.new(mr.outputs[0], hs.inputs["Value"]); nt.links.new(bb.inputs["Base Color"].links[0].from_socket, hs.inputs["Color"]); nt.links.new(hs.outputs[0], bb.inputs["Base Color"])
    rail = mat("rail", (.15, .17, .21), .8, .3, (2, 26, 26), .4)
    slat = mat("slat", (.50, .42, .34), .7, .28, (2.2, 40, 40), .45); post = mat("post", (.36, .30, .24), .7, .25, (40, 40, 2.4), .4)
    earth = mat("earth", (.07, .085, .055), .95, .3, (3, 3, 3), .6)
    g = [leaf(mat(f"g{i}", c, .6, .25, (3, 3, 3)), [x * 1.7 for x in c], .5) for i, c in enumerate(((.10, .155, .075), (.135, .185, .095), (.17, .19, .115)))]
    mesh("ground", [(-60, -20, 0), (60, -20, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], earth)
    x = -9.0
    while x < 95:   # the fence: boards of slightly different height, a gap between them; it goes on until the mist has it
        w = R.uniform(.135, .16); h = 2.32 + R.uniform(-.012, .012)
        box((w, .022, h), (x + w / 2, R.uniform(-.003, .003), h / 2 + .03), board, (0, R.uniform(-.003, .003), 0), .002); scans.lay(col.objects[-1], 2, (R.random() * 9, R.random() * 9)); x += w + .006
    for z in (.5, 2.0): box((104, .05, .09), (43, .04, z), rail)
    for i in range(64):   # one crate for everyone, all of one height
        cx = -4.6 + i * 1.02 + R.uniform(-.05, .05); a = R.uniform(-.07, .07); cy = -.36 + R.uniform(-.04, .03)
        L, D, T = .62, .40, .44; c, s = math.cos(a), math.sin(a)
        put = lambda sz, lo, m: box(sz, (cx + lo[0] * c - lo[1] * s, cy + lo[0] * s + lo[1] * c, lo[2]), m, (0, 0, a), .003)
        for k in range(4): put((L, .092, .018), (0, -D / 2 + .046 + k * (D - .092) / 3, T - .009), slat)
        for sx in (-1, 1):
            for sy in (-1, 1): put((.036, .036, T - .02), (sx * (L / 2 - .03), sy * (D / 2 - .03), (T - .02) / 2), post)
        for k in range(3):
            put((L, .015, .092), (0, -D / 2 + .004, .08 + k * .135), slat); put((L, .015, .092), (0, D / 2 - .004, .08 + k * .135), slat)
            for sx in (-1, 1):
                o = put((D, .015, .092), (sx * (L / 2 - .004), 0, .08 + k * .135), slat); o.rotation_euler[2] = a + math.pi / 2
    tufts = [tuft(g[i % 3], 30, .20 + .03 * i, .13, i) for i in range(7)]
    strew(tufts, 9500, lambda: ((x := -5 + 22 * R.random() ** 1.6), -.64 - (1.2 + .22 * (x + 5)) * R.random() ** 1.1, 0), (.5, 1.05))
    strew(tufts, 1300, lambda: (R.uniform(-5, 14), R.uniform(-.64, -.04), 0), (.3, .62))
    camera("-4.3,-2.35,.72", "1.0,-.1,1.12", 30, 5.6, "-1.9,-.5,.4")
    # the floodlights stand on masts, far out in the mist, each just where the sky glows
    steel = mat("mast", (.10, .11, .13), .5); lamp = bpy.data.materials.new("lamp"); lamp.use_nodes = True; nt = lamp.node_tree; nt.nodes.remove(nt.nodes["Principled BSDF"]); em = nt.nodes.new("ShaderNodeEmission"); em.inputs[0].default_value = (1, .93, .82, 1); em.inputs[1].default_value = 26
    nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs[0]); bpy.context.view_layer.update(); cam = sc.camera; hw = cam.data.sensor_width / 2 / cam.data.lens
    for wx, wy, far in ((.56, .84, 30), (.80, .74, 36)):
        d = cam.matrix_world.to_3x3() @ Vector(((wx - .5) * 2 * hw, (wy - .5) * 2 * hw * H / W, -1)); p = cam.matrix_world.translation + d * far; f = (cam.matrix_world.translation - p); f.z = 0; f.normalize(); s_ = Vector((-f.y, f.x, 0)); yaw = math.atan2(s_.y, s_.x)
        rod((p.x, p.y, 0), (p.x, p.y, p.z + .35), .16, steel, r2=.09)
        for r_ in (-.34, .34): box((2.1, .07, .07), (p.x, p.y, p.z + r_), steel, (0, 0, yaw))
        for a_ in (-.8, 0, .8):
            for r_ in (-.34, .34):
                c = p + s_ * a_ + Vector((0, 0, r_)) + f * .16; box((.56, .24, .46), c - f * .05, steel, (0, 0, yaw)); box((.44, .02, .34), c + f * .08, lamp, (0, 0, yaw))
    sky(num("SKY", .8), (.66, .76, 1.0), seen); mist(air, 32, 3, .35)
    sun(num("SUN", 4.4), (-.62, -.55, .30), (1, .74, .54), 3)


def walls(cols, rows, seed, gaps):
    """a maze as the set of wall pieces ((x0,y0),(x1,y1)) in cell units, grown by a random walk; `gaps` are left open"""
    r = random.Random(seed); seen = {(0, 0)}; st = [(0, 0)]; open_ = set()
    while st:
        x, y = st[-1]; nb = [(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + a < cols and 0 <= y + b < rows and (x + a, y + b) not in seen]
        if not nb: st.pop(); continue
        q = r.choice(nb); open_.add(frozenset(((x, y), q))); seen.add(q); st.append(q)
    out = []
    for x in range(cols + 1):
        for y in range(rows + 1):
            if x < cols and not (0 < y < rows and frozenset(((x, y - 1), (x, y))) in open_) and ("h", x, y) not in gaps: out.append(((x, y), (x + 1, y)))
            if y < rows and not (0 < x < cols and frozenset(((x - 1, y), (x, y))) in open_) and ("v", x, y) not in gaps: out.append(((x, y), (x, y + 1)))
    return out


def maze():
    air = picture("air", lambda u, v: np.array([.70, .69, .78]) * (1 - v) + np.array([.66, .73, .90]) * v
                  + np.exp(-(((u - .78) * 2.4) ** 2 + (v - .93) ** 2) / .16) * np.array([.44, .29, .20]))
    core = mat("core", (.018, .032, .020), .95); gravel = mat("gravel", (.50, .47, .44), .95, .16, (9, 9, 9), .7); lawn = mat("lawn", (.10, .16, .07), .95, .25, (1.2, 1.2, 1.2), .5)
    g = [leaf(mat(f"l{i}", c, .5), [x * 1.9 for x in c], .4) for i, c in enumerate(((.040, .088, .036), (.055, .108, .044), (.078, .128, .052)))]
    sprigs = []
    for i in range(6):   # a sprig of small box leaves
        r = random.Random(i); V, F = [], []
        for _ in range(20):
            c = Vector((r.gauss(0, .055), r.gauss(0, .055), r.gauss(0, .05))); n = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(.5, 1))).normalized()
            t = n.orthogonal().normalized(); b = n.cross(t); l, w = r.uniform(.026, .042), r.uniform(.013, .020); k = len(V)
            V += [c - t * l, c - b * w + n * .003, c + t * l, c + b * w + n * .003]; F.append((k, k + 1, k + 2, k + 3))
        o = mesh("sprig", V, F, g[i % 3]); col.objects.unlink(o); sprigs.append(o.data)
    mesh("lawn", [(-200, -40, 0), (200, -40, 0), (200, 400, 0), (-200, 400, 0)], [(0, 1, 2, 3)], lawn)
    def grow(pieces, ox, oy, cell, thick, tall, near):
        """hedges: a dark core, and sprigs all over the faces the camera can tell apart"""
        for (x0, y0), (x1, y1) in pieces:
            ax, ay, bx, by = ox + x0 * cell, oy + y0 * cell, ox + x1 * cell, oy + y1 * cell
            lx, ly = abs(bx - ax) + thick, abs(by - ay) + thick; cx, cy = (ax + bx) / 2, (ay + by) / 2
            box((lx - .08, ly - .08, tall - .04), (cx, cy, tall / 2 - .02), core)
            d = max(3, math.hypot(cx - CX, cy - CY)); size = min(3.4, max(1.15, d / 11)); dens = near * 150 / size ** 2
            for area_, face in ((lx * ly, "t"), (lx * tall, "f"), (ly * tall, "l"), (ly * tall, "r")):
                if (face == "l" and cx < CX) or (face == "r" and cx > CX): continue
                for _ in range(int(area_ * dens * (1.5 if face == "t" else 1))):
                    u, v = R.uniform(-.5, .5), R.random(); j = R.gauss(0, .022)
                    p = {"t": (cx + u * lx, cy + (v - .5) * ly, tall + j), "f": (cx + u * lx, cy - ly / 2 + j, .03 + v * (tall - .03)),
                         "l": (cx - lx / 2 + j, cy + u * ly, .03 + v * (tall - .03)), "r": (cx + lx / 2 + j, cy + u * ly, .03 + v * (tall - .03))}[face]
                    o = bpy.data.objects.new("i", R.choice(sprigs)); col.objects.link(o); o.location = p; o.rotation_euler = (R.random() * 6.28, R.random() * 6.28, R.random() * 6.28)
                    s = size * R.uniform(.8, 1.35); o.scale = (s, s, s)
    CX, CY = vec("CAM", "-1.6,-9.2,6.6")[:2]
    c1, n1, m1 = 1.55, 9, 4; x1 = -n1 * c1 / 2; exit1 = 5
    mesh("g1", [(x1, 0, .01), (-x1, 0, .01), (-x1, m1 * c1, .01), (x1, m1 * c1, .01)], [(0, 1, 2, 3)], gravel)
    grow(walls(n1, m1, 11, {("h", 2, 0), ("h", exit1, m1)}), x1, 0, c1, .46, 1.15, 1.0)
    gx = x1 + (exit1 + .5) * c1; y2 = m1 * c1 + 4.2; c2, n2, m2 = 2.3, 26, 20; x2 = gx - 12.5 * c2
    mesh("path", [(gx - .62, m1 * c1 - .6, .012), (gx + .62, m1 * c1 - .6, .012), (gx + .62, y2 + .6, .012), (gx - .62, y2 + .6, .012)], [(0, 1, 2, 3)], gravel)
    mesh("g2", [(x2, y2, .01), (x2 + n2 * c2, y2, .01), (x2 + n2 * c2, y2 + m2 * c2, .01), (x2, y2 + m2 * c2, .01)], [(0, 1, 2, 3)], gravel)
    grow(walls(n2, m2, 4, {("h", 12, 0)}), x2, y2, c2, .7, 1.9, 1.0)
    sky(num("SKY", 1.0), (.66, .76, 1.0), air); mist(air, 62, 9, .7)
    sun(num("SUN", 5.5), (.80, .22, .42), (1, .80, .60), 2)
    camera("-1.6,-9.2,6.6", "1.0,7.5,0.2", 32, 11, "0,2,1")


def hand(d, text, x, y, h, ink, r):
    """digits in one stroke each, as someone writes them on a door frame"""
    P = {"0": [[(.5, 0), (.12, .3), (.12, .75), (.45, 1), (.82, .7), (.8, .25), (.45, 0)]], "1": [[(.3, .22), (.55, 0), (.5, 1)]],
         "2": [[(.12, .22), (.45, 0), (.8, .25), (.45, .62), (.1, 1), (.9, .96)]], "3": [[(.15, .1), (.6, 0), (.75, .25), (.4, .46), (.8, .68), (.5, 1), (.1, .9)]],
         "4": [[(.55, 0), (.1, .62), (.9, .58)], [(.68, .35), (.6, 1)]], "5": [[(.8, 0), (.3, .02), (.22, .42), (.65, .42), (.78, .72), (.45, 1), (.1, .9)]],
         "6": [[(.65, 0), (.22, .45), (.2, .85), (.55, 1), (.78, .72), (.5, .52), (.2, .72)]], "7": [[(.1, .04), (.85, 0), (.4, 1)]],
         "8": [[(.7, .15), (.4, 0), (.22, .24), (.7, .62), (.55, 1), (.2, .85), (.5, .45), (.7, .15)]], "9": [[(.75, .2), (.4, 0), (.2, .3), (.5, .48), (.75, .2), (.7, .6), (.5, 1)]]}
    for ch in text:
        for s in P[ch]:
            q = [(x + (a + r.gauss(0, .025) - .12 * b) * h * .62, y + (b + r.gauss(0, .02)) * h) for a, b in s]; c = []
            for i in range(len(q) - 1):   # through the points, smoothly
                p0, p1, p2, p3 = q[max(i - 1, 0)], q[i], q[i + 1], q[min(i + 2, len(q) - 1)]
                for t in (k / 10 for k in range(11)):
                    c.append(tuple(.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
            d.line(c, fill=ink, width=max(4, int(h * .085)), joint="curve")
        x += h * .66
    return x


def marks():
    from PIL import Image, ImageDraw, ImageFilter
    # the face of the frame: 9 cm wide, 130 cm tall, 40 px to the centimetre
    PX = 40; W_, H_ = 9 * PX, 130 * PX; r = random.Random(8); im = Image.new("L", (W_, H_), 0); d = ImageDraw.Draw(im)
    for i, cm in enumerate((52, 61, 68, 76, 79, 87, 94, 99, 108, 112)):
        y = H_ - cm * PX; x0 = r.randint(6, 40); x1 = x0 + int(r.uniform(2.6, 3.6) * PX)
        for k in range(2): d.line([(x0 + r.randint(-6, 6), y + r.randint(-3, 3)), (x1 + r.randint(-6, 6), y + r.randint(-4, 4))], fill=235, width=7)
        hand(d, str(cm + 40), x1 + 26, y - int(1.0 * PX), int(1.7 * PX), 240, r)
    grain = Image.effect_noise((W_, H_), 90).filter(ImageFilter.GaussianBlur(.8)); a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255 * np.clip((np.asarray(grain, np.float32) - 60) / 60, .45, 1) * 1.12
    f = TMP + "/marks.png"; Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f)
    paint = mat("paint", (.80, .82, .87), .34, .02, (5, 5, 1.4), .05); face = mat("face", (.80, .82, .87), .36, .02, (5, 5, 1.4), .05)
    nt = face.node_tree; b = nt.nodes["Principled BSDF"]; src = b.inputs["Base Color"].links[0].from_socket
    ti = nt.nodes.new("ShaderNodeTexImage"); ti.image = bpy.data.images.load(f); ti.image.colorspace_settings.name = "Non-Color"; ti.extension = "CLIP"
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.inputs[7].default_value = (.03, .032, .04, 1)
    uv = nt.nodes.new("ShaderNodeUVMap"); nt.links.new(uv.outputs[0], ti.inputs[0]); nt.links.new(ti.outputs[0], mx.inputs[0]); nt.links.new(src, mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs["Base Color"])
    wall = mat("wall", (.50, .57, .74), .9, .03, (3, 3, 3), .12); floor = mat("floor", (.42, .31, .22), .42, .24, (1.2, 14, 14), .1); room = mat("room", (.66, .70, .80), .9)
    top = 2.1
    # the frame's front: a flat face with a bead along both edges, the casing's side, the lining of the opening
    o = mesh("face", [(-.045, 0, 0), (.045, 0, 0), (.045, 0, 1.3), (-.045, 0, 1.3)], [(0, 1, 2, 3)], face); ul = o.data.uv_layers.new(name="UVMap")
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): ul.data[i].uv = c
    box((.09, .02, top), (0, .0102, top / 2), paint)
    for x, rr in ((-.053, .0095), (.052, .0075)): rod((x, .004, 0), (x, .004, top), rr, paint, 24)
    box((.018, .034, top), (-.071, .007, top / 2), paint, bevel=.003); box((.13, .16, top), (.0, .105, top / 2), paint, bevel=.004); box((.014, .05, top), (.071, .105, top / 2), paint, bevel=.003)
    box((3, .12, 2.6), (-1.575, .085, 1.3), wall); box((3.4, .024, .12), (-1.78, .012, .06), paint, bevel=.004)
    mesh("floor", [(-4, -3, 0), (6, -3, 0), (6, 7, 0), (-4, 7, 0)], [(0, 1, 2, 3)], floor)
    # the room beyond, out of focus: a window, a chair against the light, the far wall
    box((1.35, .1, .8), (2.175, 4.6, .4), room); box((5.3, .1, 3), (-1.15, 4.6, 1.5), room); box((4, .1, 3), (4.85, 4.6, 1.5), room); box((1.35, .1, .8), (2.175, 4.6, 2.6), room); box((.1, 6, 3), (3.4, 2, 1.5), room)
    for x in (1.5, 2.17, 2.85): box((.05, .06, 1.5), (x, 4.55, 1.5), paint)
    box((1.4, .06, .05), (2.17, 4.55, 1.5), paint); area((2.17, 4.9, 1.5), (1.2, 0, .9), 1.3, 1.5, num("WIN", 160), (1, .93, .86))
    mesh("out", [(1, 5.4, .2), (3.6, 5.4, .2), (3.6, 5.4, 2.8), (1, 5.4, 2.8)], [(0, 1, 2, 3)], None).data.materials.append(glowing((1, .95, .92), num("OUT", 2.6)))
    chair = mat("chair", (.20, .22, .30), .5)
    for x in (1.15, 1.55):
        for y in (3.0, 3.42): box((.035, .035, .45 if y < 3.2 else .95), (x, y, .225 if y < 3.2 else .475), chair)
    box((.45, .46, .03), (1.35, 3.21, .46), chair)
    for z in (.66, .78, .90): box((.40, .02, .05), (1.35, 3.42, z), chair)
    sky(num("SKY", .42), (.70, .78, 1.0)); area((-1.9, -1.5, 1.5), (0, 0, .95), .9, 1.3, num("KEY", 34), (1, .94, .88))
    camera("-.10,-.80,.90", ".125,.0,.875", 40, 2.8, "0,0,.9")


def glowing(rgb, power):
    m = bpy.data.materials.new("glow"); m.use_nodes = True; nt = m.node_tree; nt.nodes.remove(nt.nodes["Principled BSDF"])
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = power; nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs[0]); return m


def city():
    """buildings of folded paper with windows really cut out, so the sun goes through them"""
    tones = [leaf(mat(f"p{i}", c, .85, .03, (30, 30, 30), .10), c, .28) for i, c in enumerate(((.86, .87, .90), (.84, .86, .91), (.80, .84, .92), (.90, .86, .85), (.62, .71, .88), (.90, .78, .73)))]
    pick = lambda: tones[R.choices(range(6), (7, 6, 4, 3, 1.5, 1.1))[0]]
    def panel(w, h, cols, rows, door=False):
        """a wall with holes: the quads of a grid, without the windows"""
        V, F = [], []; mx = w / (cols * 2 + 1) if cols else w; mz = h / (rows * 2 + 1.6) if rows else h
        xs = [0] + [mx * k for k in range(1, cols * 2 + 1)] + [w]; zs = [0] + [mz * (k + .4) for k in range(1, rows * 2 + 1)] + [h]
        for j, z in enumerate(zs):
            for x in xs: V.append((x - w / 2, 0, z))
        n = len(xs)
        for j in range(len(zs) - 1):
            for i in range(n - 1):
                if i % 2 == 1 and j % 2 == 1: continue
                F.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i))
        return V, F
    def solid(V, F, m, loc, rot, t=.0007):
        o = mesh("paper", V, F, m, loc, rot); s = o.modifiers.new("s", "SOLIDIFY"); s.thickness = t; s.offset = 0; return o
    def house(x, y, w, d, h, a, m, roof):
        c, s = math.cos(a), math.sin(a); win = R.uniform(.011, .016)
        for k, (ww, off) in enumerate(((w, d / 2), (d, w / 2), (w, d / 2), (d, w / 2))):
            ang = a + k * math.pi / 2; nx, ny = math.sin(ang), -math.cos(ang)
            V, F = panel(ww, h, max(1, int(ww / win / 1.6)), max(1, int(h / win / 1.55))); solid(V, F, m, (x + nx * off, y + ny * off, 0), (0, 0, ang))
        e = .002
        if roof == "gable":
            r = d * R.uniform(.35, .55); P = [(-w / 2 - e, -d / 2 - e * 2, h - e), (w / 2 + e, -d / 2 - e * 2, h - e), (w / 2 + e, 0, h + r), (-w / 2 - e, 0, h + r), (w / 2 + e, d / 2 + e * 2, h - e), (-w / 2 - e, d / 2 + e * 2, h - e)]
            solid(P, [(0, 1, 2, 3), (3, 2, 4, 5)], pick(), (x, y, 0), (0, 0, a))
            solid([(-w / 2, -d / 2, h), (-w / 2, d / 2, h), (-w / 2, 0, h + r), (w / 2, -d / 2, h), (w / 2, d / 2, h), (w / 2, 0, h + r)], [(0, 1, 2), (3, 5, 4)], m, (x, y, 0), (0, 0, a))
        elif roof == "flat":
            solid([(-w / 2, -d / 2, h - .004), (w / 2, -d / 2, h - .004), (w / 2, d / 2, h - .004), (-w / 2, d / 2, h - .004)], [(0, 1, 2, 3)], m, (x, y, 0), (0, 0, a))
        else:
            r = w * R.uniform(.7, 1.5); solid([(-w / 2 - e, -d / 2 - e, h), (w / 2 + e, -d / 2 - e, h), (w / 2 + e, d / 2 + e, h), (-w / 2 - e, d / 2 + e, h), (0, 0, h + r)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], pick(), (x, y, 0), (0, 0, a))
    table = mat("table", (.52, .47, .44), .5, .16, (1.4, 22, 22), .08); mesh("table", [(-4, -2, 0), (4, -2, 0), (4, 1.5, 0), (-4, 1.5, 0)], [(0, 1, 2, 3)], table)
    # the room behind, a long way out of focus
    wall = mat("wall", (.60, .67, .84), .95); mesh("wall", [(-6, 3, -1), (6, 3, -1), (6, 3, 4), (-6, 3, 4)], [(0, 1, 2, 3)], wall); area((-1.6, 1.6, .9), (.6, 3, .5), .7, 1.4, num("BACK", 26), (1, .84, .74))
    base = mat("base", (.82, .84, .89), .9, .02, (12, 12, 12), .06); box((1.5, .74, .003), (.02, .34, .0015), base)
    # streets: rows of plots with a square left open, one plot still only drawn
    used = []
    y = .06
    while y < .70:
        x = -.68; dep = R.uniform(.055, .085)
        while x < .72:
            w = R.uniform(.05, .10); cx, cy = x + w / 2, y + dep / 2; tall = .055 + .15 * math.exp(-((cx - .18) ** 2 / .05 + (cy - .45) ** 2 / .035)) * R.uniform(.7, 1.3) + R.uniform(0, .035)
            if not ((cx + .27) ** 2 / .016 + (cy - .20) ** 2 / .009 < 1) and not (cx > .40 and cy < .15):
                house(cx, cy, w * .92, dep * .94, tall, R.uniform(-.05, .05), pick(), R.choices(("gable", "flat", "spire"), (6, 3, .8))[0])
            x += w + (R.uniform(.004, .01) if R.random() < .72 else R.uniform(.026, .04))
        y += dep + R.uniform(.030, .045)
    # in the square: a tower wound from one strip, and small trees of folded paper
    V, F = [], []; n = 150
    for i in range(n + 1):
        t = i / n; a = t * 2 * math.pi * 4.6; rr = .040 * (1 - t) ** .8 + .004; z = .004 + t * .235
        V += [(rr * math.cos(a), rr * math.sin(a), z), ((rr * .985) * math.cos(a), (rr * .985) * math.sin(a), z + .027)]
    F = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]; o = solid(V, F, tones[5], (-.27, .20, .003), (0, 0, 0)); o.data.polygons.foreach_set("use_smooth", [True] * n)
    for k in range(16):
        a = k * .3927 + R.uniform(-.1, .1); rr = R.uniform(.075, .098); tx, ty = -.27 + rr * 1.25 * math.cos(a), .20 + rr * .8 * math.sin(a); hh = R.uniform(.026, .044)
        rod((tx, ty, .003), (tx, ty, .012), .0012, tones[0], 8); m = tones[4] if R.random() < .5 else tones[2]
        for q in range(4):
            an = q * math.pi / 4 + k; ca, sa = math.cos(an) * hh * .34, math.sin(an) * hh * .34; solid([(tx - ca, ty - sa, .009), (tx + ca, ty + sa, .009), (tx, ty, .009 + hh)], [(0, 1, 2)], m, (0, 0, 0), (0, 0, 0), .0004)
    # the corner still being built: a flat wall with its windows cut, the cut-out panes, a knife, a pencil
    V, F = panel(.13, .16, 5, 7); o = solid(V, F, tones[0], (.235, -.045, .0046), (-math.pi / 2, 0, .22)); 
    for _ in range(34):
        s = R.uniform(.006, .010); mesh("pane", [(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [(0, 1, 2, 3)], pick(), (.19 + R.gauss(0, .08), -.115 + R.gauss(0, .022), .0045 + R.uniform(0, .003)), (R.uniform(-.25, .25), R.uniform(-.25, .25), R.random() * 3))
    steel = mat("steel", (.62, .65, .72), .28, Metallic=1.0); grip = mat("grip", (.10, .12, .20), .45); lead = mat("lead", (.05, .05, .06), .5); cedar = mat("cedar", (.62, .42, .27), .6); blue = mat("lacquer", (.09, .15, .38), .3)
    p, q = Vector((.335, -.125, .0052)), Vector((.465, -.085, .0052)); t = (q - p).normalized(); rod(p, q, .0046, steel, 28); rod(p + t * .03, p + t * .085, .0052, grip, 28)
    k = p; n = Vector((-t.y, t.x, 0)); mesh("blade", [k - n * .0035, k + n * .0035, k - t * .022 + n * .0035, k - t * .034 - n * .0035], [(0, 1, 2, 3)], steel).modifiers.new("s", "SOLIDIFY").thickness = .0005
    p, q = Vector((-.16, -.125, .0036)), Vector((.012, -.10, .0036)); t = (q - p).normalized(); rod(p, q, .0036, blue, 6); rod(p, p - t * .016, .0036, cedar, 20, .0010); rod(p - t * .016, p - t * .021, .0010, lead, 12, .0002)
    sky(num("SKY", .34), (.62, .72, 1.0)); sun(num("SUN", 5.2), (-.88, -.16, .36), (1, .80, .63), 1.0); area((.3, -1.6, 1.4), (0, .2, 0), 1.6, .8, num("FILL", 6), (.80, .87, 1))
    camera("-.02,-.82,.24", ".02,.16,.068", 40, 4.0, "-.10,.12,.06")


{"fence": fence, "maze": maze, "marks": marks, "city": city}[SCENE]()
sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 8; cy.sample_clamp_indirect = 6; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.exposure = num("EXPO", 0); sc.render.image_settings.file_format = "PNG"
try: sc.view_settings.look = E("LOOK", "AgX - Medium High Contrast")
except TypeError: pass
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
