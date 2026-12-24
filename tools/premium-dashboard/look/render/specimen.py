"""The parts of a flower specimen (stem, leaves, heads), rendered one by one; atlas.py puts them on the two sheets.
usage: python specimen.py STYLE OUT PX_PER_UNIT SAMPLES [part ...]   (the sheet in use: KIND=peony, wax, 320, 24)
KIND in the environment is the flower: peony or shirley (the corn poppy in four pale colours), which have leaves and stems
of their own; or, tried before them with one plain leaf for all: island (Iceland poppy), anemone, smoke (a champagne and plum iris),
iris, calla, bell (balloon flower), lily or poppy.  STYLE is wax (a lifelike glass model, as in Harvard's Glass Flowers), glass (blown glass) or xray; the last two only for the poppy.
One unit is one length of stem, one tutor turn. The camera looks along +Y; x is right, z is up."""
import bpy, sys, math, json, os, random
import numpy as np
from mathutils import Vector, Matrix
KIND = os.environ.get("KIND", "poppy")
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
def waxy(name, stops, nv=0, vk=.3, trans=.5, gloss=1.42, rough=.22, vcol=None, edge=None, bump=.004, other=None, at=0):
    """a lifelike petal or leaf: light goes a little way in and through, a thin shine on top"""
    k = N(name); u, v = k.uv(); col = k.ramp(u, stops); av = k.math("ABSOLUTE", v)
    def blend(a, b, f):
        q = k.n.new("ShaderNodeMix"); q.data_type = "RGBA"; k.l.new(f, q.inputs[0]); k.l.new(a, q.inputs[6])
        (k.l.new(b, q.inputs[7]) if not isinstance(b, tuple) else setattr(q.inputs[7], "default_value", (*b, 1))); return q.outputs[2]
    if other:
        o = k.n.new("ShaderNodeSeparateXYZ"); k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], o.inputs[0]); half = k.math("MULTIPLY", k.math("SUBTRACT", o.outputs[0], at - .07), 7, clamp=True); half = k.math("MULTIPLY", k.math("MULTIPLY", half, half), k.math("SUBTRACT", 3, k.math("MULTIPLY", half, 2)))
    ns = k.n.new("ShaderNodeTexNoise"); ns.inputs["Scale"].default_value = 5; k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], ns.inputs["Vector"])
    if edge: col = blend(col, edge, k.math("MULTIPLY", k.math("POWER", av, 3), .7))
    ve = veins(k, u, v, nv) if nv else None
    if nv and vcol: col = blend(col, vcol, k.math("MULTIPLY", ve, vk))
    if other: col = blend(col, k.ramp(u, other), half)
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
    GREEN = {"shirley": (.25, .34, .19), "peony": (.27, .305, .17)}.get(KIND, (.22, .31, .20) if KIND in ("island", "anemone", "smoke") else (.20, .30, .25))
    m_stem = lambda red=False: waxy("s", [(0, GREEN), (1, GREEN)], 0, trans=.25, rough=.3)
    def m_leaf(red, clear=False):
        if clear: return waxy("l", [(0, (.62, .68, .74)), (1, (.80, .84, .90))], 0, trans=.5)
        if red: return waxy("l", [(0, (.30, .10, .09)), (.35, (.58, .07, .07)), (1, (.72, .13, .10))], 0, trans=.5)
        return waxy("l", [(0, (.17, .26, .15)), (.5, (.21, .33, .20)), (1, (.36, .47, .32))] if KIND in ("island", "anemone", "peony", "smoke") else [(0, (.16, .26, .20)), (.5, (.19, .33, .29)), (1, (.30, .46, .42))], {"iris": 5, "smoke": 5, "calla": 4}.get(KIND, 0), .5, .5, vcol=(.11, .20, .18) if KIND in ("iris", "smoke") else (.34, .50, .44))
else:
    X = lambda name, c, d0, d1, nv=0, vk=.8, lo=.10: thin(name, [(0, c, d0), (1, c, d1)], 1.0, 0, 0, nv, vk, lo=lo)
    BLUE, GREY, CRIM, PALE = (.30, .33, .74), (.40, .50, .66), (.76, .20, .26), (.70, .74, .86)
    m_petal = lambda kind: {"clear": X("p", PALE, .55, .20, 11, 1.2), "red": X("p", CRIM, .62, .26, 11, 1.3)}.get(kind) or X("p", BLUE, .62, .24, 11, 1.3)
    m_stem = lambda red=False: X("s", GREY, .15, .15)
    m_leaf = lambda red, clear=False: X("l", PALE, .3, .2) if clear else X("l", CRIM, .70, .42) if red else X("l", GREY, .62, .34)

# ---------- the parts
TIP = {}
def leaf(side, level, red=False, clear=False, var=0):
    L = [.34, .72, 1.12, 1.66][level]; W = L * {"iris": .082, "smoke": .082, "calla": .15, "bell": .135}.get(KIND, .105 if GLASS else .12) + .030; plain = KIND in ("iris", "calla", "smoke"); random.seed(level * 7 + var)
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
    if not clear and not GLASS and not plain:       # side veins
        sv = rm if WAX else X("sv", CRIM if red else GREY, .30, .10)
        for i in range(5, nu - 9, max(4, 10 - level * 2)):
            for d in (1, -1):
                j1 = (nv - 1) // 2; pts = [S[min(nu - 1, i + int(t * 9)), j1 + d * int(t * (nv // 2 - 1))] + np.array([0, -.003, 0]) for t in (0, .35, .7, .95)]; tube(pts, [.005, .004, .003, .001], sv, 6, 3)
    if GLASS and not clear: tube(rim(S)[::4], [.0042] * len(rim(S)[::4]), m_rim(LEAFRIM if not red else (.96, .46, .44)), 8, 3)
    TIP["leaf%d%s" % (level, "b" if var else "")] = [round(float(cx[-1] + .02), 3), round(float(cz[-1]), 3)]
def stem_(): tube([(0, 0, -.6), (0, 0, 0), (0, 0, .5), (0, 0, 1), (0, 0, 1.6)], [.036 if not GLASS else .040] * 5, m_stem())
RS = .040 if GLASS else {"shirley": .027, "peony": .038}.get(KIND, .036)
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

