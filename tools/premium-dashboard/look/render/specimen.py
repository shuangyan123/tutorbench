"""The parts of a flower specimen (stem, leaves, heads), rendered one by one; atlas.py puts them on the two sheets.
usage: python specimen.py STYLE OUT PX_PER_UNIT SAMPLES [part ...]   (the sheet in use: wax, 320, 36)
STYLE is wax (a lifelike glass model, as in Harvard's Glass Flowers), glass (blown glass) or xray.
One unit is one length of stem, one tutor turn. The camera looks along +Y; x is right, z is up."""
import bpy, sys, math, json, os, random
import numpy as np
from mathutils import Vector, Matrix
STYLE, OUT, PPU, SPP = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); ONLY = sys.argv[5:]; os.makedirs(OUT, exist_ok=True)
PAGE = (.840, .872, .945)
lin = lambda c: tuple(((x + .055) / 1.055) ** 2.4 if x > .04045 else x / 12.92 for x in c)
GLASS, WAX, XRAY = STYLE == "glass", STYLE == "wax", STYLE == "xray"

# ---------- scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = SPP; s.cycles.use_denoising = True
    s.cycles.max_bounces = 10; s.cycles.transparent_max_bounces = 96; s.cycles.transmission_bounces = 8; s.cycles.diffuse_bounces = 4
    s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.image_settings.color_depth = "8"
    s.render.film_transparent = WAX
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; n, l = w.node_tree.nodes, w.node_tree.links; bg = n["Background"]
    tc = n.new("ShaderNodeTexCoord"); sep = n.new("ShaderNodeSeparateXYZ"); l.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = n.new("ShaderNodeValToRGB"); e = ramp.color_ramp.elements; mr = n.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1
    l.new(sep.outputs["Z"], mr.inputs[0]); l.new(mr.outputs[0], ramp.inputs[0])
    e[0].position = 0; e[0].color = (.34, .36, .52, 1); e[1].position = 1; e[1].color = (.86, .92, 1.0, 1); m = e.new(.5); m.color = (.62, .66, .84, 1)
    lp = n.new("ShaderNodeLightPath"); mix = n.new("ShaderNodeMix"); mix.data_type = "RGBA"; l.new(lp.outputs["Is Camera Ray"], mix.inputs["Factor"])
    l.new(ramp.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = (*lin(PAGE), 1); l.new(mix.outputs[2], bg.inputs[0])
    if XRAY: bg.inputs[0].default_value = (*lin(PAGE), 1); return
    def area(loc, sx, sy, power, col, aim=(0, 0, .3)):
        d = bpy.data.lights.new("a", "AREA"); d.shape = "RECTANGLE"; d.size = sx; d.size_y = sy; d.energy = power; d.color = col
        o = bpy.data.objects.new("a", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False
    k = 1.0 if GLASS else .62
    for dx in (-.95, .95): area((-4.2 + dx * .75, -4.6 - dx * .6, 5.2), 1.3, 3.6, 210 * k, (1, .97, .93))     # a window of two panes
    area((5.2, -2.6, 1.5), 1.2, 3.4, 70 * k, (1, .80, .80)); area((1.5, 6, 4.5), 4, 4, 330 * k, (.88, .90, 1))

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
    def path(s, lo=.16):
        k = s.n.new("ShaderNodeLayerWeight"); k.inputs[0].default_value = .5; return s.math("DIVIDE", 1, s.math("MAXIMUM", s.math("SUBTRACT", 1, k.outputs["Facing"]), lo))
    def absorb(s, col, amount):
        c = s.n.new("ShaderNodeCombineColor")
        if isinstance(col, tuple):
            for i in range(3): s.l.new(s.math("POWER", max(col[i], .004), amount), c.inputs[i])
        else:
            q = s.n.new("ShaderNodeSeparateColor"); s.l.new(col, q.inputs[0])
            for i in range(3): s.l.new(s.math("POWER", s.math("MAXIMUM", q.outputs[i], .004), amount), c.inputs[i])
        return c.outputs[0]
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

def thin(name, stops, dens, veil=0.0, gloss=1.45, nv=0, vk=.0, rough=.03, lo=.16):
    """thin coloured glass: what is behind takes its colour, more where the sheet is seen edge on; veil is how milky it is"""
    k = N(name); u, v = k.uv(); col = k.ramp(u, [(p, c) for p, c, _ in stops]); d = k.ramp(u, [(p, a) for p, _, a in stops])
    amt = k.math("MULTIPLY", k.math("MULTIPLY", d, dens), k.path(lo))
    if nv: amt = k.math("MULTIPLY", amt, k.math("ADD", 1, k.math("MULTIPLY", veins(k, u, v, nv), vk)))
    sh = k.bsdf("ShaderNodeBsdfTransparent", k.absorb(col, amt))
    if veil:
        body = k.mix(.55, k.bsdf("ShaderNodeBsdfDiffuse", col), k.bsdf("ShaderNodeBsdfTranslucent", col)); sh = k.mix(k.math("MULTIPLY", d, veil, clamp=True), sh, body)
    if gloss: sh = k.mix(k.math("MINIMUM", k.fresnel(gloss), .30), sh, k.bsdf("ShaderNodeBsdfAnisotropic", (1, 1, 1), rough))
    return k.out(sh)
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
def petal(L, A, e0, e1, cup=.1, ruf=.0, fr=3, ph=0, crimp=0, claw=.12, point=0, notch=0, nu=44, nv=61, twist=0, rnd=4, bend=1.0):
    """a petal that fans out from the axis along +X. A half angle; it rises at e0 degrees at the base and e1 at the tip"""
    us = np.sin(np.linspace(0, 1, nu) * math.pi / 2) ** 1.0; vs = np.linspace(-1, 1, nv)
    ang = np.radians(e0 + (e1 - e0) * us ** bend); du = np.gradient(us); rr = np.cumsum(np.cos(ang) * du); zz = np.cumsum(np.sin(ang) * du); rr -= rr[0]; zz -= zz[0]
    P = np.zeros((nu, nv, 3))
    for j, v in enumerate(vs):
        out = 1 - .30 * abs(v) ** rnd - .10 * v * v + point * (1 - abs(v)) ** 2.0 - notch * math.exp(-(v / .12) ** 2) + .018 * math.sin(fr * 2.3 * v + ph * 3)
        wide = A * (claw + (1 - claw) * us ** .75) * (1 - .35 * point * us ** 4)
        th = v * wide + twist * us; r = rr * out * L
        z = zz * L * out + cup * L * v * v * us + ruf * L * us ** 3 * (math.sin(fr * v * math.pi + ph) * (.45 + .55 * abs(v)) ) + crimp * L * us ** 2 * (math.sin(17 * v + ph * 2) + .6 * math.sin(31 * v + ph * 5) + .4 * math.sin(47 * v))
        P[:, j] = np.stack([r * np.cos(th), r * np.sin(th), z], -1)
    return P
def spoon(L, W, e0, e1, cup=.2, wide=.62, tip=.0, wave=0, ph=0, nu=48, nv=31, bend=1.0):
    """a smooth petal, widest at `wide`, that rises at e0 and ends at e1 degrees"""
    us = np.linspace(0, 1, nu); us = 1 - (1 - us) ** 1.35; ang = np.radians(e0 + (e1 - e0) * us ** bend); du = np.gradient(us); rr = np.cumsum(np.cos(ang) * du) * L; zz = np.cumsum(np.sin(ang) * du) * L; rr -= rr[0]; zz -= zz[0]
    k = math.log(.5) / math.log(wide); w = W * (np.sin(math.pi * np.clip(us, 0, 1) ** k) ** (.62 + tip)) + .05 * W * (1 - us); P = np.zeros((nu, nv, 3)); nx, nz = -np.sin(ang), np.cos(ang)
    for j, v in enumerate(np.linspace(-1, 1, nv)):
        h = cup * w * v * v + wave * w * np.sin(us * 6 + ph) * v
        P[:, j] = np.stack([rr + nx * h, v * w * (1 - .12 * v * v), zz + nz * h], -1)
    return P
def rim(P): return np.concatenate([P[1:, 0], P[-1, 1:-1], P[1:, -1][::-1]])
def place(P, turn, M=None, base=.0):
    c, s = math.cos(turn), math.sin(turn); Q = np.asarray(P, float).copy(); x = Q[..., 0] + base; y = Q[..., 1].copy(); Q[..., 0] = x * c - y * s; Q[..., 1] = x * s + y * c
    return Q if M is None else (Q @ np.array(M.to_3x3()).T + np.array(M.translation))

# ---------- colours of the three
IND = (.16, .20, .74)
if GLASS:
    def m_petal(kind):
        if kind == "clear": return thin("p", [(0, (.62, .66, .92), .8), (.45, (.80, .84, .97), .35), (1, (.90, .93, 1), .18)], .8, .22)
        if kind == "red": return thin("p", [(0, (.62, .03, .10), 1), (.5, (.88, .16, .20), .8), (1, (.98, .55, .52), .35)], 1.0, .30)
        return thin("p", [(0, (.10, .10, .58), 1), (.42, (.22, .26, .86), .85), (.78, (.56, .56, .96), .42), (1, (.88, .82, .98), .16)], 1.05, .30)
    m_stem = lambda red=False: thin("s", [(0, (.26, .44, .64), .5), (1, (.26, .44, .64), .5)], .50, .10, lo=.10)
    def m_leaf(red, clear=False):
        if clear: return thin("l", [(0, (.74, .80, .94), .4), (1, (.86, .90, 1), .2)], .6, .15)
        if red: return thin("l", [(0, (.70, .10, .14), .8), (.5, (.90, .20, .22), .75), (1, (.98, .50, .46), .5)], 1.0, .30)
        return thin("l", [(0, (.14, .30, .52), .85), (.5, (.24, .46, .62), .68), (1, (.52, .72, .82), .42)], 1.0, .28)
    m_rim = lambda c: thin("r", [(0, c, .5), (1, c, .5)], .4, .25, gloss=1.38); RIM, LEAFRIM = (.66, .70, .98), (.60, .78, .88)
elif WAX:
    def m_petal(kind):
        if kind == "clear": return waxy("p", [(0, (.62, .66, .80)), (.35, (.84, .86, .95)), (1, (.92, .93, .98))], 9, .22, .5, vcol=(.62, .66, .84))
        if kind == "red": return waxy("p", [(0, (.16, .01, .03)), (.3, (.50, .02, .035)), (1, (.76, .085, .08))], 9, .35, .5, vcol=(.26, .01, .03), bump=.007)
        return waxy("p", [(0, (.46, .40, .74)), (.14, (.24, .17, .62)), (.45, (.115, .16, .64)), (1, (.27, .38, .84))], 9, .34, .50, vcol=(.08, .07, .42), edge=(.36, .32, .82), bump=.007)
    m_stem = lambda red=False: waxy("s", [(0, (.20, .30, .25)), (1, (.20, .30, .25))], 0, trans=.25, rough=.3)
    def m_leaf(red, clear=False):
        if clear: return waxy("l", [(0, (.62, .68, .74)), (1, (.80, .84, .90))], 0, trans=.5)
        if red: return waxy("l", [(0, (.30, .10, .09)), (.35, (.58, .07, .07)), (1, (.72, .13, .10))], 0, trans=.5)
        return waxy("l", [(0, (.16, .26, .20)), (.5, (.19, .33, .29)), (1, (.30, .46, .42))], 0, trans=.5)
else:
    X = lambda name, c, d0, d1, nv=0, vk=.8, lo=.10: thin(name, [(0, c, d0), (1, c, d1)], 1.0, 0, 0, nv, vk, lo=lo)
    BLUE, GREY, CRIM, PALE = (.30, .33, .74), (.40, .50, .66), (.76, .20, .26), (.70, .74, .86)
    m_petal = lambda kind: {"clear": X("p", PALE, .55, .20, 11, 1.2), "red": X("p", CRIM, .62, .26, 11, 1.3)}.get(kind) or X("p", BLUE, .62, .24, 11, 1.3)
    m_stem = lambda red=False: X("s", GREY, .15, .15)
    m_leaf = lambda red, clear=False: X("l", PALE, .3, .2) if clear else X("l", CRIM, .70, .42) if red else X("l", GREY, .62, .34)

# ---------- the parts
TIP = {}
def leaf(side, level, red=False, clear=False, var=0):
    L = [.34, .72, 1.12, 1.66][level]; W = L * (.105 if GLASS else .12) + .030; random.seed(level * 7 + var)
    nu, nv = 60, 25; us = np.linspace(0, 1, nu); a0, a1 = [(58, 8), (60, 2), (62, -6), (66, -14)][level]; a0 += var * 6; a1 -= var * 10
    al = np.radians(a0 + (a1 - a0) * us ** 1.15); du = np.gradient(us) * L; cx = np.cumsum(np.cos(al) * du); cz = np.cumsum(np.sin(al) * du); cx -= cx[0]; cz -= cz[0]
    w = W * np.sin(math.pi * us ** .72) ** .85 * (1 - .25 * us) + .016 * (1 - us) ** 2; w[-1] = .0015; ro = np.radians(np.interp(us, [0, .35, 1], [62, 30, 48 if var == 0 else 14])); P = np.zeros((nu, nv, 3))
    n = np.stack([-np.sin(al), 0 * al, np.cos(al)], -1); y = np.array([0, -1, 0.])
    c = np.cos(ro)[:, None] * n + np.sin(ro)[:, None] * y; q = -np.sin(ro)[:, None] * n + np.cos(ro)[:, None] * y
    for j, v in enumerate(np.linspace(-1, 1, nv)):
        P[:, j] = np.stack([cx, 0 * cx, cz], -1) + c * (v * w)[:, None] + q * (.34 * w * abs(v) ** 1.3 + .10 * w * np.sin(us * 9 + v * 2 + var) * abs(v))[:, None]
    P[..., 0] += .020
    F = np.array([side, 1, 1.]); S = P * F; m = m_leaf(red, clear); sheet("leaf", S, m)
    mid = np.stack([cx + .02, 0 * cx - .004, cz], -1) * F; ribr = .017 if not XRAY else .012
    rm = m if not WAX else waxy("rb", [(0, (.26, .38, .32) if not red else (.44, .07, .08)), (1, (.36, .52, .47) if not red else (.70, .2, .18))], 0, trans=.4)
    if GLASS: rm = thin("rb", [(0, (.34, .52, .66) if not red else (.72, .12, .16), .7), (1, (.60, .78, .86) if not red else (.95, .4, .4), .4)], .7, .2) if not clear else m
    tube(mid[::6], np.linspace(ribr, .003, len(mid[::6])), rm, 12, 3)
    if not clear and not GLASS:       # side veins
        sv = rm if WAX else X("sv", CRIM if red else GREY, .30, .10)
        for i in range(5, nu - 9, max(4, 10 - level * 2)):
            for d in (1, -1):
                j1 = (nv - 1) // 2; pts = [S[min(nu - 1, i + int(t * 9)), j1 + d * int(t * (nv // 2 - 1))] + np.array([0, -.003, 0]) for t in (0, .35, .7, .95)]; tube(pts, [.005, .004, .003, .001], sv, 6, 3)
    if GLASS and not clear: tube(rim(S)[::4], [.0042] * len(rim(S)[::4]), m_rim(LEAFRIM if not red else (.96, .46, .44)), 8, 3)
    TIP["leaf%d%s" % (level, "b" if var else "")] = [round(float(cx[-1] + .02), 3), round(float(cz[-1]), 3)]
def stem_(): tube([(0, 0, -.6), (0, 0, 0), (0, 0, .5), (0, 0, 1), (0, 0, 1.6)], [.036 if not GLASS else .040] * 5, m_stem())
RS = .036 if not GLASS else .040
def stalk(pts, r=None): tube(pts, r or [RS] * len(pts), m_stem())
def tilt(t, yaw, roll=0, at=(0, 0, .6)): return Matrix.Translation(at) @ Matrix.Rotation(math.radians(yaw), 4, "Z") @ Matrix.Rotation(math.radians(t), 4, "X") @ Matrix.Rotation(math.radians(roll), 4, "Z")

def stamens(M, n, r0, r1, h, mat, tipm, seed=2, tr=.014, lean=1.0):
    random.seed(seed)
    for i in range(n):
        a = i * 2.39996; f = random.uniform(.55, 1); R = (r0 + (r1 - r0) * f) * lean; z = h * random.uniform(.75, 1.1) * (1.15 - .35 * f)
        p = [M @ Vector((r0 * .4 * math.cos(a), r0 * .4 * math.sin(a), 0)), M @ Vector((R * .6 * math.cos(a), R * .6 * math.sin(a), z * .62)), M @ Vector((R * math.cos(a), R * math.sin(a), z))]
        tube([tuple(q) for q in p], [.0045, .004, .0035], mat, 6, 4); ball(tuple(p[2]), tr * random.uniform(.8, 1.2), tipm, (1, 1, .8))

def clear_half(ps, on):
    order = np.argsort([float(np.mean(p[..., 0])) for p in ps]); right = set(order[(len(ps) + 1) // 2:].tolist()) if on else set(); return [(p, i in right) for i, p in enumerate(ps)]
def bloom(half_=False, var=0):
    yaw, t, roll = [(0, 52, 0), (-20, 58, 23), (22, 47, 41)][var]; at = [(0, -.05, .66), (.05, -.05, .64), (-.05, -.05, .67)][var]; M = tilt(t, yaw * -1, roll, at); random.seed(5 + var)
    full, pale = m_petal("full"), m_petal("clear")
    todo = []      # every petal first: in a half-coloured flower the half to the right stays clear
    if GLASS:
        rings = [(5, .86, .29, 20, 8, 0, .16), (5, .74, .26, 48, 30, .5, .24), (4, .50, .19, 72, 74, .2, .34)]
        for n, L, W, e0, e1, off, cup in rings:
            for i in range(n):
                a = (i + off) / n * 2 * math.pi + random.uniform(-.07, .07); P = place(spoon(L * random.uniform(.95, 1.05), W, e0 + random.uniform(-4, 4), e1 + random.uniform(-9, 5), cup, .60, .10, .05, i), a, M, .035); todo.append(P)
        for P, c in clear_half(todo, half_):
            sheet("p", P, pale if c else full); R = rim(P)[::3]; tube(R, [.0048] * len(R), m_rim(RIM if not c else (.80, .84, .98)), 8, 3)
        gold = thin("g", [(0, (.98, .84, .62), .5), (1, (.98, .84, .62), .5)], .8, .6); stamens(M, 14, .03, .11, .26, thin("f", [(0, (.9, .88, .98), .5), (1, (.9, .88, .98), .5)], .6, .4), gold, tr=.020)
    else:
        rings = [(3, .84, 62, 10, 2, 0, .06), (3, .76, 58, 34, 18, .5, .10)] if WAX else [(4, .84, 50, 8, 10, 0, .05), (4, .74, 46, 36, 26, .5, .08)]
        for n, L, A, e0, e1, off, cup in rings:
            for i in range(n):
                a = (i + off) / n * 2 * math.pi + random.uniform(-.09, .09)
                P = place(petal(L * random.uniform(.94, 1.05), math.radians(A), e0 + random.uniform(-4, 4), e1 + random.uniform(-10, 6), cup, .075 if WAX else .05, 1.7 + .5 * (i % 3), i * 1.7 + var, .0065 if WAX else .003, claw=.42, notch=.05 * (i % 2)), a, M, .03)
                todo.append(P)
        for P, c in clear_half(todo, half_): sheet("p", P, pale if c else full)
        th = np.linspace(0, 2 * math.pi, 28, endpoint=False); cup = [[tuple(M @ Vector((r * math.cos(b), r * math.sin(b), z))) for b in th] for r, z in ((.002, .004), (.06, .008), (.12, .026), (.18, .052), (.25, .088))]
        sheet("cup", cup, waxy("cu", [(0, (.17, .11, .46)), (1, (.17, .13, .54))]) if WAX else X("cu", BLUE, .5, .25), True)      # the petals grow from a small cup: no daylight between them
        if WAX:
            fil, ant = waxy("f", [(0, (.80, .72, .58)), (1, (.86, .78, .60))]), waxy("an", [(0, (.86, .52, .10)), (1, (.95, .66, .18))], rough=.4)
            stamens(M, 74, .06, .24, .20, fil, ant, tr=.0165); pist = waxy("pi", [(0, (.42, .52, .34)), (1, (.62, .70, .44))])
        else: stamens(M, 60, .07, .25, .20, X("f", BLUE, .30, .30), X("an", (.20, .20, .52), .55, .55), tr=.017); pist = X("pi", (.22, .24, .55), .6, .6)
        q = M @ Vector((0, 0, .07)); ball(tuple(q), .062, pist, (1, 1, 1.25))
    e = M @ Vector((0, 0, -.02)); d = (M.to_3x3() @ Vector((0, 0, 1))); b = e - d * .16
    stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, .02, .25), tuple(b), tuple(e)], [RS, RS, RS, RS * .95, RS * .95, RS * 1.1]); 
def wilt(var=0):
    """the neck has given way; the head hangs, its petals closed and limp"""
    k = [1, .86][var]; neck = [(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (.02, 0, .28), (.13 * k, 0, .52), (.34 * k, 0, .60), (.52 * k, 0, .47), (.57 * k, 0, .30)]; stalk(neck, [RS, RS, RS, RS * .95, RS * .9, RS * .85, RS * .88, RS * .95]); ball((.575 * k, 0, .305), .068, m_stem(), (1, 1, .80))
    M = Matrix.Translation((.575 * k, 0, .30)) @ Matrix.Rotation(math.radians(180 - 9 + var * 16), 4, "Y"); random.seed(9 + var); red = m_petal("red")
    if GLASS:
        for n, L, W, e0, e1, off, cup in [(5, .66, .25, 52, 84, 0, .30), (4, .58, .20, 72, 92, .5, .3)]:
            for i in range(n):
                P = place(spoon(L * random.uniform(.84, 1.08), W, e0, e1 + random.uniform(-16, 10), cup, .58, .12, .06, i * 2), (i + off) / n * 2 * math.pi, M, .03); sheet("p", P, red); R = rim(P)[::3]; tube(R, [.0045] * len(R), m_rim((.98, .52, .52)), 8, 3)
    else:
        for n, L, A, e0, e1, off, cup in [(3, .72, 70, 22, 88, 0, .0), (3, .66, 64, 34, 96, .5, .0)]:
            for i in range(n): sheet("p", place(petal(L * random.uniform(.84, 1.08), math.radians(A), e0, e1 + random.uniform(-14, 8), cup, .045, 1.9, i * 2 + var, .0045, claw=.72, bend=.5), (i + off) / n * 2 * math.pi, M, .02), red)
        if XRAY: stamens(M, 26, .04, .10, .24, X("f", CRIM, .3, .3), X("an", (.5, .1, .16), .5, .5), tr=.014)
def bud():
    stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, 0, .2), (0, 0, .36)], [RS, RS, RS, RS * .95, RS]); ball((0, 0, .365), .066, m_stem(), (1, 1, .85)); M = Matrix.Translation((0, 0, .34)); c = m_petal("clear"); random.seed(3)
    if GLASS:
        for n, L, W, e0, e1, off, cup in [(3, .66, .20, 62, 104, .1, .62), (3, .60, .17, 70, 102, .6, .6)]:
            for i in range(n): P = place(spoon(L, W, e0, e1, cup, .48, .16), (i + off) / n * 2 * math.pi, M, .03); sheet("p", P, c); R = rim(P)[::3]; tube(R, [.0045] * len(R), m_rim((.80, .84, .98)), 8, 3)
    else:
        for n, L, A, e0, e1, off in [(3, .62, 70, 30, 122, .1), (2, .56, 84, 40, 124, .6)]:
            for i in range(n): sheet("p", place(petal(L, math.radians(A), e0, e1, .0, .01, 2, i, .002, rnd=6, claw=.7, bend=.8), (i + off) / n * 2 * math.pi, M, .02), c)

