# Journal cover, "“Just Tell Me the Answer”": the end of a swimming lane. The wall is right there, tiled and sunlit under
# clear water; a foam kickboard floats a stroke short of it. How near that is depends on who is swimming.
# The light is a high summer sun. Its caustics are worked out, not painted: rays are bent through the same waves
# that the camera sees, and gathered where they land on the floor and on the wall.
# usage: python pool.py OUT.png [W H SPP]
#        the cover is 900 x 1100 at 160 spp (and 1980 x 2420), then tools/build-pictures.py into assets/journal/pool*.webp
# tuning (env): EXPO SUN SKY LOOK FOCAL FSTOP CAMX CAMY CAMZ LX LY LZ WAVE CAUS BOARDX BOARDY BOARDR
import math, os, sys, tempfile
import bpy, bmesh, addon_utils
import numpy as np
from mathutils import Vector

a = sys.argv[1:]; OUT = os.path.abspath(a[0])
W = int(a[1]) if len(a) > 1 else 900; H = int(a[2]) if len(a) > 2 else 1100; SPP = int(a[3]) if len(a) > 3 else 160
E = lambda k, d: float(os.environ.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
sc = bpy.context.scene; rng = np.random.default_rng(7)

# ---------------------------------------------------------------- the pool: x across, y towards the wall (y = 0), water at z = 0
DEPTH = 1.35; X0, X1 = -4.0, 4.0; Y0 = -9.0; DECK = 0.16; LANE = .86     # the lane rope hangs at x = LANE
SUNDIR = Vector((-0.42, 0.34, -1.0)).normalized()                        # the way the light travels
IOR = 1.333


# ---------------------------------------------------------------- the water: many small waves, the same for eye and light
NW = 90; ang = rng.normal(0.6, 1.1, NW); lam = np.exp(rng.uniform(np.log(0.16), np.log(1.5), NW)); ph = rng.uniform(0, 2 * np.pi, NW)
k = 2 * np.pi / lam; amp = 0.0011 * lam ** 0.95 * E("WAVE", 1.0); kx, ky = k * np.cos(ang), k * np.sin(ang)


def water(x, y):
    """height and slope of the surface"""
    z = np.zeros_like(x); sx = np.zeros_like(x); sy = np.zeros_like(x)
    for i in range(NW):
        t = kx[i] * x + ky[i] * y + ph[i]; s, c = np.sin(t), np.cos(t)
        z += amp[i] * s; sx += amp[i] * kx[i] * c; sy += amp[i] * ky[i] * c
    return z, sx, sy


def caustics(n=int(E("CN", 2600))):
    """bend a sheet of sun through the surface; count what lands on the floor and on the end wall (1 = flat water)"""
    q = 1 if n < 4000 else 2; j = np.random.default_rng(3); m = int(n * .71); fl = np.zeros((1300 * q, 1900 * q)); wl = np.zeros((340 * q, 1900 * q))
    for rows in np.array_split(np.linspace(-6.2, .6, m, dtype=np.float32), max(1, m // 300)):
        gx, gy = np.meshgrid(np.linspace(X0 - .8, X1 + .8, n, dtype=np.float32), rows)
        gx = gx + j.uniform(-1, 1, gx.shape).astype(np.float32) * 9.6 / n / 2; gy = gy + j.uniform(-1, 1, gy.shape).astype(np.float32) * 6.8 / m / 2
        _, sx, sy = water(gx, gy)
        nl = np.sqrt(1 + sx * sx + sy * sy); nx, ny, nz = -sx / nl, -sy / nl, 1 / nl
        dx, dy, dz = SUNDIR; ci = -(dx * nx + dy * ny + dz * nz); e = 1 / IOR; ct = np.sqrt(1 - e * e * (1 - ci * ci)); f = e * ci - ct
        tx, ty, tz = e * dx + f * nx, e * dy + f * ny, e * dz + f * nz
        s = -DEPTH / tz; fx, fy = gx + tx * s, gy + ty * s                                       # where each ray meets the floor
        hit = fy > 0; sw = np.where(hit, -gy / np.where(np.abs(ty) < 1e-6, 1e-6, ty), 0); wx, wz = gx + tx * sw, tz * sw   # … or the wall first
        on = hit & (gy < 0)
        fl += np.histogram2d(fy[~hit], fx[~hit], bins=fl.shape, range=((-6, 0), (X0, X1)))[0]; wl += np.histogram2d(wz[on], wx[on], bins=wl.shape, range=((-DEPTH, 0), (X0, X1)))[0]

    def soft(h, r):
        w = np.exp(-.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2); w /= w.sum()
        for ax in (0, 1): h = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3 * r, mode="edge"), w, "valid"), ax, h)
        return h
    out = []
    for h in (fl, wl):
        h = soft(h, 2); h = h / h[h.shape[0] // 4: -h.shape[0] // 4, 300 * q:-300 * q].mean()
        out.append(np.clip(h, 0, 6) ** E("CAUS", 1.25))
    return out


def image(name, arr):
    """a grey picture for a shader, first row at the bottom, stored as value / 6"""
    h, w = arr.shape; im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True)
    px = np.ones((h, w, 4), np.float32); px[..., :3] = (arr / 6)[..., None]; im.pixels.foreach_set(px.ravel()); im.pack(); return im


