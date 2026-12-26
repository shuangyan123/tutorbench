"""The parts of a poppy specimen (stem, leaves, heads), rendered one by one in Blender; atlas.py puts them on the two sheets.
The other kinds of poppy are in kinds.py, which is also what is run: it draws the parts of both files.
The petals are thin silk that lets the light through: folds in the shape, veins and washes of colour in a picture made for each. A flower's life tells the
outcome: open, shedding its petals, dry and hanging, or still a bud. One unit is one length of stem, one tutor turn. The camera
looks along +Y; x is right, z is up."""
import bpy, sys, math, json, os, random
import numpy as np
from mathutils import Vector, Matrix
OUT, PPU, SPP = "", 0, 0     # set by kinds.py

# ---------- scene
# One light for every part: a window high on the left and a little in front, sun through the petals from behind, a dim cool room.
# The two palest flowers stand nearer the shade, or their paper burns out.
LIGHT, SHADE = dict(room=.80, window=1380, sun=1120, exposure=.32), {"good4": dict(room=.84, window=1000, sun=330, exposure=.16), "flawed4": dict(room=.84, window=1000, sun=360, exposure=.20)}
def reset(light=LIGHT):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = SPP; s.cycles.use_denoising = True
    s.cycles.max_bounces = 10; s.cycles.transparent_max_bounces = 96; s.cycles.transmission_bounces = 8; s.cycles.diffuse_bounces = 4
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = light["exposure"] + .28      # bright paper rolls off softly, like on film
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.image_settings.color_depth = "8"
    s.render.film_transparent = True
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; bg = n["Background"]
    tc = n.new("ShaderNodeTexCoord"); sep = n.new("ShaderNodeSeparateXYZ"); l.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = n.new("ShaderNodeValToRGB"); e = ramp.color_ramp.elements; mr = n.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1
    l.new(sep.outputs["Z"], mr.inputs[0]); l.new(mr.outputs[0], ramp.inputs[0])
    q = light["room"]; e[0].position = 0; e[0].color = (.13 * q, .14 * q, .20 * q, 1); e[1].position = 1; e[1].color = (.50 * q, .53 * q, .64 * q, 1); m = e.new(.5); m.color = (.26 * q, .275 * q, .35 * q, 1)
    l.new(ramp.outputs[0], bg.inputs[0])
    def area(loc, sx, sy, power, col, aim=(0, 0, .5)):
        d = bpy.data.lights.new("a", "AREA"); d.shape = "RECTANGLE"; d.size = sx; d.size_y = sy; d.energy = power; d.color = col
        o = bpy.data.objects.new("a", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False
    area((-5.7, -2.3, 5.0), 1.4, 1.4, light["window"], (1, .965, .91)); area((-2.6, 5.2, 4.4), 2.4, 2.4, light["sun"], (1, .95, .90))

# ---------- shaders: every surface carries u (along) and v (across) in its UV map
class N:
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.n, s.l = s.m.node_tree.nodes, s.m.node_tree.links; s.n.clear(); s.o = s.n.new("ShaderNodeOutputMaterial")
    def math(s, op, a, b=None, c=None, clamp=False):
        k = s.n.new("ShaderNodeMath"); k.operation = op; k.use_clamp = clamp
        for i, x in enumerate((a, b, c)):
            if x is None: continue
            if isinstance(x, (int, float)): k.inputs[i].default_value = x
            else: s.l.new(x, k.inputs[i])
        return k.outputs[0]
    def uv(s): k = s.n.new("ShaderNodeSeparateXYZ"); u = s.n.new("ShaderNodeUVMap"); u.uv_map = "UVMap"; s.l.new(u.outputs[0], k.inputs[0]); return k.outputs[0], s.math("SUBTRACT", s.math("MULTIPLY", k.outputs[1], 2), 1)
    def ramp(s, x, stops):
        k = s.n.new("ShaderNodeValToRGB"); e = k.color_ramp.elements; k.color_ramp.interpolation = "EASE"
        for i, (p, c) in enumerate(stops):
            q = e[i] if i < 2 and i < len(e) else e.new(p); q.position = p; q.color = (*c, 1) if not isinstance(c, (int, float)) else (c, c, c, 1)
        s.l.new(x, k.inputs[0]); return k.outputs[0]
    def bsdf(s, kind, col=None, rough=None):
        k = s.n.new(kind)
        if col is not None: (s.l.new(col, k.inputs[0]) if not isinstance(col, tuple) else setattr(k.inputs[0], "default_value", (*col, 1)))
        if rough is not None: k.inputs["Roughness"].default_value = rough
        return k.outputs[0]
    def mix(s, f, a, b):
        k = s.n.new("ShaderNodeMixShader"); (s.l.new(f, k.inputs[0]) if not isinstance(f, (int, float)) else setattr(k.inputs[0], "default_value", f)); s.l.new(a, k.inputs[1]); s.l.new(b, k.inputs[2]); return k.outputs[0]
    def fresnel(s, ior): k = s.n.new("ShaderNodeFresnel"); k.inputs[0].default_value = ior; return k.outputs[0]
    def bump(s, h, dist, shader):
        k = s.n.new("ShaderNodeBump"); k.inputs["Distance"].default_value = dist; k.inputs["Strength"].default_value = 1; s.l.new(h, k.inputs["Height"])
        s.l.new(k.outputs[0], shader.node.inputs["Normal"]); return shader
    def out(s, x): s.l.new(x, s.o.inputs[0]); return s.m
def veins(k, u, v, n, wob=.0):
    """fine lines that fan out from the base; 1 on a vein"""
    ns = k.n.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 3.2; ns.inputs["Detail"].default_value = 3; k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], ns.inputs["Vector"])
    w = k.math("ADD", v, k.math("MULTIPLY", k.math("SUBTRACT", ns.outputs[0], .5), .16)); fade = k.math("SUBTRACT", 1.0, k.math("MULTIPLY", k.math("POWER", u, 3), .75))
    def lines(m, sharp):
        f = k.math("ABSOLUTE", k.math("SUBTRACT", k.math("FRACT", k.math("ADD", k.math("MULTIPLY", w, m), 100.5)), .5)); return k.math("SUBTRACT", 1, k.math("MULTIPLY", f, sharp), clamp=True)
    late = k.math("MULTIPLY", k.math("SUBTRACT", u, .38, clamp=True), 1.5, clamp=True)
    return k.math("MULTIPLY", k.math("MAXIMUM", lines(n, 7), k.math("MULTIPLY", lines(n * 2, 5), late)), k.math("MULTIPLY", fade, k.math("ADD", .35, ns.outputs[0])))

