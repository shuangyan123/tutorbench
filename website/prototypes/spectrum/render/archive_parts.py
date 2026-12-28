# Teachometry Archive: the physical parts of the home page.
#   ledge   an oak picture ledge on the wall, rendered as a strip that repeats sideways, and its lip
#           alone (lip.png), which the page lays over the cards
#   card    a postcard standing on that ledge, one per kind of record (research, question, thought);
#           the page prints each record's text on its back
#   blank   the card with nothing printed on it (card-blank.png): archive_webp.py prints each picture on it
#   specimen  the pictures for the cards' picture sides: a drill core of one of the twelve rocks lying on
#           a pale sheet, whole or broken (specimen-00..23.png); needs layer-*.png in OUT_DIR first
#   layer   twelve faces of sedimentary rock, one per month, oldest first; the page descends through them
#   strip   the same rocks as long faces (ARCHIVE_EV=-0.92, 48 spp), for the layers that run the page's width;
#           saved as assets/archive/parts/layer-N-wide.webp, 1920 px wide
#   marker  the thin pale bed that marks the turn of a year
#
# usage: bvenv/bin/python archive_parts.py OUT_DIR SPP TEX_DIR [part ...]
# TEX_DIR is prepared by archive_prep.py (which lists the CC0 downloads it needs: Poly Haven oak veneer and
# rock photographs, ambientCG paper). Then archive_webp.py makes the page's WebPs.
# Each PNG is saved as WebP under the same name in assets/archive/parts/. Writes OUT_DIR/frames.json:
# where the ledge and the card sit in each other's pictures, in CSS pixels (archive.css .ax-pc uses it).
import bpy, json, math, os, sys
from mathutils import Matrix, Vector

OUT, SPP, TEX = sys.argv[1], int(sys.argv[2]), sys.argv[3]
PARTS = sys.argv[4:] or ["ledge", "card", "blank", "layer", "marker", "specimen"]
os.makedirs(OUT, exist_ok=True)

PX = 1800               # CSS pixels per metre; pictures are rendered at twice that,
X = int(os.environ.get("ARCHIVE_X", "1"))   # or at ARCHIVE_X times twice that (2 for a 4K screen, with ARCHIVE_LW=2000 for the rock)
CW, CH = 0.148, 0.105   # an A6 postcard
FOOT = -0.0215          # the card's foot, just behind the ledge's lip
LEAN = math.asin((-FOOT - 0.001) / CH)   # it leans back until its top all but touches the wall
UP = Vector((0, math.sin(LEAN), math.cos(LEAN)))      # the camera looks down as steeply as the card leans,
FWD = Vector((0, math.cos(LEAN), -math.sin(LEAN)))    # so the card is seen square on
LEDGE_FRAME = (-0.30, 0.30, -0.065, 0.050)            # u0 u1 v0 v1, metres in the camera's plane
CARD_FRAME = (-0.085, 0.095, -0.010, 0.110)
BLEED = 0.02           # metres rendered past each end of the ledge strip
FILL = float(os.environ.get("ARCHIVE_FILL", "550"))


def srgb(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def fresh(w, h, transparent=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = SPP
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.render.resolution_x, sc.render.resolution_y = round(w), round(h)
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    sc.view_settings.view_transform = os.environ.get("ARCHIVE_VIEW", "Standard")
    sc.view_settings.exposure = float(os.environ.get("ARCHIVE_EV", "-1.12"))
    world = bpy.data.worlds.new("w"); world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*srgb("#c9d3ea"), 1)    # the site's misty blue-violet
    bg.inputs["Strength"].default_value = float(os.environ.get("ARCHIVE_WORLD", "0.6"))
    sc.world = world
    return sc


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("wrote", path)


def sun(strength=float(os.environ.get("ARCHIVE_SUN", "3.0")), angle=8.0):
    # morning light from the upper left and in front, the same for every part, so the pieces match
    s = bpy.data.lights.new("sun", "SUN"); s.energy = strength; s.angle = math.radians(angle)
    s.color = (1.0, 0.965, 0.92)
    ob = link(bpy.data.objects.new("sun", s))
    d = Vector((0.35, 1.0, -0.6)).normalized()          # the direction the light travels
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    # a long soft strip of window light above and in front, even along the ledge so the strip repeats
    a = bpy.data.lights.new("fill", "AREA"); a.shape = "RECTANGLE"; a.size = 40.0; a.size_y = 1.2
    a.energy = FILL; a.color = (0.97, 0.98, 1.0)
    fo = link(bpy.data.objects.new("fill", a)); fo.location = (0, -1.4, 1.1)
    fo.rotation_euler = (Vector((0, 0.02, 0.03)) - fo.location).to_track_quat("-Z", "Y").to_euler()
    return ob


def camera(frame):
    """An orthographic camera looking down at the ledge's angle, framing (u0, u1, v0, v1)."""
    u0, u1, v0, v1 = frame
    cd = bpy.data.cameras.new("cam"); cd.type = "ORTHO"; cd.sensor_fit = "HORIZONTAL"; cd.ortho_scale = u1 - u0
    cd.clip_start, cd.clip_end = 0.01, 10
    cam = link(bpy.data.objects.new("cam", cd)); bpy.context.scene.camera = cam
    c = Vector(((u0 + u1) / 2, 0, 0)) + UP * ((v0 + v1) / 2) - FWD * 2.0
    cam.location = c
    cam.rotation_euler = FWD.to_track_quat("-Z", "Y").to_euler()
    sc = bpy.context.scene
    sc.render.resolution_x = round((u1 - u0) * PX * 2 * X); sc.render.resolution_y = round((v1 - v0) * PX * 2 * X)


def img(nt, name, cs="sRGB", proj="FLAT", ext="REPEAT"):
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.join(TEX, name))
    t.image.colorspace_settings.name = cs; t.projection = proj; t.extension = ext
    if proj == "BOX":
        t.projection_blend = 0.25
    return t