C_FLOOR, C_WALL = caustics(); IM_FLOOR, IM_WALL = image("caustics floor", C_FLOOR), image("caustics wall", C_WALL)


# ---------------------------------------------------------------- materials
def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def plain(name, col, rough=.5, **kw):
    m, nt, b = mat(name); b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    for key, v in kw.items(): b.inputs[key].default_value = v
    return m


def tiles(name, size, plane, light=None, dark=None, base=(.21, .68, .77), alt=(.13, .57, .69), grout=(.55, .8, .82)):
    """small square tiles on a plane ('xy' or 'xz'); light = (image, u0, u1, v0, v1): the caustics; dark(nt, u, v) -> 0..1 mask of navy tiles"""
    m, nt, b = mat(name); N = nt.nodes; L = nt.links
    geo = N.new("ShaderNodeNewGeometry"); sep = N.new("ShaderNodeSeparateXYZ"); L.new(geo.outputs["Position"], sep.inputs[0])
    u, v = sep.outputs["X"], sep.outputs["Y" if plane == "xy" else "Z"]

    def op(kind, x, y=None, z=None):
        n = N.new("ShaderNodeMath"); n.operation = kind
        for i, val in enumerate((x, y, z)):
            if val is None: continue
            if isinstance(val, (int, float)): n.inputs[i].default_value = val
            else: L.new(val, n.inputs[i])
        return n.outputs[0]
    cu, cv = op("DIVIDE", u, size), op("DIVIDE", v, size); fu, fv = op("FRACT", cu), op("FRACT", cv); iu, iv = op("FLOOR", cu), op("FLOOR", cv)
    edge = op("MINIMUM", op("MINIMUM", fu, op("SUBTRACT", 1, fu)), op("MINIMUM", fv, op("SUBTRACT", 1, fv)))    # 0 at a joint, .5 in the middle
    body = N.new("ShaderNodeMapRange"); body.interpolation_type = "SMOOTHSTEP"; L.new(edge, body.inputs["Value"]); body.inputs["From Min"].default_value = .035; body.inputs["From Max"].default_value = .075
    cell = N.new("ShaderNodeCombineXYZ"); L.new(iu, cell.inputs[0]); L.new(iv, cell.inputs[1])
    wn = N.new("ShaderNodeTexWhiteNoise"); wn.noise_dimensions = "3D"; L.new(cell.outputs[0], wn.inputs["Vector"])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.inputs["A"].default_value = (*base, 1); mix.inputs["B"].default_value = (*alt, 1); L.new(wn.outputs["Value"], mix.inputs["Factor"])
    col = mix.outputs["Result"]
    if dark is not None:
        cxu, cxv = op("MULTIPLY", op("ADD", iu, .5), size), op("MULTIPLY", op("ADD", iv, .5), size)                 # a whole tile is dark or it is not
        md = N.new("ShaderNodeMix"); md.data_type = "RGBA"; L.new(dark(op, cxu, cxv), md.inputs["Factor"]); L.new(col, md.inputs["A"])
        nv = N.new("ShaderNodeMix"); nv.data_type = "RGBA"; nv.inputs["A"].default_value = (.018, .062, .16, 1); nv.inputs["B"].default_value = (.03, .1, .22, 1); L.new(wn.outputs["Value"], nv.inputs["Factor"])
        L.new(nv.outputs["Result"], md.inputs["B"]); col = md.outputs["Result"]
    mg = N.new("ShaderNodeMix"); mg.data_type = "RGBA"; mg.inputs["A"].default_value = (*grout, 1); L.new(body.outputs["Result"], mg.inputs["Factor"]); L.new(col, mg.inputs["B"]); col = mg.outputs["Result"]
    b.inputs["Roughness"].default_value = .22
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = .5; bump.inputs["Distance"].default_value = .002; L.new(body.outputs["Result"], bump.inputs["Height"]); L.new(bump.outputs["Normal"], b.inputs["Normal"])
    if light:
        im, u0, u1, v0, v1 = light
        uv = N.new("ShaderNodeCombineXYZ"); L.new(op("DIVIDE", op("SUBTRACT", u, u0), u1 - u0), uv.inputs[0]); L.new(op("DIVIDE", op("SUBTRACT", v, v0), v1 - v0), uv.inputs[1])
        t = N.new("ShaderNodeTexImage"); t.image = im; t.extension = "EXTEND"; t.interpolation = "Cubic"; L.new(uv.outputs[0], t.inputs["Vector"])
        gain = op("MULTIPLY", t.outputs["Color"], 6.0); g = N.new("ShaderNodeMix"); g.data_type = "RGBA"; g.blend_type = "MULTIPLY"; g.clamp_result = False; g.inputs["Factor"].default_value = 1
        cc = N.new("ShaderNodeCombineColor"); [L.new(op("MULTIPLY", gain, .62), cc.inputs[i]) for i in range(3)]
        L.new(col, g.inputs["A"]); L.new(cc.outputs[0], g.inputs["B"]); col = g.outputs["Result"]
    L.new(col, b.inputs["Base Color"]); return m


