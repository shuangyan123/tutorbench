# Teachometry Archive, cover concept for direction A: a core store.
# Drill cores are cut once and kept; later readings add labels, nobody repaints the rock.
# usage: [COVER=wide|tall] bvenv/bin/python cores.py OUT.png W H SPP [preview]
# The pencil labels use Kalam (SIL OFL, Google Fonts); point HAND_FONT at its Regular .ttf.
# Outputs: assets/archive/cores.webp (2000 x 1000, WebP q 82), the first cover, now the share card and the
# stamps' picture; and with COVER the same boxes for a cover that fills the first screen, where the floor
# runs out into the page's own light and leaves room for the title:
#   COVER=wide  3840 2160 96  cores-wide-2x.webp (q 88) and cores-wide.webp at half size (q 82)
#   COVER=tall  1290 2150 96  cores-tall.webp (q 84), for a screen held upright
# finished with 1.2 levels of luminance grain (seed 1).
import bpy, bmesh, math, os, random, sys
from mathutils import Vector

OUT, W, H, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
PREVIEW = len(sys.argv) > 5
COVER = os.environ.get("COVER", "")   # "", "wide" or "tall"
HAND = os.environ.get("HAND_FONT", "Kalam-Regular.ttf")
random.seed(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SPP
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 8
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.film_transparent = False
sc.view_settings.view_transform = "AgX"
try:
    sc.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass

def link(ob):
    sc.collection.objects.link(ob)
    return ob

def node_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    return m, nt, b

def coords(nt, scale=1.0):
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]

def ramp(nt, stops):
    r = nt.nodes.new("ShaderNodeValToRGB"); el = r.color_ramp.elements
    el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1)
    el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
    for p, c in stops[1:-1]:
        e = el.new(p); e.color = (*c, 1)
    return r

def bump(nt, b, height_socket, strength):
    bu = nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = strength
    bu.inputs["Distance"].default_value = 0.002
    nt.links.new(height_socket, bu.inputs["Height"]); nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])

def wood_mat(name, tint=(1, 1, 1)):
    m, nt, b = node_mat(name)
    v = coords(nt, 1.0)
    wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "X"
    wv.inputs["Scale"].default_value = 9.0; wv.inputs["Distortion"].default_value = 6.0
    wv.inputs["Detail"].default_value = 3.0; wv.inputs["Detail Scale"].default_value = 1.2
    mp2 = nt.nodes.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (0.25, 6.0, 6.0)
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

