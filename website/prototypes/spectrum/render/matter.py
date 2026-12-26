"""What the covers' materials and light are made of: a short way to write node trees, and the few surfaces that more than
one picture needs. Lengths are in scene units; each script says what a unit is.
    m = Mat("rubber", Base_Color=(.86, .86, .85), Roughness=.5)
    m.set(Normal=m.bump(m.noise(300, 4), .2, .002))"""
import math, os
import bpy, addon_utils
from mathutils import Vector


def start(w, h, spp, out, bounces=8):
    """an empty scene, set up for Cycles"""
    bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable("cycles", default_set=True)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; cy = sc.cycles; cy.device = "CPU"; cy.samples = spp; cy.use_denoising = True
    cy.max_bounces = bounces; cy.caustics_refractive = cy.caustics_reflective = False; cy.sample_clamp_indirect = 6
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.image_settings.file_format = "PNG"; sc.render.filepath = out
    return sc


def finish(sc, exposure=0.0, look="AgX - Base Contrast"):
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = look; sc.view_settings.exposure = exposure
    if os.environ.get("CROP"):                                                                                      # only a part, x0,y0,x1,y1 from the lower left: a close look at full size
        r = sc.render; r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_min_y, r.border_max_x, r.border_max_y = (float(v) for v in os.environ["CROP"].split(","))
    bpy.ops.render.render(write_still=True)


class Mat:
    """a material with one Principled surface; every helper returns a socket that the next one takes"""
    def __init__(self, name, **inputs):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True; self.t = self.m.node_tree
        self.b = self.t.nodes["Principled BSDF"]; self.out = self.t.nodes["Material Output"]; self.set(**inputs)

    def _put(self, node, key, v):
        s = node.inputs[key if isinstance(key, int) else key.replace("_", " ")]
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, s)
        elif s.type == "RGBA" and len(v) == 3: s.default_value = (*v, 1)
        else: s.default_value = v

    def set(self, **inputs):
        for k, v in inputs.items(): self._put(self.b, k, v)
        return self

    def node(self, kind, props=None, inputs=None, **named):
        n = self.t.nodes.new("ShaderNode" + kind)
        for k, v in (props or {}).items(): setattr(n, k, v)
        for k, v in {**(inputs or {}), **named}.items(): self._put(n, k, v)
        return n

    def coords(self, kind="Object", scale=(1, 1, 1), rot=(0, 0, 0), loc=(0, 0, 0)):
        return self.node("Mapping", None, {0: self.node("TexCoord").outputs[kind]}, Scale=scale, Rotation=rot, Location=loc).outputs[0]

    def noise(self, scale=5, detail=4, rough=.5, vec=None, distortion=0.0):
        n = self.node("TexNoise", None, Scale=scale, Detail=detail, Roughness=rough, Distortion=distortion)
        self._put(n, "Vector", vec if vec is not None else self.coords()); return n.outputs[0]

    def voronoi(self, scale=5, vec=None, feature="F1", out=0, **named):
        n = self.node("TexVoronoi", {"feature": feature}, Scale=scale, **named)
        self._put(n, "Vector", vec if vec is not None else self.coords()); return n.outputs[out]

    def image(self, path, vec=None, color=True, ext="EXTEND"):
        n = self.node("TexImage", {"extension": ext, "interpolation": "Cubic"}); n.image = bpy.data.images.load(os.path.abspath(path), check_existing=True)
        if not color: n.image.colorspace_settings.name = "Non-Color"
        if vec is not None: self._put(n, "Vector", vec)
        return n.outputs[0]

    def ramp(self, fac, *stops):
        """stops: (place, colour or grey)"""
        n = self.node("ValToRGB", None, {0: fac}); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(1)
        for el, (p, c) in zip(e, stops): el.position = p; el.color = (c, c, c, 1) if isinstance(c, (int, float)) else (*c, 1)
        return n.outputs[0]

    def mix(self, fac, a, b, blend="MIX"):
        n = self.node("Mix", {"data_type": "RGBA", "blend_type": blend}); self._put(n, 0, fac); self._put(n, 6, a); self._put(n, 7, b); return n.outputs[2]

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.node("Math", {"operation": op, "use_clamp": clamp}, {0: a, 1: b}); self._put(n, 2, c); return n.outputs[0]

    def step(self, v, lo, hi):
        """0 at lo, 1 at hi, smooth between (lo may be the larger)"""
        n = self.node("MapRange", {"interpolation_type": "SMOOTHSTEP"}, {0: v, 1: lo, 2: hi, 3: 0.0, 4: 1.0}); return n.outputs[0]

    def axis(self, i, kind="Object"):
        return self.node("SeparateXYZ", None, {0: self.node("TexCoord").outputs[kind]}).outputs[i]

    def island(self): return self.node("NewGeometry").outputs["Random Per Island"]

    def bump(self, height, strength=.3, distance=.01, normal=None):
        n = self.node("Bump", None, Height=height, Strength=strength, Distance=distance)
        if normal is not None: self._put(n, "Normal", normal)
        return n.outputs[0]

    def surface(self, shader): self.t.links.new(shader, self.out.inputs[0]); return self


