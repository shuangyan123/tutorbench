"""The way a simulated student goes before it may teach anything: stepping stones in raked sand. Two pictures of the same place, one
in shade and one in the sun; the page lets the sun lie on the step a batch has reached.
usage: python path.py OUT WIDTH SAMPLES [shade|sun]        then: python path.py OUT pack LOOK"""
import math, os, random, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
W, DEEP, TILT, OVER, TALL = 10.0, 3.6, 41, .4, .19   # the way's width, how deep the ground runs, how steeply the camera looks down, sand past each end, height by width
STEP = W / 3                                      # one big stone at the head of each third, small ones on the way to the next
BIG = [(-W / 2 + STEP * i + .66, .02, .47, .36) for i in range(3)]
SMALL = [(-W / 2 + STEP * i + .66 + d, y, r, r * .78) for i in range(3) for d, y, r in ((.86, -.13, .155), (1.36, .10, .185), (1.89, -.10, .165), (2.42, .09, .175)) if not (i == 2 and d > 2)]

def stone(S, x, y, rx, ry, seed, mat):
    """worn flat on top, wide at the foot, half in the sand"""
    a = np.linspace(0, 2 * math.pi, 160, endpoint=False); t = np.linspace(.0005, 1, 44) ** .9; T, A = np.meshgrid(t, a, indexing="ij")
    out = 1 + .16 * (S.fbm(np.cos(A) * 1.1 + 5, np.sin(A) * 1.1 + 5, seed, 3) - .5) * 2; e = np.abs(np.cos(A)) ** 2.5 + np.abs(np.sin(A)) ** 2.5; out = out / e ** .4 * .97
    high = min(rx, ry) * .34 * (1 - T ** 5.5) ** .62; X, Y = T * np.cos(A) * rx * out, T * np.sin(A) * ry * out
    high = high + .020 * rx / .47 * (S.fbm(X * 5 + 9, Y * 5 + 9, seed + 3, 4) - .5) * 2 * (1 - T ** 8) + .006 * (S.vn(X * 40 + 50, Y * 40 + 50, seed + 5) - .5) * (1 - T ** 8)
    S.sheet("stone", np.stack([X + x, Y + y, high - .012], -1), mat, True)

