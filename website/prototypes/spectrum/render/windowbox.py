"""A browser window as a shallow box of white card, for "Read in your browser, never uploaded" on the Observatory's page:
a folder goes down into it and stays there, and the flowers grow out of it. Seen straight on, on the page's own ground.
    python windowbox.py OUT [width] [samples]
writes OUT/box.png (the box with its shadow), OUT/front.png (its front alone, to lie over what is in it) and
OUT/folder.png (the folder alone). All three have one frame, so they lie over each other. One unit is the box's width."""
import math, os, sys, tempfile
import bpy
import numpy as np
from fontTools.ttLib import TTFont
from mathutils import Vector

OUT, W, SPP = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1500, int(sys.argv[3]) if len(sys.argv) > 3 else 128
HERE = os.path.dirname(os.path.abspath(__file__)); LOOK = os.path.join(HERE, "../../../../tools/premium-dashboard/look")
VIEW = (1.24, 1.24)                       # what the camera sees: the box is 1 wide and .7 high, and stands low in the picture
BOX = (1.0, .70); LIP = .135; BAR = .082; SIDE = .034


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import addon_utils; addon_utils.enable("cycles", default_set=True)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; c = sc.cycles; c.device = "CPU"; c.samples = SPP; c.use_denoising = True; c.max_bounces = 6
    sc.render.resolution_x, sc.render.resolution_y = W, round(W * VIEW[1] / VIEW[0]); sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"; sc.render.image_settings.color_depth = "16"
    sc.view_settings.view_transform = "Standard"; sc.view_settings.look = "None"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = "ORTHO"; cam.data.ortho_scale = max(VIEW); cam.location = (0, .11, 3)
    w = sc.world = bpy.data.worlds.new("sky"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.80, .86, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .50
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sc.collection.objects.link(sun); sun.data.energy = 1.95; sun.data.color = (1, .95, .87); sun.data.angle = math.radians(9)
    sun.rotation_euler = Vector((.80, -.42, -1.0)).to_track_quat("-Z", "Y").to_euler()
    return sc


def paper(name, color, grain=.5, rough=.86):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Specular IOR Level"].default_value = .25
    co = t.nodes.new("ShaderNodeTexCoord"); far = None
    for scale, amount in ((420, .5), (95, .35), (16, .2)):             # the tooth of the card, its fibres, its slow unevenness
        n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 5; t.links.new(co.outputs["Object"], n.inputs["Vector"])
        bump = t.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = amount * grain; bump.inputs["Distance"].default_value = .0016 if scale > 50 else .006; t.links.new(n.outputs["Fac"], bump.inputs["Height"])
        if far: t.links.new(far.outputs["Normal"], bump.inputs["Normal"])
        far = bump
    t.links.new(far.outputs["Normal"], b.inputs["Normal"])
    return m


def cloth(name, file, size, tone=1.0):
    """a cover's cloth: the photographed board of the tool's own covers, its threads raised by their own light and dark"""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .9; b.inputs["Specular IOR Level"].default_value = .18
    whole = bpy.data.images.load(file); w, h = whole.size; px = np.empty(w * h * 4, np.float32); whole.pixels.foreach_get(px)
    part = px.reshape(h, w, 4)[int(h * .04):int(h * .50), int(w * .10):int(w * .94)]                             # below its label, clear of its spine
    im0 = bpy.data.images.new(name, part.shape[1], part.shape[0]); im0.pixels.foreach_set(np.ascontiguousarray(part).ravel()); im0.pack()
    co = t.nodes.new("ShaderNodeTexCoord"); mp = t.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (size, size * part.shape[1] / part.shape[0], size); mp.inputs["Location"].default_value = (.5, .5, 0); im = t.nodes.new("ShaderNodeTexImage"); im.image = im0; im.extension = "MIRROR"
    t.links.new(co.outputs["Object"], mp.inputs["Vector"]); t.links.new(mp.outputs["Vector"], im.inputs["Vector"])
    g = t.nodes.new("ShaderNodeHueSaturation"); g.inputs["Value"].default_value = tone; t.links.new(im.outputs["Color"], g.inputs["Color"]); t.links.new(g.outputs["Color"], b.inputs["Base Color"])
    bump = t.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = .5; bump.inputs["Distance"].default_value = .0025; t.links.new(im.outputs["Color"], bump.inputs["Height"]); t.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def rounded(x0, y0, x1, y1, r, n=10):
    r = r if isinstance(r, tuple) else (r,) * 4                        # from the lower left, round against the clock
    out = []
    for (cx, cy, a), q in zip(((x0, y0, 180), (x1, y0, 270), (x1, y1, 0), (x0, y1, 90)), r):
        px, py = cx + (q if a in (180, 90) else -q), cy + (q if a in (180, 270) else -q)
        out += [(px + q * math.cos(math.radians(a + 90 * i / n)), py + q * math.sin(math.radians(a + 90 * i / n))) for i in range(n + 1)]
    return out


def sheet(name, outlines, z, thick, mat, bevel=.0022, turn=0, at=(0, 0)):
    """a piece of card cut to the outlines: the first is its edge, the others are holes"""
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "2D"; c.fill_mode = "BOTH"; c.extrude = thick / 2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = 4; c.offset = -bevel
    for pts in outlines:
        s = c.splines.new("POLY"); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for p, (x, y) in zip(s.points, pts): p.co = (x, y, 0, 1)
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); o.location = (*at, z + thick / 2); o.rotation_euler.z = math.radians(turn); c.materials.append(mat)
    return o