def box(name, x0, x1, y0, y1, z0, z1, m, bevel=0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.scale = (x1 - x0, y1 - y0, z1 - z0); o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.data.materials.append(m)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.select_set(False)
    if bevel:
        md = o.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = 5
        for p in o.data.polygons: p.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.radians(35))
    return o


def lane_line(op, u, v):      # a black line down the lane on the floor, ending in a T short of the wall
    stem = op("MULTIPLY", op("LESS_THAN", op("ABSOLUTE", op("ADD", u, .2)), .126), op("LESS_THAN", v, -1.0))
    bar = op("MULTIPLY", op("LESS_THAN", op("ABSOLUTE", op("ADD", u, .2)), .5), op("LESS_THAN", op("ABSOLUTE", op("ADD", v, 1.0)), .126))
    return op("MAXIMUM", stem, bar)


def target(op, u, v):         # the cross on the wall, and the dark band at the waterline
    cross = op("MAXIMUM", op("MULTIPLY", op("LESS_THAN", op("ABSOLUTE", op("ADD", u, .2)), .126), op("LESS_THAN", v, -.2)),
               op("MULTIPLY", op("LESS_THAN", op("ABSOLUTE", op("ADD", u, .2)), .5), op("LESS_THAN", op("ABSOLUTE", op("ADD", v, .5)), .1)))
    return op("MAXIMUM", cross, op("GREATER_THAN", v, -.05))


SZ = .05
box("floor", X0 - 1, X1 + 1, Y0 - 1, .3, -DEPTH - .2, -DEPTH, tiles("floor", SZ, "xy", (IM_FLOOR, X0, X1, -6, 0), lane_line))
box("wall", X0 - 1, X1 + 1, 0, .3, -DEPTH - .1, DECK - .05, tiles("wall", SZ, "xz", (IM_WALL, X0, X1, -DEPTH, 0), target))

