"""more kinds of poppies for the same bed: Colibrì (an Iceland poppy, "Hummingbird") and the Shirley poppy 'Supreme'.
They share the light, the stem, the leaves and the bud of specimen.py; colour and kind mean nothing, the shape of the head is the outcome.
usage: python kinds.py OUT PX_PER_UNIT SAMPLES [part ...]      every part of both files (the sheet in use: 320, 16; needs bpy and numpy)"""
import json, math, os, random, sys
import numpy as np, specimen as S
from specimen import *
from mathutils import Matrix, Vector
S.HUES.update({   # at the foot, body, wash, rim, blush (linear light)
    "apricot": ((.80, .78, .30), (.910, .640, .520), (.820, .460, .400), (.945, .800, .720), (.88, .56, .54)),
    "ivory": ((.78, .79, .30), (.972, .915, .800), (.915, .790, .670), (.988, .955, .895), (.95, .80, .72)),
    "shell": ((.86, .84, .46), (.930, .690, .680), (.830, .470, .490), (.965, .850, .840), (.92, .60, .62)),
    "supreme": ((.96, .94, .90), (.850, .560, .635), (.710, .410, .520), (.970, .885, .905), (.84, .56, .66)),
    "picotee": ((.96, .95, .84), (.970, .905, .880), (.910, .740, .735), (.830, .400, .490), (.94, .72, .74)),
    "star": ((.36, .42, .12), (.46, .54, .17), (.33, .42, .11), (.60, .62, .24), (.55, .58, .22)),
    "disc": ((.50, .56, .26), (.62, .68, .36), (.48, .56, .26), (.74, .76, .48), (.70, .70, .44))})
PALE = dict(room=.92, window=1180, sun=560, exposure=.30); SOFT = dict(room=.84, window=1080, sun=560, exposure=.18)
def star(M, k=1.0, rays=7, hue="star", ray=((.80, .76, .24), (.90, .86, .42)), flat=0.):
    """the pistil: a small ribbed green barrel under a star of soft pale rays"""
    g, lid = [m_paper(picture(h, 60, rim=.4, blush=.4, n=400, line=0), trans=.28, bump=.006, shine=.5) for h in (hue, hue)]; ry = waxy("ray", [(0, ray[0]), (1, ray[1])], 0, trans=.3, rough=.7)
    th = np.linspace(0, 2 * math.pi, 96, endpoint=False); at = lambda r, z, a: tuple(M @ Vector((r * k * math.cos(a), r * k * math.sin(a), z * k)))
    sheet("pod", [[at(r * (1 + .030 * math.cos(rays * a)), z, a) for a in th] for r, z in ((.030, -.02), (.080, .005), (.116, .050), (.130, .105), (.128, .160), (.112, .205), (.09, .222))], g, True)
    sheet("lid", [[at(r * (1 + w * math.cos(rays * a)), z, a) for a in th] for r, z, w in ((.100, .200, .02), (.122, .210, .10), (.118, .224, .10), (.080, .240 - flat, .05), (.040, .248 - flat, .02), (.002, .250 - flat, 0))], lid, True)
    for i in range(rays): a = i / rays * 2 * math.pi; tube([at(r, z, a) for r, z in ((.004, .254 - flat), (.045, .254 - flat), (.090, .246 - flat * .6), (.126, .226), (.138, .205))], [.007 * k, .011 * k, .012 * k, .011 * k, .004 * k], ry, 10, 5)
def floor(M, r1, a, b):
    th = np.linspace(0, 2 * math.pi, 60, endpoint=False); sheet("heart", [[tuple(M @ Vector((r * math.cos(t), r * math.sin(t), z))) for t in th] for r, z in ((.01, -.03), (.10, -.012), (.10 + .55 * r1, .055))], waxy("hr", [(0, a), (1, b)], 0, trans=.4, rough=.7), True)