def stone_mat(kind):
    m, nt, b = node_mat("stone_" + kind)
    v = coords(nt, 1.0)
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 60; nz.inputs["Detail"].default_value = 8; nz.inputs["Roughness"].default_value = 0.6
    nt.links.new(v, nz.inputs["Vector"])
    if kind == "silt":   # banded grey siltstone, bedding tilted across the core
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "DIAGONAL"
        wv.inputs["Scale"].default_value = 14; wv.inputs["Distortion"].default_value = 3.5; wv.inputs["Detail"].default_value = 4
        mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.0, 0.35, 1.0)
        nt.links.new(v, mp.inputs["Vector"]); nt.links.new(mp.outputs["Vector"], wv.inputs["Vector"])
        r = ramp(nt, [(0.0, (0.20, 0.21, 0.23)), (0.35, (0.31, 0.32, 0.34)), (0.6, (0.40, 0.41, 0.42)), (0.85, (0.27, 0.28, 0.30)), (1.0, (0.45, 0.45, 0.45))])
        mx = nt.nodes.new("ShaderNodeMath"); mx.operation = "MULTIPLY_ADD"
        nt.links.new(nz.outputs["Fac"], mx.inputs[0]); mx.inputs[1].default_value = 0.55; nt.links.new(wv.outputs["Fac"], mx.inputs[2])
        nt.links.new(mx.outputs[0], r.inputs["Fac"]); h = mx.outputs[0]; rough = 0.62
    elif kind == "granite":   # pink granite: feldspar, quartz, mica grains
        vo = nt.nodes.new("ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value = 420
        nt.links.new(v, vo.inputs["Vector"])
        sep = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(vo.outputs["Color"], sep.inputs["Color"])
        r = ramp(nt, [(0.0, (0.05, 0.05, 0.05)), (0.08, (0.05, 0.05, 0.05)), (0.09, (0.78, 0.76, 0.74)), (0.42, (0.80, 0.78, 0.75)), (0.43, (0.58, 0.34, 0.30)), (0.80, (0.66, 0.42, 0.37)), (0.81, (0.47, 0.47, 0.48)), (1.0, (0.50, 0.50, 0.51))])
        r.color_ramp.interpolation = "CONSTANT"
        nt.links.new(sep.outputs[0], r.inputs["Fac"]); h = nz.outputs["Fac"]; rough = 0.48
    elif kind == "basalt":   # dark greenstone with white calcite veins
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.inputs["Scale"].default_value = 5.5
        wv.inputs["Distortion"].default_value = 14; wv.inputs["Detail"].default_value = 6; wv.inputs["Detail Scale"].default_value = 2.5
        nt.links.new(v, wv.inputs["Vector"])
        r = ramp(nt, [(0.0, (0.80, 0.80, 0.76)), (0.012, (0.80, 0.80, 0.76)), (0.03, (0.11, 0.14, 0.13)), (0.6, (0.15, 0.18, 0.17)), (1.0, (0.09, 0.11, 0.11))])
        nt.links.new(wv.outputs["Fac"], r.inputs["Fac"]); h = nz.outputs["Fac"]; rough = 0.42
    else:   # pale fine sandstone with cross-bedding
        wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "BANDS"; wv.bands_direction = "DIAGONAL"
        wv.inputs["Scale"].default_value = 30; wv.inputs["Distortion"].default_value = 2.0; wv.inputs["Detail"].default_value = 3
        nt.links.new(v, wv.inputs["Vector"])
        r = ramp(nt, [(0.0, (0.42, 0.40, 0.37)), (0.5, (0.55, 0.52, 0.47)), (1.0, (0.48, 0.46, 0.42))])
        mx = nt.nodes.new("ShaderNodeMath"); mx.operation = "MULTIPLY_ADD"
        nt.links.new(nz.outputs["Fac"], mx.inputs[0]); mx.inputs[1].default_value = 0.5; nt.links.new(wv.outputs["Fac"], mx.inputs[2])
        nt.links.new(mx.outputs[0], r.inputs["Fac"]); h = mx.outputs[0]; rough = 0.8
    nt.links.new(r.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    bump(nt, b, h, 0.12)
    return m

def flat_mat(name, col, rough=0.6):
    m, nt, b = node_mat(name)
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    return m

def box_obj(name, size, loc, mat, bevel=0.0015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        bv = ob.modifiers.new("bv", "BEVEL"); bv.width = bevel; bv.segments = 2
    ob.data.materials.append(mat)
    return ob

def half_core(length, r, mat, loc, roll, yaw, full=False):
    me = bpy.data.meshes.new("core"); bm = bmesh.new()
    N = 40; rings = []
    if full:
        bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=r, radius2=r, depth=length)
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__("mathutils").Matrix.Rotation(math.pi / 2, 3, "Y"))
        bm.to_mesh(me); bm.free()
        ob = link(bpy.data.objects.new("core", me))
        ob.location = loc; ob.rotation_euler = (roll * 6, 0, yaw)
        bv = ob.modifiers.new("bv", "BEVEL"); bv.width = 0.003; bv.segments = 3; bv.limit_method = "ANGLE"
        for p in me.polygons: p.use_smooth = True
        ob.data.materials.append(mat)
        return ob
    for x in (-length / 2, length / 2):
        ring = []
        for i in range(N + 1):
            a = math.pi + math.pi * i / N    # bottom half: pi..2pi
            ring.append(bm.verts.new((x, r * math.cos(a), r * math.sin(a))))
        rings.append(ring)
    for i in range(N):
        bm.faces.new((rings[0][i], rings[0][i + 1], rings[1][i + 1], rings[1][i]))
    bm.faces.new((rings[0][0], rings[1][0], rings[1][N], rings[0][N]))   # the sawn face, up
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new("core", me))
    ob.location = loc; ob.rotation_euler = (roll, 0, yaw)
    bv = ob.modifiers.new("bv", "BEVEL"); bv.width = 0.0022; bv.segments = 3; bv.limit_method = "ANGLE"
    for p in me.polygons: p.use_smooth = True
    ob.data.materials.append(mat)
    return ob

def text_obj(body, size, loc, rot, mat, font=HAND, align="CENTER"):
    cu = bpy.data.curves.new("t", "FONT"); cu.body = body; cu.size = size
    cu.align_x = align; cu.align_y = "CENTER"
    try:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    except Exception:
        pass
    ob = link(bpy.data.objects.new("t", cu)); ob.location = loc; ob.rotation_euler = rot
    ob.data.materials.append(mat)
    return ob