def mapping(nt, src, scale, loc=(0, 0, 0)):
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = scale; mp.inputs["Location"].default_value = loc
    nt.links.new(tc.outputs[src], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def principled(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


# ---------------------------------------------------------------- the ledge
def oak():
    """Oiled white oak, grain along the ledge. One repeat of the veneer every 0.6 m, the strip's width."""
    m, nt, b = principled("oak")
    v = mapping(nt, "Object", (1 / 0.6, 1 / 0.6, 1 / 0.6))
    d = img(nt, "oak_diff_r.png", proj="BOX"); r = img(nt, "oak_rough_r.png", "Non-Color", proj="BOX")
    for t in (d, r):
        nt.links.new(v, t.inputs["Vector"])
    hsv = nt.nodes.new("ShaderNodeHueSaturation"); hsv.inputs["Saturation"].default_value = 1.0; hsv.inputs["Value"].default_value = float(os.environ.get("ARCHIVE_OAK", "1.8"))
    nt.links.new(d.outputs["Color"], hsv.inputs["Color"]); nt.links.new(hsv.outputs["Color"], b.inputs["Base Color"])
    mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["To Min"].default_value = 0.34; mr.inputs["To Max"].default_value = 0.62
    nt.links.new(r.outputs["Color"], mr.inputs["Value"]); nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    b.inputs["Coat Weight"].default_value = 0.18; b.inputs["Coat Roughness"].default_value = 0.32
    bu = nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = 0.12; bu.inputs["Distance"].default_value = 0.0004
    bw = nt.nodes.new("ShaderNodeRGBToBW"); nt.links.new(d.outputs["Color"], bw.inputs["Color"])
    nt.links.new(bw.outputs["Val"], bu.inputs["Height"]); nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])
    return m


def block(name, x, y, z, mat, bevel=0.0011):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob = bpy.context.active_object; ob.name = name
    ob.scale = ((x[1] - x[0]), (y[1] - y[0]), (z[1] - z[0]))
    ob.location = ((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2)
    bpy.ops.object.transform_apply(scale=True)
    bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = bevel; bv.segments = 4; bv.limit_method = "ANGLE"
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.append(mat)
    return ob


def ledge_scene(wood):
    shelf = block("shelf", (-2, 2), (-0.034, 0), (-0.016, 0), wood)
    lip = block("lip", (-2, 2), (-0.034, -0.0235), (0, 0.011), wood)
    bpy.ops.mesh.primitive_plane_add(size=1)
    wall = bpy.context.active_object; wall.name = "wall"
    wall.scale = (4, 1.2, 1); wall.rotation_euler = (math.radians(90), 0, 0); wall.location = (0, 0.0002, 0)
    wall.is_shadow_catcher = True
    return shelf, lip, wall


def ledge():
    fresh(1, 1)
    wood = oak()
    shelf, lip, wall = ledge_scene(wood)
    sun()
    u0, u1, v0, v1 = LEDGE_FRAME
    camera((u0 - BLEED, u1 + BLEED, v0, v1))     # archive_webp.py crops BLEED off each side
    render(os.path.join(OUT, "ledge.png"))
    # the lip alone, in the same light, laid over the cards so that it hides their feet
    shelf.visible_camera = False; wall.visible_camera = False; wall.is_shadow_catcher = False
    render(os.path.join(OUT, "lip.png"))


# ---------------------------------------------------------------- the postcards
def sheet(name, w, h, bow, nx=48, ny=34):
    """A flat sheet in its own XY plane, centred, bowed gently toward the viewer (+Z) along its length."""
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=nx, y_subdivisions=ny, size=1)
    ob = bpy.context.active_object; ob.name = name
    for v in ob.data.vertices:
        v.co.x *= w; v.co.y *= h
    return ob


def bow_at(x):
    return 0.003 * (1 - (2 * x / CW) ** 2)


