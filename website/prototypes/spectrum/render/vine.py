# Journal cover, "Can We Measure the Limits of Human Cognition?": a runner bean twining up a bamboo cane
# against the morning sky. The cane ends; the bean has climbed to the top of it, and its growing tip goes
# on past the cut end, curling into the air with nothing left to hold. Has the plant reached its limit,
# or has the support simply run out? The light is a soft morning sun from behind and to the left: the
# leaves glow where it comes through them, and the garden behind is only light, far out of focus (a CC0
# HDRI that ships with Blender). The cover: ENVROT=240 FOCAL=85 CAMX=-0.06 CAMY=-0.62 CAMZ=1.05 LX=0.015
# LY=0 LZ=1.2 FSTOP=2.4 SUNAZ=118 SUNEL=24 TRANS=0.55 EXPO=-0.25
# usage: python vine.py OUT.png [W H SPP]
#        the cover is 900 x 1100 at 128 spp, then render/photo_finish.py into assets/journal/vine.webp
# tuning (env): EXPO SUN SKY LOOK FOCAL FSTOP CAMX CAMY CAMZ LX LY LZ SUNAZ SUNEL
import math, os, random, sys
import bpy, bmesh, addon_utils
import numpy as np
from mathutils import Vector, Matrix, noise

a = sys.argv[1:]; OUT = os.path.abspath(a[0])
W = int(a[1]) if len(a) > 1 else 900; H = int(a[2]) if len(a) > 2 else 1100; SPP = int(a[3]) if len(a) > 3 else 160
E = os.environ.get
EXPO = float(E("EXPO", 0.0)); SUN = float(E("SUN", 1.0)); SKY = float(E("SKY", 1.0))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rnd = random.Random(4); rng = np.random.default_rng(4)


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items(): n.inputs[k].default_value = v
    return n


