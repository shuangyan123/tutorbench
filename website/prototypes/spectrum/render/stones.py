# Journal cover, "Minimal Cognitive Steps: Education Should Not Give Up on the Last Learner": stepping
# stones across a clear, shallow stream in a wood. The old stones are big, mossy and a long stride
# apart; between the near bank and the first of them someone has set a smaller, newer slab of granite,
# so the shortest stride can start too. The light is a late-afternoon sun low behind the far bank, through the
# trees: the water glints, the wet stones carry a rim of light, and the near bank lies in soft shade.
# usage: python stones.py OUT.png [W H SPP]
#        the cover is 900 x 1100 at 160 spp, then render/photo_finish.py into assets/journal/stones.webp
# tuning (env): EXPO SUN SKY LOOK FOCAL FSTOP CAMX CAMY CAMZ LX LY SUNAZ SUNEL WAVE HAZE NEWLUMP
# the cover: CAMX=0.5 CAMY=-0.7 CAMZ=0.7 LX=0.0 LY=1.8 FOCAL=45 FSTOP=1.4 SUNEL=12 WAVE=0.09 HAZE=0.14
import math, os, random, sys
import bpy, bmesh, addon_utils
import numpy as np
from mathutils import Vector, noise

a = sys.argv[1:]; OUT = os.path.abspath(a[0])
W = int(a[1]) if len(a) > 1 else 900; H = int(a[2]) if len(a) > 2 else 1100; SPP = int(a[3]) if len(a) > 3 else 160
E = os.environ.get
EXPO = float(E("EXPO", 0.0)); SUN = float(E("SUN", 1.0)); SKY = float(E("SKY", 1.0))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rnd = random.Random(11); rng = np.random.default_rng(11)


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


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items(): n.inputs[k].default_value = v
    return n


# ---------------------------------------------------------------- the bed and the banks: one height field
# the stream runs along x; the stones cross it along y, from the near bank (y < 0) to the far one (y > 3.7)
WATER = 0.0
def bed_z(x, y):
    """the stream bed: shallow, deepest in mid-channel, rising into a pebbly near bank and a grassy far bank"""
    mid = -0.2 - 0.06 * np.exp(-((y - 1.9) / 1.2) ** 2)
    near = 0.11 * (1 / (1 + np.exp((y + 0.05) / 0.09)))          # the near bank, up out of the water at y < 0
    far = 0.42 * (1 / (1 + np.exp(-(y - 3.85) / 0.16)))          # the far bank, steeper and higher
    wob = 0.025 * np.sin(1.7 * x + 0.6) * np.cos(1.1 * y) + 0.012 * np.sin(4.3 * x - 2.1 * y)
    shelf = np.where(y < 0, 0.2, 0) + np.where(y > 3.7, 0.2, 0)
    return mid + near + far + wob + shelf * 0


NX, NY = 320, 420; X0, X1, Y0, Y1 = -3.2, 3.2, -1.6, 7.0
xs = np.linspace(X0, X1, NX); ys = np.linspace(Y0, Y1, NY)
gx, gy = np.meshgrid(xs, ys)
gz = bed_z(gx, gy)
# the far bank keeps rising into the wood
gz += np.clip(gy - 4.2, 0, None) * 0.16
verts = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], 1)
faces = [(j * NX + i, j * NX + i + 1, (j + 1) * NX + i + 1, (j + 1) * NX + i) for j in range(NY - 1) for i in range(NX - 1)]