def mesh(name, verts, faces, mat=None, smooth=True, uvs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if uvs is not None:
        layer = me.uv_layers.new(name="uv")
        for lp in me.loops: layer.data[lp.index].uv = uvs[lp.vertex_index]
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat is not None: me.materials.append(mat.m if isinstance(mat, Mat) else mat)
    return o


def grid(name, fn, nu, nv, mat=None, closed_u=False):
    """a surface over u, v in 0..1; fn(u, v) gives the point"""
    un = nu if closed_u else nu + 1; verts = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(un)]
    faces = [(j * un + i, j * un + (i + 1) % un, (j + 1) * un + (i + 1) % un, (j + 1) * un + i) for j in range(nv) for i in range(nu)]
    return mesh(name, verts, faces, mat, uvs=[(i / nu, j / nv) for j in range(nv + 1) for i in range(un)])


def aim(o, at): o.rotation_euler = (Vector(at) - o.location).to_track_quat("-Z", "Y").to_euler()


def sun(direction, energy, color=(1, .95, .88), size=2.0):
    """light that comes from `direction`; size is the angle of its disc in degrees"""
    d = bpy.data.lights.new("sun", "SUN"); d.energy = energy; d.color = color; d.angle = math.radians(size)
    o = bpy.data.objects.new("sun", d); bpy.context.scene.collection.objects.link(o); o.location = Vector(direction).normalized() * 5; aim(o, (0, 0, 0)); return o


def area(loc, at, size, energy, color=(1, 1, 1), size_y=None, spread=180):
    d = bpy.data.lights.new("area", "AREA"); d.energy = energy; d.color = color; d.size = size; d.spread = math.radians(spread)
    if size_y: d.shape = "RECTANGLE"; d.size_y = size_y
    o = bpy.data.objects.new("area", d); bpy.context.scene.collection.objects.link(o); o.location = loc; aim(o, at); return o


def sky(top, low, strength=1.0):
    """an even sky, lighter or warmer towards the floor of the room"""
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; n = t.nodes
    co = n.new("ShaderNodeTexCoord"); s = n.new("ShaderNodeSeparateXYZ"); r = n.new("ShaderNodeValToRGB"); m = n.new("ShaderNodeMapRange")
    m.inputs[1].default_value = -.4; m.inputs[2].default_value = .8; r.color_ramp.elements[0].color = (*low, 1); r.color_ramp.elements[1].color = (*top, 1)
    t.links.new(co.outputs["Generated"], s.inputs[0]); t.links.new(s.outputs[2], m.inputs[0]); t.links.new(m.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], n["Background"].inputs[0])
    n["Background"].inputs[1].default_value = strength; return w


def room(path, strength=1.0, turn=0.0, sat=.5, tint=(1, 1, 1)):
    """a photographed room all round, for metal and glass to mirror; turn swings it about the upright axis, in degrees"""
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; n = t.nodes; co = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (0, 0, math.radians(turn))
    tx = n.new("ShaderNodeTexEnvironment"); tx.image = bpy.data.images.load(os.path.abspath(path)); h = n.new("ShaderNodeHueSaturation"); h.inputs["Saturation"].default_value = sat; m = n.new("ShaderNodeMix"); m.data_type = "RGBA"; m.blend_type = "MULTIPLY"; m.inputs[0].default_value = 1; m.inputs[7].default_value = (*tint, 1)
    for a, b in ((co.outputs["Generated"], mp.inputs[0]), (mp.outputs[0], tx.inputs[0]), (tx.outputs[0], h.inputs["Color"]), (h.outputs[0], m.inputs[6]), (m.outputs[2], n["Background"].inputs[0])): t.links.new(a, b)
    n["Background"].inputs[1].default_value = strength; return w


def camera(loc, at, lens, fstop=None, focus=None, shift=(0, 0), near=.001):
    cd = bpy.data.cameras.new("c"); cd.lens = lens; cd.clip_start = near; cd.shift_x, cd.shift_y = shift; cam = bpy.data.objects.new("c", cd)
    sc = bpy.context.scene; sc.collection.objects.link(cam); sc.camera = cam; cam.location = loc; aim(cam, at)
    if fstop:
        cd.dof.use_dof = True; cd.dof.aperture_fstop = fstop; cd.dof.aperture_blades = 9
        f = Vector(focus if focus is not None else at) - cam.location; fwd = (Vector(at) - cam.location).normalized(); cd.dof.focus_distance = f.dot(fwd)
    return cam