# ---------- other flowers, each with the same four states: open, half coloured, hanging, closed (and one that has fallen)
def pal(what, state):
    """colours of a petal by flower and state: full (blue-violet), clear (white), red"""
    if state == "clear": return waxy("p", [(0, (.60, .66, .72)), (.3, (.84, .86, .95)), (1, (.93, .94, .99))], NV[KIND], .22, .5, vcol=(.60, .64, .84), rough=.3)
    if state == "red": return waxy("p", [(0, (.20, .01, .03)), (.35, (.52, .02, .035)), (1, (.76, .085, .08))], NV[KIND], .32, .5, vcol=(.26, .01, .03), bump=.005)
    ramp = {"fall": [(0, (.86, .74, .40)), (.16, (.88, .62, .12)), (.27, (.80, .78, .92)), (.38, (.17, .14, .64)), (1, (.050, .045, .37))],
            "standard": [(0, (.50, .46, .84)), (.35, (.27, .31, .84)), (1, (.45, .51, .94))], "style": [(0, (.70, .66, .92)), (1, (.36, .38, .88))],
            "bell": [(0, (.56, .52, .88)), (.22, (.19, .18, .72)), (.7, (.13, .17, .70)), (1, (.27, .33, .86))],
            "lily": [(0, (.40, .52, .36)), (.12, (.78, .78, .92)), (.38, (.36, .36, .86)), (.8, (.17, .21, .74)), (1, (.34, .40, .88))]}[what]
    return waxy("p", ramp, NV[KIND], .40, .52, vcol=(.07, .06, .44), edge=(.40, .40, .90) if what in ("fall", "lily") else None, bump=.005)
NV = {"iris": 7, "calla": 9, "bell": 5, "lily": 3}
GOLD = lambda: waxy("an", [(0, (.86, .52, .10)), (1, (.95, .66, .18))], rough=.4)
CREAM = lambda: waxy("f", [(0, (.78, .80, .62)), (1, (.90, .90, .82))])

def iris(state, var=0):
    yaw, t = [(14, 17), (-24, 20), (44, 15)][var]; M = tilt(t, 0, yaw, [(0, 0, .66), (.03, 0, .66), (-.03, 0, .66)][var]); random.seed(20 + var); todo = []
    for i in range(3):
        a = i / 3 * 2 * math.pi - math.pi / 2
        todo.append(("fall", place(spoon(.98 * random.uniform(.96, 1.04), .35, 52 + random.uniform(-4, 4), -112, -.16, .70, -.14, .25, i * 2 + var, bend=.80), a, M, .03)))
        todo.append(("standard", place(spoon(.92 * random.uniform(.96, 1.04), .35, 54, 114 + random.uniform(-6, 6), .38, .62, -.12, .22, i * 3 + var, bend=.9), a + math.pi / 3, M, .03)))
        todo.append(("style", place(spoon(.44, .105, 62, 4, -.30, .66, -.1, .1, i), a, M, .02)))
    right = {i for i, (w, p) in enumerate(todo) if state == "half" and np.mean(p[..., 0]) > M.translation[0] + (.0 if w == "fall" else -.03)}; mats = {}
    for i, (w, P) in enumerate(todo):
        c = "clear" if i in right else "full"; m = mats.setdefault((w, c), pal(w, c)); sheet("p", P, m)
        if w == "fall":         # the beard: a low golden brush along the middle
            q = GOLD() if "g" not in mats else mats["g"]; mats["g"] = q; k = P.shape[1] // 2
            for j in np.linspace(4, 17, 34): k = P.shape[1] // 2 + random.choice((-1, 0, 0, 1)); j = int(j); b = P[j, k]; up = np.cross(P[j + 1, k] - P[j, k], P[j, k + 1] - P[j, k]); up /= np.linalg.norm(up) + 1e-9; tube([tuple(b), tuple(b + up * random.uniform(.016, .030) + np.array([random.uniform(-.014, .014), 0, random.uniform(-.006, .010)]))], [.0075, .0045], q, 6, 2)
    e = M @ Vector((0, 0, 0)); stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, .01, .3), tuple(e)], [RS, RS, RS, RS * 1.05, RS * 1.5])
    g = waxy("sp", [(0, (.22, .33, .27)), (.6, (.36, .46, .38)), (1, (.62, .62, .56))], 5, .3, vcol=(.16, .24, .2)); mm = Matrix.Translation((0, 0, .14))
    for i in range(2): sheet("sp", place(spoon(.50, .085, 78, 92, .9, .42, .1), i * math.pi + .5, mm, .03), g)
def iris_shut(state, M):
    for n, L, W, e0, e1, off in [(3, .74, .20, 66, 104, 0), (3, .68, .17, 78, 100, .5)]:
        for i in range(n): sheet("p", place(spoon(L, W, e0, e1, .75, .46, .08, .05, i), (i + off) / n * 2 * math.pi, M, .02), MAT)

def spathe(L, e0, e1, M, m, tip=.62, low=.30, A=1.10, bend=3.0, roll=.05, wav=.0):
    """the one sheet of a calla: a cone that opens into a lip, drawn out to a point on one side"""
    nu, nv = 70, 121; us = 1 - (1 - np.linspace(0, 1, nu)) ** 1.3; ang = np.radians(e0 + (e1 - e0) * us ** bend); du = np.gradient(us); rr = np.cumsum(np.cos(ang) * du); zz = np.cumsum(np.sin(ang) * du); rr -= rr[0]; zz -= zz[0]
    P = np.zeros((nu, nv, 3))
    for j, v in enumerate(np.linspace(-1, 1, nv)):
        out = 1 - low * abs(v) ** 1.6 + tip * math.exp(-(abs(v) / .13) ** 1.15) * .55; th = v * math.pi * A; q = us ** 2
        lift = tip * .30 * math.exp(-(abs(v) / .20) ** 1.4) * us ** 3
        r = (rr * (1 + (out - 1) * q) + roll * v * .25 * us) * L + .047 * (1 - us) ** 2 ; z = (zz * (1 + (out - 1) * q) + lift) * L + wav * L * us ** 4 * math.sin(3 * th)
        P[:, j] = np.stack([r * math.cos(th), r * math.sin(th), z], -1)
    Q = P @ np.array(M.to_3x3()).T + np.array(M.translation)
    return sheet("sp", Q, m)