# bed material: pebbles from a Voronoi pattern, darker and greener with depth; grass above the far waterline
bedm = bpy.data.materials.new("bed"); bedm.use_nodes = True
bn = bedm.node_tree; bp = bn.nodes["Principled BSDF"]
tc = bn.nodes.new("ShaderNodeTexCoord")
vor = node(bn, "ShaderNodeTexVoronoi", Scale=float(E("PEB", 10.0)), Randomness=0.95); bn.links.new(tc.outputs["Object"], vor.inputs["Vector"])
vor.feature = "SMOOTH_F1" if hasattr(vor, "feature") else vor.feature
vor2 = node(bn, "ShaderNodeTexVoronoi", Scale=float(E("PEB", 10.0)), Randomness=0.95); bn.links.new(tc.outputs["Object"], vor2.inputs["Vector"])
# pebble colour: each cell its own stone, from a ramp of river greys, ochres and slate
pc = bn.nodes.new("ShaderNodeValToRGB"); r = pc.color_ramp
r.elements[0].position = 0.0; r.elements[0].color = (0.22, 0.2, 0.17, 1)
r.elements[1].position = 1.0; r.elements[1].color = (0.62, 0.56, 0.45, 1)
e = r.elements.new(0.35); e.color = (0.3, 0.29, 0.27, 1)
e = r.elements.new(0.62); e.color = (0.42, 0.34, 0.24, 1)
e = r.elements.new(0.8); e.color = (0.24, 0.26, 0.27, 1)
bn.links.new(vor2.outputs["Color"], pc.inputs[0])
# grit between pebbles
grit = node(bn, "ShaderNodeTexNoise", Scale=220.0, Detail=4.0); bn.links.new(tc.outputs["Object"], grit.inputs["Vector"])
gap = bn.nodes.new("ShaderNodeMapRange"); gap.inputs[1].default_value = 0.36; gap.inputs[2].default_value = 0.62
bn.links.new(vor.outputs["Distance"], gap.inputs[0])
mixg = bn.nodes.new("ShaderNodeMix"); mixg.data_type = "RGBA"
mixg.inputs[7].default_value = (0.12, 0.11, 0.09, 1)
bn.links.new(gap.outputs[0], mixg.inputs["Factor"]); bn.links.new(pc.outputs[0], mixg.inputs[6])
# swap: Factor 0 → A (pebble centre) when distance small; we want gaps dark at large distance
inv = bn.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0
bn.links.new(gap.outputs[0], inv.inputs[1])
mixg2 = bn.nodes.new("ShaderNodeMix"); mixg2.data_type = "RGBA"
bn.links.new(inv.outputs[0], mixg2.inputs["Factor"]); mixg2.inputs[6].default_value = (0.19, 0.17, 0.14, 1); bn.links.new(pc.outputs[0], mixg2.inputs[7])
# depth: below the water the bed darkens and turns green-brown (algae, and the water itself)
geo = bn.nodes.new("ShaderNodeNewGeometry"); sp = bn.nodes.new("ShaderNodeSeparateXYZ"); bn.links.new(geo.outputs["Position"], sp.inputs[0])
dep = bn.nodes.new("ShaderNodeMapRange"); dep.inputs[1].default_value = 0.02; dep.inputs[2].default_value = -0.28
bn.links.new(sp.outputs["Z"], dep.inputs[0])
mixd = bn.nodes.new("ShaderNodeMix"); mixd.data_type = "RGBA"; mixd.blend_type = "MULTIPLY"
mixd.inputs[7].default_value = (0.36, 0.42, 0.3, 1)
bn.links.new(dep.outputs[0], mixd.inputs["Factor"]); bn.links.new(mixg2.outputs[2], mixd.inputs[6])
# above the far waterline: grass and leaf litter (a noise of greens and browns)
gn_ = node(bn, "ShaderNodeTexNoise", Scale=30.0, Detail=8.0, Roughness=0.7); bn.links.new(tc.outputs["Object"], gn_.inputs["Vector"])
gr = bn.nodes.new("ShaderNodeValToRGB"); rr = gr.color_ramp
rr.elements[0].position = 0.35; rr.elements[0].color = (0.05, 0.09, 0.025, 1)
rr.elements[1].position = 0.7; rr.elements[1].color = (0.2, 0.24, 0.06, 1)
e = rr.elements.new(0.55); e.color = (0.16, 0.11, 0.05, 1)
bn.links.new(gn_.outputs["Fac"], gr.inputs[0])
far = bn.nodes.new("ShaderNodeMapRange"); far.inputs[1].default_value = 3.95; far.inputs[2].default_value = 4.25
bn.links.new(sp.outputs["Y"], far.inputs[0])
mixf = bn.nodes.new("ShaderNodeMix"); mixf.data_type = "RGBA"
bn.links.new(far.outputs[0], mixf.inputs["Factor"]); bn.links.new(mixd.outputs[2], mixf.inputs[6]); bn.links.new(gr.outputs[0], mixf.inputs[7])
# sunlight focused by the ripples: a net of bright lines on the bed (Voronoi edges), under the water only
cmap = bn.nodes.new("ShaderNodeMapping"); cmap.inputs["Scale"].default_value = (2.2, 4.0, 1.0)
bn.links.new(tc.outputs["Object"], cmap.inputs["Vector"])
cwarp = node(bn, "ShaderNodeTexNoise", Scale=2.0, Detail=2.0); bn.links.new(cmap.outputs[0], cwarp.inputs["Vector"])
cadd = bn.nodes.new("ShaderNodeVectorMath"); cadd.operation = "MULTIPLY_ADD"; cadd.inputs[1].default_value = (0.35, 0.35, 0.35)
bn.links.new(cwarp.outputs["Color"], cadd.inputs[0]); bn.links.new(cmap.outputs[0], cadd.inputs[2])
cvor = node(bn, "ShaderNodeTexVoronoi", Scale=float(E("CAUS", 3.6))); cvor.feature = "DISTANCE_TO_EDGE"
bn.links.new(cadd.outputs[0], cvor.inputs["Vector"])
cmr = bn.nodes.new("ShaderNodeMapRange"); cmr.inputs[1].default_value = 0.0; cmr.inputs[2].default_value = 0.045
cmr.inputs[3].default_value = float(E("CAUSK", 0.55)); cmr.inputs[4].default_value = 0.0
bn.links.new(cvor.outputs["Distance"], cmr.inputs[0])
cund = bn.nodes.new("ShaderNodeMapRange"); cund.inputs[1].default_value = -0.005; cund.inputs[2].default_value = -0.03
bn.links.new(sp.outputs["Z"], cund.inputs[0])
cpat = node(bn, "ShaderNodeTexNoise", Scale=0.9, Detail=2.0); bn.links.new(tc.outputs["Object"], cpat.inputs["Vector"])
cpr = bn.nodes.new("ShaderNodeMapRange"); cpr.inputs[1].default_value = 0.42; cpr.inputs[2].default_value = 0.62
bn.links.new(cpat.outputs["Fac"], cpr.inputs[0])
cm0 = bn.nodes.new("ShaderNodeMath"); cm0.operation = "MULTIPLY"; bn.links.new(cmr.outputs[0], cm0.inputs[0]); bn.links.new(cpr.outputs[0], cm0.inputs[1])
cmul = bn.nodes.new("ShaderNodeMath"); cmul.operation = "MULTIPLY"; bn.links.new(cm0.outputs[0], cmul.inputs[0]); bn.links.new(cund.outputs[0], cmul.inputs[1])
cmix = bn.nodes.new("ShaderNodeMix"); cmix.data_type = "RGBA"; cmix.blend_type = "SCREEN"
cmix.inputs[7].default_value = (0.75, 0.68, 0.5, 1)
bn.links.new(cmul.outputs[0], cmix.inputs["Factor"]); bn.links.new(mixf.outputs[2], cmix.inputs[6])
bn.links.new(cmix.outputs[2], bp.inputs["Base Color"])
# wet above the waterline for a hand's width: darker already (the ramp), and glossy
wet = bn.nodes.new("ShaderNodeMapRange"); wet.inputs[1].default_value = 0.035; wet.inputs[2].default_value = 0.0
bn.links.new(sp.outputs["Z"], wet.inputs[0])
under = bn.nodes.new("ShaderNodeMapRange"); under.inputs[1].default_value = 0.0; under.inputs[2].default_value = -0.01
bn.links.new(sp.outputs["Z"], under.inputs[0])
wsub = bn.nodes.new("ShaderNodeMath"); wsub.operation = "SUBTRACT"; wsub.use_clamp = True
bn.links.new(wet.outputs[0], wsub.inputs[0]); bn.links.new(under.outputs[0], wsub.inputs[1])
rgh = bn.nodes.new("ShaderNodeMapRange"); rgh.inputs[3].default_value = 0.85; rgh.inputs[4].default_value = 0.25
bn.links.new(wsub.outputs[0], rgh.inputs[0]); bn.links.new(rgh.outputs[0], bp.inputs["Roughness"])
bump = bn.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.9; bump.inputs["Distance"].default_value = 0.02
bn.links.new(inv.outputs[0], bump.inputs["Height"]); bn.links.new(bump.outputs[0], bp.inputs["Normal"])
bed = mesh_obj("bed", verts, faces, bedm)