GOLD = dict(fil=((.66, .66, .22), (.80, .78, .34)), an=((.90, .64, .10), (.95, .74, .20), (.80, .52, .06), (.88, .70, .24), (.97, .82, .34)))
MILK = dict(fil=((.86, .86, .70), (.92, .92, .80)), an=((.88, .78, .46), (.93, .86, .60), (.78, .66, .34), (.90, .80, .52), (.95, .90, .70)))
OLD = dict(fil=((.34, .28, .16), (.40, .32, .20)), an=((.34, .23, .09), (.42, .30, .13), (.26, .17, .07), (.36, .27, .13), (.44, .34, .18)))
def ring(M, n, c, seed=2, r0=.13, r1=.40, h=.20, thin=1.0):
    """the stamens: a full ring that stands up round the pistil and opens outward, each with its own small head"""
    random.seed(seed); fil = waxy("f", [(0, c["fil"][0]), (1, c["fil"][1])], 0, trans=.4, rough=.5); an = [waxy("an%d" % i, [(0, q), (1, tuple(min(1, 1.15 * x) for x in q))], rough=.9, gloss=1.2) for i, q in enumerate(c["an"])]
    for i in range(n):
        a = i * 2.39996 + random.uniform(-.25, .25); f = random.uniform(.05, 1) ** .72; Q = r0 + (r1 - r0) * f; z = h * random.uniform(.80, 1.12) * (1.22 - .52 * f); b = a + random.uniform(-.10, .10)
        p = [M @ Vector((.085 * math.cos(a), .085 * math.sin(a), 0)), M @ Vector(((.085 + .45 * (Q - .085)) * math.cos(a), (.085 + .45 * (Q - .085)) * math.sin(a), z * .66)), M @ Vector((Q * math.cos(b), Q * math.sin(b), z))]
        tube([tuple(q) for q in p], [.0058 * thin, .0048 * thin, .0032 * thin], fil, 6, 4); e = M.to_3x3() @ Vector((math.cos(b), math.sin(b), .3)); u = unit(np.array(e) * random.choice((1, 1, .3)) + np.array([random.uniform(-.8, .8) for _ in range(3)]))
        crumb(np.array(p[2]), u, random.uniform(.017, .028), random.uniform(.0075, .0115), an[i % 5], seed * 1000 + i)
silk = dict(folds=8, pleat=.013, crum=.036, ruf=.150, frill=.075, rag=.75, top=.16, claw=.62, bend=1.7, rim=.30, blush=.35)   # Colibrì: broad silk, softly crinkled, a wide wave at the rim
gauze = dict(folds=12, pleat=.022, crum=.036, ruf=.110, frill=.095, rag=.80, top=.14, claw=.58, bend=1.5, blush=.35)           # Supreme: thinner, more pleats, a fine ruffle
HEADS = {
    "c1": dict(kind="c", hue="apricot", d=(-.26, -.82, .51), roll=62, at=(.02, -.04, .60), petals=[   # looks at you, its gold in full sight
        *[("apricot", l, a, t, 38, e, dict(silk)) for l, a, t, e in ((1.08, 88, 92, 6), (1.06, 88, 272, -6))], *[("apricot", l, a, t, 48, e, dict(silk, lift=.015)) for l, a, t, e in ((1.02, 80, 4, 20), (1.00, 80, 184, 22))]], under=[("apricot", 1.00, 56, (-.12, -1), 34, 0, dict(silk))]),
    "c2": dict(kind="c", hue="ivory", seed=6, d=(.40, -.72, .57), roll=-18, at=(-.03, -.04, .56), petals=[   # a bowl half turned to the light
        *[("ivory", l, a, t, 40, e, dict(silk)) for l, a, t, e in ((1.08, 94, 96, 22), (1.04, 94, 276, -2))], *[("ivory", l, a, t, 48, e, dict(silk, lift=.015)) for l, a, t, e in ((1.02, 84, 12, 28), (1.02, 84, 192, 28))]], under=[("ivory", 1.00, 58, (-1, .45), 38, 8, dict(silk))]),
    "c3": dict(kind="c", hue="shell", ring=.25, side=.055, d=(-.50, -.50, .70), roll=24, at=(.05, -.04, .50), petals=[   # a deeper cup, just open
        *[("shell", l, a, t, 40, e, dict(silk, bend=.9, claw=.72)) for l, a, t, e in ((1.24, 98, 94, 74), (1.18, 98, 272, 50))], *[("shell", l, a, t, 46, e, dict(silk, bend=.9, claw=.72, lift=.015)) for l, a, t, e in ((1.17, 94, 6, 76), (1.17, 94, 186, 70))]]),
    "s1": dict(kind="s", hue="supreme", d=(-.20, -.80, .56), roll=20, at=(.02, -.04, .57), petals=[   # rose with a pale edge, half double
        *[("supreme", l, a, t, 34, e, dict(gauze, rim=.26)) for l, a, t, e in ((1.04, 84, 88, 10), (1.00, 84, 268, -8), (1.00, 80, 0, 14), (1.00, 80, 180, 12))],
        *[("supreme", l, a, t, 50, e, dict(gauze, rim=.24, lift=.03)) for l, a, t, e in ((.80, 50, 50, 36), (.76, 48, 140, 38), (.74, 46, 232, 22), (.78, 50, 322, 26))]]),
    "s2": dict(kind="s", hue="picotee", d=(.40, -.70, .59), roll=-30, at=(-.03, -.04, .57), petals=[   # white with a fine rose edge
        *[("picotee", l, a, t, 38, e, dict(gauze, rim=.24)) for l, a, t, e in ((1.06, 88, 94, 24), (1.00, 88, 272, -4), (1.00, 82, 6, 22), (1.00, 82, 186, 18))],
        *[("picotee", l, a, t, 56, e, dict(gauze, rim=.22, lift=.03)) for l, a, t, e in ((.80, 52, 60, 48), (.76, 50, 150, 46), (.70, 46, 240, 28), (.76, 50, 330, 34))]])}