def calla_mat(state, at=0):
    st = {"full": [(0, (.20, .30, .25)), (.07, (.20, .30, .25)), (.20, (.16, .17, .42)), (.38, (.065, .05, .38)), (.72, (.15, .18, .68)), (1, (.46, .50, .92))], "half": [(0, (.20, .30, .25)), (.07, (.20, .30, .25)), (.20, (.16, .17, .42)), (.38, (.065, .05, .38)), (.72, (.15, .18, .68)), (1, (.46, .50, .92))], "clear": [(0, (.36, .46, .40)), (.25, (.78, .83, .86)), (1, (.94, .95, .99))], "red": [(0, (.18, .01, .03)), (.4, (.48, .02, .035)), (1, (.78, .10, .09))]}[state]
    return waxy("p", st, 11, .18 if state != "clear" else .12, .55, other=[(0, (.36, .46, .40)), (.25, (.78, .83, .86)), (1, (.94, .95, .99))] if state == "half" else None, at=at, vcol=(.08, .06, .40) if state in ("full", "half") else (.62, .66, .82) if state == "clear" else (.26, .01, .03), rough=.26, bump=.002)
def calla(state, var=0):
    yaw, t, side = [(62, 34, .02), (118, 36, -.02), (78, 44, .0)][var]; M = tilt(t, 0, yaw, (side, 0, .28)); spathe(1.02, 81, -34, M, calla_mat(state, side))
    top = [tuple(M @ Vector((.012 * k, 0, z))) for k, z in ((0, .10), (0, .3), (1, .5), (2, .66))]; tube(top, [.040, .046, .043, .030], waxy("spx", [(0, (.90, .62, .14)), (1, (.96, .76, .26))], rough=.5), 16, 6)
    stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (side * .4, 0, .15), tuple(M @ Vector((0, 0, .05)))], [RS, RS, RS, RS, RS])

def bell_lobes(L, e0, e1, M, m, n=5, pt=.50, bend=1.3, half=None, puff=0, claw=.98, jag=0):
    A = math.pi / n * 1.004; out = []
    for i in range(n):
        nu, nv = 48, 41; us = np.linspace(0, 1, nu); ang = np.radians(e0 + (e1 - e0) * us ** bend); du = np.gradient(us); rr = np.cumsum(np.cos(ang) * du); zz = np.cumsum(np.sin(ang) * du); rr -= rr[0]; zz -= zz[0]; P = np.zeros((nu, nv, 3)); j1 = random.uniform(-jag, jag)
        for j, v in enumerate(np.linspace(-1, 1, nv)):
            o = 1 - pt * abs(v) ** 1.25; k = 1 + (o - 1) * us ** 1.5; th = v * A * (1 - .10 * us ** 5 * (1 - abs(v))); r = (.05 + rr * k) * L; z = zz * k * L + (.05 * (1 - v * v) * us ** 2 * L) + j1 * us ** 2 * L
            P[:, j] = np.stack([r * np.cos(th), r * np.sin(th), z], -1)
        out.append(place(P, (i + .5) / n * 2 * math.pi, M))
    for P, c in clear_half(out, half is not None): sheet("p", P, half if c else m)
def bell(state, var=0):
    yaw, t = [(10, 50), (-16, 56), (30, 44)][var]; M = tilt(t, [0, 16, -18][var], yaw, [(0, -.03, .56), (.04, -.03, .56), (-.04, -.03, .57)][var]); random.seed(30 + var)
    bell_lobes(.95, 66, -8, M, pal("bell", "full"), half=pal("bell", "clear") if state == "half" else None)
    cr, g = CREAM(), GOLD()
    tube([tuple(M @ Vector((0, 0, z))) for z in (0, .15, .30)], [.022, .020, .017], cr, 10, 4)
    for i in range(5):
        a = i / 5 * 2 * math.pi + .3; tube([tuple(M @ Vector((0, 0, .29))), tuple(M @ Vector((.04 * math.cos(a), .04 * math.sin(a), .345))), tuple(M @ Vector((.09 * math.cos(a), .09 * math.sin(a), .35)))], [.013, .012, .007], cr, 8, 4)
        b = a + .6; tube([tuple(M @ Vector((.02 * math.cos(b), .02 * math.sin(b), .02))), tuple(M @ Vector((.12 * math.cos(b), .12 * math.sin(b), .14))), tuple(M @ Vector((.17 * math.cos(b), .17 * math.sin(b), .15)))], [.010, .013, .009], g, 8, 4)
    e = M @ Vector((0, 0, 0)); d = M.to_3x3() @ Vector((0, 0, 1)); stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, .02, .2), tuple(e - d * .12), tuple(e)], [RS, RS, RS, RS * .95, RS * .95, RS * 1.6]); ball(tuple(e - d * .01), .075, m_stem())

def lily(state, var=0):
    yaw, t = [(8, 60), (-22, 64), (34, 56)][var]; M = tilt(t, [18, -20, 6][var], yaw, [(-.05, -.02, .54), (.05, -.02, .54), (0, -.02, .54)][var]); random.seed(40 + var); ps = []
    for n, W, off, L in [(3, .150, 0, 1.06), (3, .205, .5, 1.02)]:
        for i in range(n): ps.append(place(spoon(L * random.uniform(.96, 1.04), W, 76, -66 + random.uniform(-14, 14), .16, .60, .30, .10, i * 2 + var, bend=1.9), (i + off) / n * 2 * math.pi, M, .035))
    f, c = pal("lily", "full"), pal("lily", "clear")
    for P, k in clear_half(ps, state == "half"): sheet("p", P, c if k else f)
    fil, an = waxy("f", [(0, (.70, .80, .60)), (1, (.86, .88, .86))]), waxy("a2", [(0, (.74, .34, .06)), (1, (.86, .46, .10))], rough=.5)
    for i in range(6):
        a = i / 6 * 2 * math.pi + .4; p = [M @ Vector((r * math.cos(a), r * math.sin(a), z)) for r, z in ((.03, .05), (.07, .40), (.18, .74))]; tube([tuple(q) for q in p], [.010, .009, .006], fil, 8, 5); d = np.array([-math.sin(a), math.cos(a), .2]) * .05; q = np.array(p[2]); w = np.array(M.to_3x3() @ Vector(d)); tube([tuple(q - w), tuple(q), tuple(q + w)], [.011, .017, .011], an, 8, 4)
    tube([tuple(M @ Vector((0, 0, z))) for z in (.05, .45, .84)], [.015, .013, .011], fil, 8, 5); ball(tuple(M @ Vector((0, 0, .85))), .026, waxy("st", [(0, (.42, .30, .60)), (1, (.42, .30, .60))]))
    e = M @ Vector((0, 0, 0)); d = M.to_3x3() @ Vector((0, 0, 1)); stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, .02, .2), tuple(e - d * .10), tuple(e + d * .02)], [RS, RS, RS, RS * .95, RS * .95, RS * 1.5])