# ---------------------------------------------------------------- the stepping stones
def stone_mat(name, moss, fresh):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = node(nt, "ShaderNodeTexNoise", Scale=6.0, Detail=10.0, Roughness=0.62); nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    n2 = node(nt, "ShaderNodeTexNoise", Scale=70.0, Detail=6.0, Roughness=0.7); nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB"); rp = ramp.color_ramp
    if fresh:   # a paler river stone, just set: no moss, sandy grey with a warm cast
        rp.elements[0].position = 0.3; rp.elements[0].color = (0.1, 0.095, 0.085, 1)
        rp.elements[1].position = 0.75; rp.elements[1].color = (0.25, 0.225, 0.19, 1)
        e_ = rp.elements.new(0.52); e_.color = (0.15, 0.14, 0.125, 1)
    else:
        rp.elements[0].position = 0.3; rp.elements[0].color = (0.075, 0.075, 0.07, 1)
        rp.elements[1].position = 0.75; rp.elements[1].color = (0.19, 0.18, 0.16, 1)
    mx = nt.nodes.new("ShaderNodeMath"); mx.operation = "MULTIPLY_ADD"; mx.inputs[2].default_value = 0.0
    nt.links.new(n1.outputs["Fac"], mx.inputs[0]); mx.inputs[1].default_value = 1.0
    add = nt.nodes.new("ShaderNodeMath"); add.operation = "MULTIPLY_ADD"; add.inputs[1].default_value = 0.35
    nt.links.new(n2.outputs["Fac"], add.inputs[0]); nt.links.new(mx.outputs[0], add.inputs[2])
    sub = nt.nodes.new("ShaderNodeMath"); sub.operation = "SUBTRACT"; sub.inputs[1].default_value = 0.17
    nt.links.new(add.outputs[0], sub.inputs[0]); nt.links.new(sub.outputs[0], ramp.inputs[0])
    col = ramp.outputs[0]
    if fresh:   # granite: fine dark and pale grains through the grey
        n3 = node(nt, "ShaderNodeTexNoise", Scale=420.0, Detail=2.0); nt.links.new(tc.outputs["Object"], n3.inputs["Vector"])
        g3 = nt.nodes.new("ShaderNodeValToRGB"); g3r = g3.color_ramp
        g3r.elements[0].position = 0.38; g3r.elements[0].color = (0.45, 0.45, 0.45, 1)
        g3r.elements[1].position = 0.62; g3r.elements[1].color = (1.35, 1.32, 1.28, 1)
        e3 = g3r.elements.new(0.5); e3.color = (1.0, 1.0, 1.0, 1)
        nt.links.new(n3.outputs["Fac"], g3.inputs[0])
        gm3 = nt.nodes.new("ShaderNodeMix"); gm3.data_type = "RGBA"; gm3.blend_type = "MULTIPLY"; gm3.inputs["Factor"].default_value = 1.0
        nt.links.new(col, gm3.inputs[6]); nt.links.new(g3.outputs[0], gm3.inputs[7]); col = gm3.outputs[2]
    geo = nt.nodes.new("ShaderNodeNewGeometry"); spz = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(geo.outputs["Position"], spz.inputs[0])
    if moss > 0:  # moss on the tops and the upstream faces, in patches
        spn = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(geo.outputs["Normal"], spn.inputs[0])
        up = nt.nodes.new("ShaderNodeMapRange"); up.inputs[1].default_value = 0.35; up.inputs[2].default_value = 0.85
        nt.links.new(spn.outputs["Z"], up.inputs[0])
        mn = node(nt, "ShaderNodeTexNoise", Scale=9.0, Detail=12.0, Roughness=0.68); nt.links.new(tc.outputs["Object"], mn.inputs["Vector"])
        mm = nt.nodes.new("ShaderNodeMath"); mm.operation = "MULTIPLY"; nt.links.new(up.outputs[0], mm.inputs[0]); nt.links.new(mn.outputs["Fac"], mm.inputs[1])
        mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value = 0.42 - 0.12 * moss; mr.inputs[2].default_value = 0.5 - 0.12 * moss
        nt.links.new(mm.outputs[0], mr.inputs[0])
        # and no moss where the water reaches
        dry = nt.nodes.new("ShaderNodeMapRange"); dry.inputs[1].default_value = 0.02; dry.inputs[2].default_value = 0.05
        nt.links.new(spz.outputs["Z"], dry.inputs[0])
        mk = nt.nodes.new("ShaderNodeMath"); mk.operation = "MULTIPLY"; nt.links.new(mr.outputs[0], mk.inputs[0]); nt.links.new(dry.outputs[0], mk.inputs[1])
        mc = nt.nodes.new("ShaderNodeValToRGB"); mcr = mc.color_ramp
        mcr.elements[0].color = (0.03, 0.05, 0.012, 1); mcr.elements[1].color = (0.11, 0.15, 0.025, 1)
        nt.links.new(n2.outputs["Fac"], mc.inputs[0])
        mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
        nt.links.new(mk.outputs[0], mix.inputs["Factor"]); nt.links.new(col, mix.inputs[6]); nt.links.new(mc.outputs[0], mix.inputs[7])
        col = mix.outputs[2]
        mossmask = mk.outputs[0]
    else:
        mossmask = None
    # wet: a band above the water line, darker and glossy
    wet = nt.nodes.new("ShaderNodeMapRange"); wet.inputs[1].default_value = 0.045; wet.inputs[2].default_value = 0.005
    nt.links.new(spz.outputs["Z"], wet.inputs[0])
    dk = nt.nodes.new("ShaderNodeMix"); dk.data_type = "RGBA"; dk.blend_type = "MULTIPLY"
    dk.inputs[7].default_value = (0.5, 0.5, 0.48, 1)
    nt.links.new(wet.outputs[0], dk.inputs["Factor"]); nt.links.new(col, dk.inputs[6])
    nt.links.new(dk.outputs[2], b.inputs["Base Color"])
    rg = nt.nodes.new("ShaderNodeMapRange"); rg.inputs[3].default_value = 0.78; rg.inputs[4].default_value = 0.18
    nt.links.new(wet.outputs[0], rg.inputs[0])
    if mossmask is not None:
        rgm = nt.nodes.new("ShaderNodeMath"); rgm.operation = "MAXIMUM"; nt.links.new(rg.outputs[0], rgm.inputs[0]); nt.links.new(mossmask, rgm.inputs[1])
        nt.links.new(rgm.outputs[0], b.inputs["Roughness"])
    else:
        nt.links.new(rg.outputs[0], b.inputs["Roughness"])
    bm_ = nt.nodes.new("ShaderNodeBump"); bm_.inputs["Strength"].default_value = 0.35; bm_.inputs["Distance"].default_value = 0.004
    nt.links.new(n2.outputs["Fac"], bm_.inputs["Height"]); nt.links.new(bm_.outputs[0], b.inputs["Normal"])
    return m