def waxy(name, stops, nv=0, vk=.3, trans=.5, gloss=1.42, rough=.22, vcol=None, edge=None, bump=.004):
    """a lifelike petal or leaf: light goes a little way in and through, a thin shine on top"""
    k = N(name); u, v = k.uv(); col = k.ramp(u, stops); av = k.math("ABSOLUTE", v)
    def blend(a, b, f):
        q = k.n.new("ShaderNodeMix"); q.data_type = "RGBA"; k.l.new(f, q.inputs[0]); k.l.new(a, q.inputs[6])
        (k.l.new(b, q.inputs[7]) if not isinstance(b, tuple) else setattr(q.inputs[7], "default_value", (*b, 1))); return q.outputs[2]
    ns = k.n.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 5; k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], ns.inputs["Vector"])
    if edge: col = blend(col, edge, k.math("MULTIPLY", k.math("POWER", av, 3), .7))
    ve = veins(k, u, v, nv) if nv else None
    if nv and vcol: col = blend(col, vcol, k.math("MULTIPLY", ve, vk))
    hs = k.n.new("ShaderNodeHueSaturation"); k.l.new(k.math("ADD", .82, k.math("MULTIPLY", ns.outputs[0], .36)), hs.inputs["Value"]); k.l.new(col, hs.inputs["Color"]); col = hs.outputs[0]
    a, b = k.bsdf("ShaderNodeBsdfDiffuse", col), k.bsdf("ShaderNodeBsdfTranslucent", col); g = k.bsdf("ShaderNodeBsdfAnisotropic", (1, 1, 1), rough)
    if nv:
        for q in (a, g): k.bump(ve, -bump, q)
    return k.out(k.mix(k.math("MINIMUM", k.fresnel(gloss), .15), k.mix(trans, a, b), g))

# ---------- shapes
def sheet(name, P, mat, closed=False):
    """a grid of points [i][j] as a smooth surface with u along i and v along j"""
    P = np.asarray(P, float); nu, nv = P.shape[:2]; me = bpy.data.meshes.new(name); f = [(i * nv + j, (i + 1) * nv + j, (i + 1) * nv + (j + 1) % nv, i * nv + (j + 1) % nv) for i in range(nu - 1) for j in range(nv if closed else nv - 1)]
    me.from_pydata([tuple(p) for p in P.reshape(-1, 3)], [], f); uv = me.uv_layers.new(name="UVMap"); 
    for p in me.polygons:
        p.use_smooth = True
        for li in p.loop_indices: vi = me.loops[li].vertex_index; uv.data[li].uv = ((vi // nv) / (nu - 1), (vi % nv) / (nv - 1))
    me.materials.append(mat); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def tube(pts, rad, mat, seg=20, sub=8):
    """a round rod along points, smooth between them, its ends closed"""
    P = np.asarray(pts, float); n = len(P); t = np.linspace(0, n - 1, (n - 1) * sub + 1); Q = []
    for x in t:
        i = min(int(x), n - 2); f = x - i; p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, n - 1)]
        Q.append(.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3))
    Q = np.array(Q); R = np.interp(t, np.arange(n), rad); T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    up = np.array([0., -1, 0]) if abs(T[0][1]) < .9 else np.array([1., 0, 0]); G = []
    for q, r, tt in zip(Q, R, T):
        a = up - tt * up.dot(tt); a /= np.linalg.norm(a) + 1e-9; b = np.cross(tt, a); up = a
        G.append([q + r * (math.cos(w) * a + math.sin(w) * b) for w in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    G = [np.repeat(Q[:1], seg, 0)] + G + [np.repeat(Q[-1:], seg, 0)]
    return sheet("tube", G, mat, True)
def ball(loc, r, mat, sc=(1, 1, 1)):
    th = np.linspace(.001, math.pi - .001, 17); ph = np.linspace(0, 2 * math.pi, 28, endpoint=False)
    return sheet("ball", [[(loc[0] + r * sc[0] * math.sin(a) * math.cos(b), loc[1] + r * sc[1] * math.sin(a) * math.sin(b), loc[2] + r * sc[2] * math.cos(a)) for b in ph] for a in th], mat, True)
def spoon(L, W, e0, e1, cup=.2, wide=.62, tip=.0, wave=0, ph=0, nu=48, nv=31, bend=1.0):
    """a smooth petal, widest at `wide`, that rises at e0 and ends at e1 degrees"""
    us = np.linspace(0, 1, nu); us = 1 - (1 - us) ** 1.35; ang = np.radians(e0 + (e1 - e0) * us ** bend); du = np.gradient(us); rr = np.cumsum(np.cos(ang) * du) * L; zz = np.cumsum(np.sin(ang) * du) * L; rr -= rr[0]; zz -= zz[0]
    k = math.log(.5) / math.log(wide); w = W * (np.sin(math.pi * np.clip(us, 0, 1) ** k) ** (.62 + tip)) + .05 * W * (1 - us); P = np.zeros((nu, nv, 3)); nx, nz = -np.sin(ang), np.cos(ang)
    for j, v in enumerate(np.linspace(-1, 1, nv)):
        h = cup * w * v * v + wave * w * np.sin(us * 6 + ph) * v
        P[:, j] = np.stack([rr + nx * h, v * w * (1 - .12 * v * v), zz + nz * h], -1)
    return P
def place(P, turn, M=None, base=.0):
    c, s = math.cos(turn), math.sin(turn); Q = np.asarray(P, float).copy(); x = Q[..., 0] + base; y = Q[..., 1].copy(); Q[..., 0] = x * c - y * s; Q[..., 1] = x * s + y * c
    return Q if M is None else (Q @ np.array(M.to_3x3()).T + np.array(M.translation))


# ---------- petals of thin silk: long soft folds in the shape, veins and washes of colour in a picture made for each petal
def vn(x, y, seed=0):
    """smooth noise, 0 to 1, on arrays"""
    T = np.random.RandomState(seed * 7919 % 100003).rand(256, 256); x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float)); xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); f, g = x - xi, y - yi
    f, g = f * f * f * (f * (f * 6 - 15) + 10), g * g * g * (g * (g * 6 - 15) + 10); a, b, c, d = T[xi % 256, yi % 256], T[(xi + 1) % 256, yi % 256], T[xi % 256, (yi + 1) % 256], T[(xi + 1) % 256, (yi + 1) % 256]
    return (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g
def fbm(x, y, seed=0, o=4): return sum(vn(x * 2 ** i, y * 2 ** i, seed + i) * .5 ** i for i in range(o)) / sum(.5 ** i for i in range(o))
ridge = lambda n: 1 - np.abs(2 * n - 1)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
HUES = {   # at the foot, body, wash, rim, blush (linear light)
    "lilac": ((.66, .34, .44), (.410, .325, .505), (.180, .122, .275), (.360, .290, .455), (.60, .38, .55)),
    "frost": ((.62, .35, .45), (.77, .66, .80), (.46, .34, .55), (.97, .94, .97), (.72, .48, .60)),
    "plum": ((.42, .24, .36), (.285, .195, .345), (.150, .092, .200), (.225, .150, .285), (.42, .22, .36)),
    "rose": ((.95, .88, .85), (.90, .68, .72), (.70, .41, .50), (.80, .58, .66), (.78, .44, .52)),
    "cream": ((.96, .92, .89), (.95, .865, .865), (.84, .64, .68), (.88, .70, .77), (.88, .62, .67)),
    "blush": ((.95, .89, .88), (.93, .80, .85), (.74, .54, .66), (.47, .34, .53), (.80, .56, .67)),
    "barrel": ((.30, .34, .085), (.50, .54, .17), (.38, .43, .12), (.62, .62, .25), (.55, .55, .20)), "lid": ((.66, .64, .42), (.84, .60, .57), (.80, .44, .47), (.76, .27, .37), (.86, .46, .50)), "lid1": ((.62, .60, .17), (.76, .70, .23), (.60, .56, .15), (.80, .70, .34), (.84, .74, .36)),
    "dry": ((.42, .31, .42), (.235, .160, .250), (.085, .052, .100), (.150, .098, .140), (.27, .16, .22))}
def picture(hue, seed, spot=0., faded=0., rim=.55, blush=.5, n=900, line=1):
    """the colours of one petal, and in its fourth channel the height of its veins and of the fine crinkle between them"""
    U, V = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, n)); foot, body, wash, edge, pink = [np.array(c) for c in HUES[hue]]; mix = lambda a, b, f: a + (b - a) * f[..., None]
    warp = V + .05 * (fbm(U * 1.6, V * 2.4, seed + 40, 2) - .5); soft = fbm(U * 1.1 + 3, V * 1.7 + 5, seed + 2, 3); fan = fbm(U * .9, warp * 9, seed + 8, 3)
    vein = .55 * (vn(U * 1.7, warp * 95, seed + 1) - .5) + .45 * (vn(U * 2.6, warp * 210, seed + 5) - .5)
    c = mix(foot[None, None], body, step(.05, .50, U + .16 * (fan - .5) + .10 * (soft - .5))); c = mix(c, wash, .42 * step(.35, .75, .55 * soft + .45 * fan) * step(.12, .55, U) * (1 - .5 * step(.75, 1, U)))
    c = mix(c, pink, .55 * blush * step(.45, .8, fbm(U * 1.2 + 9, V * 1.6, seed + 14, 2))); r = step(1.0 - rim, 1.05, U + .16 * (fan - .5) + .05 * vein); c = mix(c, edge, .72 * r)
    c = c ** 1.22; deep = c ** 1.35; c = mix(c, deep, np.clip(.30 * step(.06, .42, vein) * (1 - .5 * U), 0, 1)); c = c * (1 + .10 * vein + .05 * (fbm(U * 60, V * 90, seed + 9, 2) - .5))[..., None]
    if spot: b = (1 - step(.0, .07, U - .20 - .10 * (fan - .5))) * step(.03, .08, U) * (1 - step(.0, .14, np.abs(V) - .55)); c = mix(c, np.array((.06, .010, .026)) * np.ones_like(c), spot * b)
    if faded:
        g = c.mean(-1, keepdims=True); c = mix(c, (.36 + .72 * g) * np.array((.88, .77, .71)), np.full_like(U, .62 * faded)); br = step(.44, .96, U + .5 * (fbm(U * 3, V * 5, seed + 50) - .5) + .25 * np.abs(V) ** 6); c = mix(c, np.array((.42, .285, .20)) * np.ones_like(c), .84 * faded * br)
    e = np.minimum((1 - U) / .010, (1 - np.abs(V)) / .008); c = mix(c, c * .82, np.clip(1 - e, 0, 1) * (line > 0))
    crepe = vn(U * 34 + 3 * warp, warp * 120, seed + 60) * .5 + vn(U * 13, warp * 60, seed + 61) * .5
    h = .52 * (vein + .5) + .48 * crepe; A = np.concatenate([np.clip(c, 0, 1), np.clip(h, 0, 1)[..., None]], -1).astype(np.float32)
    im = bpy.data.images.new("petal", n, n, alpha=True, float_buffer=True); im.colorspace_settings.name = "Non-Color"; im.alpha_mode = "CHANNEL_PACKED"; im.pixels.foreach_set(A.ravel()); im.update(); return im
