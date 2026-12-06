# Teachometry Archive: the physical parts of the home page, in the same light as the cover
# (render/cores.py). The shelf is one long board with a book for each record; the strata are a
# cross-section of rock, one layer for each month, that the page descends through.
#
# usage: bvenv/bin/python archive_parts.py OUT_DIR SPP [part ...]
#   parts: plank (the shelf board), spine (six bookcloth spines),
#          layer (eight rock faces, one per month, oldest first)
# Writes PNGs (64 samples were used); each is saved as WebP under the same name in
# assets/archive/parts/. A new month takes the next rock: an existing month never changes its rock.
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector, noise

OUT, SPP = sys.argv[1], int(sys.argv[2])
PARTS = sys.argv[3:] or ["plank", "spine", "layer"]
os.makedirs(OUT, exist_ok=True)


def fresh(w, h, transparent):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = SPP
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.view_settings.view_transform = "AgX"
    try:
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    world = bpy.data.worlds.new("w"); world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.62, 0.66, 0.78, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.18
    sc.world = world
    return sc


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def node_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    return m, nt, b


def coords(nt, scale=1.0, offset=(0, 0, 0), rot=(0, 0, 0)):
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    mp.inputs["Location"].default_value = offset
    mp.inputs["Rotation"].default_value = rot
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def ramp(nt, stops, constant=False):
    r = nt.nodes.new("ShaderNodeValToRGB"); el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1)
    el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]:
        e = el.new(p); e.color = (*c, 1)
    if constant:
        r.color_ramp.interpolation = "CONSTANT"
    return r


def bump(nt, b, height_socket, strength):
    bu = nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = strength
    bu.inputs["Distance"].default_value = 0.002
    nt.links.new(height_socket, bu.inputs["Height"]); nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])