def boulder(name, cx, cy, rx, ry, top, seed, m, flat=0.75, rot=0.0, lump=1.0, tall=0.9):
    """a water-worn boulder: a lumpy ellipsoid with a flattish top standing `top` above the water"""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1.0)
    off = Vector((seed * 3.1, seed * 7.7, seed * 1.3))
    rz = max(rx, ry) * tall
    for v in bm.verts:
        p = v.co.copy()
        n = (noise.fractal(p * 1.1 + off, 0.55, 2.0, 4) * 0.2 + noise.noise(p * 3.5 + off) * 0.04) * lump
        p *= (1 + n)
        x, y, z = p.x * rx, p.y * ry, p.z * rz
        # the top worn flat: compress everything above flat*rz toward it
        t = flat * rz
        if z > t: z = t + (z - t) * 0.3
        v.co = Vector((x * math.cos(rot) - y * math.sin(rot), x * math.sin(rot) + y * math.cos(rot), z))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    zt = max(v.co.z for v in me.vertices)
    o.location = (cx, cy, WATER + top - zt)
    return o


old = [stone_mat(f"old{i}", moss=0.4 + 0.5 * rnd.random(), fresh=False) for i in range(5)]
new = stone_mat("new", moss=0, fresh=True)
# the line of stones: the old ones a long stride apart (~0.65 m), and the new one set short of the first
STONES = [  # cx, cy, rx, ry, top above water, seed, material
    (0.03, 0.47, 0.15, 0.12, 0.05, 1, new),
    (-0.06, 0.98, 0.27, 0.23, 0.085, 2, old[0]),
    (-0.1, 1.66, 0.29, 0.25, 0.1, 3, old[1]),
    (0.0, 2.33, 0.3, 0.24, 0.09, 4, old[2]),
    (0.12, 2.98, 0.28, 0.25, 0.1, 5, old[3]),
    (0.06, 3.56, 0.3, 0.26, 0.12, 6, old[4]),
]
for i, (cx, cy, rx, ry, top, seed, m) in enumerate(STONES):
    # the new one is a quarried slab, flat on top and squarer at the edges: set there, not worn there
    if m is new: boulder(f"stone{i}", cx, cy, rx, ry, top, seed, m, flat=0.3, rot=0.4, lump=float(E("NEWLUMP", 0.3)), tall=0.62)
    else: boulder(f"stone{i}", cx, cy, rx, ry, top, seed, m, rot=rnd.uniform(-0.6, 0.6))