def paper(printed="print.png"):
    m, nt, b = principled("paper")
    v = mapping(nt, "Object", (9.0, 9.0 * 2048 / 1201, 9.0))
    col = img(nt, "Paper001_2K-JPG_Color.jpg"); nor = img(nt, "Paper001_2K-JPG_NormalGL.jpg", "Non-Color")
    for t in (col, nor):
        nt.links.new(v, t.inputs["Vector"])
    # cool white card stock: the scan's warmth taken out
    hsv = nt.nodes.new("ShaderNodeHueSaturation"); hsv.inputs["Saturation"].default_value = 0.15
    nt.links.new(col.outputs["Color"], hsv.inputs["Color"])
    tint = nt.nodes.new("ShaderNodeMix"); tint.data_type = "RGBA"; tint.blend_type = "MULTIPLY"
    tint.inputs["Factor"].default_value = 1.0
    nt.links.new(hsv.outputs["Color"], tint.inputs["A"]); tint.inputs["B"].default_value = (*srgb("#efefee"), 1)
    # the printed rules of a postcard back; or nothing, for the picture side
    if printed:
        pr = img(nt, printed, ext="CLIP"); uv = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(uv.outputs["UV"], pr.inputs["Vector"])
        ink = nt.nodes.new("ShaderNodeMix"); ink.data_type = "RGBA"
        nt.links.new(pr.outputs["Alpha"], ink.inputs["Factor"])
        nt.links.new(tint.outputs["Result"], ink.inputs["A"]); nt.links.new(pr.outputs["Color"], ink.inputs["B"])
        nt.links.new(ink.outputs["Result"], b.inputs["Base Color"])
    else:
        nt.links.new(tint.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.78
    nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 1.0
    nt.links.new(nor.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def stamp_mat(kind):
    m, nt, b = principled("stamp")
    t = img(nt, f"stamp-{kind}.png", ext="CLIP"); uv = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(uv.outputs["UV"], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.5
    return m


def ink_mat():
    m, nt, b = principled("ink")
    t = img(nt, "postmark.png", ext="CLIP"); uv = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(uv.outputs["UV"], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.7
    return m


def card(kind, blank=False):
    fresh(1, 1)
    wood = oak()
    shelf, lip, wall = ledge_scene(wood)
    # only the card casts shadows here: the ledge's own shadow is in ledge.png, and lip.png covers the
    # card's foot, so the whole card is drawn and can be lifted out
    shelf.is_shadow_catcher = True
    for ob in (shelf, lip):     # nor does the wood light the card: lifted out, its foot must match the rest
        ob.visible_shadow = False; ob.visible_diffuse = False; ob.visible_glossy = False
    lip.visible_camera = False

    c = sheet("card", CW, CH, True)
    for v in c.data.vertices:
        v.co.z = bow_at(v.co.x)
    so = c.modifiers.new("t", "SOLIDIFY"); so.thickness = 0.00045; so.offset = -1
    c.data.materials.append(paper(None) if blank else paper())
    if blank:
        c.rotation_euler = (math.radians(90) - LEAN, 0, 0)
        c.location = Vector((0, FOOT, 0.0004)) + UP * (CH / 2)
        sun()
        camera(CARD_FRAME)
        render(os.path.join(OUT, "card-blank.png"))
        return
    # a stamp at the top right; its picture is the kind of record's stone
    sw, sh = 0.022, 0.026
    s = sheet("stamp", sw, sh, False, 12, 12)
    cx, cy = (0.8905 - 0.5) * CW, (0.5 - 0.185) * CH
    for v in s.data.vertices:
        x = v.co.x + cx; v.co.x = x; v.co.y += cy; v.co.z = bow_at(x) + 0.00018
    s.rotation_euler = (0, 0, 0)
    s.data.materials.append(stamp_mat(kind))
    s.parent = c
    # the cancellation, inked over paper and stamp; its ring sits at (0.79, 0.26) of the card
    pw, ph = 0.044, 0.028
    p = sheet("postmark", pw, ph, False, 24, 16)
    px, py = 0.1029 + pw / 2 - CW / 2, CH / 2 - 0.0133 - ph / 2
    for v in p.data.vertices:
        x = v.co.x + px; v.co.x = x; v.co.y += py; v.co.z = bow_at(x) + 0.00032
    p.data.materials.append(ink_mat())
    p.parent = c
    rot = (math.radians(90) - LEAN, 0, 0)
    c.rotation_euler = rot
    c.location = Vector((0, FOOT, 0.0004)) + UP * (CH / 2)
    sun()
    camera(CARD_FRAME)
    render(os.path.join(OUT, f"card-{kind}.png"))


def frames():
    """Where things sit, in CSS pixels: the card picture's offsets from the ledge picture's top, the card's
    face inside its picture, and the line along the lip's top that hides the card's foot."""
    def v(p):
        return p.dot(UP)
    lu0, lu1, lv0, lv1 = LEDGE_FRAME; cu0, cu1, cv0, cv1 = CARD_FRAME
    top_card = v(Vector((0, FOOT, 0)) + UP * CH)
    lip_top = v(Vector((0, -0.034, 0.011)))
    data = {
        "px_per_m": PX, "scale": 2 * X, "ledge_bleed": BLEED * PX,
        "ledge": {"w": (lu1 - lu0) * PX, "h": (lv1 - lv0) * PX},
        "card_img": {"w": (cu1 - cu0) * PX, "h": (cv1 - cv0) * PX,
                     "top_above_ledge_top": (cv1 - lv1) * PX, "left_of_card_centre": -cu0 * PX},
        "card_face": {"left": (-CW / 2 - cu0) * PX, "top": (cv1 - top_card) * PX, "w": CW * PX, "h": CH * PX},
        "lip_top_below_ledge_top": (lv1 - lip_top) * PX,
    }
    with open(os.path.join(OUT, "frames.json"), "w") as f:
        json.dump(data, f, indent=1)
    print(json.dumps(data))


# ---------------------------------------------------------------- strata
# Twelve rocks, oldest month first; month i takes rock i % 12, so a year never repeats one, and the page
# lays the marker bed between years. Each is a flat cut face: fine beds, grain and clasts in the shader,
# a little relief where harder beds stand proud, lit low from the upper left so the relief shows.
LAYERS = [
    # name, base, alternate bed, accent, beds per unit height, extras; "photo" = (detail map, tiles across, strength)
    ("sandstone", "#cfc8bd", "#bcb2a5", "#6f6a66", 38, {"cross": 0.5, "photo": ("worn_rock_natural_01", 1.6, 0.5)}),
    ("shale", "#7f8593", "#6b717f", "#979eac", 95, {"relief": 0.5, "rough": 0.62, "photo": ("rock_surface", 1.2, 0.45)}),
    ("limestone", "#d6d5cf", "#c6c4bd", "#efede7", 11, {"spots": (34, 0.16, 0.5), "photo": ("rock_boulder_dry", 1.3, 0.55)}),
    ("siltstone", "#b28f88", "#a07c75", "#c4a49d", 62, {"photo": ("rock_01", 1.5, 0.5)}),
    ("conglomerate", "#bab1a6", "#a99f93", "#6f6a66", 20, {"photo": ("dry_river_pebbles", 1.4, 0.9), "colour": 0.55}),
    ("coal", "#302f35", "#403f46", "#57565e", 70, {"rough": 0.34, "relief": 0.6, "photo": ("dark_rock", 1.2, 0.6)}),
    ("ochre", "#c4a984", "#b09475", "#d6be9a", 44, {"cross": 0.5, "photo": ("rock_08", 1.4, 0.55)}),
    ("marl", "#a6ac9f", "#989e91", "#bac0b3", 7, {"mottle": 0.58, "photo": ("rock_surface", 1.0, 0.5)}),
    ("mudstone", "#877884", "#786a77", "#aab2a7", 24, {"spots": (16, 0.15, 0.82), "photo": ("rock_05", 1.3, 0.5)}),
    ("chalk", "#e3e2dd", "#d7d6d0", "#3f4049", 9, {"flints": 6.0, "photo": ("rock_boulder_dry", 1.1, 0.4)}),
    ("tuff", "#c0bac8", "#b1abba", "#5b5661", 18, {"photo": ("seaside_rock", 1.6, 0.8)}),
    ("dolomite", "#cab3a9", "#bca499", "#6f5e58", 10, {"stylo": 7, "photo": ("marble_cliff_05", 1.2, 0.6)}),
]
MARKER = ("ash", "#ebe9ec", "#dddbe0", "#c9c7cd", 130, {"relief": 0.3, "photo": ("rock_01", 2.0, 0.35)})
LW, LH = 1000, 920      # a layer picture; the top 11% holds its uneven upper surface


class Nodes:
    def __init__(self, nt):
        self.nt = nt

    def n(self, kind, **inputs):
        node = self.nt.nodes.new(kind)
        for k, v in inputs.items():
            if hasattr(v, "is_linked") or hasattr(v, "links"):
                self.nt.links.new(v, node.inputs[k])
            else:
                node.inputs[k].default_value = v
        return node

    def math(self, op, a, b=0.0, clamp=False):
        m = self.nt.nodes.new("ShaderNodeMath"); m.operation = op; m.use_clamp = clamp
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)):
                m.inputs[i].default_value = x
            else:
                self.nt.links.new(x, m.inputs[i])
        return m.outputs[0]

    def vec(self, x, y, z):
        c = self.nt.nodes.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)):
            if isinstance(v, (int, float)):
                c.inputs[i].default_value = v
            else:
                self.nt.links.new(v, c.inputs[i])
        return c.outputs[0]

    def noise(self, v, scale, detail=4.0, rough=0.5):
        t = self.n("ShaderNodeTexNoise", Vector=v, Scale=scale, Detail=detail, Roughness=rough)
        return t.outputs["Fac"]

    def smooth(self, x, e0, e1):
        r = self.nt.nodes.new("ShaderNodeMapRange"); r.interpolation_type = "SMOOTHSTEP"
        r.inputs["From Min"].default_value = e0; r.inputs["From Max"].default_value = e1
        self.nt.links.new(x, r.inputs["Value"])
        return r.outputs["Result"]

    def mix(self, fac, a, b):
        m = self.nt.nodes.new("ShaderNodeMix"); m.data_type = "RGBA"
        for sock, v in (("Factor", fac), ("A", a), ("B", b)):
            if isinstance(v, (int, float)):
                m.inputs[sock].default_value = v
            elif isinstance(v, tuple):
                m.inputs[sock].default_value = (*v, 1)
            else:
                self.nt.links.new(v, m.inputs[sock])
        return m.outputs[2]

    def ramp(self, fac, stops, constant=False):
        r = self.nt.nodes.new("ShaderNodeValToRGB"); el = r.color_ramp.elements
        el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1)
        el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
        for pos, c in stops[1:-1]:
            e = el.new(pos); e.color = (*c, 1)
        if constant:
            r.color_ramp.interpolation = "CONSTANT"
        self.nt.links.new(fac, r.inputs["Fac"])
        return r.outputs["Color"]