def principled(name, col, rough=.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    for k, v in kw.items(): b.inputs[k].default_value = v
    return m, b


def mesh_obj(name, verts, faces, m=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if m is not None: o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    return o


def tube(name, pts, radii, m, segs=10):
    """a swept tube along pts (list of Vector) with per-point radius"""
    v, f = [], []
    n = len(pts)
    prev_side = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        side = t.cross(ref).normalized() if prev_side is None else (prev_side - t * prev_side.dot(t)).normalized()
        prev_side = side; up = t.cross(side)
        for s in range(segs):
            th = 2 * math.pi * s / segs
            v.append(p + radii[i] * (math.cos(th) * side + math.sin(th) * up))
    for i in range(n - 1):
        for s in range(segs):
            f.append((i * segs + s, i * segs + (s + 1) % segs, (i + 1) * segs + (s + 1) % segs, (i + 1) * segs + s))
    # cap the end
    v.append(pts[-1]); c = len(v) - 1
    for s in range(segs): f.append(((n - 1) * segs + s, (n - 1) * segs + (s + 1) % segs, c))
    return mesh_obj(name, v, f, m)


# ---------------------------------------------------------------- materials
# leaf: green, a little waxy on top, the sun coming through it from behind. A fine net of veins (Voronoi
# edges) shows in the colour, in the surface and, darker, in the light that comes through; the midrib and
# the main veins come from the leaflet geometry ("vein")
leafm = bpy.data.materials.new("leaf"); leafm.use_nodes = True
ln = leafm.node_tree; lb = ln.nodes["Principled BSDF"]
lb.inputs["Roughness"].default_value = 0.5; lb.inputs["Specular IOR Level"].default_value = 0.35
ltc = ln.nodes.new("ShaderNodeTexCoord")
# veins drawn in the leaflet's own coordinates (lu across, -1..1; lv base to tip, 0..1): a midrib and six
# pairs of laterals that leave it at an angle and run toward the tip, fading out before the margin
lau = ln.nodes.new("ShaderNodeAttribute"); lau.attribute_name = "lu"; lav = ln.nodes.new("ShaderNodeAttribute"); lav.attribute_name = "lv"
def _m(op, a, b=None, clamp=False):
    n_ = ln.nodes.new("ShaderNodeMath"); n_.operation = op; n_.use_clamp = clamp
    for k_, x_ in enumerate((a, b)):
        if x_ is None: continue
        if isinstance(x_, (int, float)): n_.inputs[k_].default_value = float(x_)
        else: ln.links.new(x_, n_.inputs[k_])
    return n_.outputs[0]
_au = _m("ABSOLUTE", lau.outputs["Fac"])
_mid = _m("SUBTRACT", 1.0, _m("DIVIDE", _au, 0.03), clamp=True)
_t = _m("SUBTRACT", lav.outputs["Fac"], _m("MULTIPLY", _au, 0.55))
_w = _m("SINE", _m("MULTIPLY", _t, 2 * math.pi * 6))
_lat = _m("MULTIPLY", _m("POWER", _m("MAXIMUM", _w, 0.0), 60.0), _m("SUBTRACT", 1.0, _m("POWER", _au, 2.0), clamp=True))
_lat = _m("MULTIPLY", _lat, _m("GREATER_THAN", _au, 0.02))
lat_out = _m("MAXIMUM", _mid, _m("MULTIPLY", _lat, 0.75))
lno = node(ln, "ShaderNodeTexNoise", Scale=9.0, Detail=6.0, Roughness=0.6); ln.links.new(ltc.outputs["Object"], lno.inputs["Vector"])
lr = ln.nodes.new("ShaderNodeValToRGB"); lrr = lr.color_ramp
lrr.elements[0].position = 0.3; lrr.elements[0].color = (0.045, 0.11, 0.02, 1)
lrr.elements[1].position = 0.72; lrr.elements[1].color = (0.11, 0.21, 0.035, 1)
ln.links.new(lno.outputs["Fac"], lr.inputs[0])
lvn = node(ln, "ShaderNodeTexVoronoi", Scale=float(E("VEINS", 260.0)), Randomness=0.9); lvn.feature = "DISTANCE_TO_EDGE"
ln.links.new(ltc.outputs["Object"], lvn.inputs["Vector"])
lvm = ln.nodes.new("ShaderNodeMapRange"); lvm.inputs[1].default_value = 0.0; lvm.inputs[2].default_value = 0.06
lvm.inputs[3].default_value = 1.0; lvm.inputs[4].default_value = 0.0
ln.links.new(lvn.outputs["Distance"], lvm.inputs[0])           # 1 on a fine vein, 0 between them
lvsum = ln.nodes.new("ShaderNodeMath"); lvsum.operation = "MULTIPLY_ADD"; lvsum.inputs[1].default_value = 0.35; lvsum.use_clamp = True
ln.links.new(lvm.outputs[0], lvsum.inputs[0]); ln.links.new(lat_out, lvsum.inputs[2])
vmix = ln.nodes.new("ShaderNodeMix"); vmix.data_type = "RGBA"; vmix.inputs[7].default_value = (0.24, 0.36, 0.1, 1)
ln.links.new(lvsum.outputs[0], vmix.inputs["Factor"]); ln.links.new(lr.outputs[0], vmix.inputs[6])
ln.links.new(vmix.outputs[2], lb.inputs["Base Color"])
lbp = ln.nodes.new("ShaderNodeBump"); lbp.invert = True; lbp.inputs["Strength"].default_value = 0.35; lbp.inputs["Distance"].default_value = 0.0004
ln.links.new(lvsum.outputs[0], lbp.inputs["Height"]); ln.links.new(lbp.outputs[0], lb.inputs["Normal"])
ltr = ln.nodes.new("ShaderNodeBsdfTranslucent")
ltrc = ln.nodes.new("ShaderNodeMix"); ltrc.data_type = "RGBA"; ltrc.inputs[6].default_value = (0.46, 0.68, 0.06, 1); ltrc.inputs[7].default_value = (0.2, 0.34, 0.05, 1)
ln.links.new(lvsum.outputs[0], ltrc.inputs["Factor"]); ln.links.new(ltrc.outputs[2], ltr.inputs["Color"])
ln.links.new(lbp.outputs[0], ltr.inputs["Normal"])
lmx = ln.nodes.new("ShaderNodeMixShader"); lmx.inputs[0].default_value = float(E("TRANS", 0.42))
ln.links.new(lb.outputs[0], lmx.inputs[1]); ln.links.new(ltr.outputs[0], lmx.inputs[2])
ln.links.new(lmx.outputs[0], ln.nodes["Material Output"].inputs["Surface"])
leafm.use_backface_culling = False

stemm, sb = principled("stem", (0.12, 0.24, 0.05), 0.5)
sb.inputs["Subsurface Weight"].default_value = 0.2; sb.inputs["Subsurface Radius"].default_value = (0.4, 0.8, 0.2)
flowerm, fb = principled("flower", (0.75, 0.03, 0.015), 0.45)
fb.inputs["Subsurface Weight"].default_value = 0.35; fb.inputs["Subsurface Radius"].default_value = (1.0, 0.2, 0.1)
sb_ = None

# bamboo: tan, faintly glossy, darker at the nodes, with fine lengthwise grain
canem = bpy.data.materials.new("cane"); canem.use_nodes = True
cn = canem.node_tree; cb = cn.nodes["Principled BSDF"]; cb.inputs["Roughness"].default_value = 0.38
ctc = cn.nodes.new("ShaderNodeTexCoord")
cmap = cn.nodes.new("ShaderNodeMapping"); cmap.inputs["Scale"].default_value = (90.0, 90.0, 1.5)
cn.links.new(ctc.outputs["Object"], cmap.inputs["Vector"])
cgr = node(cn, "ShaderNodeTexNoise", Scale=1.0, Detail=8.0, Roughness=0.6); cn.links.new(cmap.outputs[0], cgr.inputs["Vector"])
cr = cn.nodes.new("ShaderNodeValToRGB"); crr = cr.color_ramp
crr.elements[0].position = 0.35; crr.elements[0].color = (0.4, 0.26, 0.1, 1)
crr.elements[1].position = 0.7; crr.elements[1].color = (0.66, 0.47, 0.22, 1)
cn.links.new(cgr.outputs["Fac"], cr.inputs[0])
cat = cn.nodes.new("ShaderNodeAttribute"); cat.attribute_name = "nodal"
cmx = cn.nodes.new("ShaderNodeMix"); cmx.data_type = "RGBA"; cmx.inputs[7].default_value = (0.2, 0.15, 0.08, 1)
cn.links.new(cat.outputs["Fac"], cmx.inputs["Factor"]); cn.links.new(cr.outputs[0], cmx.inputs[6])
cn.links.new(cmx.outputs[2], cb.inputs["Base Color"])
cut_m, _ = principled("cut", (0.55, 0.44, 0.27), 0.8)
inside_m, _ = principled("inside", (0.36, 0.28, 0.16), 0.85)

# ---------------------------------------------------------------- the cane: 1.2 m above ground, nodes every ~24 cm, cut square
R = 0.011; TOP = float(E("TOP", 1.2)); SEG = 48
v, f, nod = [], [], []
zs = list(np.linspace(-0.1, TOP, 260))
NODES = [0.2, 0.44, 0.69, 0.93, 1.16]
for z in zs:
    swell = sum(0.0016 * math.exp(-((z - n_) / 0.006) ** 2) for n_ in NODES)
    dark = max(math.exp(-((z - n_) / 0.012) ** 2) for n_ in NODES)
    for s in range(SEG):
        th = 2 * math.pi * s / SEG
        v.append((math.cos(th) * (R + swell), math.sin(th) * (R + swell), z)); nod.append(dark)
nz = len(zs)
for i in range(nz - 1):
    for s in range(SEG):
        f.append((i * SEG + s, i * SEG + (s + 1) % SEG, (i + 1) * SEG + (s + 1) % SEG, (i + 1) * SEG + s))
cane = mesh_obj("cane", v, f, canem)
at = cane.data.attributes.new("nodal", "FLOAT", "POINT")
for i, x in enumerate(nod): at.data[i].value = x
# the cut end: a ring of wall, hollow inside (the next node is below), slightly ragged
RIN = R * 0.62
v, f = [], []
for s in range(SEG):
    th = 2 * math.pi * s / SEG
    v += [(math.cos(th) * R, math.sin(th) * R, TOP), (math.cos(th) * RIN, math.sin(th) * RIN, TOP)]
for s in range(SEG):
    a0, b0, a1, b1 = 2 * s, 2 * s + 1, 2 * ((s + 1) % SEG), 2 * ((s + 1) % SEG) + 1
    f.append((a0, a1, b1, b0))
mesh_obj("cut", v, f, cut_m, smooth=False)
v, f = [], []
for k, z in enumerate([TOP, TOP - 0.03]):
    for s in range(SEG):
        th = 2 * math.pi * s / SEG
        v.append((math.cos(th) * RIN, math.sin(th) * RIN, z))
for s in range(SEG): f.append((s, (s + 1) % SEG, SEG + (s + 1) % SEG, SEG + s))
v.append((0, 0, TOP - 0.03)); c0 = len(v) - 1
for s in range(SEG): f.append((SEG + s, SEG + (s + 1) % SEG, c0))
mesh_obj("inside", v, f, inside_m, smooth=True)


# ---------------------------------------------------------------- the bean: a stem twining anticlockwise up the cane
RS = 0.0022; HR = R + RS + 0.0004; PITCH = 0.13
pts = []; t = 0.0; z = -0.1
while z < TOP - 0.012:
    th = t
    wob = 0.0007 * math.sin(7 * t)
    pts.append(Vector((math.cos(th) * (HR + wob), math.sin(th) * (HR + wob), z)))
    t += 0.12; z += PITCH * 0.12 / (2 * math.pi)
th_top = t
# past the cut end: the growing tip leaves the cane and goes on, rising then arching over, searching
p0 = pts[-1]; d0 = (pts[-1] - pts[-2]).normalized()
TIP = [p0]
tipdir = Vector((float(E("TIPX", 0.45)), float(E("TIPY", -0.15)), 1.0)).normalized()
NT = int(E("TIPN", 32))
for k in range(1, NT + 1):
    s_ = k / NT
    # starts along the helix tangent, swings upward, then curls over at the end (circumnutation)
    dirv = (d0 * (1 - s_) ** 2 + tipdir * (1 - (1 - s_) ** 2)).normalized()
    curl = Vector((math.cos(3.4 * s_ ** 2 + 0.4), math.sin(3.4 * s_ ** 2 + 0.4), -0.6 * s_)) * (s_ ** 2) * 0.9
    step = (dirv + curl).normalized() * 0.0052
    TIP.append(TIP[-1] + step)
allp = pts + TIP[1:]
nall = len(allp)
radii = [RS * (1.0 if i < len(pts) else max(0.35, 1 - 0.65 * (i - len(pts)) / len(TIP))) for i in range(nall)]
stem = tube("stem", allp, radii, stemm, segs=10)


# ---------------------------------------------------------------- leaves: trifoliate, on petioles from the stem
LU, LV = [], []


def leaflet(scale, curl=0.25):
    """a heart-to-ovate bean leaflet in its own frame: base at origin, tip along +y, z up; returns verts, faces, vein"""
    NR, NA = 10, 36
    vs, fs, vein = [(0, 0, 0)], [], [1.0]
    LU.clear(); LV.clear(); LU.append(0.0); LV.append(0.0)
    for i in range(1, NR + 1):
        rr = i / NR
        for j in range(NA):
            u = j / NA * 2 - 1           # -1..1 across
            # outline: broad ovate with a pointed tip
            yv = rr
            half = 0.62 * math.sin(math.pi * min(1, yv)) ** 0.85 * (1 - 0.35 * yv) + 0.02
            x = u * half * scale * rr ** 0.15
            y = yv * scale * (1 + 0.12 * (1 - abs(u)))
            # cup and midrib fold, and a droop toward the tip
            zz = scale * (curl * (abs(u) * half) ** 1.6 - 0.18 * yv ** 2)
            zz += 0.003 * noise.noise(Vector((x * 60, y * 60, 1.3)))
            zz += scale * 0.05 * abs(u) ** 3 * math.sin(yv * 17 + u * 3) * rr    # a soft wave along the margin
            vs.append((x, y, zz)); LU.append(u); LV.append(yv)
            vein.append(max(0.0, 1 - abs(u) * 18) * 0.9 + max(0.0, 1 - abs(abs(u) - 0.5 + 0.2 * yv) * 22) * 0.35 * (yv > 0.2))
    for j in range(NA - 1): fs.append((0, 1 + j, 1 + j + 1))
    for i in range(NR - 1):
        for j in range(NA - 1):
            a0 = 1 + i * NA + j; fs.append((a0, a0 + 1, a0 + NA + 1, a0 + NA))
    return vs, fs, vein


FACE = Vector((0, float(E("FACE", 0.9)), 1)).normalized()   # the leaves turn their faces up toward the sun behind


def place_leaf(name, base, direction, size, roll=0.0, droop=0.5):
    """a trifoliate leaf: petiole from base along direction, three leaflets at its end"""
    direction = direction.normalized()
    L = size * 1.1
    pet = [base + direction * (L * k / 12) + Vector((0, 0, -droop * L * (k / 12) ** 2 * 0.4)) for k in range(13)]
    tube(name + "_pet", pet, [0.0014] * 13, stemm, segs=8)
    end = pet[-1]; fwd = (pet[-1] - pet[-3]).normalized()
    allv, allf, allvein, allu, alllv = [], [], [], [], []
    for k, (ang, sc_) in enumerate([(0.0, 1.0), (1.15, 0.82), (-1.15, 0.82)]):
        vs, fs, vein = leaflet(size * sc_); allu += LU; alllv += LV
        # frame: leaflet y along fwd rotated by ang about the leaf's up
        up = FACE - fwd * fwd.dot(FACE); up.normalize()
        side = fwd.cross(up)
        rot = Matrix.Rotation(ang, 3, up)
        yax = (rot @ fwd); xax = (rot @ side)
        if k == 0: org = end + fwd * 0.025 * size / 0.08
        else: org = end + fwd * 0.004
        tilt = Matrix.Rotation(roll + (0.25 if k == 1 else -0.25 if k == 2 else 0) - droop * 0.5, 3, yax.cross(up))
        off = len(allv)
        for (x, y, zz) in vs:
            p = org + tilt @ (xax * x + yax * y + up * zz)
            allv.append(p)
        allf += [tuple(i + off for i in face) for face in fs]; allvein += vein
    o = mesh_obj(name, allv, allf, leafm)
    at = o.data.attributes.new("vein", "FLOAT", "POINT")
    for i, x in enumerate(allvein): at.data[i].value = min(1.0, x)
    for nm, arr in (("lu", allu), ("lv", alllv)):
        a_ = o.data.attributes.new(nm, "FLOAT", "POINT")
        for i, x in enumerate(arr): a_.data[i].value = x
    return o


# leaves along the stem, alternate, every ~17 cm; smaller toward the top
k = 0
for i in range(0, len(pts), 1):
    z = pts[i].z
    if z < 0.25: continue
    if (z - 0.25) // 0.1 >= k:
        k += 1
        outward = Vector((pts[i].x, pts[i].y, 0)).normalized()
        # leaves turn to the light and to the open side (the camera's side of the row)
        outward = (outward + Vector((0, -0.8, 0))).normalized()
        dirn = outward + Vector((0, 0, 0.45 + 0.2 * rnd.random()))
        size = 0.1 - 0.035 * max(0, (z - 0.85) / 0.35) + rnd.uniform(-0.01, 0.01)
        place_leaf(f"leaf{k}", pts[i], dirn, size, roll=rnd.uniform(-0.3, 0.3), droop=0.6)
# a small, still-folded leaf where the stem leaves the cane, and a tiny one near the tip
place_leaf("young1", TIP[8], (TIP[8] - TIP[5]).normalized() + Vector((0.5, -0.6, 0.1)), 0.035, roll=0.5, droop=0.3)
place_leaf("young2", TIP[NT - 8], (TIP[NT - 8] - TIP[NT - 11]).normalized() + Vector((-0.6, -0.4, 0.2)), 0.013, roll=-0.4, droop=0.1)


# ---------------------------------------------------------------- scarlet flowers: two racemes lower down
def flower(p, d, s):
    """a pea flower: a cupped standard petal, two wings and a keel, roughly"""
    d = d.normalized(); up = Vector((0, 0, 1)); side = d.cross(up).normalized() if abs(d.z) < 0.95 else Vector((1, 0, 0))
    up = side.cross(d)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0)
    for vv in bm.verts:
        x, y, z = vv.co
        y = y * 0.25 + 0.3 * (x * x + z * z)   # a cupped disc facing along d
        vv.co = Vector((x, y, z))
    me = bpy.data.meshes.new("std"); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("std", me); sc.collection.objects.link(o); o.data.materials.append(flowerm)
    for pp in me.polygons: pp.use_smooth = True
    o.matrix_world = Matrix.Translation(p) @ Matrix((side * s, d * s, up * s)).transposed().to_4x4()
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.0, location=p - d * s * 0.5 - up * s * 0.2)
    kl = bpy.context.object; kl.scale = (s * 0.45, s * 0.8, s * 0.45); kl.data.materials.append(flowerm)
    kl.rotation_euler = d.to_track_quat("Y", "Z").to_euler()