def shade(polys, direction, far=8.0):
    """something outside the picture that keeps the sun off these patches of the ground (lists of x, y): a window's frame, its bars"""
    d = Vector(direction).normalized() * far
    for p in polys:
        o = mesh("shade", [Vector((x, y, 0)) + d for x, y in p], [tuple(range(len(p)))], None, smooth=False)
        o.visible_camera = o.visible_glossy = o.visible_diffuse = False


def wood(name, light, dark, scale=1.0, along=(1, 9, 9), polish=.12, rough=.42, seed=0.0, tilt=0.0, apart=False):
    """sawn timber: broad figure, growth lines, pores along the grain; tilt turns the grain in the board, apart gives every board its own"""
    m = Mat(name, Coat_Weight=polish, Coat_Roughness=.22, Specular_IOR_Level=.4); v = m.coords("Object", tuple(scale * s for s in along), (tilt, 0, 0), (seed, seed * .7, seed * .3))
    if apart: v = m.node("VectorMath", {"operation": "ADD"}, {0: v, 1: m.math("MULTIPLY", m.node("ObjectInfo").outputs["Random"], 57.0)}).outputs[0]
    flow = m.noise(.55, 3, .5, v, .6); n = m.node("VectorMath", {"operation": "ADD"}, {0: v, 1: m.node("CombineXYZ", None, {1: m.math("MULTIPLY", flow, 5.5)}).outputs[0]}).outputs[0]
    line = m.node("TexWave", {"wave_type": "BANDS", "bands_direction": "Y", "wave_profile": "SAW"}, {0: n}, Scale=.62, Distortion=2.4, Detail=4, Detail_Scale=1.2, Detail_Roughness=.6).outputs[1]
    pore = m.noise(14, 4, .7, m.coords("Object", (scale * along[0] * .35, scale * along[1] * 1.5, scale * along[2] * 1.5))); hue = m.noise(.8, 2, .5, v)
    c = m.mix(m.ramp(line, (0, .05), (.55, .35), (.9, .9), (1, .2)), light, dark); c = m.mix(m.math("MULTIPLY", m.step(pore, .56, .74), .5), c, tuple(k * .55 for k in dark)); c = m.mix(m.math("MULTIPLY", hue, .35), c, tuple((a + b) / 2 * 1.06 for a, b in zip(light, dark)))
    m.set(Base_Color=c, Roughness=m.math("ADD", rough, m.math("MULTIPLY", pore, .18)), Normal=m.bump(m.math("ADD", m.math("MULTIPLY", line, .3), m.math("MULTIPLY", m.step(pore, .5, .72), -1)), .16, .004 / scale)); return m


def scanned(name, path, size=1.83, tone=(1, 1, 1), deep=1.0, sat=1.0, rough=.45, polish=.15, pores=.35, relief=.0006, apart=False, uv=False, turn=0.0):
    """photographed timber, its grain along x (or as the UVs say): its colours under a stain (tone), darker lines (deep), pores that are
    really hollow. size is how wide the photographed sheet is in scene units; apart gives every board its own place on the sheet"""
    m = Mat(name, Coat_Weight=polish, Coat_Roughness=.25, Specular_IOR_Level=.4)
    if uv: v = m.node("UVMap").outputs[0]
    else:
        q = m.node("SeparateXYZ", None, {0: m.coords("Object", (1 / size,) * 3, (0, 0, turn))}).outputs; r = m.math("MULTIPLY", m.node("ObjectInfo").outputs["Random"], 1.0 if apart else 0.0)
        v = m.node("CombineXYZ", None, {0: m.math("ADD", q[0], m.math("MULTIPLY", r, 7.31)), 1: m.math("ADD", m.math("ADD", q[1], q[2]), m.math("MULTIPLY", r, 13.77))}).outputs[0]
    c = m.image(path, v, ext="REPEAT"); g = m.node("RGBToBW", None, {0: c}).outputs[0]
    c = m.node("HueSaturation", None, {4: m.node("Gamma", None, {0: c, 1: deep}).outputs[0]}, Saturation=sat).outputs[0]
    m.set(Base_Color=m.mix(1, c, tone, "MULTIPLY"), Roughness=m.math("SUBTRACT", rough + .22, m.math("MULTIPLY", g, .5)), Normal=m.bump(g, pores, relief)); m.grain, m.under = g, v; return m
