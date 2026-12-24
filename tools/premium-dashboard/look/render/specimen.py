"""The parts of a glass specimen (stem, leaves, heads), rendered one by one on a clear ground.
One unit is one tutor turn of the stem. usage: python specimen.py OUT_DIR PX_PER_UNIT SAMPLES [part ...]"""
import bpy, sys, math, json, os, random
from mathutils import Vector, Matrix
OUT, PPU, SPP, ONLY = "", 160, 48, []
if __name__ == "__main__": OUT, PPU, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); ONLY = sys.argv[4:]; os.makedirs(OUT, exist_ok=True)
INDIGO, RED, STEM, CLEAR, PALE = (.13, .19, .66), (.90, .07, .06), (.30, .46, .52), (.86, .90, .98), (.55, .62, .92)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = SPP
    s.cycles.use_denoising = True; s.cycles.max_bounces = 16; s.cycles.transmission_bounces = 14; s.cycles.transparent_max_bounces = 16
    s.cycles.caustics_refractive = True; s.cycles.caustics_reflective = False
    s.render.film_transparent = True; s.cycles.film_transparent_glass = True; s.cycles.film_transparent_roughness = .25
    s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.image_settings.color_depth = "8"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; n = w.node_tree.nodes; l = w.node_tree.links
    # a bright room with darker sides: glass takes its drawing from the dark at its edges
    tc = n.new("ShaderNodeTexCoord"); sep = n.new("ShaderNodeSeparateXYZ"); ramp = n.new("ShaderNodeValToRGB")
    ab = n.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"
    l.new(tc.outputs["Generated"], sep.inputs[0]); l.new(sep.outputs["X"], ab.inputs[0]); l.new(ab.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = .0; e[0].color = (.92, .95, 1, 1); e[1].position = .95; e[1].color = (.20, .30, .52, 1)
    m = ramp.color_ramp.elements.new(.55); m.color = (.70, .76, .95, 1)
    l.new(ramp.outputs[0], n["Background"].inputs[0]); n["Background"].inputs[1].default_value = 1.0
    def area(loc, size, power, col, sy=None):
        d = bpy.data.lights.new("a", "AREA"); d.shape = "RECTANGLE"; d.size = size; d.size_y = sy or size; d.energy = power; d.color = col
        o = bpy.data.objects.new("a", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False
    area((-4, -5, 5), 2.2, 420, (1, .98, .95), 3.4)      # the window
    area((5, -3, 1), 1.6, 90, (1, .82, .80), 3)        # a little peach from the other side
    area((0, 6, 3), 5, 300, (.86, .90, 1))              # behind, so the glass glows through

def glass(name, col, rough=.06, dens=1.0, trans=1.0, coat=.3):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*[c ** dens for c in col], 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Transmission Weight"].default_value = trans; b.inputs["IOR"].default_value = 1.46; b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .03
    return m
def obj(name, verts, faces, mat, smooth=True, solid=0, sub=1):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = smooth
    if solid: k = o.modifiers.new("s", "SOLIDIFY"); k.thickness = solid; k.offset = 0
    if sub: k = o.modifiers.new("u", "SUBSURF"); k.levels = sub; k.render_levels = sub
    return o
def tube(points, radii, mat, name="tube", seg=20):
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = 1; c.bevel_resolution = 6; c.resolution_u = 16; c.use_fill_caps = True
    sp = c.splines.new("NURBS"); sp.points.add(len(points) - 1); sp.order_u = 4; sp.use_endpoint_u = True
    for p, q, r in zip(sp.points, points, radii): p.co = (*q, 1); p.radius = r
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); c.materials.append(mat); return o
def ball(loc, r, mat, sc=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=r, location=loc); o = bpy.context.object; o.scale = sc; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o
def blade(length, width, cup=.25, droop=.0, wave=.0, nu=14, nv=9, tipw=.0, base=.12, ph=0):
    """a leaf or petal along +X from the origin, widest past the middle, cupped across and bending along its length"""
    v, f = [], []
    for i in range(nu):
        u = i / (nu - 1); w = width * (max(0, math.sin(math.pi * u ** .8)) ** .75 * (1 - base) + base * (1 - u) ) + tipw * u
        w = max(w, .004)
        ang = -droop * u; x = length * (math.sin(ang) / ang * u if abs(ang) > 1e-4 else u); z = length * ((1 - math.cos(ang)) / ang * u if abs(ang) > 1e-4 else 0) * (1 if ang else 1)
        for j in range(nv):
            t = j / (nv - 1) * 2 - 1; v.append((x, t * w / 2, z + cup * w * t * t + wave * w * math.sin(u * 7 + ph) * t))
    for i in range(nu - 1):
        for j in range(nv - 1): a = i * nv + j; f.append((a, a + nv, a + nv + 1, a + 1))
    return v, f

def leaf(side, level, red=False, clear=False):
    L = [.30, .68, 1.08, 1.62][level] if not clear else .30
    col = RED if red else CLEAR if clear else (.17, .50, .60)
    m = glass("leaf", col, .09 if not clear else .05, 1.15); rib = glass("rib", tuple(c * .55 for c in col), .1)
    root = bpy.data.objects.new("r", None); bpy.context.scene.collection.objects.link(root)
    W = L * .34 + .06
    v, f = blade(L, W, cup=.32, droop=.55, wave=.05, ph=level)
    o = obj("leaf", v, f, m, solid=.035, sub=2); o.parent = root
    # the midrib and the stalk
    pts = [(-.02, 0, -.03)] + [tuple(v[i * 9 + 4]) for i in range(0, 14, 2)]
    r = tube([(p[0], p[1], p[2] + .012) for p in pts], [.040] + [.034 * (1 - i / 9) for i in range(len(pts) - 1)], rib); r.parent = root
    root.rotation_euler = (math.radians(-52), math.radians(-(34 + 4 * level)), 0)     # its face turned to the viewer, rising
    if side < 0:
        flip = bpy.data.objects.new("f", None); bpy.context.scene.collection.objects.link(flip); flip.scale = (-1, 1, 1); root.parent = flip
    return root
def stem():
    m = glass("stem", (.16, .42, .54), .05)
    tube([(0, 0, -.6), (0, 0, 0), (0, 0, .5), (0, 0, 1), (0, 0, 1.6)], [.058] * 5, m)
def node():
    m = glass("stem", (.12, .36, .50), .05); ball((0, 0, 0), .088, m, (1, 1, .72))
def bloom(half=False):
    root = bpy.data.objects.new("r", None); bpy.context.scene.collection.objects.link(root); root.location = (0, 0, .62)
    ink, pale = glass("petal", INDIGO, .10), glass("petal2", (.88, .91, .98), .05)
    random.seed(4)
    for ring, (n, L, W, tilt, off) in enumerate([(9, .74, .40, 12, 0), (8, .60, .34, 34, .5), (6, .40, .24, 56, .2)]):
        for i in range(n):
            a = (i + off) / n * 2 * math.pi + random.uniform(-.05, .05)
            left = math.cos(a) < 0.05
            v, f = blade(L * random.uniform(.96, 1.04), W, cup=.36, droop=-.5, wave=.04, ph=i)
            o = obj("p", v, f, ink if (left or not half) else pale, solid=.03, sub=2)
            o.matrix_local = Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(-math.radians(tilt), 4, "Y") @ Matrix.Translation((.05, 0, 0)); o.parent = root
    gold = glass("st", (.96, .93, 1), .12, trans=.6); 
    for i in range(16):
        a = i * 2.39996; r = .034 * math.sqrt(i); b = ball((r * math.cos(a), r * math.sin(a), .16 + .03 * (1 - r * 5)), .030, gold); b.parent = root
    root.rotation_euler = (math.radians(58), 0, math.radians(0))      # turned to the reader
    root.location = (0, -.05, .60)
    m = glass("stem", (.16, .42, .54), .05)
    tube([(0, 0, -.5), (0, 0, 0), (0, .02, .3), (0, .10, .58)], [.058, .058, .058, .07], m); ball((0, .03, .52), .12, m, (1, 1, .8))
def wilt():
    """the stem's neck has given way: the head hangs, its petals closed and limp"""
    m = glass("stem", (.30, .30, .36), .05); c = glass("r", RED, .09); d = glass("r2", (.60, .03, .05), .09)
    neck = [(0, 0, -.5), (0, 0, 0), (.0, 0, .30), (.10, 0, .56), (.32, 0, .64), (.50, 0, .50), (.55, 0, .34)]
    tube(neck, [.058, .058, .056, .054, .052, .052, .055], m)
    root = bpy.data.objects.new("r", None); bpy.context.scene.collection.objects.link(root); root.location = (.555, 0, .36)
    ball((.555, 0, .34), .10, m, (1, 1, .9)); random.seed(9)
    for n, L, W, tilt, off, mat in [(7, .62, .30, 66, 0, c), (5, .52, .26, 76, .5, d)]:
        for i in range(n):
            a = (i + off) / n * 2 * math.pi
            v, f = blade(L * random.uniform(.85, 1.1), W, cup=.42, droop=random.uniform(-.55, .15), wave=.10, ph=i * 2)
            o = obj("p", v, f, mat, solid=.028, sub=2); o.matrix_local = Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(-math.radians(tilt), 4, "Y") @ Matrix.Translation((.03, 0, 0)); o.parent = root
    root.rotation_euler = (math.radians(180), math.radians(-12), 0)
def bud():
    m = glass("stem", (.16, .42, .54), .05); c = glass("c", (.90, .93, 1), .04)
    tube([(0, 0, -.5), (0, 0, 0), (0, 0, .34)], [.058, .058, .062], m); ball((0, 0, .34), .10, m, (1, 1, .8))
    root = bpy.data.objects.new("r", None); bpy.context.scene.collection.objects.link(root); root.location = (0, 0, .34)
    for n, L, W, tilt, off in [(5, .66, .40, 74, 0), (4, .56, .30, 82, .5)]:
        for i in range(n):
            a = (i + off) / n * 2 * math.pi + .3; v, f = blade(L, W, cup=.5, droop=-.75 if n == 5 else -.4)
            o = obj("p", v, f, c, solid=.03, sub=2); o.matrix_local = Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(-math.radians(tilt - 14), 4, "Y"); o.parent = root

PARTS = {  # name: (build, frame in units: left, bottom, right, top; the joint stands at 0,0)
    "stem": (stem, (-.14, 0, .14, 1)), "node": (node, (-.14, -.14, .14, .14)),
    "good": (lambda: bloom(), (-.95, -.2, .95, 1.5)), "flawed": (lambda: bloom(True), (-.95, -.2, .95, 1.5)),
    "fail": (wilt, (-.35, -.35, 1.05, .85)), "bud": (bud, (-.5, -.2, .5, 1.15)),
}
for lv in range(4):
    for sd, nm in ((1, "r"), (-1, "l")):
        w = [.45, .8, 1.15, 1.6][lv]; h = [.45, .75, 1.05, 1.35][lv]
        fr = (-.12, -.25, w, h) if sd > 0 else (-w, -.25, .12, h)
        PARTS[f"leaf{lv}{nm}"] = ((lambda s=sd, v=lv: leaf(s, v)), fr); PARTS[f"leak{lv}{nm}"] = ((lambda s=sd, v=lv: leaf(s, v, True)), fr)
PARTS["leafxr"] = (lambda: leaf(1, 0, clear=True), (-.12, -.25, .45, .45)); PARTS["leafxl"] = (lambda: leaf(-1, 0, clear=True), (-.45, -.25, .12, .45))
def main():
    man = {}
    for name, (build, (x0, y0, x1, y1)) in PARTS.items():
        man[name] = [x0, y0, x1, y1]
        if ONLY and name not in ONLY: continue
        reset(); build(); s = bpy.context.scene
        cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o
        W, H = x1 - x0, y1 - y0; cam.ortho_scale = max(W, H); cam.sensor_fit = "AUTO"
        o.location = ((x0 + x1) / 2, -20, (y0 + y1) / 2); o.rotation_euler = (math.radians(90), 0, 0)
        s.render.resolution_x = round(W * PPU); s.render.resolution_y = round(H * PPU); s.render.filepath = os.path.join(OUT, name + ".png")
        bpy.ops.render.render(write_still=True); print("done", name, flush=True)
    json.dump(man, open(os.path.join(OUT, "parts.json"), "w"))
if __name__ == "__main__": main()
