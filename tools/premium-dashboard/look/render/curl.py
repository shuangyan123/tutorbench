"""The lower right corner of a chapter's paper, curling up over the next one: at rest, and under the hand.
usage: python curl.py OUT_DIR SAMPLES                 renders curl-0.png and curl-1.png   (in use: 128; needs bpy)
       python curl.py OUT_DIR sheet LOOK_DIR          turns them into look/curl-0.webp, -1   (needs pillow)
The picture holds the rolled back of the paper and the shadows it throws, nothing of the flat paper: the page itself is the paper.
Its lower right corner is the page's own. One unit is a thousand pixels of the picture at twice the page's size."""
import math, os, sys
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); W, H = 1.20, .76
STATES = ((.98, .56, .085), (1.10, .64, .098))      # how far the fold runs from the corner, along the foot and up the side; the roll's radius
def render(spp):
    import bpy
    import numpy as np
    from mathutils import Vector
    for i, (a, b, R) in enumerate(STATES):
        bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
        s.render.engine = "CYCLES"; s.cycles.samples = spp; s.cycles.use_denoising = True; s.render.film_transparent = True; s.view_settings.view_transform = "Standard"
        n = np.array([b, -a]) / math.hypot(a, b); far = a * n[0] + 0      # the direction towards the corner, across the fold; the corner's distance from it
        u = np.array([-n[1], n[0]]); foot = np.array([W - a, 0.0]); D = float(np.dot(np.array([W, 0.0]) - foot, n))
        # the turned part of the sheet as a grid over the triangle foot – corner – side, laid round a roll that loosens towards the tip
        L = math.hypot(a, b); q, r = 150, 220; v, f = [], []
        for k in range(q + 1):
            d = D * k / q; lo, hi = L * (d / D) * (a * a) / (a * a + b * b), L * (1 - (d / D) * (b * b) / (a * a + b * b))
            for j in range(r + 1):
                e = lo + (hi - lo) * j / r; loose = R * (1 + .30 * d / D); t = d / loose
                if t < math.pi * .94: x, z = loose * math.sin(t), loose * (1 - math.cos(t))
                else: m = d - loose * math.pi * .94; x, z = loose * math.sin(math.pi * .94) - m * math.cos(math.pi * .06), loose * (1 - math.cos(math.pi * .94)) + m * .10
                p = foot + u * e + n * x; v.append((float(p[0]), float(p[1]), z + .001))
        for k in range(q):
            for j in range(r): f.append((k * (r + 1) + j, k * (r + 1) + j + 1, (k + 1) * (r + 1) + j + 1, (k + 1) * (r + 1) + j))
        me = bpy.data.meshes.new("curl"); me.from_pydata(v, [], f); o = bpy.data.objects.new("curl", me); s.collection.objects.link(o)
        for p in me.polygons: p.use_smooth = True
        m = bpy.data.materials.new("paper"); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes["Principled BSDF"]; bs.inputs["Base Color"].default_value = (.90, .905, .94, 1); bs.inputs["Roughness"].default_value = .55; bs.inputs["Specular IOR Level"].default_value = .25
        tr = nt.nodes.new("ShaderNodeBsdfTranslucent"); tr.inputs[0].default_value = (.92, .92, .97, 1); mx = nt.nodes.new("ShaderNodeMixShader"); mx.inputs[0].default_value = .22; nt.links.new(bs.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes["Material Output"].inputs[0]); me.materials.append(m)
        bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0)); g = bpy.context.object; g.is_shadow_catcher = True; w = bpy.data.materials.new("under"); w.use_nodes = True; w.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.9, .9, .92, 1); g.data.materials.append(w)
        wd = bpy.data.worlds.new("w"); s.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.86, .89, 1, 1); bg.inputs[1].default_value = .55
        def area(loc, size, power, tint):
            d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = power; d.color = tint; k = bpy.data.objects.new("a", d); s.collection.objects.link(k); k.location = loc; k.rotation_euler = (Vector((W * .6, H * .3, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        area((-1.3, 1.9, 2.3), .9, 62, (1, .975, .95))
        c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = W; k = bpy.data.objects.new("c", c); s.collection.objects.link(k); s.camera = k; k.location = (W / 2, H / 2, 4)
        s.render.resolution_x, s.render.resolution_y = round(W * 1000), round(H * 1000); s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.render.filepath = os.path.join(OUT, f"curl-{i}.png"); bpy.ops.render.render(write_still=True); print("done", i, flush=True)
def sheet(to):
    """The render's shadow is a neutral grey as dark as under a lamp: here it takes the site's blue ink, thinner, and runs out before the picture's edges."""
    import numpy as np
    from PIL import Image
    for i in range(len(STATES)):
        p = np.asarray(Image.open(f"{OUT}/curl-{i}.png").convert("RGBA")).astype("float32") / 255; a = p[..., 3]; lit = p[..., :3].max(-1)
        paper = np.clip((lit - .18) / .34, 0, 1) * (a > .02); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype("float32")
        edge = np.clip(y / 60, 0, 1) * np.clip(x / 60, 0, 1); shade = a * .56 * edge * (a > .012)
        out = np.dstack([p[..., :3] * paper[..., None] + np.array([.20, .235, .42], "float32") * (1 - paper[..., None]), a * paper + shade * (1 - paper)])
        f = os.path.join(to, f"curl-{i}.webp"); Image.fromarray((out * 255 + .5).astype("uint8"), "RGBA").save(f, "WEBP", quality=88, alpha_quality=94, method=6); print(f, os.path.getsize(f) // 1024, "KB")
if __name__ == "__main__":
    if sys.argv[2] == "sheet": sheet(sys.argv[3])
    else: render(int(sys.argv[2]))