OPEN = {"iris": iris, "calla": calla, "bell": bell, "lily": lily}
MAT = None
def shut(state, M, limp=0, seed=1):
    """the flower closed (a bud), or closed and limp when it hangs or has fallen; M puts its base and axis"""
    global MAT
    random.seed(seed)
    if KIND == "calla":
        m = calla_mat(state)
        if limp: spathe(.60, 76, 44, M, m, tip=.42, low=.26, A=1.22, bend=2.2, wav=.04)
        else: spathe(.80, 54, 124, M, m, tip=.16, low=.06, A=1.45, bend=1.0, roll=.16)
        return
    MAT = m = pal("standard", state) if state != "clear" else pal("", "clear")
    if KIND == "iris":
        if not limp: iris_shut(state, M)
        else:
            for n, L, W, e0, e1, off in [(3, .74, .24, 42, 92, 0), (3, .66, .22, 62, 98, .5)]:
                for i in range(n): sheet("p", place(spoon(L * random.uniform(.84, 1.08), W, e0, e1 + random.uniform(-16, 10), .34, .62, -.06, .20, i * 2), (i + off) / n * 2 * math.pi, M, .03), m)
    elif KIND == "bell":
        if limp: bell_lobes(.66, 30, 104, M, m, pt=.34, bend=.55, jag=.05)
        else: bell_lobes(.66, 8, 176, M, m, pt=.10, bend=.95)      # the balloon it is named for
    else:
        for n, L, W, e0, e1, off in ([(3, .84, .14, 58, 84, 0), (3, .78, .17, 68, 92, .5)] if limp else [(3, .86, .125, 74, 97, 0), (3, .84, .115, 80, 96, .5)]):
            for i in range(n): sheet("p", place(spoon(L * random.uniform(.9, 1.05) if limp else L, W, e0, e1 + (random.uniform(-18, 14) if limp else 0), .55, .52, .10, .10 if limp else 0, i * 2), (i + off) / n * 2 * math.pi, M, .025), m)
def bud2():
    stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, 0, .2), (0, 0, .36)], [RS, RS, RS, RS * .95, RS]); 
    if KIND != "calla": ball((0, 0, .365), .066, m_stem(), (1, 1, .85))
    shut("clear", Matrix.Translation((0, 0, .34)))