def fallen(clear=False):
    """the head of a student who left lies at the foot of the stem, a short piece of stalk still on it"""
    M = Matrix.Translation((-.20, 0, .30)) @ Matrix.Rotation(math.radians(97), 4, "Y") @ Matrix.Rotation(math.radians(20), 4, "Z"); random.seed(12); m = m_petal("clear" if clear else "red")
    if GLASS:
        for n, L, W, e0, e1, off, cup in [(5, .64, .24, 54, 86, 0, .30), (4, .56, .20, 72, 92, .5, .3)]:
            for i in range(n): P = place(spoon(L * random.uniform(.86, 1.06), W, e0, e1 + random.uniform(-14, 10), cup, .58, .12, .06, i * 2), (i + off) / n * 2 * math.pi, M, .03); sheet("p", P, m); R = rim(P)[::3]; tube(R, [.0045] * len(R), m_rim((.98, .52, .52) if not clear else (.80, .84, .98)), 8, 3)
    else:
        for n, L, A, e0, e1, off, cup in [(3, .70, 70, 24, 90, 0, .0), (3, .64, 64, 36, 97, .5, .0)]:
            for i in range(n): sheet("p", place(petal(L * random.uniform(.86, 1.06), math.radians(A), e0, e1 + random.uniform(-12, 8), cup, .045, 1.9, i * 2, .0045, claw=.72, bend=.5), (i + off) / n * 2 * math.pi, M, .02), m)
    ball((-.20, 0, .30), .068, m_stem(), (.8, 1, 1)); tube([(-.20, 0, .30), (-.30, 0, .30), (-.42, 0, .22), (-.50, 0, .06)], [RS * .95] * 4, m_stem())