def build(S, sun):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = S.SPP; s.cycles.use_denoising = True
    s.cycles.max_bounces = 5; s.view_settings.view_transform = "Standard"; s.view_settings.look = "None"; s.view_settings.exposure = .36 if not sun else .18; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGB"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.74, .77, .92, 1) if not sun else (.62, .65, .80, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .92 if not sun else .70
    def light(kind, loc, power, col, size, aim=(0, 0, 0)):
        d = bpy.data.lights.new("l", kind); d.energy = power; d.color = col
        if kind == "SUN": d.angle = size
        else: d.shape = "RECTANGLE"; d.size, d.size_y = size
        o = bpy.data.objects.new("l", d); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (S.Vector(aim) - S.Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if sun: light("SUN", (-6, 2.6, 3.2), 3.7, (1, .92, .82), .030)
    else: light("AREA", (-7, 5, 5), 260, (.86, .90, 1), (6, 5))
    # sand, raked along the way; the lines part before each stone as water does
    nx, ny = 2800, 960; X, Y = np.meshgrid(np.linspace(-W / 2 - .7, W / 2 + .7, nx), np.linspace(-DEEP / 2 - .2, DEEP / 2 + .5, ny), indexing="ij"); turn = Y * 0
    near = Y * 0 + 9
    for x, y, rx, ry in BIG + SMALL:
        q = ((X - x) / (rx * 1.16)) ** 2 + ((Y - y) / (ry * 1.20)) ** 2; turn = turn + np.where(q > 1, 1 / q, 1) * (Y - y) ; near = np.minimum(near, np.sqrt(q))
    way = Y - turn * .92 + .03 * (S.fbm(X * .8 + 9, Y * 1.2 + 9, 5, 3) - .5); ridge = (.5 + .5 * np.cos(way / .074 * 2 * math.pi)) ** 1.25
    Z = .0205 * ridge * np.clip((near - 1.0) / .16, 0, 1) + .020 * (S.fbm(X * .7 + 20, Y * .9 + 20, 8, 3) - .5) + .0042 * (S.vn(X * 60 + 300, Y * 60 + 60, 12) - .5) - .012 * np.clip(1.10 - near, 0, .1) / .1
    k = S.N("sand"); n = k.n.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 210; n.inputs["Detail"].default_value = 5; k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], n.inputs["Vector"])
    a = k.bsdf("ShaderNodeBsdfDiffuse", k.ramp(n.outputs[0], [(.34, (.66, .655, .71)), (.62, (.86, .855, .885))])); k.bump(n.outputs[0], .006, a); S.sheet("sand", np.stack([X, Y, Z], -1), k.out(a))
    k = S.N("slate"); n = k.n.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 3.4; n.inputs["Detail"].default_value = 12; n.inputs["Roughness"].default_value = .68; k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], n.inputs["Vector"])
    g = k.n.new("ShaderNodeTexNoise"); g.inputs["Scale"].default_value = 130; g.inputs["Detail"].default_value = 3; k.l.new(k.n.new("ShaderNodeTexCoord").outputs["Object"], g.inputs["Vector"])
    a = k.bsdf("ShaderNodeBsdfDiffuse", k.ramp(k.math("ADD", k.math("MULTIPLY", n.outputs[0], .72), k.math("MULTIPLY", g.outputs[0], .28)), [(.33, (.105, .100, .130)), (.52, (.215, .205, .250)), (.70, (.40, .385, .43))])); k.bump(g.outputs[0], .010, a)
    slate = k.out(k.mix(.05, a, k.bsdf("ShaderNodeBsdfAnisotropic", (1, 1, 1), .45)))
    for i, q in enumerate(BIG + SMALL): stone(S, *q, 31 + i * 7, slate)
    random.seed(6)      # a few grains that jumped the rake
    for i in range(90): x, y, r = random.uniform(-W / 2, W / 2), random.uniform(-1.15, 1.15), random.uniform(.006, .014); S.ball((x, y, r * .8), r, slate, (1, .8, .7))
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; o = bpy.data.objects.new("c", cam); s.collection.objects.link(o); s.camera = o; t = math.radians(TILT); o.location = (0, -20 * math.cos(t), 20 * math.sin(t)); o.rotation_euler = (math.radians(90) - t, 0, 0); cam.ortho_scale = W + 2 * OVER

if __name__ == "__main__":
    out = sys.argv[1]
    if sys.argv[2] == "pack":
        from PIL import Image
        for n in ("shade", "sun"):
            a = np.asarray(Image.open(f"{out}/{n}.png").convert("RGB")); a = np.clip(255 * (1 - (1 - np.clip(a / 255 * (1.085, 1.075, 1.06), 0, 1.06) / 1.06) ** 1.12), 0, 255).astype(np.uint8) if n == "sun" else a; h, w = a.shape[:2]; y, x = np.linspace(-1, 1, h)[:, None], np.linspace(-1, 1, w)[None]; st = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1))
            # The sand has no edge: it is there round the stones and thins out into the paper with the way from them, unevenly.
            X, Y = x * (W / 2 + OVER), -y * (W / 2 + OVER) * h / w / math.sin(math.radians(TILT)); far = X * Y * 0 + 9
            for sx, sy, rx, ry in BIG + SMALL: far = np.minimum(far, np.hypot((X - sx) / rx, (Y - sy) / ry * .92) * (rx + ry) / 2 - (rx + ry) / 2)
            wave = sum(np.sin(X * a + Y * b + c) for a, b, c in ((1.9, 2.3, 1), (3.7, -1.9, 4), (.8, 4.1, 2), (5.3, 3.1, 5))) / 4
            m = (1 - st((far + .10 * wave - .02) / .74)) ** 1.25 * st((1 - np.abs(x)) / .05) * st((1 - np.abs(y)) / .12); Image.fromarray(np.dstack([a, (m * 255).astype(np.uint8)]), "RGBA").save(f"{sys.argv[3]}/path-{n}.webp", "WEBP", quality=84, alpha_quality=90, method=5)
    else:
        import bpy, specimen as S
        px, S.SPP = int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
        for n in sys.argv[4:] or ("shade", "sun"):
            build(S, n == "sun"); r = bpy.context.scene.render; r.resolution_x, r.resolution_y = px, round(px * TALL); r.filepath = f"{out}/{n}.png"; bpy.ops.render.render(write_still=True); print("done", n, flush=True)
