# Moving pictures from the cover scenes: runs a scene script as it stands, stops before its render, and
# then moves what moves and renders one frame after another in the same scene. The page plays the frames
# with the scroll or the pointer (method.js, cases.js, results.js, micro.js, home.js).
# usage: python frames.py MOVE TEX_DIR OUT_DIR W H SPP FROM TO STEP [key=value ...]
#   MOVE: wring (gauge_blocks.py), drawer (catalogue.py), drum (recorder.py), knob (selector.py),
#         wax (sealed.py), envelope (sealed.py)
#   key=value sets the camera (cam, tgt, lens) or a number the move reads
# frames already in OUT_DIR are kept, so an interrupted run goes on where it stopped
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MOVE, TEX, OUT = sys.argv[1], sys.argv[2], os.path.abspath(sys.argv[3])
W, H, SPP, A, B, STEP = (int(v) for v in sys.argv[4:10])
OPT = dict(v.split("=", 1) for v in sys.argv[10:])
num = lambda k, d: float(OPT.get(k, d))
SCENE = {"wring": "gauge_blocks", "drawer": "catalogue", "drum": "recorder", "knob": "selector", "wax": "sealed", "envelope": "sealed"}[MOVE]
os.makedirs(OUT, exist_ok=True)

src = open(os.path.join(HERE, SCENE + ".py"), encoding="utf8").read()
assert src.rstrip().endswith("bpy.ops.render.render(write_still=True)")
src = src[: src.rindex("bpy.ops.render.render(write_still=True)")]
ns = {"__name__": SCENE, "__file__": os.path.join(HERE, SCENE + ".py")}
sys.argv = [SCENE + ".py", TEX, os.path.join(OUT, "still.png"), str(W), str(H), str(SPP)]
before = {}
def run(code): exec(compile(code, SCENE + ".py", "exec"), ns)
if MOVE == "drawer":                        # what is built before the cabinet belongs to the drawer
    drawer, rest = src.split("# ---- the cabinet the drawer came out of", 1)
    run(drawer); before["drawer"] = [o for o in ns["sc"].objects if o.parent is None]
    run("#" + rest)
else:
    run(src)

import bpy
from mathutils import Matrix, Vector
sc = ns["sc"]; cam = ns["cam"]
V = lambda s: Vector([float(v) for v in s.split(",")])
if "cam" in OPT: cam.location = V(OPT["cam"])
if "tgt" in OPT: ns["ct"].location = V(OPT["tgt"])
if "lens" in OPT: cam.data.lens = num("lens", 50)
if "expo" in OPT: sc.view_settings.exposure = num("expo", 0)
if "fstop" in OPT: cam.data.dof.aperture_fstop = num("fstop", 8)
if "focus" in OPT: cam.data.dof.focus_distance = (cam.location - V(OPT["focus"])).length
if "shift" in OPT: cam.data.shift_x, cam.data.shift_y = (float(v) for v in OPT["shift"].split(","))
if "border" in OPT:                         # only this part of the frame: x0,y0,x1,y1 in 0..1 from the lower left
    r = sc.render; r.use_border = r.use_crop_to_border = True
    r.border_min_x, r.border_min_y, r.border_max_x, r.border_max_y = (float(v) for v in OPT["border"].split(","))
sc.render.use_persistent_data = True        # the scene is built once for all frames
ease = lambda t: t * t * (3 - 2 * t)
clamp = lambda t: max(0.0, min(1.0, t))

def shadow_only(o):                         # the page itself is the ground: only the shadow on it is drawn
    o.is_shadow_catcher = True

def drawer():
    """the drawer comes out of the cabinet, then one card rises out of it"""
    base = {o: o.location.copy() for o in before["drawer"]}
    travel = num("travel", 0.235)           # how far in it starts, metres
    # the raised card lies level with the others until the drawer is clear, or it would pass through the front above
    card = next(o for o in base if o.type == "MESH" and o.data.materials and o.data.materials[0].name.startswith("featured"))
    lift = float(os.environ.get("LIFT", 0.058)); up = Vector((0, math.sin(ns["LEAN"]) * lift, lift))
    def at(t):
        for o, p in base.items(): o.location = p + Vector((0, travel * (1 - ease(t)), 0))
        card.location -= up * (1 - ease(clamp((t - num("rise", 0.33)) / 0.47)))
    return at