PARTS = {"fallen": (lambda: fallen(), (-.62, -.10, .72, .80)), "fallenbud": (lambda: fallen(True), (-.62, -.10, .72, .80)), "stem": (stem_, (-.10, 0, .10, 1)), "bud": (bud, (-.40, -.2, .40, 1.15)),
         "fail": (lambda: wilt(0), (-.30, -.52, 1.05, .80)), "fail2": (lambda: wilt(1), (-.30, -.52, 1.05, .80))}
for i in range(3): PARTS["good" + ("" if not i else str(i + 1))] = ((lambda v=i: bloom(False, v)), (-1.0, -.2, 1.0, 1.55))
for i in range(2): PARTS["flawed" + ("" if not i else str(i + 1))] = ((lambda v=i: bloom(True, v)), (-1.0, -.2, 1.0, 1.55))
for lv in range(4):
    w, h = [.36, .66, .98, 1.40][lv], [.32, .56, .84, 1.18][lv]
    for sd, nm in ((1, "r"), (-1, "l")):
        fr = (-.08, -.14, w, h) if sd > 0 else (-w, -.14, .08, h)
        for var in (0, 1): PARTS[f"leaf{lv}{nm}" + ("b" if var else "")] = ((lambda s=sd, v=lv, q=var: leaf(s, v, False, False, q)), fr)
        PARTS[f"leak{lv}{nm}"] = ((lambda s=sd, v=lv: leaf(s, v, True)), fr)
PARTS["leafxr"] = (lambda: leaf(1, 0, clear=True), (-.08, -.14, .36, .32)); PARTS["leafxl"] = (lambda: leaf(-1, 0, clear=True), (-.36, -.14, .08, .32))
def main():
    man = {}
    for name, (build, (x0, y0, x1, y1)) in PARTS.items():
        man[name] = [x0, y0, x1, y1]
        if ONLY and name not in ONLY: continue
        reset(); build(); s = bpy.context.scene; cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o
        W, H = x1 - x0, y1 - y0; cam.ortho_scale = max(W, H); o.location = ((x0 + x1) / 2, -20, (y0 + y1) / 2); o.rotation_euler = (math.radians(90), 0, 0)
        s.render.resolution_x = round(W * PPU); s.render.resolution_y = round(H * PPU); s.render.filepath = os.path.join(OUT, name + ".png")
        bpy.ops.render.render(write_still=True); print("done", name, flush=True)
    json.dump({"parts": man, "tip": TIP}, open(os.path.join(OUT, "parts" + ("-" + ONLY[0] if ONLY else "") + ".json"), "w"))
main()
