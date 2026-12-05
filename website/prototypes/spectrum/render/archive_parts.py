# Teachometry Archive: the physical parts of the home page, in the same core store as the cover
# (render/cores.py): the strata are a core log (one sawn half core per month, laid in a wooden
# channel, seen from straight above), the shelves are boards with a core specimen standing for
# each record.
#
# usage: bvenv/bin/python archive_parts.py OUT_DIR SPP [part ...]
#   parts: strata (eight months of rock), block (the wooden depth block between months),
#          plank (a shelf board), spec (core specimens: three rocks x three lengths)
# Writes PNGs (64 samples were used); each is saved as WebP, quality 82, under the same name in
# assets/archive/parts/. A new month takes the next rock: an existing month never changes its rock.
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector, noise

OUT, SPP = sys.argv[1], int(sys.argv[2])
PARTS = sys.argv[3:] or ["strata", "block", "plank", "spec"]
os.makedirs(OUT, exist_ok=True)

CH_W, DIV, R = 0.078, 0.012, 0.031          # channel width, divider, core radius (as in the cover)
FRAME_W = CH_W + 2 * DIV                     # a strata image is exactly one channel wide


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


def coords(nt, scale=1.0, offset=(0, 0, 0)):
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    mp.inputs["Location"].default_value = offset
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


# eight rocks, oldest first: a month keeps its rock once it is laid down
ROCKS = ["sand", "silt", "granite", "basalt", "lime", "red", "marble", "slate"]