# ---------- materials
pine = wood_mat("pine")
pine_old = wood_mat("pine_old", (0.93, 0.95, 1.0))
marker = flat_mat("marker", (0.025, 0.03, 0.05), 0.35)
pencil = flat_mat("pencil", (0.16, 0.17, 0.19), 0.5)
paper = flat_mat("paper", (0.86, 0.87, 0.88), 0.85)
floor_m, fnt, fb = node_mat("floor")
fv = coords(fnt, 1.0)
fn = fnt.nodes.new("ShaderNodeTexNoise"); fn.inputs["Scale"].default_value = 3.0; fn.inputs["Detail"].default_value = 10
fnt.links.new(fv, fn.inputs["Vector"])
fr = ramp(fnt, [(0.3, (0.50, 0.545, 0.69)), (0.7, (0.60, 0.645, 0.79))] if COVER else [(0.3, (0.50, 0.53, 0.60)), (0.7, (0.60, 0.63, 0.70))])
fnt.links.new(fn.outputs["Fac"], fr.inputs["Fac"]); fnt.links.new(fr.outputs["Color"], fb.inputs["Base Color"])
fb.inputs["Roughness"].default_value = 0.66
STONES = [stone_mat(k) for k in ("silt", "granite", "basalt", "sand")]

# ---------- one core box: 1.05 m, four channels
CH_W, DIV, R = 0.078, 0.012, 0.031
LEN = 1.05

def core_box(origin, yaw, wood, stones, labels, depth0, fill=True):
    ox, oy, oz = origin
    parts = []
    width = 4 * CH_W + 5 * DIV
    parts.append(box_obj("base", (LEN + 2 * DIV, width, 0.012), (0, 0, 0.006), wood))
    for j in range(5):
        y = -width / 2 + DIV / 2 + j * (CH_W + DIV)
        hgt = 0.052 if j in (0, 4) else 0.040
        parts.append(box_obj("div", (LEN, DIV, hgt), (0, y, 0.012 + hgt / 2), wood))
    for s in (-1, 1):
        parts.append(box_obj("end", (DIV, width, 0.058), (s * (LEN / 2 + DIV / 2), 0, 0.012 + 0.029), wood))
    depth = depth0
    for c in range(4):
        y = -width / 2 + DIV + CH_W / 2 + c * (CH_W + DIV)
        if not fill and c > 1:
            continue
        x = -LEN / 2 + 0.006
        while x < LEN / 2 - 0.06:
            if random.random() < 0.16 and x > -LEN / 2 + 0.1:   # wooden depth block
                bl = box_obj("block", (0.016, CH_W - 0.004, 0.036), (x + 0.008, y, 0.012 + 0.018), wood, 0.001)
                parts.append(bl)
                parts.append(text_obj(f"{depth:.2f}", 0.014, (x + 0.0083, y, 0.0302 + 0.0002), (0, 0, math.pi / 2), marker))
                x += 0.02
                continue
            L = random.uniform(0.07, 0.24)
            L = min(L, LEN / 2 - 0.006 - x)
            full = random.random() < 0.72
            parts.append(half_core(L, R, stones[c], (x + L / 2, y + random.uniform(-0.002, 0.002), 0.012 + (R if full else R) + 0.0005),
                                   random.uniform(-0.12, 0.12), random.uniform(-0.03, 0.03), full))
            x += L + random.uniform(0.002, 0.014)
            depth += L * 1.0
    # labels written on the near end wall and a paper tag
    E = LEN / 2 + DIV + 0.0003
    parts.append(text_obj(labels[0], 0.022, (E, -0.085, 0.041), (math.pi / 2, 0, math.pi / 2), marker))
    tag = box_obj("tag", (0.0006, 0.11, 0.036), (E + 0.0002, 0.075, 0.038), paper, 0)
    parts.append(tag)
    parts.append(text_obj(labels[1], 0.0095, (E + 0.0009, 0.075, 0.045), (math.pi / 2, 0, math.pi / 2), pencil))
    parts.append(text_obj(labels[2], 0.0095, (E + 0.0009, 0.075, 0.031), (math.pi / 2, 0, math.pi / 2), pencil))
    root = link(bpy.data.objects.new("box", None))
    for p in parts:
        p.parent = root
    root.location = (ox, oy, oz); root.rotation_euler = (0, 0, yaw)
    return root

core_box((0, 0, 0), 0.0, pine, STONES, ["BOX 1", "0.00 – 4.18 m", "2026 · 08 · 12"], 0.0)
STONES2 = [STONES[3], STONES[0], STONES[2], STONES[1]]
core_box((0.06, 0.44, 0.0), 0.015, pine_old, STONES2, ["BOX 2", "4.18 – 8.31 m", "re-read 2026 · 12"], 4.18)
core_box((-0.05, 0.40, 0.0715), -0.02, pine_old, STONES, ["BOX 3", "8.31 – 12.4 m", ""], 8.31, fill=True)

# floor
bpy.ops.mesh.primitive_plane_add(size=60 if COVER else 8, location=(0, 0, 0)); fl = bpy.context.active_object; fl.data.materials.append(floor_m)

