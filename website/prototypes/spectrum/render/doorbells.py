# Journal cover, "Stop Answering Me with Questions": the brass bell panel of an old apartment house, late sun along the wall.
# One bell is the right one. The name cards are blank on purpose: whoever stands here must know, or ask one good question.
# usage: python doorbells.py OUT.png [W H SPP]
#        the cover is 900 x 1100 at 200 spp (and 1980 x 2420), then tools/build-pictures.py into assets/journal/doorbells*.webp
# tuning (env): EXPO SUN SKY LOOK FOCAL FSTOP CAMX CAMY CAMZ LX LY LZ FX FZ SUNX SUNZ
import math, os, sys
import bpy, bmesh, addon_utils
import numpy as np
from mathutils import Vector

a = sys.argv[1:]; OUT = os.path.abspath(a[0])
W = int(a[1]) if len(a) > 1 else 900; H = int(a[2]) if len(a) > 2 else 1100; SPP = int(a[3]) if len(a) > 3 else 200
E = lambda k, d: float(os.environ.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rng = np.random.default_rng(5)
# units: 1 = 10 cm. The wall is the plane y = 0, the street is at y < 0.


# ---------------------------------------------------------------- shapes
def obj(name, bm, m, smooth=35):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth))
    return me


def put(me, x=0, y=0, z=0, roll=0, name="o"):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (0, roll, 0); return o


def turned(name, prof, m, seg=96, smooth=40):
    """a lathe: prof = (radius, height off the wall); height grows towards the street"""
    bm = bmesh.new(); rings = []
    for r, h in prof: rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), -h, r * math.sin(2 * math.pi * i / seg))) for i in range(seg)] if r > 1e-6 else [bm.verts.new((0, -h, 0))])
    for p, q in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(p) == 1: bm.faces.new((p[0], q[j], q[i]))
            elif len(q) == 1: bm.faces.new((p[i], p[j], q[0]))
            else: bm.faces.new((p[i], p[j], q[j], q[i]))
    return obj(name, bm, m, smooth)


def slab(name, w, h, y0, y1, m, rad=.05, bevel=.02, seg=5, hole=None):
    """a plate parallel to the wall with rounded corners; hole = (w, h): a frame"""
    def ring(w, h, rad, n=10):
        out = []
        for cx, cz, a0 in ((w / 2 - rad, h / 2 - rad, 0), (-w / 2 + rad, h / 2 - rad, 90), (-w / 2 + rad, -h / 2 + rad, 180), (w / 2 - rad, -h / 2 + rad, 270)):
            for i in range(n + 1): t = math.radians(a0 + 90 * i / n); out.append((cx + rad * math.cos(t), cz + rad * math.sin(t)))
        return out
    bm = bmesh.new(); o = ring(w, h, rad); f = [bm.verts.new((x, -y1, z)) for x, z in o]; b = [bm.verts.new((x, -y0, z)) for x, z in o]; n = len(o)
    for i in range(n): bm.faces.new((f[i], f[(i + 1) % n], b[(i + 1) % n], b[i]))
    if hole:
        q = ring(hole[0], hole[1], max(rad * .35, .01)); fi = [bm.verts.new((x, -y1, z)) for x, z in q]; bi = [bm.verts.new((x, -y0, z)) for x, z in q]
        for i in range(n): bm.faces.new((f[i], f[(i + 1) % n], fi[(i + 1) % n], fi[i])); bm.faces.new((fi[i], fi[(i + 1) % n], bi[(i + 1) % n], bi[i]))
    else: bm.faces.new(f); bm.faces.new(b[::-1])
    me = obj(name, bm, m, 40)
    if bevel:
        t = bpy.data.objects.new("t", me); sc.collection.objects.link(t); md = t.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = seg; md.limit_method = "ANGLE"; md.angle_limit = math.radians(40)
        me2 = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t)
        for p in me2.polygons: p.use_smooth = True
        me2.set_sharp_from_angle(angle=math.radians(50)); return me2
    return me