# the edge of the pool: long pale stones with a rounded nose, then the deck
stone, snt, sb = mat("coping"); tc = snt.nodes.new("ShaderNodeTexCoord"); no = snt.nodes.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 160; no.inputs["Detail"].default_value = 6
rp = snt.nodes.new("ShaderNodeValToRGB"); rp.color_ramp.elements[0].position = .3; rp.color_ramp.elements[0].color = (.4, .3, .205, 1); rp.color_ramp.elements[1].position = .68; rp.color_ramp.elements[1].color = (.64, .515, .375, 1)
snt.links.new(tc.outputs["Object"], no.inputs["Vector"]); snt.links.new(no.outputs["Fac"], rp.inputs["Fac"]); 
gp = snt.nodes.new("ShaderNodeNewGeometry"); sp = snt.nodes.new("ShaderNodeSeparateXYZ"); snt.links.new(gp.outputs["Position"], sp.inputs[0]); wt = snt.nodes.new("ShaderNodeTexNoise"); wt.inputs["Scale"].default_value = 3.1; wt.inputs["Detail"].default_value = 3; snt.links.new(gp.outputs["Position"], wt.inputs["Vector"])
m1 = snt.nodes.new("ShaderNodeMath"); m1.operation = "MULTIPLY_ADD"; m1.inputs[1].default_value = -1.1; m1.inputs[2].default_value = .16; snt.links.new(sp.outputs["Y"], m1.inputs[0]); m2 = snt.nodes.new("ShaderNodeMath"); m2.operation = "ADD"; snt.links.new(m1.outputs[0], m2.inputs[0]); snt.links.new(wt.outputs["Fac"], m2.inputs[1])
mr = snt.nodes.new("ShaderNodeMapRange"); mr.interpolation_type = "SMOOTHSTEP"; mr.inputs["From Min"].default_value = .5; mr.inputs["From Max"].default_value = .56; snt.links.new(m2.outputs[0], mr.inputs["Value"])
isl = snt.nodes.new("ShaderNodeNewGeometry"); vr = snt.nodes.new("ShaderNodeMapRange"); vr.inputs["To Min"].default_value = .86; vr.inputs["To Max"].default_value = 1.06; snt.links.new(isl.outputs["Random Per Island"], vr.inputs["Value"])
oi = snt.nodes.new("ShaderNodeObjectInfo"); snt.links.new(oi.outputs["Random"], vr.inputs["Value"])
dk = snt.nodes.new("ShaderNodeMix"); dk.data_type = "RGBA"; dk.blend_type = "MULTIPLY"; dk.inputs["B"].default_value = (.5, .46, .43, 1); snt.links.new(mr.outputs["Result"], dk.inputs["Factor"]); snt.links.new(rp.outputs["Color"], dk.inputs["A"])
hv = snt.nodes.new("ShaderNodeHueSaturation"); snt.links.new(vr.outputs["Result"], hv.inputs["Value"]); snt.links.new(dk.outputs["Result"], hv.inputs["Color"]); snt.links.new(hv.outputs["Color"], sb.inputs["Base Color"])
rr = snt.nodes.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = .72; rr.inputs["To Max"].default_value = .2; snt.links.new(mr.outputs["Result"], rr.inputs["Value"]); snt.links.new(rr.outputs["Result"], sb.inputs["Roughness"])
bp = snt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .25; bp.inputs["Distance"].default_value = .001; snt.links.new(no.outputs["Fac"], bp.inputs["Height"]); snt.links.new(bp.outputs["Normal"], sb.inputs["Normal"])
x = X0 - 1.13
while x < X1 + 1:
    box("coping", x + .003, x + .597, -.035, .33, DECK - .05, DECK, stone, .017); x += .6
x = X0 - 1.4
for r in range(12):
    xx = x - (.45 if r % 2 else 0)
    while xx < X1 + 1:
        box("deck", xx + .003, xx + .897, .336 + r * .45, .336 + r * .45 + .444, DECK - .05, DECK - .002, stone, .004); xx += .9