for (zc, ang) in ([(0.62, 2.2), (0.9, -0.4)] if E("FLOWERS") else []):
    base = Vector((math.cos(ang) * HR, math.sin(ang) * HR, zc)); out = Vector((math.cos(ang), math.sin(ang), 0.7)).normalized()
    stalk = [base + out * (0.09 * q / 10) for q in range(11)]
    tube("raceme", stalk, [0.0012] * 11, stemm, segs=6)
    for q in range(5):
        p = stalk[-1] + out * 0.012 * q + Vector((rnd.uniform(-0.01, 0.01), rnd.uniform(-0.01, 0.01), 0.008 * q))
        flower(p, Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.3, 0.4))), 0.0085)


# ---------------------------------------------------------------- the rest of the bean row, far behind and out of focus
# a hedge of foliage (noise blotches with sky between them, translucent where the sun comes through), and a
# few more canes in the row; at this distance and aperture they are only shapes and light
hedge = bpy.data.materials.new("hedge"); hedge.use_nodes = True
hn = hedge.node_tree; hb = hn.nodes["Principled BSDF"]; hb.inputs["Roughness"].default_value = 0.6
htc = hn.nodes.new("ShaderNodeTexCoord")
hno = node(hn, "ShaderNodeTexNoise", Scale=7.0, Detail=10.0, Roughness=0.66); hn.links.new(htc.outputs["Object"], hno.inputs["Vector"])
hcr = hn.nodes.new("ShaderNodeValToRGB"); hcr_ = hcr.color_ramp
hcr_.elements[0].position = 0.4; hcr_.elements[0].color = (0.01, 0.03, 0.008, 1)
hcr_.elements[1].position = 0.7; hcr_.elements[1].color = (0.08, 0.17, 0.03, 1)
hn.links.new(hno.outputs["Fac"], hcr.inputs[0]); hn.links.new(hcr.outputs[0], hb.inputs["Base Color"])
htr = hn.nodes.new("ShaderNodeBsdfTranslucent"); htr.inputs["Color"].default_value = (0.3, 0.5, 0.06, 1)
hmx = hn.nodes.new("ShaderNodeMixShader"); hmx.inputs[0].default_value = 0.4
hn.links.new(hb.outputs[0], hmx.inputs[1]); hn.links.new(htr.outputs[0], hmx.inputs[2])
# the top edge of the hedge is ragged, and there are holes of sky through it
hz = hn.nodes.new("ShaderNodeSeparateXYZ"); hn.links.new(htc.outputs["Object"], hz.inputs[0])
hgt = hn.nodes.new("ShaderNodeMath"); hgt.operation = "MULTIPLY_ADD"; hgt.inputs[1].default_value = -0.9
hn.links.new(hno.outputs["Fac"], hgt.inputs[0]); hn.links.new(hz.outputs["Y"], hgt.inputs[2])
hcut = hn.nodes.new("ShaderNodeMath"); hcut.operation = "GREATER_THAN"; hcut.inputs[1].default_value = float(E("HEDGE", -0.25))
hn.links.new(hgt.outputs[0], hcut.inputs[0])
hho = hn.nodes.new("ShaderNodeMath"); hho.operation = "LESS_THAN"; hho.inputs[1].default_value = 0.34
hn.links.new(hno.outputs["Fac"], hho.inputs[0])
hor = hn.nodes.new("ShaderNodeMath"); hor.operation = "MAXIMUM"; hn.links.new(hcut.outputs[0], hor.inputs[0]); hn.links.new(hho.outputs[0], hor.inputs[1])
htp = hn.nodes.new("ShaderNodeBsdfTransparent"); hmx2 = hn.nodes.new("ShaderNodeMixShader")
hn.links.new(hor.outputs[0], hmx2.inputs[0]); hn.links.new(hmx.outputs[0], hmx2.inputs[1]); hn.links.new(htp.outputs[0], hmx2.inputs[2])
hn.links.new(hmx2.outputs[0], hn.nodes["Material Output"].inputs["Surface"])
ENV = E("ENV", "forest")   # a CC0 HDRI that ships with Blender (HDRI Haven, Greg Zaal): the garden behind, far out of focus
for (yy, zz, sx) in ([] if ENV else [(3.2, 0.0, 1.0), (5.5, 0.0, 1.2)]):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, yy, 1.0)); hp = bpy.context.object
    hp.rotation_euler = (math.pi / 2, 0, 0); hp.scale = (6 * sx, 2.2, 1); hp.data.materials.append(hedge)