# a few loose rocks breaking the surface downstream and on the banks
for i in range(14):
    x = rnd.uniform(-2.4, 2.6); y = rnd.choice([rnd.uniform(1.2, 3.4), rnd.uniform(3.6, 4.0)])
    if abs(x) < 0.55: x += 0.9 * (1 if x >= 0 else -1)
    s = rnd.uniform(0.05, 0.14)
    boulder(f"rock{i}", x, y, s, s * rnd.uniform(0.7, 1.0), rnd.uniform(-0.02, 0.03), 20 + i, old[i % 5], flat=0.6, rot=rnd.uniform(0, 3))

# ---------------------------------------------------------------- the water: clear, moving, rippled by the stones
wm = bpy.data.materials.new("water"); wm.use_nodes = True
wn = wm.node_tree; wb = wn.nodes["Principled BSDF"]
wb.inputs["Base Color"].default_value = (0.9, 0.96, 0.92, 1); wb.inputs["Roughness"].default_value = 0.015
wb.inputs["IOR"].default_value = 1.333; wb.inputs["Transmission Weight"].default_value = 1.0
wtc = wn.nodes.new("ShaderNodeTexCoord")
# the flow runs along x: stretch the noise along it
mp = wn.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (0.35, 1.0, 1.0)
wn.links.new(wtc.outputs["Object"], mp.inputs["Vector"])
wv1 = node(wn, "ShaderNodeTexNoise", Scale=2.6, Detail=4.0, Roughness=0.5); wn.links.new(mp.outputs[0], wv1.inputs["Vector"])
wv2 = node(wn, "ShaderNodeTexNoise", Scale=14.0, Detail=2.0, Roughness=0.4); wn.links.new(mp.outputs[0], wv2.inputs["Vector"])
wsum = wn.nodes.new("ShaderNodeMath"); wsum.operation = "MULTIPLY_ADD"; wsum.inputs[1].default_value = 0.18
wn.links.new(wv2.outputs["Fac"], wsum.inputs[0]); wn.links.new(wv1.outputs["Fac"], wsum.inputs[2])
wbump = wn.nodes.new("ShaderNodeBump"); wbump.inputs["Strength"].default_value = float(E("WAVE", 0.12)); wbump.inputs["Distance"].default_value = 0.02
wn.links.new(wsum.outputs[0], wbump.inputs["Height"]); wn.links.new(wbump.outputs[0], wb.inputs["Normal"])
# light reaches the bed as if through clear water (shadow and diffuse rays pass the surface), while the
# camera and reflections see it refract: the usual stand-in for the caustics Cycles does not trace here
lp = wn.nodes.new("ShaderNodeLightPath"); wmx = wn.nodes.new("ShaderNodeMath"); wmx.operation = "MAXIMUM"
wn.links.new(lp.outputs["Is Shadow Ray"], wmx.inputs[0]); wn.links.new(lp.outputs["Is Diffuse Ray"], wmx.inputs[1])
wtr = wn.nodes.new("ShaderNodeBsdfTransparent"); wtr.inputs["Color"].default_value = (0.86, 0.93, 0.9, 1)
wsh = wn.nodes.new("ShaderNodeMixShader")
wn.links.new(wmx.outputs[0], wsh.inputs[0]); wn.links.new(wb.outputs[0], wsh.inputs[1]); wn.links.new(wtr.outputs[0], wsh.inputs[2])
wn.links.new(wsh.outputs[0], wn.nodes["Material Output"].inputs["Surface"])
bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
wme = bpy.data.meshes.new("water"); bm.to_mesh(wme); bm.free()
water = bpy.data.objects.new("water", wme); sc.collection.objects.link(water); water.data.materials.append(wm)
water.scale = (3.4, 3.0, 1); water.location = (0, 2.0, WATER)

