"""What a branch outside the window lets fall on the paper of the overview: its shadow, in two depths that move apart in the page.
usage: python leaves.py OUT_DIR W H SAMPLES      (in use: 1000 562 64; needs bpy, numpy and Pillow)
Writes leaves-near.webp and leaves-far.webp: one dark tint, as strong at each point as the light that is missing there."""
import bpy, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix
from PIL import Image
OUT, W, H, SPP = sys.argv[1], *map(int, sys.argv[2:5])
os.makedirs(OUT, exist_ok=True)
WIDE = 2.0
def scene(depth, seed, twigs, size, spread):
    """white paper under a small sun, and `twigs` twigs `depth` metres above it: the farther, the softer their shadow"""
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; C = s.collection; random.seed(seed)
    s.render.engine = "CYCLES"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.max_bounces = 0; s.view_settings.view_transform = "Raw"
    s.render.resolution_x, s.render.resolution_y = W, H; s.render.image_settings.file_format = "OPEN_EXR"
    white = bpy.data.materials.new("w"); white.use_nodes = True; white.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.8, .8, .8, 1); white.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0
    def flat(pts, m, at=None):
        me = bpy.data.meshes.new("m"); me.from_pydata(pts, [], [list(range(len(pts)))]); me.materials.append(m); o = bpy.data.objects.new("o", me); C.objects.link(o)
        if at is not None: o.matrix_world = at; o.visible_camera = False
        return o
    flat([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], white)
    d = bpy.data.lights.new("sun", "SUN"); d.energy = 3; d.angle = math.radians(2.6); o = bpy.data.objects.new("sun", d); C.objects.link(o)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = WIDE; c = bpy.data.objects.new("c", cam); C.objects.link(c); c.location = (0, 0, 9); s.camera = c; cam.clip_end = 20
    for _ in range(twigs):
        x, y, a = random.uniform(-.95, 1.05) * spread, random.uniform(.30, .74), math.radians(random.uniform(204, 262)); n = random.randint(13, 21); p = Vector((x, y, 0))
        for k in range(n):       # narrow leaves by turns on a twig that hangs over more and more
            a += math.radians(random.uniform(-1, 5)); q = p + Vector((math.cos(a), math.sin(a), 0)) * size * .42; w = size * .028 * (1 - .7 * k / n); side = Vector((-math.sin(a), math.cos(a), 0)) * w; z = Vector((0, 0, depth + random.uniform(-.12, .12)))
            flat([tuple(p + side + z), tuple(q + side + z), tuple(q - side + z), tuple(p - side + z)], white).visible_camera = False
            ll = size * random.uniform(.75, 1.15) * (1 - .45 * k / n); b = [(ll * j / 9, .155 * ll * math.sin(math.pi * (j / 9) ** .82), 0) for j in range(10)]; pts = b + [(px, -py, 0) for px, py, _ in b[-2:0:-1]]
            turn = a + (1 if k % 2 else -1) * random.uniform(.35, .95); tip = Matrix.Rotation(random.uniform(-1.0, 1.0), 4, "X")
            flat(pts, white, Matrix.Translation(p + z) @ Matrix.Rotation(turn, 4, "Z") @ tip); p = q
    return s
for name, args in {"near": (1.0, 4, 9, .20, 1), "far": (2.6, 11, 12, .30, 1.1)}.items():
    s = scene(*args); s.render.filepath = os.path.join(OUT, name + ".exr"); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(s.render.filepath); im.colorspace_settings.name = "Non-Color"; px = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(px); v = px.reshape(H, W, 4)[::-1, :, 1]
    x, y = np.linspace(0, 1, W), np.linspace(0, 1, H)[:, None]; ease = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))      # it ends softly at both sides and below
    gone = np.clip(1 - v / np.percentile(v, 99.5), 0, 1) * ease(x / .16) * ease((1 - x) / .16) * ease((1 - y) / .30); out = np.zeros((H, W, 4), np.uint8); out[..., :3] = (52, 56, 96); out[..., 3] = np.round(gone * 255)
    Image.fromarray(out).save(os.path.join(OUT, f"leaves-{name}.webp"), quality=70, alpha_quality=100, method=6); print("done", name, float(gone.mean()))