for i in range(5):
    x = rnd.uniform(-1.4, 1.6); y = rnd.uniform(1.3, 2.8); top = rnd.uniform(1.45, 1.9)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.011, depth=top + 0.1, location=(x, y, (top - 0.1) / 2))
    bpy.context.object.data.materials.append(canem)
# the ground, far below the frame mostly
gm, _ = principled("soil", (0.12, 0.09, 0.06), 0.9)
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0)); bpy.context.object.data.materials.append(gm)

# ---------------------------------------------------------------- light: a clear morning sun behind and to the right, open sky
SUNAZ = math.radians(float(E("SUNAZ", 62))); SUNEL = math.radians(float(E("SUNEL", 26)))
sd_ = Vector((math.cos(SUNEL) * math.cos(SUNAZ), math.cos(SUNEL) * math.sin(SUNAZ), math.sin(SUNEL)))
bpy.ops.object.light_add(type="SUN"); sun = bpy.context.object
sun.rotation_euler = (-sd_).to_track_quat("-Z", "Y").to_euler()
sun.data.energy = 5.5 * SUN; sun.data.angle = math.radians(0.55); sun.data.color = (1.0, 0.92, 0.8)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
wn_ = w.node_tree; bg = wn_.nodes["Background"]
geo = wn_.nodes.new("ShaderNodeNewGeometry")
vdir = wn_.nodes.new("ShaderNodeVectorMath"); vdir.operation = "SCALE"; vdir.inputs["Scale"].default_value = -1.0
wn_.links.new(geo.outputs["Incoming"], vdir.inputs[0])
sep = wn_.nodes.new("ShaderNodeSeparateXYZ"); wn_.links.new(vdir.outputs[0], sep.inputs[0])
grad = wn_.nodes.new("ShaderNodeValToRGB"); g = grad.color_ramp
g.elements[0].position = 0.0; g.elements[0].color = (0.5, 0.66, 0.9, 1)
g.elements[1].position = 0.32; g.elements[1].color = (0.12, 0.3, 0.76, 1)
wn_.links.new(sep.outputs["Z"], grad.inputs[0])
dot = wn_.nodes.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"; dot.inputs[1].default_value = tuple(sd_)
wn_.links.new(vdir.outputs[0], dot.inputs[0])
cl = wn_.nodes.new("ShaderNodeMath"); cl.operation = "MAXIMUM"; cl.inputs[1].default_value = 0.0
pw = wn_.nodes.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 10.0
wn_.links.new(dot.outputs["Value"], cl.inputs[0]); wn_.links.new(cl.outputs[0], pw.inputs[0])
glow = wn_.nodes.new("ShaderNodeMix"); glow.data_type = "RGBA"; glow.blend_type = "ADD"; glow.inputs[7].default_value = (0.9, 0.85, 0.7, 1)
wn_.links.new(pw.outputs[0], glow.inputs["Factor"]); wn_.links.new(grad.outputs[0], glow.inputs[6])
wn_.links.new(glow.outputs[2], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 1.0 * SKY
if ENV:
    exr = os.path.join(bpy.utils.system_resource("DATAFILES", path="studiolights/world"), ENV + ".exr")
    et = wn_.nodes.new("ShaderNodeTexEnvironment"); et.image = bpy.data.images.load(exr)
    etc_ = wn_.nodes.new("ShaderNodeTexCoord"); emp = wn_.nodes.new("ShaderNodeMapping")
    emp.inputs["Rotation"].default_value = (0, 0, math.radians(float(E("ENVROT", 0))))
    wn_.links.new(etc_.outputs["Generated"], emp.inputs["Vector"]); wn_.links.new(emp.outputs[0], et.inputs["Vector"])
    wn_.links.new(et.outputs["Color"], bg.inputs["Color"]); bg.inputs["Strength"].default_value = float(E("ENVK", 1.0)) * SKY

# a little warm light back from the garden on the side of the cane facing us
bpy.ops.object.light_add(type="AREA", location=(0.6, -2.0, 0.6)); fill = bpy.context.object
fill.data.size = 2.0; fill.data.energy = float(E("FILL", 25)); fill.data.color = (1.0, 0.92, 0.8)
fill.rotation_euler = (Vector((0, 0, 1.1)) - fill.location).to_track_quat("-Z", "Y").to_euler()

# ---------------------------------------------------------------- camera: a little below the cut end, looking up past it
cam = bpy.data.cameras.new("cam"); c = bpy.data.objects.new("cam", cam); sc.collection.objects.link(c); sc.camera = c
cam.lens = float(E("FOCAL", 90)); cam.sensor_width = 36
c.location = Vector((float(E("CAMX", -0.12)), float(E("CAMY", -0.72)), float(E("CAMZ", 1.02))))
target = Vector((float(E("LX", 0.03)), float(E("LY", 0.0)), float(E("LZ", 1.17))))
c.rotation_euler = (target - c.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.use_dof = True; cam.dof.focus_distance = (Vector((0, 0, TOP)) - c.location).length; cam.dof.aperture_fstop = float(E("FSTOP", 2.8))

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True
cy.max_bounces = 10; cy.transmission_bounces = 6; cy.glossy_bounces = 4; cy.transparent_max_bounces = 8
cy.caustics_refractive = False; cy.caustics_reflective = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = E("LOOK", "AgX - Base Contrast"); sc.view_settings.exposure = EXPO
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("wrote", OUT)