def words(text, size, at, z, mat, font):
    f = TTFont(os.path.join(HERE, "../assets/fonts", font)); f.flavor = None; file = os.path.join(tempfile.mkdtemp(), "face.ttf"); f.save(file)
    c = bpy.data.curves.new(text, "FONT"); c.body = text; c.size = size; c.extrude = .0002; c.align_x = "CENTER"; c.font = bpy.data.fonts.load(file)
    o = bpy.data.objects.new(text, c); bpy.context.scene.collection.objects.link(o); o.location = (*at, z); c.materials.append(mat)
    return o


sc = scene()
white, inner, under = paper("card", (.955, .955, .965)), paper("inside", (.80, .84, .93), .7), paper("under", (.62, .68, .86))
x0, x1, y0, y1 = -BOX[0] / 2, BOX[0] / 2, -.42, -.42 + BOX[1]

# the page the box lies on: only its shadow is kept
ground = sheet("ground", [[(-3, -3), (3, -3), (3, 3), (-3, 3)]], -.02, .02, white, 0); ground.is_shadow_catcher = True
back = sheet("back", [rounded(x0 + .004, y0 + .004, x1 - .004, y1 - .004, .02)], 0, .008, inner)
opening = rounded(x0 + SIDE, y0 + LIP, x1 - SIDE, y1 - BAR, .010)
edge = rounded(x0, y0, x1, y1, .022)
walls = sheet("walls", [edge, opening], .008, .062, white)
by = y1 - BAR / 2
dents = [[(x0 + .047 + i * .034 + .0088 * math.cos(math.tau * a / 40), by + .0088 * math.sin(math.tau * a / 40)) for a in range(40)] for i in range(3)]
address = rounded(x0 + .205, by - .0165, x1 - .205, by + .0165, .0164)
lining = sheet("lining", [rounded(x0 + .006, y0 + .006, x1 - .006, y1 - .006, .02), rounded(x0 + SIDE - .004, y0 + LIP - .004, x1 - SIDE + .004, y1 - BAR + .004, .012)], .0705, .002, under, .0004)
face = sheet("face", [edge, opening, address, *dents], .0725, .009, white, .0026)
front = [walls, lining, face]

