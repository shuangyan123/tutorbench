"""The rulers of the other evaluations, one material for each kind, and the cursor that slides along them, from above.
usage: python rulers.py OUT_DIR PX_WIDE SAMPLES [name ...]      (in use: 1500, 160; needs bpy)
Writes OUT_DIR/rule-<name>.png and rule-cursor.png, see-through around them. The page draws the graduations and the
cursor's hairline, since every kind of result has its own unit."""
import bpy, sys, math, os
from mathutils import Vector
from goods import mat, box
OUT, PX, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); ONLY = sys.argv[4:]; os.makedirs(OUT, exist_ok=True)
W, D, H = .300, .0235, .0022; TALL = .0245      # metres; TALL is the height of the picture
def metal(name, col, rough, met=1):
    m = mat(name, col, rough, .35, 90, 0, (1, 90, 1), .0002); m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = met; return m
def clear(col, rough=.04):
    m = mat("clear", col, rough); b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Transmission Weight"].default_value = 1; b.inputs["IOR"].default_value = 1.46; return m
def drill(o, x, r):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=.05, location=(x, 0, 0), vertices=48); c = bpy.context.object; c.hide_render = True
    k = o.modifiers.new("hole", "BOOLEAN"); k.object = c; k.operation = "DIFFERENCE"; o.modifiers.move(len(o.modifiers) - 1, 0)
def scene(px, wide, tall):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = SPP; s.cycles.use_denoising = True
    s.render.film_transparent = True; s.cycles.film_transparent_glass = True; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = .35
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.80, .84, 1, 1); bg.inputs[1].default_value = .42
    def area(loc, size, size_y, power, tint):
        d = bpy.data.lights.new("a", "AREA"); d.shape = "RECTANGLE"; d.size = size; d.size_y = size_y; d.energy = power; d.color = tint; o = bpy.data.objects.new("a", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    area((-.22, .10, .60), .34, .30, 3.3, (1, .965, .93)); area((.40, -.30, .42), .5, .2, 1.6, (.84, .87, 1))
    cam = bpy.data.cameras.new("c"); cam.lens_unit = "FOV"; cam.sensor_fit = "HORIZONTAL"; z = .62; cam.angle = 2 * math.atan(wide / 2 / (z - H)); c = bpy.data.objects.new("c", cam); s.collection.objects.link(c); s.camera = c; c.location = (0, 0, z)
    s.render.resolution_x = px; s.render.resolution_y = round(px * tall / wide); s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; return s
def shoot(s, name): s.render.filepath = os.path.join(OUT, f"rule-{name}.png"); bpy.ops.render.render(write_still=True); print("done", name, flush=True)
BODY = {"steel": lambda: metal("steel", (.70, .72, .78), .30), "ink": lambda: metal("ink", (.022, .023, .046), .42, .35), "clear": lambda: clear((.84, .85, .97))}
for name, make in BODY.items():
    if ONLY and name not in ONLY: continue
    s = scene(PX, W + .001, TALL); drill(box(0, 0, 0, W, D, H, make(), .0005, 0, .0022), W / 2 - .0085, .0032); shoot(s, name)
if not ONLY or "cursor" in ONLY:
    cw, ch = .0240, .0360; s = scene(round(PX * cw / W), cw, ch); st = metal("rail", (.62, .64, .70), .26)
    box(0, 0, .0030, .0205, .0300, .0014, clear((.95, .96, 1), .02), .0004, 0, .0010)
    for y in (-.0150, .0150): box(0, y, .0004, .0225, .0044, .0050, st, .0008, 0, .0012)
    for sx in (-1, 1):
        for y in (-.0150, .0150): bpy.ops.mesh.primitive_cylinder_add(radius=.0008, depth=.0008, location=(sx * .0086, y, .0055), vertices=24); bpy.context.object.data.materials.append(metal("pin", (.25, .26, .32), .3))
    shoot(s, "cursor")