def drum():
    """clockwork: the drum goes round under the pen"""
    turn = [sc.objects[n] for n in ("hub", "drum", "key", "chart")] + [ns["clip"]]
    axis = ns["DC"] * ns["MM"]; axis = Vector((axis.x, axis.y, 0)); keep = {o: o.matrix_world.copy() for o in turn}
    def at(t):
        m = Matrix.Translation(axis) @ Matrix.Rotation(math.radians(num("turn", -90) * t), 4, "Z") @ Matrix.Translation(-axis)
        for o, w in keep.items(): o.matrix_world = m @ w
    return at

def wring():
    """gauge blocks: each one comes in from above the picture, is set down askew on the one below, then slides and turns
    square, the way blocks are wrung. One at a time: at t = 0, 1/3, 2/3 and 1 nothing is in the air."""
    # the four of the column, in the order they are built: the cubes with a parented label
    col = [o for o in sc.objects if o.type == "MESH" and any(c.parent == o for c in sc.objects)][:4]
    home = [(o.location.copy(), o.rotation_euler.copy()) for o in col]
    along = Vector((math.cos(ns["R0"]), math.sin(ns["R0"]), 0))
    lift = num("lift", 0.085); slip = [0, 0.010, -0.010, 0.010]; twist = [0, 16, -18, 18]
    def at(t):
        for k in range(1, 4):
            u = clamp(t * 3 - (k - 1)); p, r = home[k]
            down = (1 - clamp(u / 0.68)) ** 1.9; turn = 1 - ease(clamp((u - 0.60) / 0.40))
            for o in (col[k], *col[k].children): o.hide_render = u <= 0       # waiting its turn, out of the picture
            col[k].location = p + Vector((0, 0, lift * down)) + along * (slip[k] * turn)
            col[k].rotation_euler = (r.x, r.y, r.z + math.radians(twist[k] * turn))
    return at

def knob():
    """the selector's knob alone, on the page: from its rest at six o'clock round to the right and up"""
    sc.render.film_transparent = True; shadow_only(ns["panel"])
    turn = [ns[n] for n in ("collar", "tab", "line", "seat", "stone")]; keep = {o: o.matrix_world.copy() for o in turn}
    def at(t):
        m = Matrix.Rotation(math.radians(num("sweep", 120) * t), 4, "Z")
        for o, w in keep.items(): o.matrix_world = m @ w
    return at

def envelope():
    """the sealed envelope alone, lying on the page"""
    sc.render.film_transparent = True
    for o in sc.objects:
        if o.type != "MESH": continue
        if o.data.materials and o.data.materials[0].name == "bookcloth": shadow_only(o)
        else: o.location.z += num("lift", 0.004)    # there is a card under it
    ns["lamp"].data.color = (1.0, 0.965, 0.93)      # the page's daylight, not the desk lamp of the still
    return lambda t: None

def wax():
    """only the wax, with the lamp going round it: the page lays these over the envelope as the pointer moves"""
    envelope()
    for o in sc.objects:
        if o.type == "MESH" and o != ns["wax"]: o.is_shadow_catcher = False; o.is_holdout = True
    lamp = ns["lamp"]; c = Vector((ns["SC"][0], ns["SC"][1], 0)); r, h = num("lampr", 0.36), num("lamph", 0.13)
    def at(t):
        a = 2 * math.pi * t
        lamp.location = c + Vector((r * math.cos(a), r * math.sin(a), h))
        lamp.rotation_quaternion = (c - lamp.location).to_track_quat("-Z", "Y")
    return at

at = {"drawer": drawer, "drum": drum, "wring": wring, "knob": knob, "envelope": envelope, "wax": wax}[MOVE]()
n = int(num("n", B))                        # the number of the last frame: t = f / n
for f in range(A, B + 1, STEP):
    out = os.path.join(OUT, f"{f:03d}.png")
    if os.path.exists(out): continue
    at(f / n if n else 0.0)
    sc.render.filepath = out + ".part.png"
    bpy.ops.render.render(write_still=True)
    os.replace(out + ".part.png", out)
    print("frame", f, flush=True)