# the folder: two boards in cloth with papers between them; it stands in the box, its lower half behind the front
fx, fy, fw, fh = -.235, y0 + .03, .47, .455
navy = cloth("navy", os.path.join(LOOK, "board-ink.webp"), 1.6, 1.25)
page = paper("page", (.95, .95, .955), .5); ink = paper("ink", (.09, .10, .17)); grey = paper("grey", (.45, .48, .60))
rise = .046                                                                                                   # its tab stands so much over the board, and comes down to it in a soft bend
bend = [(fx + .226 - .052 * u, fy + fh + rise * (.5 - .5 * math.cos(math.pi * u))) for u in (i / 14 for i in range(15))]
tab = [(fx, fy), (fx + fw, fy), *rounded(fx, fy, fx + fw, fy + fh, .012)[22:33], *bend, *rounded(fx, fy, fx + .18, fy + fh + rise, .011)[33:44]]
folder = [sheet("board", [tab], .012, .006, navy, .0016)]
for i, (dx, dy, turn) in enumerate(((.016, .022, .8), (.026, .012, -1.0), (.02, -.002, .2))):
    sh = sheet(f"page{i}", [rounded(0, 0, fw - .046, fh - .02, .001)], .0185 + i * .0032, .0022, page, .0004, turn, (fx + dx, fy + dy)); folder.append(sh)
    if i == 2:
        for k, long in enumerate((.10, .27, .33, .21, .30)):          # a conversation, as its lines
            folder.append(sheet(f"line{k}", [[(0, 0), (long, 0), (long, .0042 if k else .0075), (0, .0042 if k else .0075)]], .0185 + i * .0032 + .0021, .0003, ink if not k else grey, 0, turn, (fx + dx + .034 + (.02 if k in (2, 4) else 0), fy + dy + fh - .058 - k * .0185)))
folder.append(sheet("cover", [rounded(fx, fy, fx + fw, fy + fh - .118, (.002, .002, .012, .012))], .031, .007, navy, .002))
seat = rounded(fx + .115, fy + fh - .262, fx + fw - .115, fy + fh - .152, .004)                                  # the label lies in a shallow bed in the cloth
folder.append(sheet("label", [seat], .0375, .0016, page, .0005))
folder.append(words("runs", .052, (fx + fw / 2, fy + fh - .219), .0393, ink, "cormorant-garamond.woff2"))


def shoot(name, seen, casting):
    """render the parts in `seen`; those in `casting` only throw their shadow and light"""
    for o in sc.collection.objects:
        if o.type not in ("CURVE", "FONT"): continue
        o.hide_render = o not in seen and o not in casting; o.visible_camera = o in seen
    sc.render.filepath = os.path.join(OUT, name + ".png"); bpy.ops.render.render(write_still=True)


os.makedirs(OUT, exist_ok=True)
which = os.environ.get("ONLY", "box front folder").split()
if "box" in which: shoot("box", [ground, back, *front], [])
if "front" in which: shoot("front", front, [back])
if "folder" in which: shoot("folder", folder, [back])
if "all" in which: shoot("all", [ground, back, *front, *folder], [])


# For the page: WebP at this size, the box's shadow in the blue-grey of the flowers' own shadows instead of black
from PIL import Image
def picture(name): return np.asarray(Image.open(os.path.join(OUT, name + ".png")).convert("RGBA")).astype(np.float32)
if {"box", "front"} <= set(which):
    box, face = picture("box"), picture("front"); inside = np.zeros(box.shape[:2], bool)
    ys, xs = np.nonzero(face[..., 3] > 127); inside[ys.min():ys.max() + 1, xs.min():xs.max() + 1] = True          # the box and what it closes in; round it lies its shadow
    solid = np.where(inside & (box[..., 3] > 250), 1.0, 0.0)[..., None]
    shadow = np.dstack([np.full(box.shape[:2], v, np.float32) for v in (52, 60, 110)] + [box[..., 3] * .62])
    Image.fromarray((box * solid + shadow * (1 - solid)).clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, "window.webp"), quality=90, method=6)
    Image.fromarray(face.clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, "window-front.webp"), quality=90, method=6)
if "folder" in which: Image.fromarray(picture("folder").clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, "window-folder.webp"), quality=90, method=6)
