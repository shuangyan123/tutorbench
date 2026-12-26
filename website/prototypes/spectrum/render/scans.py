"""Scanned materials for the scenes, and the texture coordinates they need. The scans are CC0 (Poly Haven, ambientCG) and lie in
SCANS, one folder each (fetch_scans.py gets them). A scan is always given its size in metres and the mean colour it should have in
the scene, so that a floor can be changed without lighting the room again."""
import math, os, random
import bpy
import numpy as np
from PIL import Image

SCANS = os.environ.get("SCANS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "scans"))
_means = {}


def _file(name, *kinds):
    d = os.path.join(SCANS, name)
    for f in sorted(os.listdir(d)):
        if any(k in f for k in kinds): return os.path.join(d, f)


def mean(name):
    """the scan's mean colour, linear"""
    if name not in _means:
        a = np.asarray(Image.open(_file(name, "Color", "Diffuse")).convert("RGB").resize((256, 256), Image.BOX), np.float32) / 255
        _means[name] = np.where(a > .04045, ((a + .055) / 1.055) ** 2.4, a / 12.92).reshape(-1, 3).mean(0)
    return _means[name]


def scan(name, size, colour=None, calm=0.0, rough=(0.0, 1.0), relief=1.0, turn=False, m=None, **kw):
    """size: metres one repeat covers; colour: the mean it is brought to; calm: 0 the scan's own contrast, 1 none, below 0 more of it;
    rough: what the scan's black and white become; relief: strength of its normal map; turn: a quarter turn; kw: Principled inputs"""
    if m is None: m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; p = t.nodes["Principled BSDF"]
    for k, v in kw.items(): p.inputs[k].default_value = v
    uv = t.nodes.new("ShaderNodeUVMap"); mp = t.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / size, 1 / size, 1)
    if turn: mp.inputs["Rotation"].default_value = (0, 0, math.pi / 2)
    t.links.new(uv.outputs[0], mp.inputs[0])
    def tex(data, *kinds):
        f = _file(name, *kinds)
        if not f: return None
        n = t.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(f, check_existing=True); n.interpolation = "Cubic"
        if data: n.image.colorspace_settings.name = "Non-Color"
        t.links.new(mp.outputs[0], n.inputs[0]); return n
    c = tex(False, "Color", "Diffuse"); own = mean(name); want = np.array(colour if colour is not None else own, float)
    k = t.nodes.new("ShaderNodeMix"); k.data_type = "RGBA"; k.blend_type = "MULTIPLY"; k.clamp_result = False; k.inputs["Factor"].default_value = 1; k.inputs[7].default_value = (*(want / own), 1)
    s = t.nodes.new("ShaderNodeMix"); s.data_type = "RGBA"; s.clamp_factor = False; s.inputs["Factor"].default_value = calm; s.inputs[7].default_value = (*want, 1)
    t.links.new(c.outputs[0], k.inputs[6]); t.links.new(k.outputs[2], s.inputs[6]); t.links.new(s.outputs[2], p.inputs["Base Color"])
    r = tex(True, "Rough")
    if r:
        g = t.nodes.new("ShaderNodeMapRange"); g.inputs["To Min"].default_value, g.inputs["To Max"].default_value = rough
        t.links.new(r.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], p.inputs["Roughness"])
    n = tex(True, "NormalGL", "nor_gl")
    if n and relief:
        q = t.nodes.new("ShaderNodeNormalMap"); q.inputs["Strength"].default_value = relief
        t.links.new(n.outputs[0], q.inputs["Color"]); t.links.new(q.outputs[0], p.inputs["Normal"])
    return m, p


def lay(o, grain=0, off=None):
    """texture coordinates in metres on a mesh whose scale is applied: every face from the side it looks to, the grain (U) along
    the axis `grain`, moved by `off` so that no two boards show the same piece of the scan"""
    me = o.data; uv = me.uv_layers.active or me.uv_layers.new(name="UVMap"); du, dv = off if off is not None else (random.random() * 3, random.random() * 3)
    for f in me.polygons:
        n = [abs(v) for v in f.normal]; a = n.index(max(n)); side = [i for i in range(3) if i != a]
        if grain in side: side = [grain, side[1] if side[0] == grain else side[0]]
        for l in f.loop_indices: co = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (co[side[0]] + du, co[side[1]] + dv)
    return o


def timber(m, name, base, along=0, size=0.7, calm=-1.2, relief=0.35, own=False):
    """scanned wood for boxes without texture coordinates: laid on from three sides, the grain along the axis `along`; own: along the
    axis of the object itself, each object from another place of the scan"""
    t = m.node_tree; b = t.nodes["Principled BSDF"]; g = t.nodes.new("ShaderNodeTexCoord" if own else "ShaderNodeNewGeometry"); src = g.outputs["Object" if own else "Position"]
    mp = t.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / size,) * 3; mp.inputs["Rotation"].default_value = [(0, 0, 0), (0, 0, math.pi / 2), (0, math.pi / 2, 0)][along]; t.links.new(src, mp.inputs[0])
    if own: i = t.nodes.new("ShaderNodeObjectInfo"); k = t.nodes.new("ShaderNodeVectorMath"); k.operation = "SCALE"; k.inputs[0].default_value = (7.3, 5.1, 3.7); t.links.new(i.outputs["Random"], k.inputs["Scale"]); t.links.new(k.outputs[0], mp.inputs["Location"])
    def tex(kind, data):
        n = t.nodes.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(_file(name, kind), check_existing=True); n.projection = "BOX"; n.projection_blend = 0.15
        if data: n.image.colorspace_settings.name = "Non-Color"
        t.links.new(mp.outputs[0], n.inputs[0]); return n
    k = t.nodes.new("ShaderNodeMix"); k.data_type = "RGBA"; k.blend_type = "MULTIPLY"; k.clamp_result = False; k.inputs["Factor"].default_value = 1; k.inputs[7].default_value = (*(c / o for c, o in zip(base, mean(name))), 1)
    q = t.nodes.new("ShaderNodeMix"); q.data_type = "RGBA"; q.clamp_factor = False; q.inputs["Factor"].default_value = calm; q.inputs[7].default_value = (*base, 1)
    t.links.new(tex("Diffuse", False).outputs[0], k.inputs[6]); t.links.new(k.outputs[2], q.inputs[6]); t.links.new(q.outputs[2], b.inputs["Base Color"])
    u = t.nodes.new("ShaderNodeBump"); u.inputs["Strength"].default_value = relief; u.inputs["Distance"].default_value = 0.0015; t.links.new(tex("Displacement", True).outputs[0], u.inputs["Height"]); t.links.new(u.outputs[0], b.inputs["Normal"]); return m