def wilt2(var=0):
    k = [1, .86][var]; neck = [(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (.02, 0, .28), (.13 * k, 0, .52), (.34 * k, 0, .60), (.52 * k, 0, .47), (.57 * k, 0, .30)]; stalk(neck, [RS, RS, RS, RS * .95, RS * .9, RS * .85, RS * .88, RS * .95])
    if KIND != "calla": ball((.575 * k, 0, .305), .068, m_stem(), (1, 1, .80))
    shut("red", Matrix.Translation((.575 * k, 0, .30)) @ Matrix.Rotation(math.radians(180 - 9 + var * 16), 4, "Y") @ Matrix.Rotation(math.radians(70 + var * 50), 4, "Z"), 1, 9 + var)
def fallen2(clear=False):
    z0 = .37 if KIND in ("iris", "smoke", *SPEC) else .27; M = Matrix.Translation((-.20, 0, z0)) @ Matrix.Rotation(math.radians(96), 4, "Y") @ Matrix.Rotation(math.radians(200), 4, "Z"); shut("clear" if clear else "red", M, 1, 12)
    if KIND != "calla": ball((-.20, 0, z0), .066, m_stem(), (.8, 1, 1))
    tube([(-.18, 0, z0), (-.30, 0, z0 + .01), (-.42, 0, z0 - .07), (-.50, 0, .06)], [RS * .95] * 4, m_stem())

# ---------- flowers known for their colour. A sound petal has the flower's colour, a spoilt one is dry: half the petals of
# a flawed flower, all of a failed one, whose head hangs as well. Red is left to the leaf that gave the answer away.
TONES = {
    "apricot": [(0, (.82, .66, .16)), (.16, (.94, .60, .20)), (.55, (.93, .43, .20)), (1, (.98, .70, .48))],
    "coral": [(0, (.86, .64, .20)), (.16, (.94, .50, .30)), (.55, (.90, .27, .26)), (1, (.97, .60, .54))],
    "cream": [(0, (.80, .72, .16)), (.16, (.92, .80, .42)), (.55, (.94, .86, .68)), (1, (.98, .95, .88))],
    "butter": [(0, (.76, .62, .10)), (.16, (.93, .66, .12)), (.55, (.96, .74, .23)), (1, (.985, .89, .58))],
    "white": [(0, (.24, .18, .46)), (.10, (.42, .36, .62)), (.24, (.89, .87, .90)), (.6, (.97, .955, .935)), (1, (.99, .98, .965))],
    "blush": [(0, (.86, .20, .18)), (.28, (.91, .27, .24)), (.66, (.95, .52, .45)), (1, (.995, .88, .83))],
    "champagne": [(0, (.80, .52, .28)), (.35, (.88, .60, .40)), (1, (.96, .80, .64))],
    "plum": [(0, (.86, .70, .38)), (.16, (.88, .54, .10)), (.27, (.84, .66, .60)), (.38, (.26, .035, .13)), (1, (.075, .008, .050))],
    "dry": [(0, (.10, .035, .04)), (.35, (.20, .055, .065)), (.75, (.31, .115, .11)), (1, (.46, .25, .21))],
    "shut": [(0, (.40, .50, .34)), (.35, (.70, .76, .62)), (1, (.92, .93, .88))]}
VEIN = {"apricot": (.72, .20, .05), "coral": (.62, .07, .09), "cream": (.84, .70, .42), "butter": (.82, .46, .04), "white": (.74, .70, .74), "blush": (.84, .25, .24), "champagne": (.66, .36, .24), "plum": (.05, .004, .03), "dry": (.09, .025, .03), "shut": (.56, .64, .50)}
def tone(n, nv=9, vk=.26, **k): return waxy("t", TONES[n], nv, .40 if n == "dry" else vk, .56, vcol=VEIN[n], bump=.010 if n == "dry" else k.pop("bump", .006), **k)
SPEC = {   # colours of the open flower by kind of plant; rings of petals: count, length, half angle, rise at the foot, rise at the rim, turn, cup
    "island": dict(tones=["apricot", "cream", "coral", "butter"], rings=[(3, .86, 64, 16, 6, 0, .08), (3, .76, 60, 40, 26, .5, .12)], ruf=.085, crimp=.0070, claw=.74, st=(80, .05, .22, .20), heart=((.44, .56, .26), .060, 1.2)),
    "anemone": dict(tones=["white"], rings=[(5, .84, 43, 12, 6, 0, .10), (5, .74, 42, 32, 22, .5, .14)], ruf=.030, crimp=.0016, claw=.46, st=(84, .09, .27, .13), heart=((.018, .016, .060), .105, .85)),
    "peony": dict(tones=["blush"], rings=[(5, .86, 50, 14, 34, 0, .16), (6, .80, 46, 38, 74, .3, .20), (6, .70, 42, 56, 96, .7, .22), (7, .56, 34, 62, 104, .2, .24), (5, .42, 32, 70, 104, .6, .24)], ruf=.050, crimp=.0030, claw=.50, st=(46, .04, .12, .30), heart=((.70, .62, .30), .05, 1.4))}
def open2(state, var=0):
    p = SPEC[KIND]; yaw, t, roll = [(0, 50, 0), (-20, 56, 23), (22, 46, 41), (8, 58, 70)][var % 4]; M = tilt(t if KIND != "peony" else t + 4, -yaw, roll, [(0, -.05, .66), (.05, -.05, .64), (-.05, -.05, .67), (.02, -.05, .64)][var % 4]); random.seed(50 + var)
    good, dry = tone(p["tones"][var % len(p["tones"])]), tone("dry"); ps = []
    for n, L, A, e0, e1, off, cup in p["rings"]:
        for i in range(n):
            a = (i + off) / n * 2 * math.pi + random.uniform(-.09, .09)
            ps.append(place(petal(L * random.uniform(.94, 1.05), math.radians(A), e0 + random.uniform(-4, 4), e1 + random.uniform(-10, 6), cup, p["ruf"], 1.7 + .5 * (i % 3), i * 1.7 + var, p["crimp"], claw=p["claw"], notch=.05 * (i % 2)), a, M, .03))
    for P, c in clear_half(ps, state == "half"): sheet("p", P, dry if c else good)
    th = np.linspace(0, 2 * math.pi, 28, endpoint=False); cup = [[tuple(M @ Vector((q * math.cos(b), q * math.sin(b), z))) for b in th] for q in np.linspace(.004, (.17 if KIND in ("island", "shirley") else .34) if state != "half" else .20, 12) for z in (q * math.tan(math.radians(p["rings"][0][3] - 1)) - .012,)]
    n0 = p["tones"][var % len(p["tones"])]; TONES["_"] = [(min(1, x / .42), c) for x, c in TONES[n0] if x < .42] + [(1, TONES[n0][-2][1])]; VEIN["_"] = VEIN[n0]; sheet("cup", cup, tone("_", 0), True)      # where the petals join: their own colour, so no daylight and no patch shows between them
    n, r0, r1, h = p["st"]; dark = KIND == "anemone"
    stamens(M, n, r0, r1, h, waxy("f", [(0, (.10, .09, .28)), (1, (.05, .05, .18))]) if dark else waxy("f", [(0, (.80, .78, .44)), (1, (.90, .84, .56))]), waxy("an", [(0, (.012, .012, .050)), (1, (.03, .03, .10))], rough=.35) if dark else GOLD(), tr=.0165)
    c, q, sz = p["heart"]; ball(tuple(M @ Vector((0, 0, .06))), q, waxy("pi", [(0, c), (1, c)], rough=.3), (1, 1, sz))
    e = M @ Vector((0, 0, -.02)); d = M.to_3x3() @ Vector((0, 0, 1)); b = e - d * .16
    stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (0, .02, .25), tuple(b), tuple(e)], [RS, RS, RS, RS * .95, RS * .95, RS * 1.1])
def shut3(state, M, limp=0, seed=1):
    random.seed(seed); m = tone("dry" if state == "red" else "shut"); full = {"peony": 1.0}.get(KIND, 0)
    if limp: rings = [(3, .72, 70, 22, 88, 0, 0), (3, .66, 64, 34, 96, .5, 0)] if not full else [(4, .70, 60, 14, 92, 0, 0), (4, .66, 56, 26, 96, .5, 0), (3, .58, 50, 40, 98, .2, 0)]
    else: rings = [(3, .58, 72, 22, 132, .1, 0), (2, .54, 86, 30, 134, .6, 0)] if not full else [(4, .52, 66, 4, 162, .1, 0), (3, .48, 76, 10, 160, .6, 0)]
    for n, L, A, e0, e1, off, cup in rings:
        for i in range(n): sheet("p", place(petal(L * (random.uniform(.84, 1.08) if limp else 1), math.radians(A), e0, e1 + (random.uniform(-14, 8) if limp else 0), cup, .050 if limp else .01, 1.9, i * 2 + seed, .0085 if limp else .002, claw=.72, bend=.5 if limp else .85), (i + off) / n * 2 * math.pi, M, .02), m)
def smoke(state, var=0): return iris(state, var)
_pal, _shut = pal, shut
def pal(what, state):
    if KIND != "smoke": return _pal(what, state)
    return tone("dry" if state in ("clear", "red") else "plum" if what == "fall" else "champagne", 7, .34)
def shut(state, M, limp=0, seed=1):
    global KIND
    if KIND in SPEC: return shut3(state, M, limp, seed)
    if KIND != "smoke": return _shut(state, M, limp, seed)
    keep = _pal; g = globals(); g["pal"] = lambda w, st: tone("dry" if st == "red" else "shut", 7); KIND = "iris"
    try: _shut(state, M, limp, seed)
    finally: KIND = "smoke"; g["pal"] = pal_smoke
pal_smoke = pal
NV["smoke"] = 7
for k in SPEC: OPEN[k] = open2
OPEN["smoke"] = smoke
if KIND != "poppy": bud = bud2; wilt = wilt2; fallen = fallen2; bloom = lambda half_=False, var=0: OPEN[KIND]("half" if half_ else "full", var)

