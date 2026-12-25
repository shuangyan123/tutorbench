"""The dossiers that stand in the catalogue's drawer: their upper halves, seen from the front and a little above.
usage: python covers.py OUT_DIR PX_WIDE SAMPLES [board] [name ...]      (in use: 900, 128; board: 1100, 96; needs bpy)
Writes OUT_DIR/cover-<name>.png, see-through around the dossier. The page sets the words on the empty label.
With the word "board": OUT_DIR/board-<name>.png, the whole front board from straight above, which the page swings open."""
import bpy, sys, math, os, random
from mathutils import Vector
from goods import linen, mat, box
OUT, PX, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); ONLY = [a for a in sys.argv[4:] if a != "board"]; BOARD = "board" in sys.argv[4:]; os.makedirs(OUT, exist_ok=True)
CLOTH = {   # one cloth for each kind of evaluation: colour, where the tab stands
    "ink": ((.060, .055, .120), .055), "mauve": ((.33, .265, .41), -.050), "rose": ((.68, .43, .49), .010), "mist": ((.44, .49, .66), -.075), "pearl": ((.70, .70, .76), .035)}
if BOARD: CLOTH["desk"] = CLOTH["mauve"]     # the one that lies on the empty desk (desk.py), with its small label
W, H, D, TILT = .215, .290, .017, 27     # metres; how far above the camera looks from, in degrees
for name, (col, tab) in CLOTH.items():
    if ONLY and name not in ONLY: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; random.seed(len(name))
    s.render.engine = "CYCLES"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.render.film_transparent = True; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = .72
    cloth, page, card = linen(col), mat("page", (.92, .91, .92), .85, .6, 60, 0, (.4, 1, 40), .0008), mat("card", (.93, .92, .92), .85, .5, 260, 0, None, .0003)
    edge = mat("edge", tuple(c * .55 for c in col), .7)
    holder = bpy.data.objects.new("dossier", None); s.collection.objects.link(holder); was = set(bpy.data.objects)
    # built lying down, front cover up, then stood on its lower edge
    if not BOARD: box(0, 0, 0, W, H, .0024, cloth, .0009, 0, .007)
    for k in range(0 if BOARD else 5): box(.001 + random.uniform(-.0008, .0008), random.uniform(-.0012, .0004), .0024 + D * k / 5, W - .009, H - .004, D / 5 - .0003, page, .0004, math.radians(random.uniform(-.25, .25)), .002)
    if not BOARD: box(tab, H / 2 + .004, .0024 + D * .55, .040, .020, .0009, card, .0003, 0, .004)
    box(.0012, 0, D + .0024, W - .0024, H, .0024, cloth, .0009, 0, .007)
    if not BOARD: box(-W / 2 + .001, 0, 0, .0026, H, D + .0048, cloth, .0010, 0, .001)
    box(-W / 2 + .014, 0, D + .00475, .0016, H - .001, .0002, edge, 0)                      # the hinge
    if name == "desk": box(0, .075, D + .0046, .105, .055, .0006, card, .0002, 0, .003)
    else: box(.006, .062, D + .0047, .150, .094, .0004, edge, .0001, 0, .003); box(.006, .062, D + .0048, .147, .091, .0007, card, .0002, 0, .002)
    for o in set(bpy.data.objects) - was: o.parent = holder
    if not BOARD: holder.rotation_euler = (math.radians(90), 0, 0)
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.80, .84, 1, 1); bg.inputs[1].default_value = .30
    def area(loc, size, power, tint):
        d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = power; d.color = tint; o = bpy.data.objects.new("a", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, .06)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    turn = (lambda x, y, z: (x, z, -y)) if BOARD else (lambda *p: p)          # the same light on a board that lies down
    area(turn(-.46, -.30, .52), .16, 4.6, (1, .95, .90)); area(turn(.7, -.9, .3), .9, 1.5, (.86, .88, 1))
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; c = bpy.data.objects.new("c", cam); s.collection.objects.link(c); s.camera = c; e = math.radians(TILT)
    if BOARD:
        wide, tall = W, H; cam.ortho_scale = max(wide, tall); s.render.resolution_x = PX; s.render.resolution_y = round(PX * tall / wide); c.location = (.0012, 0, 3)
        s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.filepath = os.path.join(OUT, f"board-{name}.png"); bpy.ops.render.render(write_still=True); print("done", name, flush=True); continue
    # the frame: a little air at the sides and over the tab, down to a third of the way up the cover
    wide, tall = W + .014, .205; cam.ortho_scale = wide if wide > tall else tall; s.render.resolution_x = PX; s.render.resolution_y = round(PX * tall / wide)
    top = Vector((0, -D, H / 2 + .020)); mid = top.dot(Vector((0, math.sin(e), math.cos(e)))) + .004 - tall / 2
    c.rotation_euler = (math.radians(90) - e, 0, 0); c.location = Vector((0, -math.cos(e) * 3, math.sin(e) * 3)) + Vector((0, math.sin(e), math.cos(e))) * mid
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.filepath = os.path.join(OUT, f"cover-{name}.png"); bpy.ops.render.render(write_still=True); print("done", name, flush=True)
