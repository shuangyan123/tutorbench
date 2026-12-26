"""Three double tulips in a glass, for the desk: the one flower here that carries no data (desk.py puts them in its vase).
usage: python tulip.py OUT.png PIXELS SAMPLES      a look at them by themselves (needs bpy and numpy)
A flower is about one unit tall, its foot at the origin, looking up; desk.py scales it."""
import math, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector
rise = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
COLOURS = {  # foot, body, the flame up the middle, the thin edge
    "blush": ((.60, .66, .38), (.87, .56, .53), (.70, .33, .40), (.96, .82, .77)),
    "shell": ((.70, .73, .47), (.93, .74, .66), (.83, .50, .49), (.98, .90, .85)),
    "bud": ((.36, .48, .22), (.72, .57, .44), (.40, .51, .26), (.90, .70, .63))}
def noise1(n, k, rng):
    """a soft random line of n values, about k waves long"""
    return np.interp(np.linspace(0, k, n), np.arange(k + 2), rng.standard_normal(k + 2))
def silk(name, colour, seed, nu=512, nv=384):
    """one tepal's colour as a picture: v runs across, u from the foot to the tip; veins run along it"""
    rng = np.random.default_rng(seed); u = np.linspace(0, 1, nu)[:, None]; v = np.linspace(-1, 1, nv)[None, :]
    foot, body, flame, edge = (np.array(c) for c in COLOURS[colour]); a = np.abs(v)
    wob = .06 * noise1(nv, 26, rng)[None, :] + .05 * noise1(nv, 70, rng)[None, :]
    mix = lambda x, y, k: x * (1 - k[..., None]) + y * k[..., None]
    c = mix(np.broadcast_to(foot, (nu, nv, 3)), body, rise(.03, .34, u + wob) * np.ones_like(v))
    c = mix(c, np.broadcast_to(flame, c.shape), .62 * np.exp(-(a / .42) ** 2) * rise(.10, .34, u + wob) * (1 - rise(.52, .97, u + wob * 1.6)))
    c = mix(c, np.broadcast_to(edge, c.shape), .85 * np.maximum(rise(.60, 1, a + wob * .8) * rise(.12, .5, u), .72 * rise(.80, 1.0, u + wob)))
    vein = noise1(nv, 120, rng)[None, :] * .022 + noise1(nv, 44, rng)[None, :] * .016
    c = np.clip(c * (1 + vein[..., None] * rise(0, .2, u)[..., None]), 0, 1)
    im = bpy.data.images.new(name, nv, nu); im.pixels.foreach_set(np.dstack([c, np.ones((nu, nv))]).astype("float32").ravel()); im.pack(); return im
def petal_skin(colour, seed):
    m = bpy.data.materials.new("tulip"); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .43; b.inputs["Specular IOR Level"].default_value = .32; b.inputs["Sheen Weight"].default_value = .22; b.inputs["Sheen Roughness"].default_value = .35
    i = t.nodes.new("ShaderNodeTexImage"); i.image = silk(f"silk{seed}", colour, seed); i.extension = "EXTEND"; t.links.new(i.outputs[0], b.inputs["Base Color"])
    x = t.nodes.new("ShaderNodeUVMap"); at = t.nodes.new("ShaderNodeMapping"); w = t.nodes.new("ShaderNodeTexNoise"); bu = t.nodes.new("ShaderNodeBump"); at.inputs["Scale"].default_value = (64, 2.2, 1); at.inputs["Location"].default_value = (seed, 0, 0); w.inputs["Scale"].default_value = 1; w.inputs["Detail"].default_value = 3
    bu.inputs["Strength"].default_value = .16; bu.inputs["Distance"].default_value = .0008; t.links.new(x.outputs[0], at.inputs[0]); t.links.new(at.outputs[0], w.inputs[0]); t.links.new(w.outputs[0], bu.inputs["Height"]); t.links.new(bu.outputs[0], b.inputs["Normal"])
    tr = t.nodes.new("ShaderNodeBsdfTranslucent"); t.links.new(i.outputs[0], tr.inputs[0]); mx = t.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = .40; t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes["Material Output"].inputs[0]); return m
def green(name, dark, light, trans=.25, stripes=0, bloom=.35):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = .50; b.inputs["Specular IOR Level"].default_value = .3; b.inputs["Sheen Weight"].default_value = bloom
    x = t.nodes.new("ShaderNodeUVMap"); w = t.nodes.new("ShaderNodeTexNoise"); s = t.nodes.new("ShaderNodeMapping"); s.inputs["Scale"].default_value = (stripes or 3, 1.2, 1); t.links.new(x.outputs[0], s.inputs[0]); t.links.new(s.outputs[0], w.inputs[0]); w.inputs["Scale"].default_value = 1
    r = t.nodes.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .30, .70; r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = (*dark, 1), (*light, 1); t.links.new(w.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs["Base Color"])
    w.inputs["Detail"].default_value = 4; bu = t.nodes.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = .22; bu.inputs["Distance"].default_value = .0006; t.links.new(w.outputs[0], bu.inputs["Height"]); t.links.new(bu.outputs[0], b.inputs["Normal"])
    tr = t.nodes.new("ShaderNodeBsdfTranslucent"); t.links.new(r.outputs[0], tr.inputs[0]); mx = t.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = trans; t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes["Material Output"].inputs[0]); return m