# ---------------------------------------------------------------- the wood on the far bank (soft, out of focus)
bark, _ = principled("bark", (0.07, 0.06, 0.05), 0.8)
leaf = bpy.data.materials.new("leaf"); leaf.use_nodes = True
ln = leaf.node_tree; lb = ln.nodes["Principled BSDF"]
lb.inputs["Base Color"].default_value = (0.09, 0.16, 0.035, 1); lb.inputs["Roughness"].default_value = 0.6
lb.inputs["Subsurface Weight"].default_value = 0.0
lt = ln.nodes.new("ShaderNodeBsdfTranslucent"); lt.inputs["Color"].default_value = (0.35, 0.5, 0.06, 1)
lmx = ln.nodes.new("ShaderNodeMixShader"); lmx.inputs[0].default_value = 0.45
ln.links.new(lb.outputs[0], lmx.inputs[1]); ln.links.new(lt.outputs[0], lmx.inputs[2])
# holes through the foliage, so the sun comes through
ltc = ln.nodes.new("ShaderNodeTexCoord")
lno = node(ln, "ShaderNodeTexNoise", Scale=3.0, Detail=8.0, Roughness=0.7); ln.links.new(ltc.outputs["Object"], lno.inputs["Vector"])
lmr = ln.nodes.new("ShaderNodeMapRange"); lmr.inputs[1].default_value = 0.47; lmr.inputs[2].default_value = 0.5
ln.links.new(lno.outputs["Fac"], lmr.inputs[0])
ltr = ln.nodes.new("ShaderNodeBsdfTransparent")
lmx2 = ln.nodes.new("ShaderNodeMixShader")
ln.links.new(lmr.outputs[0], lmx2.inputs[0]); ln.links.new(ltr.outputs[0], lmx2.inputs[1]); ln.links.new(lmx.outputs[0], lmx2.inputs[2])
ln.links.new(lmx2.outputs[0], ln.nodes["Material Output"].inputs["Surface"])
for i in range(16):
    x = -3.0 + i * 0.42 + rnd.uniform(-0.15, 0.15); y = rnd.uniform(4.6, 6.6)
    r_ = rnd.uniform(0.03, 0.12); hgt = 6.0
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r_ * 1.2, radius2=r_ * 0.45, depth=hgt, location=(x, y, hgt / 2 - 0.2))
    t = bpy.context.object; t.data.materials.append(bark); t.rotation_euler = (rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), 0)
