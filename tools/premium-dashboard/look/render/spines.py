"""The dossiers on the catalogue's shelf: their backs, six thicknesses in each cloth, seen from the front and a little above.
usage: python spines.py OUT_DIR PX_PER_METRE SAMPLES [name ...]       renders them            (in use: 2800, 96; needs bpy)
       python spines.py OUT_DIR sheet LOOK/spines.webp                 puts them on one sheet  (needs pillow)
The page sets the words on the empty label. The places on the sheet are printed for look/look.css and app/15-catalogue.js."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
CLOTH = {"ink": (.060, .055, .120), "mauve": (.33, .265, .41), "rose": (.68, .43, .49), "mist": (.44, .49, .66), "pearl": (.70, .70, .76)}      # as covers.py
THICK, H, TILT, AIR = (.021, .027, .034, .042, .051, .062), .250, 10, .003      # metres and degrees
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)

def bow(w, x, deep):
    """how far the back stands out towards the reader at x: boards, a groove beside each, the round back between them"""
    b, g = .0021, .0036; r = w / 2 - g; a = abs(x)
    if a > w / 2 - b: return .0010 + .0008 * math.sin((w / 2 - a) / b * math.pi)
    if a > r: t = (a - r) / (g - b); return .0010 - .0016 * math.sin(t * math.pi) + (1 - t) * .0006
    return .0016 + deep * (1 - (a / r) ** 2) ** .62

def book(w, col):
    import bpy
    from goods import linen, mat, box
    cloth, page, card, edge, band = linen(col, axes="XZ"), mat("page", (.90, .89, .90), .85, .7, 90, 0, (90, 1, 1), .0008), mat("card", (.93, .92, .92), .85, .5, 260, 0, None, .0003), mat("edge", tuple(c * .50 for c in col), .7), mat("band", (.80, .78, .84), .6, .8, 500, .3, (1, 1, 1), .0006)
    deep = .0030 + w * .085; n = 96; xs = [-w / 2 + w * i / n for i in range(n + 1)]
    def skin(x0, x1, z0, z1, out, m, rows=2, thick=.0007):
        """a piece of the back between two edges and two heights, lying `out` over the cloth"""
        q = [x0 + (x1 - x0) * i / n for i in range(n + 1)]; v = [(x, -bow(w, x, deep) - out, z0 + (z1 - z0) * j / rows) for j in range(rows + 1) for x in q]
        f = [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(rows) for i in range(n)]
        me = bpy.data.meshes.new("s"); me.from_pydata(v, [], f); me.materials.append(m); o = bpy.data.objects.new("s", me); bpy.context.scene.collection.objects.link(o)
        k = o.modifiers.new("t", "SOLIDIFY"); k.thickness = thick; k.offset = -1
        for p in me.polygons: p.use_smooth = True
        return o
    skin(-w / 2, w / 2, 0, H, 0, cloth, 40, .0016)
    for s in (-1, 1): box(s * (w / 2 - .00105), .064, 0, .0021, .130, H, cloth, .0007)      # the two boards run back
    box(0, .062, .004, w - .0044, .118, H - .0085, page, .0002)                               # the leaves stand a little lower
    r = w / 2 - .0040
    v = [(r * math.cos(a), -.0002 - deep * .55 * math.sin(a), H - .0052 + .0016 * math.sin(b)) for b in (0, math.pi / 2, math.pi) for a in [math.pi * i / 40 for i in range(41)]]
    me = bpy.data.meshes.new("h"); me.from_pydata(v, [], [(j * 41 + i, j * 41 + i + 1, (j + 1) * 41 + i + 1, (j + 1) * 41 + i) for j in range(2) for i in range(40)]); me.materials.append(band); bpy.context.scene.collection.objects.link(bpy.data.objects.new("h", me))
    g = w / 2 - .0036
    for z in (.020, .0232, H - .0265, H - .0233): skin(-g, g, z, z + .0010, .00012, edge, 1, .0003)      # two pressed lines at head and foot
    e = w / 2 - .0043 - w * .02; skin(-e - .0006, e + .0006, .0726, .2134, .00016, edge, 8, .0003); skin(-e, e, .0732, .2128, .0005, card, 8, .0004)      # the label

def render(ppm, spp, only):
    import bpy
    from mathutils import Vector
    for name, col in CLOTH.items():
        if only and name not in only: continue
        for i, w in enumerate(THICK):
            bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
            s.render.engine = "CYCLES"; s.cycles.samples = spp; s.cycles.use_denoising = True; s.render.film_transparent = True; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = .72
            book(w, col)
            wd = bpy.data.worlds.new("w"); s.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.80, .84, 1, 1); bg.inputs[1].default_value = .30
            def area(loc, size, power, tint):
                d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = power; d.color = tint; o = bpy.data.objects.new("a", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, H * .55)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
            area((-.52, -.42, .62), .16, 6.0, (1, .95, .90)); area((.7, -.9, .3), .9, 1.5, (.86, .88, 1))
            e = math.radians(TILT); tall = H * math.cos(e) + .024 + 2 * AIR; wide = w + 2 * AIR; cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = max(wide, tall); c = bpy.data.objects.new("c", cam); s.collection.objects.link(c); s.camera = c
            up = Vector((0, math.sin(e), math.cos(e))); c.rotation_euler = (math.radians(90) - e, 0, 0); c.location = Vector((0, -math.cos(e) * 3, math.sin(e) * 3)) + up * (tall / 2 - AIR - .003)
            s.render.resolution_x = round(wide * ppm); s.render.resolution_y = round(tall * ppm); s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.filepath = os.path.join(OUT, f"{name}-{i}.png"); bpy.ops.render.render(write_still=True); print("done", name, i, flush=True)

def sheet(to):
    from PIL import Image
    ims = {(n, i): Image.open(f"{OUT}/{n}-{i}.png").convert("RGBA") for n in CLOTH for i in range(len(THICK))}; h = ims["ink", 0].height; x, at = 0, []
    for i in range(len(THICK)): w = ims["ink", i].width; at.append((x, w)); x += w + 4
    s = Image.new("RGBA", (x, (h + 4) * len(CLOTH)))
    for (n, i), im in ims.items(): s.paste(im, (at[i][0], list(CLOTH).index(n) * (h + 4)))
    s.save(to, "WEBP", quality=88, alpha_quality=92, method=6); print(s.size, "row", h + 4, "of", h, at, os.path.getsize(to) // 1024, "KB")

if __name__ == "__main__":
    if sys.argv[2] == "sheet": sheet(sys.argv[3])
    else: render(int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:])