# ---------------------------------------------------------------- materials
class G:
    """a small helper for shader graphs"""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes["Principled BSDF"]; s.pos = s.n("ShaderNodeNewGeometry").outputs["Position"]

    def n(s, kind, **kw):
        x = s.t.nodes.new(kind)
        for k, v in kw.items(): setattr(x, k, v)
        return x

    def link(s, a, b): s.t.links.new(a, b)

    def noise(s, scale, detail=4, rough=.5, stretch=(1, 1, 1), dist=0):
        mp = s.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch; s.link(s.pos, mp.inputs["Vector"])
        x = s.n("ShaderNodeTexNoise"); x.inputs["Scale"].default_value = scale; x.inputs["Detail"].default_value = detail; x.inputs["Roughness"].default_value = rough; x.inputs["Distortion"].default_value = dist; s.link(mp.outputs[0], x.inputs["Vector"]); return x.outputs["Fac"]

    def ramp(s, f, *stops):
        x = s.n("ShaderNodeValToRGB"); e = x.color_ramp.elements
        for i, (p, c) in enumerate(stops):
            el = e[i] if i < 2 else e.new(p); el.position = p; el.color = (*c, 1) if len(c) == 3 else c
        s.link(f, x.inputs["Fac"]); return x.outputs["Color"]

    def rng(s, f, a, b, c, d, smooth=True):
        x = s.n("ShaderNodeMapRange"); x.interpolation_type = "SMOOTHSTEP" if smooth else "LINEAR"
        for k, v in zip(("From Min", "From Max", "To Min", "To Max"), (a, b, c, d)): x.inputs[k].default_value = v
        s.link(f, x.inputs["Value"]); return x.outputs["Result"]

    def mix(s, f, a, b, mode="MIX"):
        x = s.n("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        for k, v in (("Factor", f), ("A", a), ("B", b)):
            if isinstance(v, tuple): x.inputs[k].default_value = (*v, 1)
            elif isinstance(v, (int, float)): x.inputs[k].default_value = v
            else: s.link(v, x.inputs[k])
        return x.outputs["Result"]

    def bump(s, *layers):
        nrm = None
        for h, st, d in layers:
            x = s.n("ShaderNodeBump"); x.inputs["Strength"].default_value = st; x.inputs["Distance"].default_value = d; s.link(h, x.inputs["Height"])
            if nrm: s.link(nrm, x.inputs["Normal"])
            nrm = x.outputs["Normal"]
        s.link(nrm, s.b.inputs["Normal"])

    def set(s, **kw):
        for k, v in kw.items():
            k = k.replace("_", " ")
            if isinstance(v, (int, float)): s.b.inputs[k].default_value = v
            elif isinstance(v, tuple): s.b.inputs[k].default_value = (*v, 1)
            else: s.link(v, s.b.inputs[k])
        return s.m


def brass(name, base=(.78, .5, .2), dark=(.2, .1, .035), wear=.5, rough=(.2, .42), brushed=True):
    """brass that is polished by hands and tarnished where nobody rubs it: grime gathers in the corners"""
    g = G(name); ao = g.n("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = .28; ao.samples = 8
    corner = g.rng(ao.outputs["AO"], .35, .95, 1, 0); cloud = g.noise(1.3, 6, .62); spots = g.noise(9, 5, .65)
    t = g.n("ShaderNodeMath", operation="MULTIPLY_ADD"); g.link(corner, t.inputs[0]); t.inputs[1].default_value = .85; g.link(g.rng(cloud, wear, wear + .28, 0, .55), t.inputs[2])
    c = g.mix(t.outputs[0], base, dark); c = g.mix(g.rng(spots, .6, .75, 0, .35 if brushed else .06), c, dark)
    ln = g.noise(1.0, 4, .62, (.7, 150, 150) if brushed else (.9, .9, .9)); fine = g.noise(55, 4)
    r = g.n("ShaderNodeMath", operation="MULTIPLY_ADD"); g.link(t.outputs[0], r.inputs[0]); r.inputs[1].default_value = .3; g.link(g.rng(ln, .25, .75, *rough), r.inputs[2])
    g.bump((ln, .05 if brushed else .004, .0025), (cloud, .06, .03), (fine, .03 if brushed else .008, .003)); return g.set(Base_Color=c, Metallic=1.0, Roughness=r.outputs[0])


# old plaster under many coats of rose paint, worn at the plate, rain marks below it
g = G("wall"); big, mid, fin = g.noise(.32, 7, .6), g.noise(2.4, 8, .62), g.noise(30, 5, .6)
c = g.ramp(big, (.3, (.5, .215, .165)), (.52, (.62, .3, .23)), (.72, (.7, .39, .31)))
c = g.mix(g.rng(mid, .56, .74, 0, .5), c, (.76, .49, .4)); c = g.mix(g.rng(g.noise(1.0, 6, .6, (1, 1, .12)), .55, .8, 0, .5), c, (.36, .15, .12))
chip = g.rng(g.noise(1.55, 9, .68, dist=.4), .69, .7, 0, 1, False); c = g.mix(chip, c, (.74, .66, .56))
hair = g.n("ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE"); hair.inputs["Scale"].default_value = .42; dw = g.n("ShaderNodeMix", data_type="VECTOR"); dw.inputs["Factor"].default_value = .12
nv = g.n("ShaderNodeTexNoise"); nv.inputs["Scale"].default_value = 2.2; nv.inputs["Detail"].default_value = 8; g.link(g.pos, nv.inputs["Vector"]); g.link(g.pos, dw.inputs[4]); g.link(nv.outputs["Color"], dw.inputs[5]); g.link(dw.outputs[1], hair.inputs["Vector"])
crack = g.rng(hair.outputs["Distance"], 0, .0045, 1, 0); c = g.mix(g.n("ShaderNodeValue").outputs[0], c, c); ck = g.n("ShaderNodeMath", operation="MULTIPLY"); g.link(crack, ck.inputs[0]); g.link(g.rng(big, .45, .6, 0, .7), ck.inputs[1]); c = g.mix(ck.outputs[0], c, (.2, .08, .065))
g.bump((big, .5, .5), (mid, .5, .12), (fin, .32, .02), (chip, -.6, .03), (ck.outputs[0], -.5, .03)); WALL = g.set(Base_Color=c, Roughness=.82)

PLATE = brass("plate", (.72, .5, .24), (.15, .085, .035), .5, (.24, .36)); RING = brass("ring", (.82, .58, .28), (.12, .065, .028), .56, (.1, .18), False); FRAME = brass("frame", (.78, .54, .26), (.11, .06, .026), .55, (.14, .24), False)
g = G("button"); fm = g.noise(16, 4); BUTTON = g.set(Base_Color=g.mix(g.rng(g.noise(3, 5), .45, .75, 0, .5), (.86, .8, .68), (.74, .62, .44)), Roughness=g.rng(fm, .3, .7, .1, .2), Coat_Weight=.6, Coat_Roughness=.06, Subsurface_Weight=.25, Subsurface_Scale=.12, IOR=1.54)
g = G("card"); fb = g.noise(26, 5, .6, (1, 1, 1)); st = g.noise(1.9, 5, .6); c = g.mix(g.rng(st, .5, .8, 0, .7), (.98, .88, .68), (.8, .64, .42)); g.bump((fb, .12, .01)); CARD = g.set(Base_Color=c, Roughness=.85)
g = G("glass"); tr = g.n("ShaderNodeBsdfTransparent"); tr.inputs["Color"].default_value = (.99, .99, .98, 1); go = g.n("ShaderNodeBsdfGlossy"); go.inputs["Roughness"].default_value = .06; fr_ = g.n("ShaderNodeFresnel"); fr_.inputs["IOR"].default_value = 1.38; ms = g.n("ShaderNodeMixShader")
ff = g.n("ShaderNodeMath", operation="MULTIPLY"); bk = g.n("ShaderNodeMath", operation="SUBTRACT"); bk.inputs[0].default_value = 1; g.link(g.t.nodes["Geometry"].outputs["Backfacing"], bk.inputs[1]); g.link(fr_.outputs[0], ff.inputs[0]); g.link(bk.outputs[0], ff.inputs[1])   # only the outer face reflects
g.link(ff.outputs[0], ms.inputs[0]); g.link(tr.outputs[0], ms.inputs[1]); g.link(go.outputs[0], ms.inputs[2]); g.link(ms.outputs[0], g.t.nodes["Material Output"].inputs["Surface"]); GLASS = g.m
g = G("dark"); DARK = g.set(Base_Color=(.012, .009, .007), Roughness=.7)

# ---------------------------------------------------------------- the wall and the panel
bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=2, y_segments=2, size=40); bmesh.ops.rotate(bm, verts=bm.verts, matrix=__import__("mathutils").Matrix.Rotation(math.radians(90), 3, "X")); put(obj("wall", bm, WALL, 0))
COLS, ROWS = 2, 7; DX, DZ = 2.25, 1.02; PW, PH = 4.9, 11.6; TOP = 2.75       # the grid of bells starts below the grille
put(slab("back", PW + .34, PH + .34, 0, .1, PLATE, .2, .035)); put(slab("plate", PW, PH, .1, .2, PLATE, .14, .03))
# a raised bead round the plate
put(slab("bead", PW - .26, PH - .26, .19, .245, PLATE, .1, .022, 4, (PW - .4, PH - .4)))
screw = turned("screw", [(0, .06), (.09, .055), (.13, .035), (.14, 0)], RING, 64)
sl = slab("slot", .2, .026, .05, .066, DARK, .008, 0)
for x in (-PW / 2 + .3, PW / 2 - .3):
    for z in (-PH / 2 + .3, PH / 2 - .3): t = rng.uniform(0, 3); put(screw, x, -.2, z); put(sl, x, -.2, z, t)
# the speaker: a turned boss with drilled holes
SZ = PH / 2 - 1.75; put(turned("boss", [(0, .02), (.92, .02), (.95, .05), (1.0, .12), (1.06, .13), (1.12, .1), (1.16, .03), (1.17, 0)], RING), 0, -.2, SZ)
hole = turned("hole", [(0, .0), (.056, .0)], DARK, 24, 0); rim = turned("rim", [(.054, .001), (.06, .008), (.072, .006), (.078, 0)], RING, 32)
for k in range(5):
    for i in range(max(1, 6 * k)):
        t = 2 * math.pi * i / max(1, 6 * k); put(hole, .19 * k * math.cos(t), -.2215, SZ + .19 * k * math.sin(t)); put(rim, .19 * k * math.cos(t), -.22, SZ + .19 * k * math.sin(t))
# the bells: a turned bezel, an ivory button, a blank card behind glass in a small frame
bez = turned("bezel", [(.225, .02), (.235, .085), (.25, .105), (.275, .11), (.3, .1), (.315, .07), (.335, .06), (.36, .055), (.38, .035), (.385, 0)], RING)
but = turned("button", [(0, .165), (.05, .163), (.1, .156), (.15, .142), (.185, .12), (.205, .09), (.21, .05), (.21, 0)], BUTTON, 96, 60); well = turned("well", [(0, .012), (.232, .012)], DARK, 48, 0)
fr = slab("frame", 1.24, .5, 0, .075, FRAME, .045, .016, 4, (1.06, .32)); cd_ = slab("card", 1.1, .36, .01, .018, CARD, .01, 0); gl = slab("pane", 1.08, .34, .036, .042, GLASS, .01, 0)
BELLS = []
for r in range(ROWS):
    for c_ in range(COLS):
        x = (c_ - .5) * DX; z = TOP - 1.05 - r * DZ; bx, tx = x + .62, x - .3
        put(bez, bx, -.2, z); put(well, bx, -.2, z); p = put(but, bx, -.2 + rng.uniform(0, .012), z, rng.uniform(0, 6)); put(fr, tx, -.2, z); q = put(cd_, tx, -.2, z + rng.uniform(-.01, .01), rng.uniform(-.012, .012)); put(gl, tx, -.2, z); BELLS.append((bx, z))

# ---------------------------------------------------------------- light: a low sun along the wall, the pale sky of the street, a balcony's shade
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 5.5 * E("SUN", 1.35); sun.angle = math.radians(.8); sun.color = (1, .73, .46); so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
D = Vector((E("SUNX", 1.0), .42, E("SUNZ", -.42))).normalized(); so.rotation_euler = D.to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; T = w.node_tree; bg = T.nodes["Background"]; tc = T.nodes.new("ShaderNodeTexCoord"); sp = T.nodes.new("ShaderNodeSeparateXYZ"); T.links.new(tc.outputs["Generated"], sp.inputs[0])
rp = T.nodes.new("ShaderNodeValToRGB"); e = rp.color_ramp.elements; e[0].position = 0; e[0].color = (.09, .075, .08, 1); e[1].position = 1; e[1].color = (.33, .45, .75, 1)
for p_, c_ in ((.42, (.13, .1, .1, 1)), (.5, (.34, .25, .22, 1)), (.53, (1.0, .78, .6, 1)), (.68, (.62, .66, .85, 1))): e.new(p_).color = c_
mr = T.nodes.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1; T.links.new(sp.outputs["Z"], mr.inputs["Value"]); T.links.new(mr.outputs["Result"], rp.inputs["Fac"]); T.links.new(rp.outputs["Color"], bg.inputs["Color"]); bg.inputs["Strength"].default_value = .6 * E("SKY", 1.1)

cd = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (E("CAMX", 6.0), E("CAMY", -5.4), E("CAMZ", -3.5)); at = Vector((E("LX", .72), -.2, E("LZ", .42))); cam.rotation_euler = (at - cam.location).to_track_quat("-Z", "Y").to_euler()
cd.lens = E("FOCAL", 46); cd.sensor_fit = "VERTICAL"; cd.sensor_height = 36; cd.dof.use_dof = True
fx, fz = BELLS[int(E("FB", 7))]
# the house across the street lets one slanting strip of sun through, and it falls on one bell
g_ = Vector((E("TILT", .55), 0, 1)).normalized(); h_ = Vector((g_.z, 0, -g_.x)); mid = Vector((fx + E("STRIPX", -.35), -.3, fz)); far = -D * 30
for side, wd in ((1, E("STRIPR", .95)), (-1, E("STRIPL", 1.5))):
    q_ = mid + far + h_ * side * wd; bm = bmesh.new(); bm.faces.new([bm.verts.new(v) for v in (q_ - g_ * 30, q_ + g_ * 30, q_ + g_ * 30 + h_ * side * 16, q_ - g_ * 30 + h_ * side * 16)])
    sh = put(obj("shade", bm, DARK, 0)); sh.visible_camera = sh.visible_diffuse = sh.visible_glossy = sh.visible_transmission = False
F = Vector((fx, -.34, fz)); fw = (at - cam.location).normalized(); cd.dof.focus_distance = (F - cam.location).dot(fw); cd.dof.aperture_fstop = E("FSTOP", .45) ; cd.clip_end = 1000
bpy.context.view_layer.update()

sc.render.engine = "CYCLES"; c = sc.cycles; c.samples = SPP; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.use_adaptive_sampling = True; c.adaptive_threshold = .012; c.max_bounces = 10; c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = os.environ.get("LOOK", "AgX - Medium High Contrast"); sc.view_settings.exposure = E("EXPO", 0)
sc.render.image_settings.file_format = "PNG"; sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