# ---------- light: a long high north window on the left, a pale bounce on the right
wl = bpy.data.lights.new("window", "AREA"); wl.shape = "RECTANGLE"; wl.size = 3.2; wl.size_y = 0.9
wl.energy = 190; wl.color = (0.90, 0.94, 1.0)
wo = link(bpy.data.objects.new("window", wl)); wo.location = (-1.4, 0.9, 1.9)
wo.rotation_euler = (math.radians(38), math.radians(-30), math.radians(-35))
fl2 = bpy.data.lights.new("bounce", "AREA"); fl2.size = 2.0; fl2.energy = 18; fl2.color = (1.0, 0.93, 0.90)
fo = link(bpy.data.objects.new("bounce", fl2)); fo.location = (1.6, -1.2, 0.8)
fo.rotation_euler = (math.radians(70), 0, math.radians(55))
world = bpy.data.worlds.new("w"); world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.62, 0.66, 0.78, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.16
sc.world = world

# ---------- a cover's floor: past the boxes it fades into the page's light, a pale periwinkle with a pink glow at
# the top left. The camera alone sees the haze, so it lights nothing.
def haze(nt):
    tc = nt.nodes.new("ShaderNodeTexCoord"); d = nt.nodes.new("ShaderNodeVectorMath"); d.operation = "DISTANCE"
    d.inputs[1].default_value = (0.04, 1.05, 0); nt.links.new(tc.outputs["Window"], d.inputs[0])
    r = ramp(nt, [(0.0, (0.98, 0.76, 0.90)), (0.55, (0.62, 0.74, 1.06)), (1.0, (0.62, 0.74, 1.06))]); r.color_ramp.interpolation = "EASE"
    nt.links.new(d.outputs["Value"], r.inputs["Fac"])
    e = nt.nodes.new("ShaderNodeEmission"); nt.links.new(r.outputs["Color"], e.inputs["Color"]); e.inputs["Strength"].default_value = 1.3
    return e
if COVER:
    far = haze(fnt)
    geo = fnt.nodes.new("ShaderNodeNewGeometry"); dist = fnt.nodes.new("ShaderNodeVectorMath"); dist.operation = "DISTANCE"; dist.inputs[1].default_value = (0.35, 0.05, 0)
    fnt.links.new(geo.outputs["Position"], dist.inputs[0])
    fade = fnt.nodes.new("ShaderNodeMapRange"); fade.interpolation_type = "SMOOTHSTEP"; fade.inputs["From Min"].default_value = 0.7; fade.inputs["From Max"].default_value = 2.0
    fnt.links.new(dist.outputs["Value"], fade.inputs["Value"])
    ray = fnt.nodes.new("ShaderNodeLightPath"); seen = fnt.nodes.new("ShaderNodeMath"); seen.operation = "MULTIPLY"
    fnt.links.new(fade.outputs["Result"], seen.inputs[0]); fnt.links.new(ray.outputs["Is Camera Ray"], seen.inputs[1])
    mix = fnt.nodes.new("ShaderNodeMixShader"); fnt.links.new(seen.outputs[0], mix.inputs["Fac"]); fnt.links.new(fb.outputs[0], mix.inputs[1]); fnt.links.new(far.outputs[0], mix.inputs[2])
    fnt.links.new(mix.outputs[0], fnt.nodes["Material Output"].inputs["Surface"])
    wnt = world.node_tree; sky = haze(wnt); wray = wnt.nodes.new("ShaderNodeLightPath"); wmix = wnt.nodes.new("ShaderNodeMixShader")
    wnt.links.new(wray.outputs["Is Camera Ray"], wmix.inputs["Fac"]); wnt.links.new(wnt.nodes["Background"].outputs[0], wmix.inputs[1])
    wnt.links.new(sky.outputs[0], wmix.inputs[2]); wnt.links.new(wmix.outputs[0], wnt.nodes["World Output"].inputs["Surface"])

# ---------- camera
cd = bpy.data.cameras.new("cam"); cd.lens = 58
cd.dof.use_dof = True; cd.dof.aperture_fstop = 3.2
cam = link(bpy.data.objects.new("cam", cd)); sc.camera = cam
cam.location = (1.18, -0.38, 0.44)
target = Vector((-0.10, 0.22, -0.085))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
foc = link(bpy.data.objects.new("focus", None)); foc.location = (0.42, -0.02, 0.04)
cd.dof.focus_object = foc
if COVER == "wide": cd.lens, cd.shift_x = 38, -0.25
if COVER == "tall": cd.lens, cd.shift_x, cd.shift_y = 46, 0.03, 0.24

sc.render.filepath = OUT
sc.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("wrote", OUT)