def m_paper(im, trans=.60, bump=.01375, shine=.315):
    """thin silk: light goes through it and comes out warmer, a soft velvet sheen, veins that stand up a hair's breadth"""
    m = bpy.data.materials.new("silk"); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .48; b.inputs["Specular IOR Level"].default_value = .55 * shine / .315 * .5; b.inputs["Sheen Weight"].default_value = .25; b.inputs["Sheen Roughness"].default_value = .4
    i = t.nodes.new("ShaderNodeTexImage"); i.image = im; i.extension = "EXTEND"; u = t.nodes.new("ShaderNodeUVMap"); u.uv_map = "UVMap"; t.links.new(u.outputs[0], i.inputs[0]); t.links.new(i.outputs[0], b.inputs["Base Color"])
    g = t.nodes.new("ShaderNodeGamma"); g.inputs[1].default_value = 1.18; t.links.new(i.outputs[0], g.inputs[0]); tr = t.nodes.new("ShaderNodeBsdfTranslucent"); t.links.new(g.outputs[0], tr.inputs[0])
    k = t.nodes.new("ShaderNodeBump"); k.inputs["Distance"].default_value = bump * .55; k.inputs["Strength"].default_value = 1; t.links.new(i.outputs[1], k.inputs["Height"]); [t.links.new(k.outputs[0], q.inputs["Normal"]) for q in (b, tr)]
    mx = t.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = trans * .80; t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes["Material Output"].inputs[0]); return m
