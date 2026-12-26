# Textures for the About cover: the proof pulled from the composed line "ANSWERS ≠ TEACHING", inked split-fountain (five
# inks side by side on one roller, so they run into each other across the line), the film the roller has left on its slab,
# and the engraving on the stick: OUT_DIR/proof.png, proof-press.png, film.png (red: how much ink, green: how thick),
# rule.png, advances.json. The face is Libre Caslon Text (OFL) in bold; it has no ≠, so type.ttf is that font with one cut for it
# (needs fontTools and skia-pathops, once).
# usage: python3 press_tex.py OUT_DIR [LibreCaslonText[wght].ttf]
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from hand import tooth

def cut_type(src, out):
    from fontTools.ttLib import TTFont; from fontTools.varLib.instancer import instantiateVariableFont; from fontTools.pens.ttGlyphPen import TTGlyphPen; from fontTools.pens.cu2quPen import Cu2QuPen; import pathops
    f = instantiateVariableFont(TTFont(src), {"wght": 700}); g = f.getGlyphSet(); wide = f["hmtx"]["equal"][0]; p = pathops.Path(); g["equal"].draw(p.getPen()); b = p.bounds; mid, half = (b[0] + b[2]) / 2, (b[2] - b[0]) / 2; q = p.getPen(); u = f["head"].unitsPerEm; t, up = .052 * u, .155 * u
    q.moveTo((mid - half * .52 - t, b[1] - up)); q.lineTo((mid + half * .52 - t, b[3] + up)); q.lineTo((mid + half * .52 + t, b[3] + up)); q.lineTo((mid - half * .52 + t, b[1] - up)); q.closePath(); p.simplify(fix_winding=True, clockwise=True)
    k, my = 1.42, (b[1] + b[3]) / 2; p = p.transform(k, 0, 0, k, (wide * k) / 2 - mid * k, .355 * u - my * k)                      # as tall as the capitals round it
    pen = TTGlyphPen(None); p.draw(Cu2QuPen(pen, 1)); f["glyf"]["notequal"] = pen.glyph(); f["hmtx"]["notequal"] = (round(wide * k), round(b[0])); f.setGlyphOrder(f.getGlyphOrder() if "notequal" in f.getGlyphOrder() else f.getGlyphOrder() + ["notequal"])
    for c in f["cmap"].tables:
        if c.isUnicode(): c.cmap[0x2260] = "notequal"
    for k in ("GSUB", "GPOS", "STAT"): f.pop(k, None) if hasattr(f, "pop") else (k in f and f.__delitem__(k))
    f.save(out)


OUT = sys.argv[1]; LINE = "ANSWERS ≠ TEACHING"; TYPE = f"{OUT}/type.ttf"; rng = np.random.default_rng(4)
if len(sys.argv) > 2: cut_type(sys.argv[2], TYPE)
INKS = np.float32([(190, 52, 34), (206, 134, 34), (30, 112, 82), (32, 62, 142), (88, 48, 132)]) / 255
lin = lambda c: ((c + .055) / 1.055) ** 2.4
def ink(t):
    """the colour at t 0..1 along the roller: where two inks meet they mix, and a mixture is always a little darker"""
    x = np.clip(t, 0, 1) * 4; k = np.minimum(x.astype(int), 3); u = x - k; s = np.clip((u - .22) / .56, 0, 1); s = (s * s * (3 - 2 * s))[..., None]; a, b = lin(INKS[k]), lin(INKS[k + 1]); return (a ** (1 - s) * b ** s * .45 + (a * (1 - s) + b * s) * .55)
back = lambda c: np.where(c < .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)