# ---------- leaves and stems that belong to the flower. A corn poppy (Papaver rhoeas; the pale Shirley kinds) has cut, toothed
# leaves by turns up a bristly stem; a peony has leaves of many lance-shaped leaflets on a smooth stem with some red in it.
LEAVES = {"shirley": [(0, (.15, .235, .125)), (.4, (.215, .335, .185)), (1, (.33, .455, .27))], "peony": [(0, (.095, .185, .085)), (.5, (.125, .245, .11)), (1, (.20, .335, .16))]}
def m_blade(red, clear=False):
    if clear: return waxy("l", [(0, (.62, .68, .70)), (1, (.80, .84, .86))], 0, trans=.5)
    if red: return waxy("l", [(0, (.34, .055, .055)), (.4, (.58, .065, .07)), (1, (.74, .14, .11))], 0, trans=.5, rough=.3)
    return waxy("l", LEAVES[KIND], 0, trans=.42 if KIND == "shirley" else .34, rough=.42 if KIND == "shirley" else .24, gloss=1.36 if KIND == "shirley" else 1.5)
def m_rib(red, clear=False):
    if clear: return m_blade(False, True)
    if red: return waxy("rb", [(0, (.46, .08, .08)), (1, (.74, .22, .18))], 0, trans=.4)
    return waxy("rb", [(0, (.33, .42, .24)), (1, (.40, .52, .32))] if KIND == "shirley" else [(0, (.33, .25, .15)), (.5, (.27, .35, .17)), (1, (.30, .42, .22))], 0, trans=.4)
unit = lambda x: x / (np.linalg.norm(x) + 1e-9)
def blade(p, d, s, L, W, m, rib, teeth=0, amp=.5, curl=0., sweep=0., cup=.25, foot=.5, wide=.42, side=0, wav=.0, ph=0., q=None):
    """one pointed blade from p along d; s is the way across it. teeth on each edge point forward; curl bends it back, sweep to the side"""
    d, s = unit(d), unit(s - d * np.dot(s, unit(d))); q = unit(np.cross(d, s)) if q is None else q; nu = 22 + 12 * teeth; t = np.linspace(0, 1, nu); k = math.log(.5) / math.log(wide)
    w = W * (np.sin(math.pi * t ** k) ** .9 + foot * (1 - t) ** 2); w[-1] = .0008; f = ((t * (teeth + .35)) % 1) * np.clip((1 - t) / .30, 0, 1) if teeth else t * 0; w = w * (1 - amp * .5 + amp * f) if teeth else w
    C = p + np.outer(t * L, d) + np.outer(sweep * L * t ** 2, s) + np.outer(curl * L * t ** 2, q); vs = np.linspace(-1, 1, 13); P = np.zeros((nu, 13, 3)); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); A = np.cross(np.cross(T, s[None]), T); A /= np.linalg.norm(A, axis=1, keepdims=True); B = np.cross(T, A)
    for j, v in enumerate(vs):
        P[:, j] = C + A * (v * w)[:, None] + B * (cup * w * v * v + wav * W * np.sin(t * 9 + v * 2.2 + ph) * abs(v))[:, None] + T * (abs(v) ** 2 * f * L / (teeth + 1) * .55 if teeth else 0 * t)[:, None]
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
    pairs = [1, 3, 5, 6][level]; big = [.34, .34, .31, .27][level]; i0 = at(.66); w = .007 + .012 * L
    P = np.stack([C + S * (v * (w * (1 - us ** 3 * .6) + .004))[:, None] for v in np.linspace(-1, 1, 7)], 1) * F; sheet("r", P[:at(.80)], m); tube((C * F)[::8], np.linspace(.013 if level else .009, .004, len(C[::8])), rb, 10, 3)
    b(C[i0], C[-1] - C[i0], S[i0], np.linalg.norm(C[-1] - C[i0]), .062 * L, m, rb, teeth=[1, 2, 3, 3][level], amp=.62, foot=.25, wide=.44, curl=-.02)
    for i in range(pairs):
        u = .15 + .53 * (i / max(1, pairs - 1)) ** .92 if pairs > 1 else .40
        for e in (1, -1):
            v = min(.72, u + (.022 if e < 0 else 0) + random.uniform(-.008, .008)); j = at(v); prof = math.sin(math.pi * min(1, (v + .12) / 1.05) ** .85) ** .8; ln = L * big * prof * random.uniform(.90, 1.08) * (1 if e > 0 else .94); ph = math.radians((58 - 22 * v) + random.uniform(-5, 5))
            b(C[j], T[j] * math.cos(ph) + S[j] * e * math.sin(ph), T[j], ln, ln * .122, m, rb, teeth=2 if ln < .22 else 3, amp=.66, foot=.75, wide=.44, curl=random.uniform(-.10, .06) * e, sweep=.13, cup=.3, wav=.12, ph=i)
    if not clear: bristles([tuple(x) for x in (C * F)[::6]], .010, int(16 + 26 * L), .040, 5 + level, tm=rb)