def wood_mat(name, tint=(1, 1, 1), grain_axis="X", offset=(0, 0, 0)):
    m, nt, b = node_mat(name)
    v = coords(nt, 1.0, offset)
    wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "X"
    wv.inputs["Scale"].default_value = 9.0; wv.inputs["Distortion"].default_value = 6.0
    wv.inputs["Detail"].default_value = 3.0; wv.inputs["Detail Scale"].default_value = 1.2
    mp2 = nt.nodes.new("ShaderNodeMapping")
    # the grain runs along the board: stretch the bands along that axis
    mp2.inputs["Scale"].default_value = (0.25, 6.0, 6.0) if grain_axis == "X" else (6.0, 0.25, 6.0)
    if grain_axis == "Y":
        mp2.inputs["Rotation"].default_value = (0, 0, math.pi / 2)
        mp2.inputs["Scale"].default_value = (0.25, 6.0, 6.0)
    nt.links.new(v, mp2.inputs["Vector"]); nt.links.new(mp2.outputs["Vector"], wv.inputs["Vector"])
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 40; nz.inputs["Detail"].default_value = 6
    nt.links.new(v, nz.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMath"); mix.operation = "MULTIPLY_ADD"
    nt.links.new(wv.outputs["Fac"], mix.inputs[0]); mix.inputs[1].default_value = 0.75
    nt.links.new(nz.outputs["Fac"], mix.inputs[2])
    c = [(0.0, (0.42 * tint[0], 0.31 * tint[1], 0.20 * tint[2])), (0.55, (0.56 * tint[0], 0.44 * tint[1], 0.31 * tint[2])), (1.0, (0.64 * tint[0], 0.53 * tint[1], 0.39 * tint[2]))]
    r = ramp(nt, c); nt.links.new(mix.outputs[0], r.inputs["Fac"]); nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.72
    bump(nt, b, mix.outputs[0], 0.08)
    return m


def box_obj(name, size, loc, mat, bevel=0.0015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bv = ob.modifiers.new("bv", "BEVEL"); bv.width = bevel; bv.segments = 2
    ob.data.materials.append(mat)
    return ob


def area(name, size, energy, color, loc, rot, size_y=None):
    l = bpy.data.lights.new(name, "AREA"); l.size = size; l.energy = energy; l.color = color
    if size_y:
        l.shape = "RECTANGLE"; l.size_y = size_y
    o = link(bpy.data.objects.new(name, l)); o.location = loc; o.rotation_euler = rot
    return o


def window_light(scale=1.0):
    # the cover's light: a high north window on the left, a pale warm bounce on the right
    area("window", 3.2, 190 * scale, (0.90, 0.94, 1.0), (-1.4, 0.9, 1.9), (math.radians(38), math.radians(-30), math.radians(-35)), 0.9)
    area("bounce", 2.0, 18 * scale, (1.0, 0.93, 0.90), (1.6, -1.2, 0.8), (math.radians(70), 0, math.radians(55)))


def ortho_cam(loc, target, scale, up_y=True):
    cd = bpy.data.cameras.new("cam"); cd.type = "ORTHO"; cd.ortho_scale = scale
    cam = link(bpy.data.objects.new("cam", cd)); bpy.context.scene.camera = cam
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y" if up_y else "Z").to_euler()
    return cam


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("wrote", path)


# ---------------------------------------------------------------- plank: a shelf board
def plank():
    W, H = 2400, 96
    fresh(W, H, True)
    wood = wood_mat("pine", (0.98, 0.97, 0.96))
    L, D, T = 2.2, 0.26, 0.026
    box_obj("board", (L, D, T), (0, D / 2, -T / 2), wood, 0.002)
    window_light(1.0)
    # straight on, a little above: the front edge and a sliver of the top
    el = math.radians(9)
    t = Vector((0, 0.048, 0))   # the middle of what shows: the front edge and the top's sliver
    ortho_cam(t + Vector((0, -2.0 * math.cos(el), 2.0 * math.sin(el))), t, 2.0, up_y=False)
    render(os.path.join(OUT, "plank.png"))


# ---------------------------------------------------------------- books: cloth spines, seen straight on
# muted bookcloths; the page sets each record's title on its spine as text
CLOTHS = {
    "quartz": (0.150, 0.095, 0.065),    # the Archive's smoky quartz, as cloth
    "charcoal": (0.045, 0.046, 0.052),
    "moss": (0.060, 0.085, 0.066),
    "slate": (0.150, 0.175, 0.225),
    "oat": (0.520, 0.470, 0.390),
    "oxblood": (0.175, 0.050, 0.045),
}


def cloth_mat(col):
    m, nt, b = node_mat("cloth")
    v = coords(nt, 1.0)
    # a fine linen weave: two crossing band textures, plus slow blotches of wear
    weave = []
    for axis in ("X", "Z"):
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = axis
        wv.inputs["Scale"].default_value = 900; wv.inputs["Distortion"].default_value = 1.2; wv.inputs["Detail"].default_value = 1
        nt.links.new(v, wv.inputs["Vector"]); weave.append(wv.outputs["Fac"])
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
    nt.links.new(weave[0], mul.inputs[0]); nt.links.new(weave[1], mul.inputs[1])
    wear = nt.nodes.new("ShaderNodeTexNoise"); wear.inputs["Scale"].default_value = 18; wear.inputs["Detail"].default_value = 6
    nt.links.new(v, wear.inputs["Vector"])
    r = ramp(nt, [(0.0, tuple(c * 0.78 for c in col)), (0.5, col), (1.0, tuple(min(1, c * 1.22 + 0.01) for c in col))])
    nt.links.new(wear.outputs["Fac"], r.inputs["Fac"])
    nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.88
    try:
        b.inputs["Sheen Weight"].default_value = 0.4
    except KeyError:
        pass
    bump(nt, b, mul.outputs[0], 0.25)
    return m


def spine(name):
    W, H = 200, 1000
    fresh(W, H, False)
    cloth = cloth_mat(CLOTHS[name])
    T, Hb = 0.036, 0.18     # spine width and book height, metres
    # a rounded spine: a flattened cylinder across the book's thickness
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=T / 2, depth=Hb, location=(0, 0, 0))
    ob = bpy.context.active_object; ob.scale = (1, 0.34, 1)
    bpy.ops.object.transform_apply(scale=True)
    for p in ob.data.polygons: p.use_smooth = True
    ob.data.materials.append(cloth)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.03, 0))
    body = bpy.context.active_object; body.scale = (T, 0.06, Hb); body.data.materials.append(cloth)
    # two raised bands near the head and the tail
    for z in (Hb / 2 - 0.016, -Hb / 2 + 0.016):
        bpy.ops.mesh.primitive_torus_add(major_radius=T / 2, minor_radius=0.0011, location=(0, 0, z))
        band = bpy.context.active_object; band.scale = (1, 0.36, 1)
        for p in band.data.polygons: p.use_smooth = True
        band.data.materials.append(cloth)
    area("key", 0.6, 5.5, (1.0, 0.97, 0.93), (-0.35, -0.5, 0.25), (math.radians(70), 0, math.radians(-35)))
    area("fill", 0.8, 1.4, (0.88, 0.92, 1.0), (0.4, -0.5, 0.0), (math.radians(90), 0, math.radians(40)))
    w = bpy.data.worlds["w"]; w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.06
    ortho_cam((0, -1.0, 0), (0, 0, 0), Hb, up_y=False)
    bpy.context.scene.camera.data.ortho_scale = Hb   # the frame is exactly the book's height
    bpy.context.scene.render.resolution_x = W
    render(os.path.join(OUT, f"spine-{name}.png"))