def paper(L, A, e0, e1, seed, ruf=.09, pleat=.030, crum=.040, bend=1.2, claw=.56, cup=.0, folds=17, frill=.0, nu=230, nv=420, rag=1.0, top=.16):
    """a petal of thin silk: long soft folds that run out to the rim, a slow wave along it, a faint crinkle; no crushed creases"""
    us = 1 - (1 - np.linspace(0, 1, nu)) ** 1.25; vs = np.linspace(-1, 1, nv); ang = np.radians(e0 + (e1 - e0) * us ** bend); du = np.gradient(us); rr = np.cumsum(np.cos(ang) * du); zz = np.cumsum(np.sin(ang) * du); rr -= rr[0]; zz -= zz[0]
    U, V = np.meshgrid(us, vs, indexing="ij"); one = V * 0; k = folds * A / 90
    warp = V + .10 * (fbm(V * 2.3, U * .8, seed + 27, 2) - .5); much = .25 + 1.5 * vn(V * 3.1, U * 1.1, seed + 28) ** 1.4
    f1 = np.sin(2 * np.pi * (warp * k * .52 + .8 * fbm(V * 1.7, U * .5, seed + 4, 2))) ; f2 = 2 * (fbm(warp * k * .80 + 9, U * 1.1, seed + 24, 2) - .5)
    fl = np.sin(V * k * .95 + 5 * fbm(V * 2, U * .5, seed + 33, 2)) * (.45 + 1.1 * vn(V * 3, one, seed + 35))
    out = 1 - top * np.abs(V) ** 3.5 - .04 * V * V + rag * (.10 * (fbm(V * 1.8 + 4, one, seed) - .5) + .040 * (vn(V * 4.2, one, seed + 1) - .5) + .012 * (fbm(V * 16, one, seed + 2, 2) - .5) - .028 * step(.86, .99, vn(V * 4.1 + 3, one, seed + 11)))
    th = V * math.radians(A) * (claw + (1 - claw) * U ** .62); R = rr[:, None] * (1 + (out - 1) * U ** 2) * L; Z = zz[:, None] * (1 + (out - 1) * U ** 2) * L
    d = ruf * U ** 1.7 * 4.4 * (fbm(V * 1.5 + 7, U * .8, seed + 3, 2) - .5) + pleat * U ** 1.05 * much * (.42 * f1 + .95 * f2) + frill * U ** 4 * fl
    d = d + crum * U * (1.05 * (fbm(U * 2.6, V * 4.5, seed + 5, 2) - .5) + .30 * (vn(U * 8, V * 26, seed + 6) - .5) + .11 * (vn(U * 21, V * 60, seed + 7) - .5)) + cup * V * V * U
    th = th + frill * .9 * U ** 5 * np.cos(V * k * .95 + 5 * fbm(V * 2, U * .5, seed + 33, 2)) * .5
    s, c = np.sin(ang)[:, None], np.cos(ang)[:, None]; r = R - s * d * L; return np.stack([r * np.cos(th), r * np.sin(th), Z + c * d * L], -1)
def aim(d, roll, at): return Matrix.Translation(at) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, "Z")
RS = .0255
def m_green(dark=1.0): return waxy("s", [(0, (.290 * dark, .440 * dark, .150 * dark)), (1, (.400 * dark, .560 * dark, .240 * dark))], 0, trans=.35, rough=.42, gloss=1.36)
unit = lambda x: x / (np.linalg.norm(x) + 1e-9)
def hairs(pts, r, n, h, seed=1, wrap=False, m=None):
    random.seed(seed); P = np.array(pts, float); m = m or waxy("h", [(0, (.62, .70, .48)), (1, (.92, .93, .88))], 0, trans=.6, rough=.5); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)])
    for i in range(n):
        x = (i + random.random()) / n * cum[-1]; k = min(len(seg) - 1, int(np.searchsorted(cum, x, "right") - 1)); c = P[k] + (P[k + 1] - P[k]) * ((x - cum[k]) / seg[k]); t = unit(P[k + 1] - P[k]); a = random.uniform(0, 2 * math.pi); u = unit(np.cross(t, [0, 1, .001])); v = np.cross(t, u); o = u * math.cos(a) + v * math.sin(a); ln = h * random.uniform(.5, 1.2); f = random.uniform(-.15, .25)
        for z in ((-1, 0, 1) if wrap else (0,)): q = c + np.array([0, 0, z]); tube([q + o * r * .8, q + o * (r + ln * .55) + t * ln * f * .3, q + o * (r + ln) + t * ln * f], [.0017, .0011, .0004], m, 5, 2)
def smooth(pts, n=26):
    P = np.array(pts, float); t = np.linspace(0, len(P) - 1, n); return [tuple(np.array([np.interp(x, range(len(P)), P[:, a]) for a in range(3)])) for x in t]
def stalk(pts, r=None, seed=8, n=150): tube(pts, r or [RS] * len(pts), m_green()); hairs([p for p in pts if p[2] >= -.21] if pts[0][2] < 0 else pts, RS, n, .050, seed)
def pod(M, k=1.0, cap=0):
    """the seed pod: a plump pale green barrel under a ribbed lid, flushed pink or yellow with dark rays"""
    g, lid = [m_paper(picture(h, 40 + cap, rim=q, blush=.6, n=500, line=0), trans=.28, bump=.006, shine=.5) for h, q in (("barrel", .3), (("lid", "lid1")[cap], .6))]
    ray = [waxy("ray", [(0, (.78, .46, .48)), (1, (.88, .66, .62))], 0, trans=.3, rough=.6), waxy("ray", [(0, (.12, .10, .045)), (1, (.20, .15, .07))], 0, trans=.1, rough=.7)][cap]
    th = np.linspace(0, 2 * math.pi, 96, endpoint=False); n = 13; at = lambda r, z, a: tuple(M @ Vector((r * k * math.cos(a), r * k * math.sin(a), z * k)))
    sheet("pod", [[at(r * (1 + .012 * math.cos(n * a)), z, a) for a in th] for r, z in ((.030, -.02), (.085, .005), (.122, .050), (.138, .105), (.139, .155), (.128, .200), (.10, .222))], g, True)
    sheet("lid", [[at(r * (1 + w * math.cos(n * a)), z + .0035 * math.cos(n * a) * (r / .14), a) for a in th] for r, z, w in ((.112, .188, .01), (.139, .196, .032), (.140, .212, .034), (.127, .238, .022), (.094, .266, .013), (.050, .284, .008), (.002, .290, 0))], lid, True)
    for i in range(n): a = i / n * 2 * math.pi; tube([at(r, z, a) for r, z in ((.004, .292), (.050, .286), (.095, .269), (.130, .242), (.147, .214))], [.0028 * k, .0036 * k, .0042 * k, .0040 * k, .0024 * k], ray, 8, 4)
def heart(M, r1=.40):
    """the dark floor the threads stand on"""
    th = np.linspace(0, 2 * math.pi, 60, endpoint=False); sheet("heart", [[tuple(M @ Vector((r * math.cos(a), r * math.sin(a), z))) for a in th] for r, z in ((.01, -.03), (.10, -.012), (.10 + .55 * r1, .055))], waxy("hr", [(0, (.030, .022, .034)), (1, (.075, .045, .080))], 0, trans=.2, rough=.7), True)