def leaf_lance(side, level, red, clear, var):
    random.seed(level * 5 + var * 3 + 2); L, us, C, T, S = axis(level, var, [40, 22, 30] if not var else [34, 30, 8]); F = np.array([side, 1, 1.]); m, rb = m_blade(red, clear), m_rib(red, clear); at = lambda u: min(79, int(u * 79)); down = np.array([0, 0, -1.])
    def leaflet(p, d, s, ln, k=1.0): return blade(p * F, d * F, s * F, ln, ln * .150 * k, m, rb, foot=.12, wide=.46, curl=random.uniform(-.07, .03), sweep=random.uniform(-.05, .05), cup=.34, side=[0, 7, 8, 8][level] if not clear else 0, wav=.10, ph=ln * 30)
    way = lambda j, g: T[j] * math.cos(math.radians(g)) + S[j] * math.sin(math.radians(g))
    def end(u): j = at(u); leaflet(C[j], C[-1] - C[j], S[j], np.linalg.norm(C[-1] - C[j]))
    stop = [.22, .40, .52, .60][level]; tube((C * F)[:at(stop) + 1][::max(1, at(stop) // 6)] if level else [C[0] * F, C[at(.12)] * F, C[at(.24)] * F], [.017, .016, .015, .014, .013, .012, .012, .011][: len((C)[:at(stop) + 1][::max(1, at(stop) // 6)])] if level else [.012, .011, .010], rb, 10, 4); end(stop - .02)
    if level == 1:
        for e, g in ((1, 44), (-1, 40)): j = at(.37); leaflet(C[j], way(j, e * g), T[j], L * .50 * random.uniform(.94, 1.04))
    if level >= 2:
        j = at(stop - .02)
        for e, g in ((1, 40), (-1, 37)): leaflet(C[j], way(j, e * g), T[j], L * (.36 if level == 2 else .30) * random.uniform(.94, 1.05))
        j = at(.27 if level == 3 else .24)
        for e, g in ((1, 50), (-1, 46)):
            d = unit(way(j, e * g)); a = C[j] + d * L * .12 + down * L * .004; tube([C[j] * F, (C[j] + d * L * .06 + T[j] * .004) * F, a * F], [.012, .010, .009], rb, 8, 4); d2 = unit(d + T[j] * .20); s2 = unit(np.cross(np.cross(T[j], S[j]), d2)); leaflet(a, d2, s2, L * (.35 if level == 2 else .30))
            for f in ((1, -1) if level == 3 else (-e,)): leaflet(a, d2 * math.cos(math.radians(46)) + s2 * f * math.sin(math.radians(46)), s2, L * (.25 if level == 2 else .215) * random.uniform(.94, 1.05))
def bristles(pts, r, n, h, seed=1, tm=None, wrap=False):
    """the stiff hairs that stand straight off a poppy's stem; with wrap they join end to end, for the tile the stem is laid from"""
    if KIND != "shirley": return
    random.seed(seed); P = np.array(pts, float); m = tm or waxy("h", [(0, (.42, .46, .30)), (1, (.74, .72, .58))], 0, trans=.6, rough=.5); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)])
    for i in range(n):
        x = (i + random.random()) / n * cum[-1]; k = min(len(seg) - 1, int(np.searchsorted(cum, x, "right") - 1)); c = P[k] + (P[k + 1] - P[k]) * ((x - cum[k]) / seg[k]); t = unit(P[k + 1] - P[k]); a = random.uniform(0, 2 * math.pi); u = unit(np.cross(t, [0, 1, .001])); v = np.cross(t, u); o = u * math.cos(a) + v * math.sin(a); ln = h * random.uniform(.6, 1.15)
        for z in ((-1, 0, 1) if wrap else (0,)): q = c + np.array([0, 0, z]); tube([q + o * r * .8, q + o * (r + ln * .55) + t * ln * random.uniform(-.05, .10), q + o * (r + ln) + t * ln * random.uniform(-.1, .2)] if not wrap else [q + o * r * .8, q + o * (r + ln * .55) + t * ln * .03, q + o * (r + ln) + t * ln * .10], [.0026, .0019, .0007], m, 5, 2)
if KIND in ("shirley", "peony"):
    leaf = lambda side, level, red=False, clear=False, var=0: (leaf_cut if KIND == "shirley" else leaf_lance)(side, level, red, clear, var)
    _stem, _stalk = stem_, stalk
    def stem_(): tube([(0, 0, -.6), (0, 0, 0), (0, 0, .5), (0, 0, 1), (0, 0, 1.6)], [RS] * 5, m_stem()); bristles([(0, 0, 0), (0, 0, .5), (0, 0, 1)], RS, 66, .055, 3, wrap=True)
    def stalk(pts, r=None): _stalk(pts, r); bristles([p for p in pts if p[2] >= -.21], RS, 46, .055, 8)

# ---------- the life of a flower tells the outcome: open, shedding (some petals gone, the others limp and brown at the rim), dry
# and hanging, or still shut. Colour is the plant's own and stays the same from open to shedding.
TONES.update({"rose": [(0, (.88, .70, .50)), (.16, (.96, .66, .58)), (.55, (.93, .47, .50)), (1, (.985, .78, .77))], "ivory": [(0, (.80, .74, .36)), (.16, (.93, .85, .66)), (.55, (.955, .905, .84)), (1, (.99, .97, .94))], "dry": [(0, (.13, .06, .045)), (.35, (.25, .115, .085)), (.75, (.37, .195, .145)), (1, (.52, .33, .25))]}); VEIN.update({"rose": (.80, .22, .30), "ivory": (.84, .72, .56), "dry": (.12, .05, .035)})
SPEC["shirley"] = {**SPEC["island"], "tones": ["apricot", "ivory", "coral", "rose"]}
def faded(n):
    mix = lambda a, b, f: tuple(x + (y - x) * f for x, y in zip(a, b)); S = TONES[n]; tan = (.66, .46, .32)
    TONES["f" + n] = [(S[0][0], mix(S[0][1], tan, .3)), (.30, mix(S[1][1], tan, .22)), (.62, mix(S[2][1], tan, .22)), (.86, mix(S[3][1], tan, .52)), (.95, (.62, .40, .25)), (1, (.36, .20, .12))]; VEIN["f" + n] = mix(VEIN[n], (.40, .20, .10), .4); return tone("f" + n, vk=.55, bump=.013)