# ---------------------------------------------------------------- strata: a month's layer, cut through
# eight sedimentary rocks, oldest first, the order they would be laid down in; a month keeps its rock
ROCKS = ["sand", "shale", "lime", "red", "pebble", "coal", "ochre", "marl"]


def layer_mat(kind, seed):
    m, nt, b = node_mat("rock_" + kind)
    v = coords(nt, 1.0, (seed * 3.7, seed * 1.9, seed * 2.3))

    def vec(sx, sz):
        # sediment lies flat: stretch a texture along the face (X) so its features run as beds
        mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (sx, sz, sz)
        nt.links.new(v, mp.inputs["Vector"])
        return mp.outputs["Vector"]

    def tex(node, scale, sx=1.0, sz=1.0, **kw):
        t = nt.nodes.new(node)
        for key, val in kw.items():
            setattr(t, key, val)
        if "Scale" in t.inputs:
            t.inputs["Scale"].default_value = scale
        nt.links.new(vec(sx, sz) if (sx, sz) != (1.0, 1.0) else v, t.inputs["Vector"])
        return t

    def beds(scale, stretch=6.0, detail=6, rough=0.55, dist=0.0):
        t = tex("ShaderNodeTexNoise", scale, 1.0 / stretch, 1.0); t.inputs["Detail"].default_value = detail
        t.inputs["Roughness"].default_value = rough; t.inputs["Distortion"].default_value = dist
        return t.outputs["Fac"]

    def math_op(op, a, b_):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = op
        for i, x in enumerate((a, b_)):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                nt.links.new(x, n.inputs[i])
        return n.outputs[0]

    def blend(a, k, c):
        return math_op("ADD", math_op("MULTIPLY", a, k), math_op("MULTIPLY", c, 1 - k))

    def mix_rgb(mode, a, b_, fac=1.0):
        n = nt.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = mode
        if isinstance(fac, (int, float)):
            n.inputs["Factor"].default_value = fac
        else:
            nt.links.new(fac, n.inputs["Factor"])
        nt.links.new(a, n.inputs[6]); nt.links.new(b_, n.inputs[7])
        return n.outputs[2]

    def colour(fac, stops, constant=False):
        r = ramp(nt, stops, constant); nt.links.new(fac, r.inputs["Fac"])
        return r.outputs["Color"]

    def step(fac, at, soft=0.02):   # 1 below `at`, 0 above, as a factor
        r = ramp(nt, [(0.0, (1, 1, 1)), (max(0.0, at - soft), (1, 1, 1)), (at, (0, 0, 0)), (1.0, (0, 0, 0))])
        nt.links.new(fac, r.inputs["Fac"])
        return r.outputs["Color"]

    grain = beds(380, 1.0, 2)                    # sand-sized grain
    chips = beds(32, 1.4, 8, 0.6)                # the broken surface of the cut
    if kind == "sand":       # buff sandstone: flat beds, faint cross-bedded sets
        cross = tex("ShaderNodeTexWave", 16, wave_type="BANDS", bands_direction="DIAGONAL")
        cross.inputs["Distortion"].default_value = 2.0; cross.inputs["Detail"].default_value = 2
        h = blend(beds(4, 7, 6, 0.6), 0.75, cross.outputs["Fac"])
        c = colour(h, [(0.0, (0.48, 0.38, 0.26)), (0.5, (0.62, 0.51, 0.36)), (1.0, (0.71, 0.61, 0.46))])
        rough, hb = 0.92, blend(chips, 0.7, grain)
    elif kind == "shale":    # dark grey shale, thin laminae that split
        lam = beds(26, 14, 4, 0.5)
        c = colour(blend(lam, 0.75, beds(5, 4)), [(0.0, (0.075, 0.08, 0.09)), (0.45, (0.14, 0.145, 0.16)), (0.75, (0.21, 0.215, 0.23)), (1.0, (0.12, 0.125, 0.14))])
        rough, hb = 0.64, blend(lam, 0.6, chips)
    elif kind == "lime":     # pale limestone in thick beds with dark partings and shell fragments
        part = tex("ShaderNodeTexWave", 1.3, wave_type="BANDS", bands_direction="Z")
        part.inputs["Distortion"].default_value = 4.0; part.inputs["Detail"].default_value = 3; part.inputs["Detail Scale"].default_value = 1.5
        planes = colour(part.outputs["Fac"], [(0.0, (0.66, 0.64, 0.60)), (0.018, (0.80, 0.78, 0.74)), (0.04, (1, 1, 1)), (1.0, (1, 1, 1))])
        shells = tex("ShaderNodeTexVoronoi", 55, 0.45, 1.0)
        base = colour(beds(5, 3), [(0.0, (0.54, 0.53, 0.48)), (0.5, (0.65, 0.64, 0.58)), (1.0, (0.71, 0.70, 0.64))])
        c = mix_rgb("MIX", mix_rgb("MULTIPLY", base, planes), colour(grain, [(0.0, (0.80, 0.79, 0.74)), (1.0, (0.86, 0.85, 0.80))]), step(shells.outputs["Distance"], 0.11))
        rough, hb = 0.86, blend(chips, 0.8, part.outputs["Fac"])
    elif kind == "red":      # red mudstone with pale green reduction spots
        spots = tex("ShaderNodeTexVoronoi", 6)
        base = colour(blend(beds(6, 6), 0.7, beds(30, 3)), [(0.0, (0.28, 0.10, 0.07)), (0.5, (0.41, 0.16, 0.11)), (1.0, (0.49, 0.22, 0.15))])
        spot = colour(spots.outputs["Distance"], [(0.0, (0.28, 0.28, 0.28)), (0.06, (0.28, 0.28, 0.28)), (0.16, (0, 0, 0)), (1.0, (0, 0, 0))])
        c = mix_rgb("MIX", base, colour(grain, [(0.0, (0.40, 0.38, 0.31)), (1.0, (0.47, 0.44, 0.36))]), spot)
        rough, hb = 0.9, chips
    elif kind == "pebble":   # conglomerate: the sandy matrix with fine gravel; layer() adds the pebbles
        pv = tex("ShaderNodeTexVoronoi", 40, 0.7, 1.0, feature="F1")
        pv.inputs["Randomness"].default_value = 0.9
        sep = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(pv.outputs["Color"], sep.inputs["Color"])
        peb = colour(sep.outputs[0], [(0.0, (0.20, 0.20, 0.21)), (0.2, (0.55, 0.53, 0.50)), (0.38, (0.36, 0.29, 0.24)), (0.55, (0.70, 0.68, 0.63)), (0.72, (0.29, 0.32, 0.30)), (0.86, (0.50, 0.40, 0.31)), (1.0, (0.62, 0.60, 0.57))], True)
        peb = mix_rgb("MULTIPLY", peb, colour(beds(40, 1.0), [(0.0, (0.82, 0.82, 0.82)), (1.0, (1.12, 1.12, 1.12))]))
        matrix = colour(grain, [(0.0, (0.34, 0.29, 0.23)), (1.0, (0.49, 0.43, 0.35))])
        c = mix_rgb("MIX", matrix, peb, step(pv.outputs["Distance"], 0.30, 0.04))
        rough, hb = 0.85, blend(chips, 0.6, grain)
    elif kind == "coal":     # black coal, bright and dull bands
        bands = beds(18, 12, 4)
        c = colour(bands, [(0.0, (0.020, 0.020, 0.022)), (0.5, (0.036, 0.036, 0.038)), (1.0, (0.028, 0.028, 0.030))])
        nt.links.new(colour(bands, [(0.0, (0.22, 0.22, 0.22)), (0.55, (0.62, 0.62, 0.62)), (1.0, (0.32, 0.32, 0.32))]), b.inputs["Roughness"])
        nt.links.new(c, b.inputs["Base Color"]); bump(nt, b, blend(chips, 0.6, bands), 0.3)
        return m
    elif kind == "ochre":    # iron-stained sandstone, rings of rust from groundwater
        rings = tex("ShaderNodeTexWave", 3.0, wave_type="RINGS")
        rings.inputs["Distortion"].default_value = 7; rings.inputs["Detail"].default_value = 4
        c = colour(blend(rings.outputs["Fac"], 0.65, grain), [(0.0, (0.40, 0.22, 0.08)), (0.4, (0.62, 0.42, 0.18)), (0.7, (0.72, 0.56, 0.30)), (1.0, (0.55, 0.33, 0.12))])
        rough, hb = 0.9, blend(chips, 0.7, grain)
    else:                    # marl: soft green-grey, mottled, a few partings
        part = tex("ShaderNodeTexWave", 2.2, wave_type="BANDS", bands_direction="Z")
        part.inputs["Distortion"].default_value = 5.0; part.inputs["Detail"].default_value = 3
        mott = colour(blend(beds(5, 3, 6, 0.6, 1.2), 0.8, beds(24, 2)), [(0.0, (0.29, 0.32, 0.28)), (0.5, (0.41, 0.44, 0.39)), (1.0, (0.49, 0.52, 0.47))])
        c = mix_rgb("MULTIPLY", mott, colour(part.outputs["Fac"], [(0.0, (0.7, 0.7, 0.7)), (0.04, (1, 1, 1)), (1.0, (1, 1, 1))]))
        rough, hb = 0.88, blend(chips, 0.85, part.outputs["Fac"])
    nt.links.new(c, b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    bump(nt, b, hb, 0.22)
    return m


PEBBLES = [(0.20, 0.20, 0.21), (0.55, 0.53, 0.50), (0.36, 0.29, 0.24), (0.70, 0.68, 0.63), (0.29, 0.32, 0.30), (0.50, 0.40, 0.31), (0.62, 0.60, 0.57), (0.42, 0.20, 0.14)]


def pebble_mats():
    out = []
    for i, col in enumerate(PEBBLES):
        m, nt, b = node_mat(f"pebble{i}")
        v = coords(nt, 1.0, (i * 5.1, i * 2.7, 0))
        nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 60; nz.inputs["Detail"].default_value = 6
        nt.links.new(v, nz.inputs["Vector"])
        r = ramp(nt, [(0.0, tuple(c * 0.8 for c in col)), (0.5, col), (1.0, tuple(min(1, c * 1.15) for c in col))])
        nt.links.new(nz.outputs["Fac"], r.inputs["Fac"]); nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.5
        bump(nt, b, nz.outputs["Fac"], 0.15)
        out.append(m)
    return out


def pebbles(k, top_at, x0, x1, z0):
    """Water-worn pebbles set in the face, lying flat as they settled, half buried."""
    rnd = random.Random(700 + k); mats = pebble_mats(); placed = []
    for _ in range(4000):
        if len(placed) >= 230:
            break
        r = min(0.085, 0.018 + rnd.expovariate(1 / 0.022))
        x = rnd.uniform(x0, x1)
        z = rnd.uniform(z0 + r, top_at(x) - r * 0.9)
        if any((x - px) ** 2 + (z - pz) ** 2 < ((r + pr) * 0.98) ** 2 for px, pz, pr in placed):
            continue
        placed.append((x, z, r))
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x, r * 0.4, z))
        ob = bpy.context.active_object
        ob.scale = (rnd.uniform(1.05, 1.5), rnd.uniform(0.75, 0.95), rnd.uniform(0.62, 0.85))
        ob.rotation_euler = (0, rnd.uniform(-0.35, 0.35), 0)
        for p in ob.data.polygons: p.use_smooth = True
        sub = ob.modifiers.new("s", "SUBSURF"); sub.levels = 1; sub.render_levels = 1
        ob.data.materials.append(rnd.choice(mats))