def crumb(c, u, l, w, m, seed):
    """a pollen head: a small shrivelled bean, lumpy and split along its length"""
    u = np.array(u); s1 = unit(np.cross(u, [.3, .9, .2])); s2 = np.cross(u, s1); th = np.linspace(0, math.pi, 13); ph = np.linspace(0, 2 * math.pi, 16, endpoint=False); T, H = np.meshgrid(th, ph, indexing="ij")
    k = .50 + 1.0 * vn(T * 2.6 + 3, 1.5 * np.cos(H) + 5, seed) + .35 * (vn(T * 5, 4 * np.sin(H) + 9, seed + 1) - .5); k = k * (1 - .32 * np.exp(-((H - 1.6) / .45) ** 2)); b = .35 * l * np.sin(T) * (vn(seed * .37 + 1.5, 2.5, 7) - .5) * 2
    P = c + (np.cos(T) * l)[..., None] * u + (np.sin(T) * w * k * np.cos(H) + b)[..., None] * s1 + (np.sin(T) * w * k * np.sin(H))[..., None] * s2; sheet("an", P, m, True)
def threads(M, n, seed=2, old=0., r1=.40, h=.20):
    """the stamens: a dense ring of black threads that run out like spokes, with crumbled olive and gold heads"""
    random.seed(seed); fil = waxy("f", [(0, (.040, .022, .036)), (1, (.020, .012, .020))] if not old else [(0, (.10, .065, .06)), (1, (.07, .045, .045))], 0, trans=.1, rough=.42)
    an = [waxy("an%d" % i, [(0, c), (1, tuple(min(1, 1.25 * x) for x in c))], rough=.95, gloss=1.2) for i, c in enumerate(((.240, .215, .035), (.36, .33, .065), (.125, .105, .025), (.33, .245, .045), (.44, .41, .11)) if not old else ((.13, .095, .05), (.20, .15, .085), (.075, .055, .040), (.16, .11, .06), (.18, .14, .08)))]
    for i in range(n):
        a = i * 2.39996 + random.uniform(-.25, .25); f = random.uniform(.22, 1) ** .75; Q = .15 + (r1 - .15) * f; z = h * random.uniform(.62, 1.15) * (1.30 - .70 * f); b = a + random.uniform(-.13, .13); p = [M @ Vector((.10 * math.cos(a), .10 * math.sin(a), .0)), M @ Vector(((.10 + .55 * (Q - .10)) * math.cos(a), (.10 + .55 * (Q - .10)) * math.sin(a), z * .74)), M @ Vector((Q * math.cos(b), Q * math.sin(b), z))]
        tube([tuple(q) for q in p], [.0072, .0062, .0040], fil, 6, 4); e = M.to_3x3() @ Vector((math.cos(b), math.sin(b), .2)); u = unit(np.array(e) * random.choice((1, 1, .3)) + np.array([random.uniform(-.8, .8) for _ in range(3)]))
        crumb(np.array(p[2]), u, random.uniform(.017, .035), random.uniform(.0070, .0115), an[i % 5], seed * 1000 + i)


# ---------- cut leaves, by turns up the stem
def m_blade(red, clear=False):
    """the skin of a leaf: a light midrib, side veins that run forward, cloudy green between them"""
    if clear: return waxy("l", [(0, (.62, .66, .64)), (1, (.80, .83, .80))], 0, trans=.5)
    n = 500; U, V = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, n)); a = np.abs(V); lo, mid, hi, vein = [np.array(c) for c in (((.28, .035, .042), (.54, .062, .072), (.70, .14, .13), (.76, .28, .23)) if red else ((.180, .275, .085), (.310, .430, .145), (.440, .550, .235), (.56, .66, .36)))]; mix = lambda p, q, f: p + (q - p) * f[..., None]
    cl = fbm(U * 5 + 2, V * 3, 71, 4); gr = fbm(U * 40, V * 22, 73, 2); c = mix(mid[None, None], lo, step(.45, .75, cl) * .75); c = mix(c, hi, step(.5, .8, fbm(U * 3 + 8, V * 4, 77, 3)) * .6 + .25 * a ** 3)
    v = ridge((U * 7 - a * 1.5 + .25 * (cl - .5)) % 1); side = step(.86, .98, v) * (1 - .6 * a) * step(.02, .12, U); rib = 1 - step(.02, .09, a); fine = step(.88, .98, ridge(vn(U * 34, V * 20, 79))); c = mix(c, vein, np.clip(.50 * side + .65 * rib + .14 * fine, 0, 1)) * (.84 + .32 * gr)[..., None]
    h = .5 - .32 * side - .22 * rib + .16 * cl + .10 * gr; A = np.concatenate([np.clip(c, 0, 1), np.clip(h, 0, 1)[..., None]], -1).astype(np.float32); im = bpy.data.images.new("leaf", n, n, alpha=True, float_buffer=True); im.colorspace_settings.name = "Non-Color"; im.alpha_mode = "CHANNEL_PACKED"; im.pixels.foreach_set(A.ravel()); im.update(); return m_paper(im, trans=.44, bump=.0058, shine=.18)
def m_rib(red, clear=False):
    if clear: return m_blade(False, True)
    return waxy("rb", [(0, (.56, .10, .10)), (1, (.74, .24, .20))], 0, trans=.45) if red else waxy("rb", [(0, (.42, .53, .240)), (1, (.55, .65, .360))], 0, trans=.45)