for i in range(10):
    x = rnd.uniform(-3.2, 3.2); y = rnd.uniform(4.8, 7.0); z = rnd.uniform(1.6, 3.6)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=rnd.uniform(0.9, 1.5), location=(x, y, z))
    f = bpy.context.object; f.data.materials.append(leaf); f.scale = (1.3, 0.8, 0.9)
# low undergrowth along the far bank
for i in range(22):
    x = rnd.uniform(-3.2, 3.2); y = rnd.uniform(4.05, 4.6)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=rnd.uniform(0.18, 0.4), location=(x, y, float(bed_z(np.array(x), np.array(y))) + 0.12 + (y - 4.2) * 0.16))
    f = bpy.context.object; f.data.materials.append(leaf); f.scale = (1.4, 1.0, 0.7)

# ---------------------------------------------------------------- light: a low late-afternoon sun behind the far bank
SUNAZ = math.radians(float(E("SUNAZ", 138))); SUNEL = math.radians(float(E("SUNEL", 21)))
sd_ = Vector((math.cos(SUNEL) * math.cos(SUNAZ), math.cos(SUNEL) * math.sin(SUNAZ), math.sin(SUNEL)))
bpy.ops.object.light_add(type="SUN"); sun = bpy.context.object
sun.rotation_euler = (-sd_).to_track_quat("-Z", "Y").to_euler()
sun.data.energy = 6.0 * SUN; sun.data.angle = math.radians(0.6); sun.data.color = (1.0, 0.76, 0.5)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
wn_ = w.node_tree; bg = wn_.nodes["Background"]
geo = wn_.nodes.new("ShaderNodeNewGeometry")
vdir = wn_.nodes.new("ShaderNodeVectorMath"); vdir.operation = "SCALE"; vdir.inputs["Scale"].default_value = -1.0
wn_.links.new(geo.outputs["Incoming"], vdir.inputs[0])
sep = wn_.nodes.new("ShaderNodeSeparateXYZ"); wn_.links.new(vdir.outputs[0], sep.inputs[0])
grad = wn_.nodes.new("ShaderNodeValToRGB"); g = grad.color_ramp
g.elements[0].position = 0.0; g.elements[0].color = (0.75, 0.72, 0.6, 1)
g.elements[1].position = 0.5; g.elements[1].color = (0.55, 0.66, 0.82, 1)
wn_.links.new(sep.outputs["Z"], grad.inputs[0])
# a warm glow round the sun, so the sky behind the trees is brightest where the sun is
dot = wn_.nodes.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"; dot.inputs[1].default_value = tuple(sd_)
wn_.links.new(vdir.outputs[0], dot.inputs[0])
pw = wn_.nodes.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 24.0
cl = wn_.nodes.new("ShaderNodeMath"); cl.operation = "MAXIMUM"; cl.inputs[1].default_value = 0.0
wn_.links.new(dot.outputs["Value"], cl.inputs[0]); wn_.links.new(cl.outputs[0], pw.inputs[0])
glow = wn_.nodes.new("ShaderNodeMix"); glow.data_type = "RGBA"; glow.blend_type = "ADD"
glow.inputs[7].default_value = (2.2, 1.5, 0.8, 1)
wn_.links.new(pw.outputs[0], glow.inputs["Factor"]); wn_.links.new(grad.outputs[0], glow.inputs[6])
wn_.links.new(glow.outputs[2], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 0.55 * SKY
# a soft haze over the far bank: light caught in the air between the trees
haze = bpy.data.materials.new("haze"); haze.use_nodes = True
hn = haze.node_tree; hn.nodes.remove(hn.nodes["Principled BSDF"])
pv = hn.nodes.new("ShaderNodeVolumePrincipled"); pv.inputs["Density"].default_value = float(E("HAZE", 0.06)); pv.inputs["Color"].default_value = (0.95, 0.9, 0.8, 1)
pv.inputs["Anisotropy"].default_value = 0.6
hn.links.new(pv.outputs[0], hn.nodes["Material Output"].inputs["Volume"])
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 5.8, 1.6)); hz = bpy.context.object
hz.scale = (7.5, 3.6, 3.6); hz.data.materials.append(haze)