def rock_mat(spec, seed, Hm):
    name, base, alt, acc, freq, ex = spec
    m, nt, b = principled(name); N = Nodes(nt)
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    X, Z = sep.outputs[0], sep.outputs[2]
    P = N.vec(X, seed * 3.1, Z)
    # the upper surface: a slow swell with smaller ripples on it
    swell = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, seed + 0.5, 0), 1.6, 2), 0.5), 0.05)
    ripple = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, seed + 9.5, 0), 9.0, 2), 0.5), 0.012)
    top = N.math("ADD", Hm / 2 - 0.06, N.math("ADD", swell, ripple))
    # beds: gently warped, of two thicknesses, so the rhythm is irregular like real sediment
    warp = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, seed, Z), 1.4, 2), 0.5), 0.05)
    zz = N.math("ADD", Z, warp)
    if ex.get("cross"):   # cross-bedding: inside each set the laminae lean a little, each set its own way
        sets = N.math("FLOOR", N.math("MULTIPLY", N.math("ADD", zz, 1.0), 2.6))
        lean = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(sets, seed, 0.5), 3.0, 0), 0.5), ex["cross"])
        zz2 = N.math("ADD", zz, N.math("MULTIPLY", X, lean))
    else:
        zz2 = zz
    # the distortion noise varies along the beds as well as across them, so no lamina runs ruler-straight
    w1 = N.n("ShaderNodeTexWave", Vector=N.vec(N.math("MULTIPLY", X, 0.35), seed, zz2), Scale=freq * 0.16, Distortion=4.5, Detail=3.0, **{"Detail Scale": 1.5})
    w1.wave_type = "BANDS"; w1.bands_direction = "Z"
    w2 = N.n("ShaderNodeTexWave", Vector=N.vec(N.math("MULTIPLY", X, 0.25), seed + 4, N.math("ADD", zz, 0.37)), Scale=freq * 0.06, Distortion=5.0, Detail=2.0)
    w2.wave_type = "BANDS"; w2.bands_direction = "Z"
    lam = N.math("ADD", N.math("MULTIPLY", w1.outputs["Fac"], 0.6), N.math("MULTIPLY", w2.outputs["Fac"], 0.4))
    # beds fade in and out: some stretches are almost massive
    amp = N.smooth(N.noise(N.vec(X, seed + 6, N.math("MULTIPLY", Z, 2.0)), 2.4, 2), 0.3, 0.7)
    lam = N.math("ADD", 0.5, N.math("MULTIPLY", N.math("SUBTRACT", lam, 0.5), N.math("ADD", 0.35, N.math("MULTIPLY", amp, 0.65))))
    col = N.ramp(N.smooth(lam, 0.22, 0.78), [(0.0, srgb(alt)), (0.6, srgb(base)), (1.0, srgb(base))])
    height = N.math("MULTIPLY", lam, ex.get("relief", 1.0))
    # grain
    grain = N.noise(P, 520, 2)
    gl = N.ramp(grain, [(0.3, (0.93, 0.93, 0.93)), (0.7, (1.06, 1.06, 1.06))])
    mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs["Factor"].default_value = 1
    nt.links.new(col, mul.inputs["A"]); nt.links.new(gl, mul.inputs["B"]); col = mul.outputs[2]
    if ex.get("speck"):
        sp = N.noise(N.vec(X, 7.0 + seed, Z), 260, 1)
        col = N.mix(N.smooth(sp, ex["speck"], ex["speck"] + 0.02), col, srgb(acc))
        if ex.get("white"):
            sw = N.noise(N.vec(X, 19.0 + seed, Z), 230, 1)
            col = N.mix(N.smooth(sw, 0.64, 0.66), col, srgb("#f0eef2"))
    if ex.get("spots"):   # round spots: shells, or green reduction spots in red mud
        sc, rad, keep = ex["spots"]
        v = N.n("ShaderNodeTexVoronoi", Vector=N.vec(X, seed * 1.7, N.math("MULTIPLY", Z, 1.25)), Scale=sc)
        v.feature = "F1"
        rnd = N.n("ShaderNodeSeparateColor", Color=v.outputs["Color"]).outputs[0]
        r = N.math("MULTIPLY", rad, N.math("ADD", 0.55, N.math("MULTIPLY", rnd, 0.6)))
        spot = N.math("MULTIPLY", N.smooth(N.math("SUBTRACT", r, v.outputs["Distance"]), 0.0, 0.03), N.math("GREATER_THAN", rnd, keep))
        col = N.mix(spot, col, srgb(acc)); height = N.math("ADD", height, N.math("MULTIPLY", spot, 0.4))
    if ex.get("pebbles"):   # a sawn conglomerate: rounded pebbles cut through, lying flat in sand
        pal = ["#6a6c73", "#9a948c", "#b7a99a", "#857266", "#cfc8bd", "#77837d", "#a38676", "#8b8f99"]
        pg = N.ramp(N.noise(P, 90, 3), [(0.3, (0.9, 0.9, 0.9)), (0.7, (1.07, 1.07, 1.07))])
        for scale, fill, salt in ((ex["pebbles"], 0.36, 0.0), (ex["pebbles"] * 1.9, 0.34, 5.0), (ex["pebbles"] * 4.2, 0.3, 9.0)):
            # warp the cells so no pebble is a perfect ellipse
            wx = N.math("ADD", X, N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, salt, Z), scale * 1.1, 2), 0.5), 0.6 / scale))
            pv = N.n("ShaderNodeTexVoronoi", Vector=N.vec(N.math("MULTIPLY", wx, 0.75), seed + salt, N.math("MULTIPLY", Z, 1.35)), Scale=scale, Randomness=1.0)
            pv.feature = "F1"
            rnd = N.n("ShaderNodeSeparateColor", Color=pv.outputs["Color"]).outputs[0]
            r = N.math("MULTIPLY", fill, N.math("ADD", 0.7, N.math("MULTIPLY", rnd, 0.6)))
            peb = N.smooth(N.math("SUBTRACT", r, pv.outputs["Distance"]), 0.0, 0.025)
            pcol = N.ramp(rnd, [(i / len(pal), srgb(h)) for i, h in enumerate(pal)], True)
            mm = nt.nodes.new("ShaderNodeMix"); mm.data_type = "RGBA"; mm.blend_type = "MULTIPLY"; mm.inputs["Factor"].default_value = 1
            nt.links.new(pcol, mm.inputs["A"]); nt.links.new(pg, mm.inputs["B"])
            col = N.mix(peb, col, mm.outputs[2]); height = N.math("ADD", height, N.math("MULTIPLY", peb, 0.7))
    if ex.get("mottle"):    # burrows: soft paler patches
        mt = N.smooth(N.noise(N.vec(X, seed, N.math("MULTIPLY", Z, 1.8)), 5.5, 3), ex["mottle"], ex["mottle"] + 0.1)
        col = N.mix(N.math("MULTIPLY", mt, 0.8), col, srgb(acc))
    if ex.get("flints"):    # flint nodules strung along two beds, dark with a pale rind
        wx = N.math("ADD", X, N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, 3.0, Z), 14, 3), 0.5), 0.07))
        wz = N.math("ADD", Z, N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, 8.0, Z), 14, 3), 0.5), 0.05))
        fv = N.n("ShaderNodeTexVoronoi", Vector=N.vec(wx, seed, N.math("MULTIPLY", wz, 2.4)), Scale=ex["flints"])
        fv.feature = "F1"
        bed = N.smooth(N.math("SINE", N.math("MULTIPLY", zz, 9.0)), 0.5, 0.85)
        fl = N.math("MULTIPLY", N.smooth(N.math("SUBTRACT", 0.21, fv.outputs["Distance"]), 0.0, 0.015), bed)
        rind = N.math("MULTIPLY", N.smooth(N.math("SUBTRACT", 0.25, fv.outputs["Distance"]), 0.0, 0.015), bed)
        inner = N.ramp(N.noise(P, 40, 3), [(0.35, srgb(acc)), (0.65, srgb("#5d5f69"))])
        col = N.mix(rind, col, srgb("#c4c3bf")); col = N.mix(fl, col, inner)
        height = N.math("ADD", height, N.math("MULTIPLY", rind, 0.9))
    if ex.get("stylo"):     # stylolites: thin dark seams, jagged like a seismograph
        jag = N.math("MULTIPLY", N.math("SUBTRACT", N.noise(N.vec(X, seed, zz), 45, 8, 0.8), 0.5), 0.05)
        f = N.math("FRACT", N.math("MULTIPLY", N.math("ADD", zz, jag), ex["stylo"]))
        line = N.math("SUBTRACT", 1.0, N.smooth(N.math("ABSOLUTE", N.math("SUBTRACT", f, 0.5)), 0.0, 0.012))
        col = N.mix(N.math("MULTIPLY", line, 0.85), col, srgb(acc))
    if ex.get("photo"):     # the grain of a real rock, photographed: only its light and dark, on our colours
        name, tiles, k = ex["photo"]
        t = img(nt, f"detail-{name}.png", "Non-Color")
        nt.links.new(N.vec(N.math("MULTIPLY", X, tiles), N.math("MULTIPLY", Z, tiles), 0), t.inputs["Vector"])
        d = N.n("ShaderNodeSeparateColor", Color=t.outputs["Color"]).outputs[0]
        dl = N.ramp(d, [(0.0, (1 - k, 1 - k, 1 - k)), (1.0, (1 + k, 1 + k, 1 + k))])
        if ex.get("colour"):   # where the photo's stones carry their own colours, keep some of them
            c = img(nt, f"{name}.jpg")
            nt.links.new(N.vec(N.math("MULTIPLY", X, tiles), N.math("MULTIPLY", Z, tiles), 0), c.inputs["Vector"])
            hs = N.n("ShaderNodeHueSaturation", Color=c.outputs["Color"], Saturation=0.45, Value=1.25)
            col = N.mix(ex["colour"], col, hs.outputs["Color"])
        md = nt.nodes.new("ShaderNodeMix"); md.data_type = "RGBA"; md.blend_type = "MULTIPLY"; md.inputs["Factor"].default_value = 1
        nt.links.new(col, md.inputs["A"]); nt.links.new(dl, md.inputs["B"]); col = md.outputs[2]
        height = N.math("ADD", height, N.math("MULTIPLY", d, 1.2))
    # slow changes of tone across the face, as in any real outcrop
    tone = N.ramp(N.noise(N.vec(X, seed + 2.0, Z), 2.2, 3), [(0.3, (0.93, 0.93, 0.94)), (0.7, (1.05, 1.05, 1.04))])
    mt2 = nt.nodes.new("ShaderNodeMix"); mt2.data_type = "RGBA"; mt2.blend_type = "MULTIPLY"; mt2.inputs["Factor"].default_value = 1
    nt.links.new(col, mt2.inputs["A"]); nt.links.new(tone, mt2.inputs["B"]); col = mt2.outputs[2]
    # the contact: a shadowed seam just under the upper surface
    dz = N.math("SUBTRACT", top, Z)
    seam = N.math("SUBTRACT", 1.0, N.smooth(dz, 0.0, 0.018))
    col = N.mix(N.math("MULTIPLY", seam, 0.35), col, (0.05, 0.05, 0.06))
    nt.links.new(col, b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = ex.get("rough", 0.82)
    nt.links.new(N.smooth(dz, -0.0012, 0.0012), b.inputs["Alpha"])
    bu = N.n("ShaderNodeBump", Strength=0.35, Distance=0.0025, Height=N.math("ADD", height, N.math("MULTIPLY", grain, 0.25)))
    nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])
    return m