def middle(h, M, seed, old=False):
    c = h["kind"] == "c"
    if c: star(M, .86, 7)
    else: star(M, .92, 11, "disc", ((.70, .62, .34), (.86, .80, .56)), .012)
    floor(M, .10 if old else h.get("ring", .40) * .75 - .10 * ("ring" in h), *(((.24, .22, .10), (.34, .31, .16)) if old else ((.50, .54, .14), (.70, .70, .26)) if c else ((.74, .74, .52), (.90, .88, .74))))
    if old: ring(M, 60, OLD, seed, r1=.32, h=.17)
    else: ring(M, 300 if c else 330, GOLD if c else MILK, seed, r1=h.get("ring", .40 if c else .36), h=.20, thin=1.0 if c else .8)
    ball(tuple(M @ Vector((0, 0, -.020))), .078, m_green(), (1, 1, .62))
def bloom(k, i):
    h = HEADS[k]; M = aim(h["d"], h["roll"], h["at"]); R3 = np.array(M.to_3x3())
    S.petals([(*r[:3], math.degrees(math.atan2(*reversed(tuple((R3.T @ np.array([r[3][0], 0, r[3][1]]))[:2])))), *r[4:]) for r in h.get("under", [])], M @ Matrix.Translation((0, 0, -.02)), 1190 + i * 20); S.petals(h["petals"], M, 1100 + i * 20 + 100 * h.get("seed", 0)); middle(h, M, 30 + i); stalk(neck(M, h["at"], h.get("side", -.02 if h["d"][0] < 0 else .02)), [RS, RS, RS, RS * .95, RS * .92, RS * 1.15])
def shed(k0, i):
    h = HEADS[k0]; k = 1 if i % 2 else -1; at = (.05 * k, -.05, .58); M = aim((.42 * k, -.84, .28 + .03 * (i % 3)), h["roll"], at); R3 = np.array(M.to_3x3()); turn = math.degrees(math.atan2(*reversed(tuple((R3.T @ np.array([k, 0, -.55]))[:2]))))
    for j, (L, A, off, e0, e1) in enumerate(((.84, 76, -26, 10, -64), (.62, 62, 58, 30, -34))): sheet("p", place(paper(L, A, e0, e1, 1500 + i * 20 + j, ruf=.18, pleat=.022, crum=.070, bend=1.3, rag=1.0, folds=9, frill=.03), math.radians(turn + off * k), M, .06), m_paper(picture(h["hue"], 1600 + i * 20 + j, faded=.62)))
    middle(h, M, 40 + i, True); stalk(neck(M, at, .02 * k), [RS, RS, RS, RS * .95, RS * .92, RS * 1.15])
def dropped(k0, i):
    hue = HEADS[k0]["hue"]
    for j, (x, y, tw, lie, L) in enumerate(((-.36, .10, 205, 20, .50), (.33, -.05, -32, 24, .58)) if i % 2 == 0 else ((.38, .10, -28, 20, .50), (-.31, -.05, 212, 24, .58))):
        P = paper(L, 74, -6, 28 + 8 * j, 1700 + i * 9 + j, ruf=.11, pleat=.022, crum=.055, bend=1.4, claw=.40, cup=.16, rag=1.2, folds=10, frill=.03); P[..., 0] -= L * .45; M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(lie), 4, "X") @ Matrix.Rotation(math.radians(tw + i * 7), 4, "Z"); Q = P @ np.array(M.to_3x3()).T + np.array(M.translation); Q[..., 2] -= Q[..., 2].min() - .004; sheet("p", Q, m_paper(picture(hue, 1800 + i * 9 + j, faded=.62)))
FRAME = dict(good=(-1.24, -.2, 1.1, 1.75), flawed=(-1.1, -.45, 1.1, 1.50), dropped=(-.72, -.04, .72, .46))
PARTS = dict(S.PARTS)      # the first four of each are Amazing Grey, five to seven Colibrì, eight and nine Supreme
for i, k in enumerate(HEADS):
    for what, build in (("good", bloom), ("flawed", shed), ("dropped", dropped)): PARTS[what + str(5 + i)] = (lambda b=build, k=k, i=i: b(k, i), FRAME[what]); S.SHADE[what + str(5 + i)] = SOFT if k in ("c1", "s1") else PALE
if __name__ == "__main__":
    S.OUT, S.PPU, S.SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); only = sys.argv[4:]; os.makedirs(S.OUT, exist_ok=True)
    json.dump({"parts": {n: f for n, (_, f) in PARTS.items()}}, open(os.path.join(S.OUT, "parts.json"), "w"))
    for name, (build, frame) in PARTS.items():      # a run that was cut off goes on where it stopped
        if (not only or name in only) and not os.path.exists(os.path.join(S.OUT, name + ".png")): shot(name, build, frame)