def stone_mat(kind, offset=(0, 0, 0)):
    m, nt, b = node_mat("stone_" + kind)
    v = coords(nt, 1.0, offset)
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 60; nz.inputs["Detail"].default_value = 8; nz.inputs["Roughness"].default_value = 0.6
    nt.links.new(v, nz.inputs["Vector"])

    def bands(scale, distortion, detail, stretch=(1.0, 0.35, 1.0), direction="DIAGONAL", detail_scale=1.0):
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = direction
        wv.inputs["Scale"].default_value = scale; wv.inputs["Distortion"].default_value = distortion
        wv.inputs["Detail"].default_value = detail; wv.inputs["Detail Scale"].default_value = detail_scale
        mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch
        nt.links.new(v, mp.inputs["Vector"]); nt.links.new(mp.outputs["Vector"], wv.inputs["Vector"])
        return wv.outputs["Fac"]

    def mixed(a, k, c):
        mx = nt.nodes.new("ShaderNodeMath"); mx.operation = "MULTIPLY_ADD"
        nt.links.new(a, mx.inputs[0]); mx.inputs[1].default_value = k; nt.links.new(c, mx.inputs[2])
        return mx.outputs[0]

    if kind == "silt":     # banded grey siltstone, bedding tilted across the core
        h = mixed(nz.outputs["Fac"], 0.55, bands(14, 3.5, 4))
        r = ramp(nt, [(0.0, (0.20, 0.21, 0.23)), (0.35, (0.31, 0.32, 0.34)), (0.6, (0.40, 0.41, 0.42)), (0.85, (0.27, 0.28, 0.30)), (1.0, (0.45, 0.45, 0.45))])
        nt.links.new(h, r.inputs["Fac"]); rough = 0.62
    elif kind == "granite":   # pink granite: feldspar, quartz, mica grains
        vo = nt.nodes.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 420
        nt.links.new(v, vo.inputs["Vector"])
        sep = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(vo.outputs["Color"], sep.inputs["Color"])
        r = ramp(nt, [(0.0, (0.05, 0.05, 0.05)), (0.08, (0.05, 0.05, 0.05)), (0.09, (0.78, 0.76, 0.74)), (0.42, (0.80, 0.78, 0.75)), (0.43, (0.58, 0.34, 0.30)), (0.80, (0.66, 0.42, 0.37)), (0.81, (0.47, 0.47, 0.48)), (1.0, (0.50, 0.50, 0.51))], True)
        nt.links.new(sep.outputs[0], r.inputs["Fac"]); h = nz.outputs["Fac"]; rough = 0.48
    elif kind == "basalt":   # dark greenstone with white calcite veins
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.inputs["Scale"].default_value = 5.5
        wv.inputs["Distortion"].default_value = 14; wv.inputs["Detail"].default_value = 6; wv.inputs["Detail Scale"].default_value = 2.5
        nt.links.new(v, wv.inputs["Vector"])
        r = ramp(nt, [(0.0, (0.80, 0.80, 0.76)), (0.012, (0.80, 0.80, 0.76)), (0.03, (0.11, 0.14, 0.13)), (0.6, (0.15, 0.18, 0.17)), (1.0, (0.09, 0.11, 0.11))])
        nt.links.new(wv.outputs["Fac"], r.inputs["Fac"]); h = nz.outputs["Fac"]; rough = 0.42
    elif kind == "lime":     # warm grey limestone, matte, a few dark stylolite seams and shell grit
        seam = bands(4, 7, 5, (1.0, 0.6, 1.0), "Y", 2.5)
        grit = nt.nodes.new("ShaderNodeTexVoronoi"); grit.inputs["Scale"].default_value = 260
        nt.links.new(v, grit.inputs["Vector"])
        h = mixed(nz.outputs["Fac"], 0.7, seam)
        r = ramp(nt, [(0.0, (0.20, 0.18, 0.16)), (0.012, (0.20, 0.18, 0.16)), (0.03, (0.38, 0.35, 0.30)), (0.5, (0.45, 0.42, 0.36)), (1.0, (0.41, 0.38, 0.33))])
        nt.links.new(seam, r.inputs["Fac"])
        dots = ramp(nt, [(0.0, (0.80, 0.80, 0.80)), (0.06, (0.80, 0.80, 0.80)), (0.09, (1.0, 1.0, 1.0)), (1.0, (1.0, 1.0, 1.0))])
        nt.links.new(grit.outputs["Distance"], dots.inputs["Fac"])
        mm = nt.nodes.new("ShaderNodeMix"); mm.data_type = "RGBA"; mm.blend_type = "MULTIPLY"; mm.inputs["Factor"].default_value = 1.0
        nt.links.new(r.outputs["Color"], mm.inputs[6]); nt.links.new(dots.outputs["Color"], mm.inputs[7])
        nt.links.new(mm.outputs[2], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.82
        bump(nt, b, h, 0.14)
        return m
    elif kind == "red":      # red mudstone with pale green reduction spots
        vo = nt.nodes.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 26; vo.feature = "F1"
        nt.links.new(v, vo.inputs["Vector"])
        spots = ramp(nt, [(0.0, (0.46, 0.50, 0.42)), (0.07, (0.46, 0.50, 0.42)), (0.11, (0.27, 0.10, 0.07)), (1.0, (0.27, 0.10, 0.07))])
        nt.links.new(vo.outputs["Distance"], spots.inputs["Fac"])
        tone = ramp(nt, [(0.0, (0.62, 0.62, 0.62)), (0.5, (0.9, 0.88, 0.86)), (1.0, (1.1, 1.06, 1.02))])
        nt.links.new(mixed(nz.outputs["Fac"], 0.8, bands(16, 3.0, 4)), tone.inputs["Fac"])
        r = nt.nodes.new("ShaderNodeMix"); r.data_type = "RGBA"; r.blend_type = "MULTIPLY"; r.inputs["Factor"].default_value = 1.0
        nt.links.new(spots.outputs["Color"], r.inputs[6]); nt.links.new(tone.outputs["Color"], r.inputs[7])
        h = nz.outputs["Fac"]; rough = 0.86
        nt.links.new(r.outputs[2], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = rough
        bump(nt, b, h, 0.2)
        return m
    elif kind == "marble":   # white marble with soft grey veins
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.inputs["Scale"].default_value = 3.2
        wv.inputs["Distortion"].default_value = 18; wv.inputs["Detail"].default_value = 8; wv.inputs["Detail Scale"].default_value = 1.6
        nt.links.new(v, wv.inputs["Vector"])
        r = ramp(nt, [(0.0, (0.48, 0.49, 0.52)), (0.05, (0.62, 0.63, 0.65)), (0.12, (0.86, 0.86, 0.85)), (1.0, (0.90, 0.90, 0.89))])
        nt.links.new(wv.outputs["Fac"], r.inputs["Fac"]); h = nz.outputs["Fac"]; rough = 0.3
    elif kind == "slate":    # blue-black slate, fine cleavage
        h = mixed(nz.outputs["Fac"], 0.8, bands(22, 5.0, 4, (1.0, 0.25, 1.0)))
        r = ramp(nt, [(0.0, (0.08, 0.09, 0.11)), (0.45, (0.13, 0.14, 0.17)), (0.7, (0.16, 0.17, 0.20)), (1.0, (0.11, 0.12, 0.14))])
        nt.links.new(h, r.inputs["Fac"]); rough = 0.55
    else:                    # pale fine sandstone with cross-bedding
        h = mixed(nz.outputs["Fac"], 0.9, bands(24, 3.0, 4, (1.0, 1.0, 1.0)))
        r = ramp(nt, [(0.0, (0.40, 0.36, 0.30)), (0.45, (0.56, 0.51, 0.43)), (0.7, (0.61, 0.56, 0.47)), (1.0, (0.50, 0.46, 0.39))])
        nt.links.new(h, r.inputs["Fac"]); rough = 0.8
    nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    bump(nt, b, h, 0.12)
    return m


def box_obj(name, size, loc, mat, bevel=0.0015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bv = ob.modifiers.new("bv", "BEVEL"); bv.width = bevel; bv.segments = 2
    ob.data.materials.append(mat)
    return ob


def half_core_y(y0, y1, mat, x=0.0, z0=0.012):
    """A sawn half core lying along Y from y0 to y1, flat face up."""
    me = bpy.data.meshes.new("core"); bm = bmesh.new(); N = 40; rings = []
    for y in (y0, y1):
        ring = []
        for i in range(N + 1):
            a = math.pi + math.pi * i / N
            ring.append(bm.verts.new((R * math.cos(a), y, R * math.sin(a))))
        rings.append(ring)
    for i in range(N):
        bm.faces.new((rings[0][i], rings[0][i + 1], rings[1][i + 1], rings[1][i]))
    bm.faces.new((rings[0][0], rings[1][0], rings[1][N], rings[0][N]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new("core", me))
    ob.location = (x, 0, z0 + R + 0.0005)
    ob.rotation_euler = (0, random.uniform(-0.05, 0.05), 0)
    bv = ob.modifiers.new("bv", "BEVEL"); bv.width = 0.0022; bv.segments = 3; bv.limit_method = "ANGLE"
    for p in me.polygons: p.use_smooth = True
    ob.data.materials.append(mat)
    return ob


def broken_core(length, mat, loc, yaw, seed):
    """A whole core along X: sawn flat at the left end, broken at the right (an uneven fracture)."""
    me = bpy.data.meshes.new("core"); bm = bmesh.new(); S, RINGS = 72, 8
    x0, x1 = -length / 2, length / 2

    def fracture(y, z):
        p = Vector((y * 55 + seed, z * 55 - seed, seed * 0.37))
        return x1 + 0.010 * noise.noise(p) + 0.004 * noise.noise(p * 3.1) + 0.14 * y

    left = [bm.verts.new((x0, R * math.cos(2 * math.pi * i / S), R * math.sin(2 * math.pi * i / S))) for i in range(S)]
    rings = []
    for j in range(RINGS):
        rr = R * (1 - j / RINGS)
        ring = []
        for i in range(S):
            y, z = rr * math.cos(2 * math.pi * i / S), rr * math.sin(2 * math.pi * i / S)
            ring.append(bm.verts.new((fracture(y, z), y, z)))
        rings.append(ring)
    centre = bm.verts.new((fracture(0, 0), 0, 0))
    for i in range(S):
        k = (i + 1) % S
        bm.faces.new((left[i], left[k], rings[0][k], rings[0][i]))
        for j in range(RINGS - 1):
            bm.faces.new((rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]))
        bm.faces.new((rings[-1][i], rings[-1][k], centre))
    bm.faces.new(list(reversed(left)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new("core", me))
    ob.location = loc; ob.rotation_euler = (0, 0, yaw)
    for p in me.polygons:
        p.use_smooth = abs(p.normal.x) < 0.5
    ob.data.materials.append(mat)
    return ob


def full_core(length, mat, loc, yaw, tilt=0.0):
    me = bpy.data.meshes.new("core"); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=64, radius1=R, radius2=R, depth=length)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new("core", me))
    ob.location = loc; ob.rotation_euler = (tilt, 0, yaw)
    bv = ob.modifiers.new("bv", "BEVEL"); bv.width = 0.003; bv.segments = 3; bv.limit_method = "ANGLE"
    for p in me.polygons: p.use_smooth = True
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


def channel(y0, y1, wood):
    """One channel of a core box: base board and the two dividers, running along Y."""
    L = y1 - y0; yc = (y0 + y1) / 2
    box_obj("base", (FRAME_W, L, 0.012), (0, yc, 0.006), wood, 0)
    for s in (-1, 1):
        box_obj("div", (DIV, L, 0.040), (s * (CH_W / 2 + DIV / 2), yc, 0.012 + 0.020), wood, 0.0012)


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("wrote", path)


# ---------------------------------------------------------------- strata: one month of core
def strata(k):
    W, H = 240, 1600
    fresh(W, H, False)
    random.seed(100 + k)
    span = FRAME_W * H / W
    wood = wood_mat("pine", grain_axis="Y", offset=(0, k * 3.1, 0))
    channel(-span, span, wood)
    rock = stone_mat(ROCKS[k], (k * 1.7, k * 2.3, 0))
    # the month's core lies in two to four pieces, with the small gaps of real breaks
    y = -span / 2 - 0.02
    while y < span / 2 + 0.02:
        L = random.uniform(0.09, 0.26)
        half_core_y(y, y + L, rock, random.uniform(-0.0015, 0.0015))
        y += L + random.uniform(0.002, 0.006)
    window_light(0.9)
    ortho_cam((0, 0, 1.0), (0, 0, 0), span)   # ortho_scale spans the longer side: the frame is one channel wide
    render(os.path.join(OUT, f"strata-{k}.png"))


# ---------------------------------------------------------------- block: the depth block between months
def block():
    W, H = 240, 72
    fresh(W, H, False)
    span = FRAME_W * H / W
    wood = wood_mat("pine", grain_axis="Y")
    channel(-0.2, 0.2, wood)
    oak = wood_mat("oak", (0.82, 0.80, 0.78))
    box_obj("block", (CH_W - 0.003, 0.016, 0.036), (0, 0, 0.012 + 0.018), oak, 0.0012)
    window_light(0.9)
    ortho_cam((0, 0, 1.0), (0, 0, 0), FRAME_W)
    render(os.path.join(OUT, "block.png"))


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


# ---------------------------------------------------------------- specimens: a core lying on the shelf
SPEC_ROCK = {"research": "granite", "question": "sand", "thought": "basalt"}
SPEC_LEN = [0.11, 0.15, 0.19]


def spec(kind, n):
    W, H = 480, 160
    fresh(W, H, True)
    random.seed(sum(map(ord, kind)) * 10 + n)
    rock = stone_mat(SPEC_ROCK[kind], (n * 0.9, n * 1.3, n * 0.7))
    L = SPEC_LEN[n]
    broken_core(L, rock, (0, 0, R), math.radians(-24), 3.7 * n + len(kind))
    bpy.ops.mesh.primitive_plane_add(size=3, location=(0, 0, 0))
    ground = bpy.context.active_object; ground.is_shadow_catcher = True
    window_light(1.0)
    el = math.radians(14)
    ortho_cam((0, -1.5 * math.cos(el), 1.5 * math.sin(el) + R), (0, 0, R), 0.26, up_y=False)
    render(os.path.join(OUT, f"spec-{kind}-{n}.png"))


for part in PARTS:
    if part == "strata":
        for k in range(len(ROCKS)):
            strata(k)
    elif part == "block":
        block()
    elif part == "plank":
        plank()
    elif part == "spec":
        for kind in SPEC_ROCK:
            for n in range(len(SPEC_LEN)):
                spec(kind, n)