# ---------------------------------------------------------------- camera: low on the near bank, looking along the line of stones
cam = bpy.data.cameras.new("cam"); c = bpy.data.objects.new("cam", cam); sc.collection.objects.link(c); sc.camera = c
cam.lens = float(E("FOCAL", 40)); cam.sensor_width = 36
c.location = Vector((float(E("CAMX", 0.45)), float(E("CAMY", -1.55)), float(E("CAMZ", 1.5))))
target = Vector((float(E("LX", -0.04)), float(E("LY", 1.6)), 0.0))
c.rotation_euler = (target - c.location).to_track_quat("-Z", "Y").to_euler()
focus = Vector((0.03, 0.47, 0.05))
cam.dof.use_dof = True; cam.dof.focus_distance = (focus - c.location).length * float(E("FOCUSK", 1.0)); cam.dof.aperture_fstop = float(E("FSTOP", 2.2))

sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = SPP; cy.use_denoising = True
cy.max_bounces = 10; cy.transmission_bounces = 8; cy.glossy_bounces = 6; cy.transparent_max_bounces = 12; cy.volume_bounces = 1
cy.caustics_refractive = False; cy.caustics_reflective = False
sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = E("LOOK", "AgX - Base Contrast"); sc.view_settings.exposure = EXPO
sc.render.filepath = OUT; sc.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("wrote", OUT)