def shed(var=0):
    p = SPEC[KIND]; peony = KIND == "peony"; yaw, t, roll = [(-6, 63, 10), (-24, 66, 40), (20, 60, 75), (6, 68, 100)][var % 4]; at = [(.03, -.06, .60), (.09, -.06, .57), (-.08, -.06, .60), (.05, -.06, .56)][var % 4]; M = tilt(t, -yaw, roll, at); random.seed(70 + var); n0 = p["tones"][var % len(p["tones"])]; m = faded(n0); ps = []
    R3 = np.array(M.to_3x3())
    for ri, (n, L, A, e0, e1, off, cup) in enumerate(p["rings"]):
        for i in range(n):
            a = (i + off) / n * 2 * math.pi + random.uniform(-.12, .12); x = float((R3 @ np.array([math.cos(a), math.sin(a), 0]))[0]); limp = 1 - ri / len(p["rings"]) * (.9 if peony else .35)
            ps.append((x * (1 if var % 2 == 0 else -1), place(petal(L * random.uniform(.88, 1.0), math.radians(A * .92), e0 - 6 * limp, e1 - 62 * limp + random.uniform(-16, 8), cup, p["ruf"] * 1.3, 1.9 + .5 * (i % 3), i * 1.7 + var, max(.006, p["crimp"] * 1.7), claw=p["claw"], notch=.10 * (i % 2), bend=1.5), a, M, .03), ri))
    if peony: cut = sorted((q[0] for q in ps if q[2] < 2), reverse=True)[6]; ps = [q for q in ps if q[2] >= 2 or q[0] < cut]; cut = sorted((q[0] for q in ps if q[2] == 2), reverse=True)[2]; ps = [q for q in ps if q[2] != 2 or q[0] < cut]
    else: ps = sorted(ps, key=lambda q: q[0])[:3]
    for _, P, _r in ps: sheet("p", P, m)
    n, r0, r1, h = p["st"]; stamens(M, int(n * .7), r0, r1 * 1.05, h * .92, waxy("f", [(0, (.62, .56, .32)), (1, (.72, .60, .38))]), waxy("an", [(0, (.46, .27, .10)), (1, (.60, .37, .15))], rough=.6), tr=.0150)
    c, q, sz = p["heart"]; pod = waxy("pi", [(0, (.34, .45, .22)), (1, (.46, .56, .32))], rough=.35)
    if not peony:
        ball(tuple(M @ Vector((0, 0, .10))), .082, pod, (1, 1, 1.25)); o = M @ Vector((0, 0, .205)); d = M.to_3x3() @ Vector((0, 0, .022)); tube([tuple(o - d), tuple(o)], [.060, .080], pod, 20, 4)      # the seed pod with its flat lid, there once the petals go
        for i in range(9): a = i / 9 * 2 * math.pi; tube([tuple(M @ Vector((0, 0, .212))), tuple(M @ Vector((.072 * math.cos(a), .072 * math.sin(a), .208)))], [.006, .005], waxy("ry", [(0, (.42, .24, .20)), (1, (.42, .24, .20))]), 6, 3)
    ball(tuple(M @ Vector((0, 0, .0))), .062 if not peony else .10, m_stem(), (1, 1, .7))
    e = M @ Vector((0, 0, -.02)); d = M.to_3x3() @ Vector((0, 0, 1)); b = e - d * .16; stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (at[0] * .1, .02, .24), tuple(b), tuple(e)], [RS, RS, RS, RS * .95, RS * .92, RS * 1.05])
def dropped(var=0):
    """the petals that fell, lying on the ground"""
    p = SPEC[KIND]; m = faded(p["tones"][var % len(p["tones"])]); random.seed(90 + var)
    for k, (x, y, tw, lie, L) in enumerate(((-.34, .10, 205, 20, .46), (.33, -.05, -32, 24, .52)) if var % 2 == 0 else ((.36, .10, -28, 20, .46), (-.30, -.05, 212, 24, .52))):
        P = petal(L, math.radians(54), -6, 26 + random.uniform(-6, 8), .20, .045, 2, var + k * 2, .006, claw=.40, bend=1.4); P[..., 0] -= L * .45; M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(lie), 4, "X") @ Matrix.Rotation(math.radians(tw + random.uniform(-10, 10)), 4, "Z"); Q = P @ np.array(M.to_3x3()).T + np.array(M.translation); Q[..., 2] -= Q[..., 2].min() - .004; sheet("p", Q, m)
if KIND in ("shirley", "peony"):
    OPEN[KIND] = open2; _bloom = bloom
    def bloom(half_=False, var=0): shed(var) if half_ else open2("full", var)
    _bud = bud
    def bud():
        if KIND != "shirley": return _bud()
        stalk([(0, 0, -.5), (0, 0, -.2), (0, 0, 0), (.004, 0, .2), (0, 0, .40)], [RS, RS, RS, RS * .92, RS * .95]); g = waxy("se", [(0, (.24, .33, .18)), (.6, (.30, .40, .23)), (1, (.40, .50, .32))], 5, .3, .3, rough=.4, vcol=(.18, .26, .13)); pk = tone("rose")
        for i in range(2): sheet("p", place(spoon(.42, .150, 74, 104, .9, .46, -.25, bend=1.0), i * math.pi + .2, Matrix.Translation((0, 0, .40)), .014), pk)
        for i in range(2): sheet("s", place(spoon(.47, .225, 44, 129, .62, .47, -.10, bend=.9), i * math.pi + .22, Matrix.Translation((0, 0, .385)), .022), g)
        bristles([(0, 0, .50), (0, 0, .60), (0, 0, .69)], .100, 34, .085, 4)
NH = 4 if KIND in ("island", "shirley") else 3; NF = {"shirley": 4, "peony": 3}.get(KIND, 2)
PARTS = {"fallen": (lambda: fallen(), (-.62, -.10, .72, .80)), "fallenbud": (lambda: fallen(True), (-.62, -.10, .72, .80)), "stem": (stem_, (-.10, 0, .10, 1)), "bud": (bud, (-.40, -.2, .40, 1.15)),
         "fail": (lambda: wilt(0), (-.30, -.52, 1.05, .80)), "fail2": (lambda: wilt(1), (-.30, -.52, 1.05, .80))}
for i in range(NH): PARTS["good" + ("" if not i else str(i + 1))] = ((lambda v=i: bloom(False, v)), (-1.0, -.2, 1.0, 1.55))
for i in range(NF): PARTS["flawed" + ("" if not i else str(i + 1))] = ((lambda v=i: bloom(True, v)), (-1.0, -.2, 1.0, 1.55))
for lv in range(4):
    w, h, y0 = [.36, .66, .98, 1.40][lv], [.32, .56, .84, 1.18][lv], -.14
    if KIND in ("shirley", "peony"): w, h, y0 = [.40, .74, 1.08, 1.54][lv], [.38, .72, 1.02, 1.36][lv], [-.14, -.18, -.22, -.30][lv]
    for sd, nm in ((1, "r"), (-1, "l")):
        fr = (-.08, y0, w, h) if sd > 0 else (-w, y0, .08, h)
        for var in (0, 1): PARTS[f"leaf{lv}{nm}" + ("b" if var else "")] = ((lambda s=sd, v=lv, q=var: leaf(s, v, False, False, q)), fr)
        PARTS[f"leak{lv}{nm}"] = ((lambda s=sd, v=lv: leaf(s, v, True)), fr)
if KIND in ("shirley", "peony"):
    for i in range(NF): PARTS["dropped" + ("" if not i else str(i + 1))] = ((lambda v=i: dropped(v)), (-.62, -.04, .62, .42))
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