def blade(p, d, s, L, W, m, rib, teeth=0, amp=.5, curl=0., sweep=0., cup=.25, foot=.5, wide=.42, side=0, wav=.0, ph=0., q=None):
    """one pointed blade from p along d; s is the way across it. teeth on each edge point forward; curl bends it back, sweep to the side"""
    d, s = unit(d), unit(s - d * np.dot(s, unit(d))); q = unit(np.cross(d, s)) if q is None else q; nu = 22 + 12 * teeth; t = np.linspace(0, 1, nu); k = math.log(.5) / math.log(wide)
    w = W * (np.sin(math.pi * t ** k) ** .9 + foot * (1 - t) ** 2); w[-1] = .0008; f = ((t * (teeth + .35)) % 1) * np.clip((1 - t) / .30, 0, 1) if teeth else t * 0; w = w * (1 - amp * .5 + amp * f) if teeth else w
    C = p + np.outer(t * L, d) + np.outer(sweep * L * t ** 2, s) + np.outer(curl * L * t ** 2, q); vs = np.linspace(-1, 1, 13); P = np.zeros((nu, 13, 3)); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); A = np.cross(np.cross(T, s[None]), T); A /= np.linalg.norm(A, axis=1, keepdims=True); B = np.cross(T, A)
    for j, v in enumerate(vs):
        P[:, j] = C + A * (v * w)[:, None] + B * (cup * w * v * v + wav * W * np.sin(t * 9 + v * 2.2 + ph) * abs(v) + .55 * w * (ridge(vn(t * 7 + ph * 3.7, 0 * t + v * 2.2 + 9, 77)) - .5))[:, None] + T * (abs(v) ** 2 * f * L / (teeth + 1) * .55 if teeth else 0 * t)[:, None]
    sheet("b", P, m); lift = B * -.0025; r0 = min(.012, W * .16)
    if rib: tube((C + lift)[::max(1, nu // 9)], np.linspace(r0, .0015, len(C[::max(1, nu // 9)])), rib, 8, 3)
    if side and rib:
        for i in range(3, nu - 5, max(2, nu // side)):
            for e in (-1, 1):
                i1 = min(nu - 1, i + int(nu * .15)); j1 = 6 + e * 5; tube([P[i, 6] - B[i] * .001, (P[i, 6] + P[i1, j1]) / 2 - B[i] * .002 + (P[(i + i1) // 2, 6 + e * 3] - (P[i, 6] + P[i1, j1]) / 2) * .8, P[i1, j1] - B[i] * .001], [r0 * .42, r0 * .32, .0008], rib, 6, 3)
    return C, A, B
def axis(level, var, fl):
    """the line a leaf hangs on: the same for every flower, so the tips stay where look/glass.js looks for them"""
    L = [.34, .72, 1.12, 1.66][level]; us = np.linspace(0, 1, 80); a0, a1 = [(58, 8), (60, 2), (62, -6), (66, -14)][level]; a0 += var * 6; a1 -= var * 10
    al = np.radians(a0 + (a1 - a0) * us ** 1.15); du = np.gradient(us) * L; cx = np.cumsum(np.cos(al) * du); cz = np.cumsum(np.sin(al) * du); cx += .020 - cx[0]; cz -= cz[0]
    C = np.stack([cx, 0 * cx, cz], -1); T = np.stack([np.cos(al), 0 * al, np.sin(al)], -1); n = np.stack([-np.sin(al), 0 * al, np.cos(al)], -1); ro = np.radians(np.interp(us, [0, .4, 1], fl))[:, None]
    S = np.cos(ro) * n + np.sin(ro) * np.array([0, -1, 0.]); return L, us, C, T, S
def leaf_cut(side, level, red, clear, var):
    random.seed(level * 7 + var * 3 + 1); L, us, C, T, S = axis(level, var, [48, 26, 34] if not var else [40, 34, 12]); F = np.array([side, 1, 1.]); m, rb = m_blade(red, clear), m_rib(red, clear); at = lambda u: min(79, int(u * 79)); b = lambda p, d, s, *a, **k: blade(p * F, d * F, s * F, *a, **k)
    pairs = [1, 3, 5, 6][level]; big = [.34, .34, .31, .27][level]; i0 = at(.66); w = .006 + .011 * L
    P = np.stack([C + S * (v * (w * (1 - us ** 3 * .6) + .004))[:, None] for v in np.linspace(-1, 1, 7)], 1) * F; sheet("r", P[:at(.80)], m); tube((C * F)[::8], np.linspace(.013 if level else .009, .004, len(C[::8])), rb, 10, 3)
    b(C[i0], C[-1] - C[i0], S[i0], np.linalg.norm(C[-1] - C[i0]), .064 * L, m, rb, teeth=[1, 2, 3, 3][level], amp=.62, foot=.25, wide=.44, curl=-.03)
    for i in range(pairs):
        u = .15 + .53 * (i / max(1, pairs - 1)) ** .92 if pairs > 1 else .40
        for e in (1, -1):
            v = min(.72, u + (.022 if e < 0 else 0) + random.uniform(-.008, .008)); j = at(v); prof = math.sin(math.pi * min(1, (v + .12) / 1.05) ** .85) ** .8; ln = L * big * prof * random.uniform(.90, 1.08) * (1 if e > 0 else .94); ph = math.radians((58 - 22 * v) + random.uniform(-5, 5))
            b(C[j], T[j] * math.cos(ph) + S[j] * e * math.sin(ph), T[j], ln, ln * .114, m, rb, teeth=2 if ln < .22 else 3, amp=.66, foot=.75, wide=.44, curl=random.uniform(-.14, .08) * e, sweep=.13, cup=.3, wav=.12, ph=i)
    if not clear: hairs([tuple(x) for x in (C * F)[::6]], .008, int(20 + 34 * L), .030, 5 + level)

# ---------- the head: each open flower is seen from another side
HEADS = [   # which way it looks, turn, where it sits, lid, petals: colour, length, half angle, turn, rise at the foot and at the rim, more
    dict(d=(-.16, -.84, .52), roll=65, at=(.02, -.04, .60), lid=1, hue="lilac", petals=[   # a round skirt, a few pale petals at the heart
        *[("lilac", l, a, t, 26, e, dict(folds=15, pleat=.034, rim=.4, blush=.25)) for l, a, t, e in ((1.02, 84, 80, 8), (1.00, 80, 258, 0), (1.00, 78, -8, 14), (1.00, 78, 170, 6))],
        *[("frost", l, a, t, 28, e, dict(folds=5, pleat=.022, rim=.35, blush=.35, ruf=.15, crum=.040, frill=.03, lift=.02)) for l, a, t, e in ((.70, 40, 108, 44), (.68, 40, 48, 50), (.74, 44, 344, 34), (.66, 34, 232, 28), (.62, 30, 170, 46), (.58, 22, 280, 34))]]),
    dict(d=(.40, -.74, .54), roll=-15, at=(-.03, -.04, .58), lid=1, hue="lilac", petals=[   # the same kind seen from the side, large pale petals leaning in
        *[("lilac", l, a, t, 30, e, dict(folds=15, pleat=.036, rim=.4, blush=.3)) for l, a, t, e in ((1.04, 80, 100, 22), (1.00, 78, 280, 2), (1.02, 76, 10, 24), (1.02, 76, 190, 10))],
        *[("frost", l, a, t, 34, e, dict(folds=5, pleat=.022, rim=.35, blush=.45, ruf=.14, crum=.040, frill=.03, lift=.03)) for l, a, t, e in ((.86, 50, 82, 50), (.80, 46, 18, 46), (.74, 42, 150, 54), (.70, 44, 296, 18), (.56, 30, 220, 50))]]),
    dict(d=(-.26, -.78, .57), roll=40, at=(.03, -.04, .56), lid=1, tall=.26, hue="plum", petals=[   # rose petals packed inside a ruffled plum skirt
        *[("plum", l, a, t, 24, e, dict(frill=.085, folds=20, pleat=.040, crum=.070, rim=.5, blush=.2)) for l, a, t, e in ((1.02, 76, 90, 14), (1.00, 74, 268, 0), (1.00, 72, 0, 14), (1.00, 72, 180, 8))],
        *[(("cream", "rose")[90 < t < 260], l, a, t, 32, e, dict(folds=7, pleat=.020, crum=.036, rim=.25, blush=.45, frill=.030, ruf=.08, lift=u)) for l, a, t, e, u in ((.86, 50, 60, 24, .05), (.86, 50, 118, 26, .055), (.84, 50, 176, 20, .05), (.84, 50, 236, 12, .055), (.84, 50, 296, 12, .05), (.86, 50, 358, 20, .055), (.70, 40, 88, 38, .075), (.68, 38, 150, 38, .075), (.66, 38, 205, 26, .075), (.68, 38, 326, 28, .075), (.66, 36, 30, 38, .075))]]),
    dict(d=(-.44, -.72, .54), roll=-15, at=(.04, -.04, .56), lid=1, hue="blush", ring=.31, floor=.10, tall=.24, petals=[   # a pale pink cup, ruffled all over
        *[("blush", l, a, t, 44, e, dict(frill=.080, folds=15, pleat=.028, crum=.045, blush=.35, rim=.34)) for l, a, t, e in ((1.08, 76, 95, 52), (1.05, 76, 186, 46), (1.00, 84, 280, 38), (1.05, 78, 5, 46))],
        *[("blush", l, a, t, 54, e, dict(frill=.075, folds=12, pleat=.026, crum=.045, blush=.45, rim=.24)) for l, a, t, e in ((.90, 50, 130, 60), (.84, 48, 235, 56), (.88, 50, 50, 58), (.78, 48, 320, 60))]])]
def petals(rows, M, seed, base=.085):
    for i, (hue, L, A, turn, e0, e1, x) in enumerate(rows):
        x = dict(x); up = M @ Matrix.Translation((0, 0, x.pop("lift", 0))); q = {k: x.pop(k) for k in ("rim", "blush", "spot", "faded") if k in x}; small = L < .85; mesh = dict(nu=170, nv=260) if small else {}
        sheet("p", place(paper(L - base, A, e0, e1, seed + i, ruf=x.pop("ruf", .055 if small else .085), **mesh, **x), math.radians(turn), up, base), m_paper(picture(hue, seed + 200 + i, n=700 if small else 1000, **q)))
def neck(M, at, side=0.0, r=RS):
    e = M @ Vector((0, 0, -.015)); d = M.to_3x3() @ Vector((0, 0, 1)); b = e - d * .15; return [(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (at[0] * .1 + side, .02, .20), tuple(b), tuple(e)]
def bloom(var=0):
    h = HEADS[var]; M = aim(h["d"], h["roll"], h["at"]); petals(h["petals"], M, 100 + var * 20)
    pod(M, .90, h["lid"]); heart(M, h.get("floor", .40)); threads(M, 430, 2 + var, 0., h.get("ring", .40), h.get("tall", .20)); ball(tuple(M @ Vector((0, 0, -.020))), .085, m_green(), (1, 1, .62)); stalk(neck(M, h["at"], -.02 if h["d"][0] < 0 else .02), [RS, RS, RS, RS * .95, RS * .92, RS * 1.15])

def shed(var=0):
    """half the petals have gone; what is left is limp and brown at the edge, and the pod stands bare"""
    h = HEADS[var]; k = 1 if var % 2 else -1; at = (.05 * k, -.05, [.58, .60, .56, .59][var]); M = aim((.42 * k, -.84, [.34, .22, .28, .30][var]), h["roll"], at); R3 = np.array(M.to_3x3())
    turn = math.degrees(math.atan2(*reversed(tuple((R3.T @ np.array([k, 0, -.55]))[:2]))))
    for i, (L, A, off, e0, e1) in enumerate(((.84, 74, -26, 10, -64), (.62, 62, 58, 30, -34))): sheet("p", place(paper(L, A, e0, e1, 500 + var * 20 + i, ruf=.19, pleat=.034, crum=.075, bend=1.3, rag=1.1, folds=11, frill=.022), math.radians(turn + off * k), M, .06), m_paper(picture(h["hue"], 600 + var * 20 + i, faded=.8)))
    pod(M, .90, h["lid"]); heart(M, .20); threads(M, 70, 12 + var, 1., .34, .18); ball(tuple(M @ Vector((0, 0, -.012))), .080, m_green(), (1, 1, .62)); stalk(neck(M, at, .02 * k), [RS, RS, RS, RS * .95, RS * .92, RS * 1.15])
def dropped(var=0):
    """the petals that fell"""
    hue = HEADS[var]["hue"]
    for k, (x, y, tw, lie, L) in enumerate(((-.36, .10, 205, 20, .50), (.33, -.05, -32, 24, .58)) if var % 2 == 0 else ((.38, .10, -28, 20, .50), (-.31, -.05, 212, 24, .58))):
        P = paper(L, 72, -6, 28 + 8 * k, 700 + var * 9 + k, ruf=.10, pleat=.034, crum=.055, bend=1.4, claw=.40, cup=.16, rag=1.4, folds=14); P[..., 0] -= L * .45; M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(lie), 4, "X") @ Matrix.Rotation(math.radians(tw + var * 7), 4, "Z"); Q = P @ np.array(M.to_3x3()).T + np.array(M.translation); Q[..., 2] -= Q[..., 2].min() - .004; sheet("p", Q, m_paper(picture(hue, 800 + var * 9 + k, faded=.8)))
def husk(M, seed, k=1.0):
    """a dry flower, its petals shut and shrunk like burnt paper"""
    for i, (L, A, turn, e0, e1) in enumerate(((.74, 92, 60, 18, 86), (.70, 90, 245, 22, 92), (.62, 80, 150, 34, 98), (.60, 80, 330, 34, 96))): sheet("p", place(paper(L * k, A, e0, e1, seed + i, ruf=.20, pleat=.036, crum=.120, bend=.5, claw=.74, rag=1.8, folds=9, frill=.03), math.radians(turn), M, .015), m_paper(picture("dry", seed + 50 + i, faded=.25), trans=.32, shine=.10))
def wilt(var=0):
    k = [1, .86][var]; stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (.02, 0, .28), (.13 * k, 0, .52), (.33 * k, 0, .60), (.50 * k, 0, .48), (.555 * k, 0, .31)], [RS, RS, RS, RS * .95, RS * .9, RS * .85, RS * .9, RS * 1.1], 8, 90); ball((.56 * k, 0, .305), .048, m_green(.8), (1, 1, .85))
    husk(Matrix.Translation((.56 * k, 0, .31)) @ Matrix.Rotation(math.radians(180 - 7 + var * 14), 4, "Y") @ Matrix.Rotation(math.radians(20 + var * 70), 4, "Z"), 900 + var * 10)
def fallen():
    M = Matrix.Translation((-.20, 0, .34)) @ Matrix.Rotation(math.radians(97), 4, "Y") @ Matrix.Rotation(math.radians(40), 4, "Z"); husk(M, 940, .94); ball((-.20, 0, .34), .046, m_green(.8), (.85, 1, 1)); stalk([(-.19, 0, .34), (-.30, 0, .345), (-.42, 0, .25), (-.50, 0, .05)], [RS] * 4, 9, 26)
def shut(M):
    """a bud: a pale green egg, rough with little warts, each with a hair; a light seam where it will part"""
    L = [(.0, .018), (.03, .060), (.09, .115), (.17, .152), (.25, .156), (.33, .128), (.40, .080), (.45, .042), (.50, .020), (.515, .002)]; zs, rs = np.array(L).T; q = np.linspace(0, .515, 60); rq = np.interp(q, zs, rs); rq = np.convolve(np.pad(rq, 3, mode="edge"), np.ones(7) / 7, "valid"); rq[-1] = .001
    g = waxy("se", [(0, (.21, .30, .095)), (.55, (.30, .40, .145)), (1, (.40, .49, .22))], 0, trans=.3, rough=.5); w = waxy("wart", [(0, (.42, .52, .24)), (1, (.74, .80, .60))], 0, trans=.5, rough=.5); hr = waxy("h", [(0, (.60, .66, .46)), (1, (.86, .88, .78))], 0, trans=.6, rough=.5)
    th = np.linspace(0, 2 * math.pi, 64, endpoint=False); at = lambda z, a, o=0.: np.array(M @ Vector(((np.interp(z, q, rq) + o) * math.cos(a), (np.interp(z, q, rq) + o) * math.sin(a), z))); sheet("egg", [[tuple(at(z, a)) for a in th] for z in q], g, True)
    for a0 in (-1.95, 1.2): tube([tuple(at(z, a0 + .25 * math.sin(z * 6), .003)) for z in np.linspace(.03, .49, 12)], [.0035] + [.0070] * 10 + [.003], waxy("seam", [(0, (.52, .62, .33)), (1, (.60, .68, .42))], 0, trans=.4), 8, 3)
    random.seed(4)
    for i in range(330):
        z = .035 + .43 * ((i + .5) / 330) ** .95; a = i * 2.39996 + random.uniform(-.12, .12); h = random.uniform(.014, .026); t = np.array([0, 0, 0]); p, o, up = at(z, a, -.004), at(z, a, h), np.array(M.to_3x3() @ Vector((0, 0, 1))); tube([tuple(p), tuple((p + o) / 2 + up * .002), tuple(o + up * .006)], [.0095, .0065, .0022], w, 7, 2)
        if i % 2 == 0: e = at(z, a, h + random.uniform(.020, .045)) + up * random.uniform(-.01, .03); tube([tuple(o + up * .004), tuple(e)], [.0020, .0007], hr, 5, 2)
def bud(): stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (.004, 0, .2), (0, 0, .40)], [RS, RS, RS, RS * .92, RS * 1.05]); shut(Matrix.Translation((0, 0, .385)))
def fallenbud(): M = Matrix.Translation((-.16, 0, .19)) @ Matrix.Rotation(math.radians(97), 4, "Y") @ Matrix.Rotation(math.radians(5), 4, "Z"); shut(M); stalk([(-.13, 0, .19), (-.28, 0, .20), (-.42, 0, .15), (-.52, 0, .03)], [RS] * 4, 9, 26)
def stem_(): tube([(0, 0, -.6), (0, 0, 0), (0, 0, .5), (0, 0, 1), (0, 0, 1.6)], [RS] * 5, m_green()); hairs([(0, 0, 0), (0, 0, .5), (0, 0, 1)], RS, 230, .050, 3, wrap=True)


# ---------- the parts and the frame of each: left, bottom, right, top
def shot(name, build, f):
    reset(SHADE.get(name, LIGHT)); build(); s = bpy.context.scene; cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o; x0, y0, x1, y1 = f; W, H = x1 - x0, y1 - y0; cam.ortho_scale = max(W, H); o.location = ((x0 + x1) / 2, -20, (y0 + y1) / 2); o.rotation_euler = (math.radians(90), 0, 0)
    s.render.resolution_x = round(W * PPU); s.render.resolution_y = round(H * PPU); s.render.filepath = os.path.join(OUT, name + ".png"); bpy.ops.render.render(write_still=True); print("done", name, flush=True)

leaf = leaf_cut; num = lambda b, i: b + ("" if not i else str(i + 1)); PARTS = {}
for i in range(4): PARTS[num("good", i)] = (lambda i=i: bloom(i), (-1.1, -.2, 1.1, 1.75)); PARTS[num("flawed", i)] = (lambda i=i: shed(i), (-1.1, -.45, 1.1, 1.50)); PARTS[num("dropped", i)] = (lambda i=i: dropped(i), (-.72, -.04, .72, .46))
for i in range(2): PARTS[num("fail", i)] = (lambda i=i: wilt(i), (-.30, -.60, 1.10, .80))
PARTS.update(bud=(bud, (-.32, -.2, .32, 1.0)), fallen=(fallen, (-.62, -.10, .80, .86)), fallenbud=(fallenbud, (-.62, -.06, .50, .46)), stem=(stem_, (-.08, 0, .08, 1)), leafxr=(lambda: leaf(1, 0, False, True, 0), (-.08, -.14, .40, .38)), leafxl=(lambda: leaf(-1, 0, False, True, 0), (-.40, -.14, .08, .38)))
for lv, (w, h, y0) in enumerate(((.40, .38, -.14), (.74, .72, -.18), (1.08, 1.02, -.22), (1.54, 1.36, -.30))):
    for sd, nm in ((1, "r"), (-1, "l")):
        fr = (-.08, y0, w, h) if sd > 0 else (-w, y0, .08, h)
        for var in (0, 1): PARTS[f"leaf{lv}{nm}" + ("b" if var else "")] = (lambda s=sd, v=lv, q=var: leaf(s, v, False, False, q), fr)
        PARTS[f"leak{lv}{nm}"] = (lambda s=sd, v=lv: leaf(s, v, True, False, 0), fr)