# ---- the line, letter by letter as the sorts will stand: 42 point on a 15 mm body, letterspaced a hair as metal is
EM = 15.0; big = ImageFont.truetype(TYPE, 1000); adv = [(big.getlength(ch) / 1000 + (.035 if ch != " " else .06)) * EM * .90 for ch in LINE]; adv = [max(a, 3.2) for a in adv]; json.dump(dict(line=LINE, em=EM, size=.90, adv=adv), open(f"{OUT}/advances.json", "w"))
PX = 22; W, H = 224 * PX, 58 * PX; T = tooth(W, H, 6, 1.0); m = Image.new("L", (W, H), 0); d = ImageDraw.Draw(m); f = ImageFont.truetype(TYPE, round(EM * .90 * PX)); span = sum(adv); x = (224 - span) / 2; x0 = x
for ch, w in zip(LINE, adv): d.text(((x + w / 2) * PX, H * .50 + rng.normal(0, .6)), ch, font=f, fill=255, anchor="ms"); x += w
face = np.asarray(m, np.float32) / 255; soft = lambda s: np.asarray(m.filter(ImageFilter.GaussianBlur(s)), np.float32) / 255; deep = soft(PX * .16)
rim = np.clip(face - np.clip((soft(PX * .13) - .62) / .3, 0, 1), 0, 1)                                                        # ink pushed to the edges of every stroke
up = lambda n, s: np.asarray(Image.fromarray(np.float32(rng.standard_normal((H // s + 2, W // s + 2)))).resize((W, H), Image.BICUBIC)); patch = .5 + .5 * np.tanh(up(0, 190) * .8)
cover = np.clip(face * (1.02 - np.clip((.25 + .13 * patch - T) * 2.0, 0, .26)) + rim * .35, 0, 1) * np.clip(soft(1.2) * 1.8, 0, 1)
tint = ink(((np.arange(W) / PX - x0) / span))[None]; paper = np.float32([.835, .825, .795]) * (1 + .030 * (T - .5))[..., None] * (1 + .012 * up(0, 260))[..., None]; k = (cover * .97)[..., None]
Image.fromarray(np.uint8(np.clip(back(paper * (1 - k) + tint * (1.12 - .22 * rim[..., None]) * k), 0, 1) * 255)).save(f"{OUT}/proof.png")
Image.fromarray(np.uint8(np.clip((1 - deep) * .82 + (T - .5) * .12 + .08, 0, 1) * 255)).save(f"{OUT}/proof-press.png")

# ---- what the roller has laid on the glass: several passes, each starting and stopping somewhere else
P = 14; w, h = 170 * P, 112 * P; xx = np.arange(w)[None] / P; yy = np.arange(h)[:, None] / P; full = np.zeros((h, w), np.float32); low = lambda a, b: np.asarray(Image.fromarray(np.float32(rng.standard_normal((b, a)))).resize((w, h), Image.BICUBIC))
wave, slow, streak = low(4, 9), low(3, 5), np.repeat(np.asarray(Image.fromarray(np.float32(rng.standard_normal((h // 9, 1)))).resize((1, h), Image.BICUBIC)), w, 1) + .8 * low(7, h // 5)
for a, b, off, t in ((26, 118, 0, .5), (20, 104, -1.6, .34), (34, 134, 1.3, .34), (40, 126, -.5, .3)):                          # where the roller lifts, the film thins out in streaks
    y0, y1 = 6 + off, 106 + off; side_ = np.clip((yy - y0 - .3 * slow) / .7, 0, 1) * np.clip((y1 - yy - .3 * slow) / .7, 0, 1); full += t * side_ * np.clip((xx - a - .5 * wave) / 9 + .16 * streak, 0, 1) * np.clip((b - xx - .7 * wave) / 16 + .22 * streak, 0, 1)
grain = low(w // 3, h // 5) * .6 + low(w // 9, h // 3) * .5; line = np.repeat(np.asarray(Image.fromarray(np.float32(rng.standard_normal((h // 6, 1)))).resize((1, h), Image.BICUBIC)), w, 1); lap = .5 + .5 * np.sin(xx * 2 * np.pi / 3.1 + .6 * wave)
amount = np.clip((full * 1.9 - .18 - np.clip(grain * .16, 0, .5)) * 2.2, 0, 1); thick = np.clip(full * .55 + grain * .07 + line * .05 + lap * .03, 0, 1)
Image.fromarray(np.uint8(np.dstack([amount, thick, np.zeros_like(thick)]) * 255)).save(f"{OUT}/film.png")

# ---- the stick's floor: a pica rule engraved along the front edge
R = 16; r = Image.new("L", (250 * R, 42 * R), 0); d = ImageDraw.Draw(r); f = ImageFont.truetype(TYPE, round(2.5 * R)); g = ImageFont.truetype(TYPE, round(2.2 * R))
for i in range(54):
    x = (14 + i * 4.2333) * R; L = 4.4 if i % 5 == 0 else 2.6; d.line([x, 42 * R - 1, x, (42 - L) * R], fill=255, width=3 if i % 5 == 0 else 2)
    if i % 5 == 0 and i: d.text((x, (42 - 5.0) * R), str(i), font=f, fill=255, anchor="ms")
d.text((222 * R, (42 - 9.5) * R), "PICAS", font=g, fill=255, anchor="ms"); r.filter(ImageFilter.GaussianBlur(.8)).save(f"{OUT}/rule.png"); print("line", round(span, 1), "mm")