def surface(name, P, m):
    """a smooth sheet from a grid of points, with its place on the grid as UV"""
    nu, nv = P.shape[:2]; f = [(i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j) for i in range(nu - 1) for j in range(nv - 1)]
    me = bpy.data.meshes.new(name); me.from_pydata(P.reshape(-1, 3).tolist(), [], f); uv = me.uv_layers.new(name="UVMap"); me.polygons.foreach_set("use_smooth", [True] * len(f))
    at = np.array([l.vertex_index for l in me.loops]); uv.data.foreach_set("uv", np.dstack([(at % nv) / (nv - 1), (at // nv) / (nu - 1)]).ravel().astype("float32"))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); return o
def tepal(R, H, top, W, turn, colour, seed, flare=.0, lift=.0, lap=.030, wave=.012, nu=90, nv=61):
    """one tepal of a goblet: R how wide the cup is there, H how tall, `top` how wide it stands at the tip, W half its width"""
    rng = np.random.default_rng(seed); u = np.linspace(0, 1, nu)[:, None]; v = np.linspace(-1, 1, nv)[None, :]
    q = [(.05, 0), (R * 1.22, -.02 * H), (R * 1.10, .60 * H), (top, H)]; k = [(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3]
    r = sum(a * p[0] for a, p in zip(k, q)) + flare * rise(.72, 1, u) ** 1.6; z = sum(a * p[1] for a, p in zip(k, q)) - .30 * flare * rise(.80, 1, u) ** 2
    w = W * 1.62 * (u + .05) ** .50 * (1 - u) ** .56; w = np.minimum(w, 1.18 * r + .01)                    # a rounded blade that ends in a small point
    th = v * w / np.maximum(r, .12); ph = rng.uniform(0, 6.28, 3)
    r = r + lap * v * rise(.05, .4, u) + .020 * v ** 4 * rise(.45, 1, u) - .010 * np.exp(-(v / .05) ** 2) * rise(.1, .3, u) * (1 - rise(.8, 1, u))
    r = r + wave * (v ** 2) * u * (np.sin(7.5 * u + ph[0]) + .6 * np.sin(13 * u + ph[1] + 1.5 * v))
    z = z + .010 * np.sin(5 * v + ph[2]) * u ** 3 + lift - .035 * v ** 2 * rise(.2, .7, u) * (1 - rise(.85, 1, u))
    th = th + math.radians(turn); return surface("tepal", np.stack([r * np.cos(th), r * np.sin(th), z * np.ones_like(v)], -1), petal_skin(colour, seed))
def flower(kind=0):
    """0 the open one, its inner rounds to be seen; 1 a goblet just opening; 2 still shut"""
    made = []; add = lambda *a, **k: made.append(tepal(*a, **k)); g = (0, 1, 2)
    if kind == 0:
        for i in g: add(.47, .93, .56, .40, 12 + 120 * i, "blush", 11 + i, flare=.10, wave=.020)
        for i in g: add(.42, 1.0, .45, .39, 74 + 120 * i, "shell", 21 + i, flare=.05, wave=.018)
        for i in range(4): add(.34, .92 + .03 * (i % 2), .34, .30, 30 + 90 * i, "shell" if i % 2 else "blush", 31 + i, wave=.020, lift=.02)
        for i in range(4): add(.24, .80 + .04 * (i % 2), .22, .23, 70 + 90 * i, "blush" if i % 2 else "shell", 41 + i, wave=.018, lift=.03)
        for i in g: add(.14, .70, .10, .16, 10 + 120 * i, "blush", 51 + i, lift=.03)
    elif kind == 1:
        for i in g: add(.40, .98, .34, .38, 40 + 120 * i, "blush", 61 + i, flare=.045, wave=.012)
        for i in g: add(.355, 1.05, .27, .37, 100 + 120 * i, "shell", 71 + i, wave=.012)
        for i in range(4): add(.27, 1.0, .19, .27, 20 + 90 * i, "shell", 81 + i, lift=.02)
        for i in g: add(.16, .92, .10, .18, 60 + 120 * i, "blush", 91 + i, lift=.02)
    else:
        for i in g: add(.285, .96, .045, .335, 20 + 120 * i, "bud", 101 + i, wave=.004)
        for i in g: add(.255, 1.0, .035, .31, 80 + 120 * i, "blush", 111 + i, wave=.004)
    return made
def curve(points, radii, m, name="stalk"):
    """a smooth round stalk through the points"""
    c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = 1; c.bevel_resolution = 6; c.resolution_u = 24; c.use_fill_caps = True; s = c.splines.new("NURBS"); s.points.add(len(points) - 1); s.use_endpoint_u = True; s.order_u = 4
    for p, q, r in zip(s.points, points, radii): p.co = (*q, 1); p.radius = r
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); c.materials.append(m); return o
def leaf(points, side, width, m, seed=0, fold=.42, nu=110, nv=31):
    """a long smooth leaf along the points, `side` the way it lies across, folded a little along its middle"""
    P = [Vector(p) for p in points]; t = np.linspace(0, 1, nu); n = len(P) - 1; B = np.stack([math.comb(n, i) * t ** i * (1 - t) ** (n - i) for i in range(n + 1)], 1); C = B @ np.array([tuple(p) for p in P])
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; S = np.array(side, float)[None, :] - T * (T @ np.array(side, float))[:, None]; S /= np.linalg.norm(S, axis=1)[:, None]; N = np.cross(S, T)
    w = width * 1.75 * (t + .10) ** .50 * np.maximum(1 - t, 0) ** .72 * (.42 + .58 * rise(.12, .48, t)); v = np.linspace(-1, 1, nv); rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 2)
    f = fold * (1 - .55 * t)[:, None] * np.sqrt(v[None, :] ** 2 + .02) + (.16 * np.sin(5.5 * t + ph[0])[:, None] * v[None, :] + .10 * np.sin(9 * t + ph[1])[:, None] * v[None, :] ** 2) * t[:, None]
    return surface("leaf", C[:, None, :] + S[:, None, :] * (w[:, None] * v[None, :])[..., None] + N[:, None, :] * (w[:, None] * f)[..., None], m)
def bunch(at, U=.058):
    """the whole bunch in a glass that stands at `at` (its middle, on the desk) and is .155 tall: three flowers, their stalks, three leaves"""
    x, y = at; made = []; st, lf = green("tstalk", (.30, .43, .22), (.42, .55, .32), .2), green("tleaf", (.20, .33, .24), (.36, .48, .37), .34, 34)
    for kind, scale, head, lean, foot, mid in ((0, 1.02, (-.012, -.012, .236), (7, -9, 20), (.010, .006), (-.004, .000, .150)), (1, .90, (.074, .014, .212), (4, 27, 65), (-.013, .004), (.010, .002, .160)), (2, .70, (-.072, .016, .218), (-3, -24, 0), (.012, -.008), (-.010, .003, .160))):
        M = Matrix.Translation((x + head[0], y + head[1], head[2])) @ Matrix.Rotation(math.radians(lean[1]), 4, "Y") @ Matrix.Rotation(math.radians(lean[0]), 4, "X") @ Matrix.Rotation(math.radians(lean[2]), 4, "Z") @ Matrix.Scale(U * scale, 4)
        for o in flower(kind): o.matrix_world = M; made.append(o)
        end = M @ Vector((0, 0, .035)); below = M @ Vector((0, 0, -.62)); r = .0025 * (.82 if kind == 2 else 1)
        made.append(curve([(x + foot[0], y + foot[1], .010), (x + foot[0] * .5, y + foot[1] * .5, .070), (x + mid[0], y + mid[1], mid[2]), tuple(below), tuple(M @ Vector((0, 0, -.18))), tuple(end)], [r * .92] * 4 + [r, r * 1.25], st))
    for pts, side, w, sd in ((((.000, .000, .080), (-.002, .000, .150), (-.010, -.003, .215), (-.075, -.020, .245), (-.120, -.028, .180)), (.25, 1, .15), .0128, 1),
                             (((.002, .000, .080), (.006, .001, .150), (.018, .006, .205), (.060, .018, .262), (.080, .026, .305)), (.5, -1, -.1), .0115, 2),
                             (((.000, -.002, .085), (.002, -.003, .155), (.010, -.010, .208), (.066, -.040, .205), (.094, -.052, .140)), (.35, .9, .1), .0098, 3)):
        made.append(leaf([(x + a, y + b, c) for a, b, c in pts], side, w, lf, sd))
    return made
if __name__ == "__main__":
    out, px, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; bunch((0, 0))
    s.render.engine = "CYCLES"; s.cycles.samples = spp; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = px, px; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
    bpy.ops.mesh.primitive_plane_add(size=6); w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.74, .82, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .8
    l = bpy.data.lights.new("sun", "SUN"); l.energy = 5; l.angle = .02; o = bpy.data.objects.new("sun", l); s.collection.objects.link(o); o.rotation_euler = (math.radians(48), 0, math.radians(-150))
    c = bpy.data.cameras.new("c"); c.lens = 85; k = bpy.data.objects.new("c", c); s.collection.objects.link(k); s.camera = k; k.location = (.02, -.86, .62); k.rotation_euler = (Vector((-.01, 0, .195)) - k.location).to_track_quat("-Z", "Y").to_euler()
    s.render.filepath = out; bpy.ops.render.render(write_still=True)