# ---------------------------------------------------------------- the surface: a fine mesh with the waves in it
nx, ny = 1000, 1100; ys = -(np.linspace(0, 1, ny) ** 1.0) * 8.0
gx, gy = np.meshgrid(np.linspace(X0 - .9, X1 + .9, nx), ys); gz, _, _ = water(gx, gy)
co = np.stack([gx, gy, gz], -1).reshape(-1, 3).astype(np.float32); ii = np.arange(nx * ny).reshape(ny, nx)
q = np.stack([ii[:-1, :-1], ii[1:, :-1], ii[1:, 1:], ii[:-1, 1:]], -1).reshape(-1, 4)
me = bpy.data.meshes.new("water"); me.vertices.add(len(co)); me.vertices.foreach_set("co", co.ravel()); me.loops.add(q.size); me.loops.foreach_set("vertex_index", q.ravel().astype(np.int32))
me.polygons.add(len(q)); me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(q), bool)); me.update()
wo = bpy.data.objects.new("water", me); sc.collection.objects.link(wo)
wm = bpy.data.materials.new("water"); wm.use_nodes = True; n = wm.node_tree; n.nodes.clear(); o_ = n.nodes.new("ShaderNodeOutputMaterial")
gl = n.nodes.new("ShaderNodeBsdfGlass"); gl.inputs["IOR"].default_value = IOR; gl.inputs["Roughness"].default_value = 0; gl.inputs["Color"].default_value = (.93, .985, .98, 1)
tr = n.nodes.new("ShaderNodeBsdfTransparent"); tr.inputs["Color"].default_value = (.8, .97, .975, 1); lp = n.nodes.new("ShaderNodeLightPath"); mx = n.nodes.new("ShaderNodeMixShader")
orr = n.nodes.new("ShaderNodeMath"); orr.operation = "MAXIMUM"; n.links.new(lp.outputs["Is Shadow Ray"], orr.inputs[0]); n.links.new(lp.outputs["Is Diffuse Ray"], orr.inputs[1])
n.links.new(orr.outputs[0], mx.inputs[0]); n.links.new(gl.outputs[0], mx.inputs[1]); n.links.new(tr.outputs[0], mx.inputs[2]); n.links.new(mx.outputs[0], o_.inputs["Surface"])
me.materials.append(wm)