def layer(k):
    """One month's layer: a slab of rock seen face on, with an uneven top where the next month lies."""
    W, H = 1000, 900
    fresh(W, H, True)
    Wm = 2.0; Hm = Wm * H / W
    rock = layer_mat(ROCKS[k], k)
    def top_at(x):
        return Hm / 2 - 0.16 + 0.045 * noise.noise(Vector((x * 1.6 + k * 7.1, 0.3, 0))) + 0.012 * noise.noise(Vector((x * 9 + k, 2.1, 0)))

    me = bpy.data.meshes.new("face"); bm = bmesh.new()
    NX, NZ = 400, 300
    rows = []
    for j in range(NZ + 1):
        row = []
        for i in range(NX + 1):
            x = -Wm / 2 - 0.02 + (Wm + 0.04) * i / NX
            top = top_at(x)
            z = -Hm / 2 - 0.02 + (top + Hm / 2 + 0.02) * j / NZ
            # the cut face is not flat: a slow swell and small chips, so a low light catches it
            y = -(0.009 * noise.noise(Vector((x * 2.0 + k, z * 3.0, 5.0))) + 0.004 * noise.noise(Vector((x * 9, z * 13, k + 1.0))))
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for j in range(NZ):
        for i in range(NX):
            bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new("face", me))
    so = ob.modifiers.new("so", "SOLIDIFY"); so.thickness = 0.12; so.offset = -1   # the slab runs back from the face
    for p in me.polygons: p.use_smooth = True
    ob.data.materials.append(rock)
    if ROCKS[k] == "pebble":
        pebbles(k, top_at, -Wm / 2 - 0.05, Wm / 2 + 0.05, -Hm / 2 - 0.05)
    # raking light from the upper left, as on a road cutting late in the day; a cool sky fill
    area("sun", 1.0, 150, (1.0, 0.95, 0.88), (-2.2, -1.0, 1.6), (math.radians(60), 0, math.radians(-62)))
    area("sky", 3.0, 10, (0.85, 0.9, 1.0), (0.6, -2.4, 0.8), (math.radians(78), 0, math.radians(14)))
    bpy.data.worlds["w"].node_tree.nodes["Background"].inputs["Strength"].default_value = 0.06
    ortho_cam((0, -3.0, 0), (0, 0, 0), Wm, up_y=False)
    render(os.path.join(OUT, f"layer-{k}.png"))


for part in PARTS:
    if part == "plank":
        plank()
    elif part == "spine":
        for name in CLOTHS:
            spine(name)
    elif part == "layer":
        for k in range(len(ROCKS)):
            layer(k)
