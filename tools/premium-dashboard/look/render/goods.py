"""Cloth, paper and slabs: what the dossiers of desk.py and covers.py are made of."""
import bpy, math
def mat(name, col, rough=.6, bump=0, scale=400, sheen=0, stretch=None, bdist=.0004):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Sheen Weight"].default_value = sheen
    if bump:
        tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = stretch or (1, 1, 1)
        no = nt.nodes.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = scale; no.inputs["Detail"].default_value = 6
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = bdist
        nt.links.new(tc.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], no.inputs["Vector"]); nt.links.new(no.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m
def box(cx, cy, z, w, d, h, m, bevel=.0015, rot=0, rc=0):
    """a slab with rounded corners (rc) lying at height z"""
    pts = []; rc = max(rc, .0005)
    for k, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(7): a = (k * 90 + i * 15) * math.pi / 180; pts.append((sx * (w / 2 - rc) + rc * math.cos(a), sy * (d / 2 - rc) + rc * math.sin(a)))
    n = len(pts); v = [(x, y, 0) for x, y in pts] + [(x, y, h) for x, y in pts]
    f = [list(range(n))[::-1], list(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new("b"); me.from_pydata(v, [], f); o = bpy.data.objects.new("b", me); bpy.context.scene.collection.objects.link(o); me.materials.append(m)
    o.location = (cx, cy, z); o.rotation_euler = (0, 0, rot)
    if bevel: k = o.modifiers.new("bv", "BEVEL"); k.width = min(bevel, h * .45); k.segments = 3; k.limit_method = "ANGLE"
    return o
def linen(col, fine=330, axes="XY"):
    """book cloth: threads over and under, some thicker than others"""
    m = mat("cloth", col, .82, 0, 1, .35); nt = m.node_tree; n, l = nt.nodes, nt.links; b = n["Principled BSDF"]; tc = n.new("ShaderNodeTexCoord"); h = []
    for axis in axes:
        q = n.new("ShaderNodeTexWave"); q.bands_direction = axis; q.inputs["Scale"].default_value = fine; q.inputs["Distortion"].default_value = 2.2; q.inputs["Detail"].default_value = 3; q.inputs["Detail Scale"].default_value = .35; l.new(tc.outputs["Object"], q.inputs["Vector"]); h.append(q.outputs["Fac"])
    k = n.new("ShaderNodeMath"); k.operation = "MULTIPLY"; l.new(h[0], k.inputs[0]); l.new(h[1], k.inputs[1]); no = n.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 26; no.inputs["Detail"].default_value = 8; l.new(tc.outputs["Object"], no.inputs["Vector"])
    r = n.new("ShaderNodeMapRange"); r.inputs[3].default_value = .72; r.inputs[4].default_value = 1.24; a = n.new("ShaderNodeMath"); a.operation = "ADD"; l.new(k.outputs[0], a.inputs[0]); l.new(no.outputs["Fac"], a.inputs[1]); r.inputs[2].default_value = 1.4; l.new(a.outputs[0], r.inputs[0])
    v = n.new("ShaderNodeHueSaturation"); v.inputs["Color"].default_value = (*col, 1); l.new(r.outputs[0], v.inputs["Value"]); l.new(v.outputs[0], b.inputs["Base Color"])
    bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .9; bp.inputs["Distance"].default_value = .0004; l.new(k.outputs[0], bp.inputs["Height"]); l.new(bp.outputs[0], b.inputs["Normal"]); return m