def layer_render(spec, seed, path, w, h, Wm=1.0):
    fresh(w, h)
    Hm = Wm * h / w
    bpy.ops.mesh.primitive_plane_add(size=1)
    ob = bpy.context.active_object      # the cut face, facing the camera
    ob.scale = (Wm, Hm, 1); ob.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(rock_mat(spec, seed, Hm))
    # low light from the upper left, as on a road cutting late in the day
    s = bpy.data.lights.new("rake", "SUN"); s.energy = 3.4; s.angle = math.radians(4); s.color = (1.0, 0.96, 0.9)
    so = link(bpy.data.objects.new("rake", s))
    so.rotation_euler = Vector((0.62, 0.55, -0.56)).normalized().to_track_quat("-Z", "Y").to_euler()
    cd = bpy.data.cameras.new("cam"); cd.type = "ORTHO"; cd.ortho_scale = Wm; cd.sensor_fit = "HORIZONTAL"
    cam = link(bpy.data.objects.new("cam", cd)); bpy.context.scene.camera = cam
    cam.location = (0, -2, 0); cam.rotation_euler = (math.radians(90), 0, 0)
    render(path)


def layer(k):
    layer_render(LAYERS[k], 11.0 + k * 3.7, os.path.join(OUT, f"layer-{k}.png"), int(os.environ.get("ARCHIVE_LW", LW)), int(os.environ.get("ARCHIVE_LW", LW)) * LH // LW)


def strip(k):
    """the same rock as a long face, for a layer that runs the width of the page: 1.9 m of it, 60 cm deep"""
    w = int(os.environ.get("ARCHIVE_LW", "2400"))
    *rest, ex = LAYERS[k]
    name, tiles, much = ex["photo"]
    spec = (*rest, {**ex, "photo": (name, tiles * 0.6, much)})   # the photograph repeats less often along so long a face
    layer_render(spec, 11.0 + k * 3.7, os.path.join(OUT, f"strip-{k}.png"), w, round(w * 0.6 / 1.9), Wm=1.9)


def marker():
    layer_render(MARKER, 97.0, os.path.join(OUT, "marker.png"), LW, round(LW * 0.17))


# ---------------------------------------------------------------- the pictures on the cards
# A postcard of the core store: a drill core of one of the twelve rocks, lying on a pale sheet, photographed
# from above at a slant. Picture k shows rock k % 12, laid out one of four ways (whole; broken; close and
# aslant; two runs side by side), each rock two different ways. The rock is the rendered layer itself,
# wrapped round the core, so its beds run across it.
SPECIMENS = 24
PIC_W, PIC_H = 994 * X, 684 * X    # twice the picture's CSS size on the card (archive_webp.py PIC)
SHEETS = ["#bcc6da", "#c6c1d3", "#bccac7", "#c9c9d1"]    # misty blue, lilac, sage, grey


def core_mat(k, along=3.6, side=0.29):
    m, nt, b = principled(f"rock{k}")
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.join(OUT, f"layer-{k}.png"))
    t.extension = "EXTEND"; t.interpolation = "Cubic"
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    def op(kind, a, bb=None):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = kind
        for i, v in enumerate((a, bb)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]
    # across the image: round the core (and straight across on its ends); down the image: along the core
    # mirrored round the core (|angle|), so no seam runs down its length
    ang = op("ABSOLUTE", op("DIVIDE", op("ARCTAN2", sep.outputs["Y"], sep.outputs["Z"]), 2 * math.pi))
    u = op("ADD", op("MULTIPLY", ang, 0.84), side)
    v = op("ADD", op("MULTIPLY", sep.outputs["X"], along), 0.45)   # keep within the rock's opaque rows
    cx = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(u, cx.inputs["X"]); nt.links.new(v, cx.inputs["Y"])
    nt.links.new(cx.outputs["Vector"], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.74
    bw = nt.nodes.new("ShaderNodeRGBToBW"); nt.links.new(t.outputs["Color"], bw.inputs["Color"])
    bu = nt.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = 0.35; bu.inputs["Distance"].default_value = 0.0006
    nt.links.new(bw.outputs["Val"], bu.inputs["Height"]); nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])
    return m