# ---------------------------------------------------------------- the lane rope: turned floats on a wire, white and coral by turns
def lathe(name, prof, m, seg=40):
    bm = bmesh.new(); rings = []
    for r, y in prof: rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), y, r * math.sin(2 * math.pi * i / seg))) for i in range(seg)])
    for p, q2 in zip(rings, rings[1:]):
        for i in range(seg): bm.faces.new((p[i], p[(i + 1) % seg], q2[(i + 1) % seg], q2[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(40)); me.materials.append(m); return me


white = plain("float white", (.86, .87, .86), .32, **{"Coat Weight": .3}); coral = plain("float coral", (.86, .2, .13), .34, **{"Coat Weight": .3}); wire = plain("wire", (.55, .57, .6), .3, Metallic=1.0)
R = .055; LF = .1    # a wave-breaking float: a disc with a deep groove either side and a hub
prof = [(.012, 0), (.03, 0), (.034, .003), (.034, .012), (R - .004, .02), (R, .026), (R, .034), (R - .005, .04), (.036, .046), (.036, .054), (R - .005, .06), (R, .066), (R, .074), (R - .004, .08), (.034, .088), (.034, .097), (.03, LF), (.012, LF)]
F = {c: lathe(c, prof, m) for c, m in (("white", white), ("coral", coral))}
y = -.42; i = 0
while y > -7.6:
    c = "coral" if (i // 5) % 2 == 0 else "white"
    zz, sx_, sy_ = (float(v[0]) for v in water(np.array([LANE]), np.array([y])))
    f = bpy.data.objects.new("float", F[c]); sc.collection.objects.link(f); f.location = (LANE + .012 * math.sin(y * 1.1), y - LF, zz + .004); f.rotation_euler = (math.atan(sy_) * .7, rng.uniform(0, 6.28), .02 * math.cos(y * 1.1)); y -= LF + .004; i += 1
cu = bpy.data.curves.new("wire", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = .003; s_ = cu.splines.new("POLY"); pts = [(LANE, 0, .055), (LANE, -.2, .03), (LANE, -.42, .006), (LANE, -7.8, .004)]; s_.points.add(len(pts) - 1)
for p, v in zip(s_.points, pts): p.co = (*v, 1)
o = bpy.data.objects.new("wire", cu); sc.collection.objects.link(o); cu.materials.append(wire)
# the eye in the wall it is hooked to
bpy.ops.mesh.primitive_torus_add(major_radius=.022, minor_radius=.0045, location=(LANE, -.012, .055), rotation=(0, math.pi / 2, 0)); bpy.context.object.data.materials.append(wire); bpy.ops.object.shade_smooth()

# ---------------------------------------------------------------- the kickboard, a stroke short of the wall
bx, by, br = E("BOARDX", -.32), E("BOARDY", -1.36), math.radians(E("BOARDR", 11))
bm = bmesh.new(); hw, hl, t = .145, .225, .017; out = []
for i in range(64):                         # rounded front, squarer back with a shallow notch
    th = 2 * math.pi * i / 64; c, s = math.cos(th), math.sin(th); p = 2.6 if s > 0 else 5.5
    xx = hw * math.copysign(abs(c) ** (2 / p), c); yy = hl * math.copysign(abs(s) ** (2 / p), s)
    if s < 0: xx *= 1 - .06 * abs(s); yy += .022 * math.exp(-(xx / .06) ** 2)
    out.append((xx, yy))
lo = [bm.verts.new((x_, y_, -t)) for x_, y_ in out]; hi = [bm.verts.new((x_, y_, t)) for x_, y_ in out]; bm.faces.new(hi); bm.faces.new(lo[::-1])
for i in range(64): bm.faces.new((lo[i], lo[(i + 1) % 64], hi[(i + 1) % 64], hi[i]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new("board"); bm.to_mesh(me); bm.free()
foam, fnt, fb = mat("foam"); fo = fnt.nodes.new("ShaderNodeTexCoord"); fs = fnt.nodes.new("ShaderNodeSeparateXYZ"); fnt.links.new(fo.outputs["Object"], fs.inputs[0]); fr = fnt.nodes.new("ShaderNodeValToRGB"); fr.color_ramp.interpolation = "CONSTANT"
ye, wh = (.88, .4, .018, 1), (.86, .84, .78, 1); fr.color_ramp.elements[0].color = ye; fr.color_ramp.elements[1].position = .3; fr.color_ramp.elements[1].color = wh
for ps, cl in ((.36, ye), (.385, wh), (.4, ye)): fr.color_ramp.elements.new(ps).color = cl
fm = fnt.nodes.new("ShaderNodeMapRange"); fm.inputs["From Min"].default_value = -.225; fm.inputs["From Max"].default_value = .225; fnt.links.new(fs.outputs["Y"], fm.inputs["Value"]); fnt.links.new(fm.outputs["Result"], fr.inputs["Fac"]); fnt.links.new(fr.outputs["Color"], fb.inputs["Base Color"]); fb.inputs["Roughness"].default_value = .62; fb.inputs["Subsurface Weight"].default_value = .08; fb.inputs["Subsurface Radius"].default_value = (.02, .012, .006)
vn = fnt.nodes.new("ShaderNodeTexVoronoi"); vn.inputs["Scale"].default_value = 420; fc = fnt.nodes.new("ShaderNodeTexCoord"); fnt.links.new(fc.outputs["Object"], vn.inputs["Vector"]); bb = fnt.nodes.new("ShaderNodeBump"); bb.inputs["Strength"].default_value = .18; bb.inputs["Distance"].default_value = .0006
fnt.links.new(vn.outputs["Distance"], bb.inputs["Height"]); fnt.links.new(bb.outputs["Normal"], fb.inputs["Normal"])
b_ = bpy.data.objects.new("board", me); sc.collection.objects.link(b_); me.materials.append(foam); bv = b_.modifiers.new("b", "BEVEL"); bv.width = .009; bv.segments = 5; bv.limit_method = "ANGLE"
for p in me.polygons: p.use_smooth = True
me.set_sharp_from_angle(angle=math.radians(50))
bz, bsx, bsy = (float(v[0]) for v in water(np.array([bx]), np.array([by]))); b_.location = (bx, by, bz + .008); b_.rotation_euler = (.03, -.015, br)

# ---------------------------------------------------------------- a tree we do not see: its shade lies on the deck and just over the edge
lv = plain("leaf", (.1, .2, .05), .5); bm = bmesh.new(); lr = np.random.default_rng(11)
for t_ in range(int(E("TWIGS", 120))):
    c0 = Vector((-2.4 + 2.9 * lr.random() ** 1.5, .3 + 1.7 * lr.random() ** .8, 0)); c0.x += (c0.y - .3) * .8; d = Vector((lr.uniform(.2, 1), lr.uniform(-.75, .35), 0)).normalized()
    for l_ in range(9):
        ce = c0 + d * (l_ * .062); a_ = math.atan2(d.y, d.x) + (.9 if l_ % 2 else -.9) + lr.uniform(-.25, .25); L_ = lr.uniform(.055, .1); W_ = L_ * .36
        ax, nn = Vector((math.cos(a_), math.sin(a_), 0)), Vector((-math.sin(a_), math.cos(a_), 0)); up = Vector((0, 0, lr.uniform(1.5, 3.2)))
        pp = [ce, ce + ax * L_ * .5 + nn * W_, ce + ax * L_ * 1.15 + nn * W_ * .9, ce + ax * L_ * 2, ce + ax * L_ * 1.15 - nn * W_ * .9, ce + ax * L_ * .5 - nn * W_]
        bm.faces.new([bm.verts.new(p_ + up - SUNDIR * (up.z / -SUNDIR.z) + Vector((0, 0, 0)) - up) for p_ in pp])
me = bpy.data.meshes.new("leaves"); bm.to_mesh(me); bm.free(); me.materials.append(lv); lo_ = bpy.data.objects.new("leaves", me); sc.collection.objects.link(lo_); lo_.visible_camera = False; lo_.visible_glossy = False; lo_.visible_transmission = False; lo_.visible_diffuse = False

# ---------------------------------------------------------------- light, sky, camera
sd = bpy.data.lights.new("sun", "SUN"); sd.energy = 5.2 * E("SUN", 1); sd.angle = math.radians(.9); sd.color = (1, .955, .87); so = bpy.data.objects.new("sun", sd); sc.collection.objects.link(so); so.rotation_euler = SUNDIR.to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; wn_ = w.node_tree; bg = wn_.nodes["Background"]
g = wn_.nodes.new("ShaderNodeTexGradient"); tcw = wn_.nodes.new("ShaderNodeTexCoord"); sepw = wn_.nodes.new("ShaderNodeSeparateXYZ"); wn_.links.new(tcw.outputs["Generated"], sepw.inputs[0])
cr = wn_.nodes.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].position = 0; cr.color_ramp.elements[0].color = (.86, .92, .96, 1); cr.color_ramp.elements[1].position = .75; cr.color_ramp.elements[1].color = (.32, .55, .86, 1); wn_.links.new(sepw.outputs["Z"], cr.inputs["Fac"]); wn_.links.new(cr.outputs["Color"], bg.inputs["Color"]); bg.inputs["Strength"].default_value = .75 * E("SKY", 1)
cd = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (E("CAMX", -.3), E("CAMY", -4.0), E("CAMZ", 1.75)); at = Vector((E("LX", -.08), E("LY", -1.12), E("LZ", -.1))); cam.rotation_euler = (at - cam.location).to_track_quat("-Z", "Y").to_euler()
cd.lens = E("FOCAL", 50); cd.sensor_fit = "VERTICAL"; cd.sensor_height = 36; cd.dof.use_dof = True; cd.dof.focus_distance = (Vector((bx, by, 0)) - cam.location).length; cd.dof.aperture_fstop = E("FSTOP", 4)

sc.render.engine = "CYCLES"; c = sc.cycles; c.samples = SPP; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.use_adaptive_sampling = True; c.adaptive_threshold = .015; c.max_bounces = 14; c.transmission_bounces = 12; c.transparent_max_bounces = 12; c.sample_clamp_indirect = 6; c.caustics_reflective = False; c.caustics_refractive = False
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = "AgX"; sc.view_settings.look = os.environ.get("LOOK", "AgX - Medium High Contrast"); sc.view_settings.exposure = E("EXPO", 0)
sc.render.image_settings.file_format = "PNG"; sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