def specimen(k):
    import random
    rnd = random.Random(1009 + k * 31)
    rock, way = k % 12, (k + k // 12) % 4
    broken = way in (1, 3)
    fresh(PIC_W, PIC_H, transparent=False)
    sc = bpy.context.scene
    sc.view_settings.exposure = -1.35
    # the sheet it lies on
    bpy.ops.mesh.primitive_plane_add(size=3)
    sheet_ob = bpy.context.active_object
    pm, pnt, pb = principled("sheet")
    pv = mapping(pnt, "Object", (6.0, 6.0 * 2048 / 1201, 6.0))
    pc = img(pnt, "Paper001_2K-JPG_Color.jpg"); pn = img(pnt, "Paper001_2K-JPG_NormalGL.jpg", "Non-Color")
    for t in (pc, pn):
        pnt.links.new(pv, t.inputs["Vector"])
    hs = pnt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = 0.1
    pnt.links.new(pc.outputs["Color"], hs.inputs["Color"])
    tn = pnt.nodes.new("ShaderNodeMix"); tn.data_type = "RGBA"; tn.blend_type = "MULTIPLY"; tn.inputs["Factor"].default_value = 1.0
    pnt.links.new(hs.outputs["Color"], tn.inputs["A"]); tn.inputs["B"].default_value = (*srgb(SHEETS[(k * 5 + 1) % 4]), 1)
    pnt.links.new(tn.outputs["Result"], pb.inputs["Base Color"]); pb.inputs["Roughness"].default_value = 0.9
    nm = pnt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 0.5
    pnt.links.new(pn.outputs["Color"], nm.inputs["Color"]); pnt.links.new(nm.outputs["Normal"], pb.inputs["Normal"])
    sheet_ob.data.materials.append(pm)
    # the core: one length, or two or three pieces with their broken ends a little apart
    R = 0.026
    # every arrangement fits within about 0.25 m, so one camera distance keeps every core the same size
    mat = core_mat(rock, 3.0 if way == 2 else 3.6, 0.57 if k == 16 else 0.29)   # the second core of the pebbles shows other stones
    if way == 0:
        runs = [([0.21], 0.0)]
    elif way == 1:
        n = rnd.choice((2, 3))
        runs = [([rnd.uniform(0.08, 0.11) if n == 2 else rnd.uniform(0.055, 0.075) for _ in range(n)], 0.0)]
    elif way == 2:
        runs = [([0.235], 0.0)]
    else:
        runs = [([rnd.uniform(0.07, 0.12), rnd.uniform(0.05, 0.09)], -1.4 * R), ([0.2], 1.4 * R)]
    yaw0 = math.radians(rnd.choice((-1, 1)) * rnd.uniform(20, 26) if way == 2 else rnd.uniform(-8, 8))
    for lengths, off in runs:
      total = sum(lengths) + 0.012 * (len(lengths) - 1)
      x = -total / 2
      for i, L in enumerate(lengths):
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R, depth=L)
        ob = bpy.context.active_object
        ob.rotation_euler = (0, math.radians(90), 0)
        bpy.ops.object.transform_apply(rotation=True)
        bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = 0.0012; bv.segments = 3
        for p in ob.data.polygons:
            p.use_smooth = True
        ob.data.materials.append(mat)
        cx = x + L / 2
        yaw = yaw0 + (math.radians(rnd.uniform(-5, 5)) if broken else 0)
        jog = rnd.uniform(-0.004, 0.004) if broken else 0
        ob.location = (cx * math.cos(yaw0) - (off + jog) * math.sin(yaw0), cx * math.sin(yaw0) + (off + jog) * math.cos(yaw0), R)
        ob.rotation_euler = (math.radians(rnd.uniform(0, 360)), 0, yaw)   # rolled to a different face
        if LAYERS[rock][0] == "conglomerate":
            # single stones can be told apart here: the two lines where the picture is mirrored turn to the edges of what
            # the camera sees, and the pieces go on from one another, as one core that broke
            ob.rotation_euler[0] = -math.radians(49)   # as steeply as the camera looks down, give or take five degrees
            ob.data.transform(Matrix.Translation((cx, 0, 0)))
            ob.location.x -= cx * math.cos(yaw); ob.location.y -= cx * math.sin(yaw)
        x += L + 0.012
    # soft daylight from the upper left, a weaker sun for a definite shadow
    a = bpy.data.lights.new("soft", "AREA"); a.shape = "DISK"; a.size = 1.2; a.energy = 170; a.color = (1.0, 0.98, 0.95)
    ao = link(bpy.data.objects.new("soft", a)); ao.location = (-0.9, 0.7, 1.4)
    ao.rotation_euler = (Vector((0, 0, 0)) - ao.location).to_track_quat("-Z", "Y").to_euler()
    s = bpy.data.lights.new("sun", "SUN"); s.energy = 1.2; s.angle = math.radians(3); s.color = (1.0, 0.96, 0.9)
    so = link(bpy.data.objects.new("sun", s))
    so.rotation_euler = Vector((0.55 + rnd.uniform(-0.15, 0.15), -0.5, -0.7)).normalized().to_track_quat("-Z", "Y").to_euler()
    sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.3
    # a camera above and in front, looking down at about fifty degrees
    cd = bpy.data.cameras.new("cam"); cd.lens = 85; cd.sensor_fit = "HORIZONTAL"; cd.sensor_width = 36
    cam = link(bpy.data.objects.new("cam", cd)); sc.camera = cam
    tilt = math.radians(rnd.uniform(44, 54))
    dist = 0.72
    cam.location = (0, -dist * math.cos(tilt), dist * math.sin(tilt) + R)
    cam.rotation_euler = (Vector((0, 0, R)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    render(os.path.join(OUT, f"specimen-{k:02d}.png"))


frames()
for part in PARTS:
    if part == "ledge":
        ledge()
    elif part == "card":
        for kind in ("research", "question", "thought"):
            card(kind)
    elif part == "blank":
        card(None, blank=True)
    elif part == "specimen":
        for k in [int(x) for x in os.environ.get("ARCHIVE_ONLY", "").split(",") if x] or range(SPECIMENS):
            specimen(k)
    elif part == "layer":
        for k in [int(x) for x in os.environ.get("ARCHIVE_ONLY", "").split(",") if x] or range(len(LAYERS)):
            layer(k)
    elif part == "strip":
        for k in [int(x) for x in os.environ.get("ARCHIVE_ONLY", "").split(",") if x] or range(len(LAYERS)):
            strip(k)
    elif part == "marker":
        marker()
