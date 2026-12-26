# The books of "Why Good Learning Resources Fail to Reach the People Who Need Them": which stand where, and the front of
# every spine as a binder and a librarian left it (tooled lines, title pieces, stamped titles, shelf marks), drawn as one
# upright view of the wall at half a millimetre to the pixel.
# OUT_DIR/books.json (x, z, w, h, d, kind, dye ...), spines.png (colour), spines-mask.png (red: gold leaf, green: pasted on)
# usage: python3 shelf_texture.py OUT_DIR [FONT_DIR]
import json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]; F = sys.argv[2] if len(sys.argv) > 2 else "/usr/share/fonts/truetype/liberation"; os.makedirs(OUT, exist_ok=True)
rnd = random.Random(23); K = 2000                                                                                # pixels to the metre
X0, X1, Z0, Z1 = -1.8, .9, .95, 3.42; W, H = round((X1 - X0) * K), round((Z1 - Z0) * K)
BAYS = [-1.8, -.9, 0.0, .9]; ROWS = [(i, .08 + .33 * i) for i in range(3, 10)]; CLEAR = .33 - .024 - .012
SERIF, BOLD, ITAL, SANS, TYPE = "LiberationSerif-Regular", "LiberationSerif-Bold", "LiberationSerif-Italic", "LiberationSans-Regular", "LiberationMono-Regular"
_f = {}
def font(n, mm):
    k = (n, max(5, round(mm * 2))); _f[k] = _f.get(k) or ImageFont.truetype(f"{F}/{n}.ttf", k[1]); return _f[k]


WORKS = [("ELEMENTS", "EUCLID", "513.2"), ("DEMOCRACY AND EDUCATION", "DEWEY", "370.1"), ("EMILE", "ROUSSEAU", "370.12"), ("LOGIC", "MILL", "160"), ("PRINCIPLES OF PSYCHOLOGY", "JAMES", "150"),
         ("ESSAYS", "MONTAIGNE", "844.3"), ("THE REPUBLIC", "PLATO", "321.07"), ("ETHICS", "SPINOZA", "170"), ("NATURAL HISTORY", "PLINY", "500"), ("ORIGIN OF SPECIES", "DARWIN", "575"),
         ("ALGEBRA", "HALL & KNIGHT", "512"), ("PLANE TRIGONOMETRY", "LONEY", "516.24"), ("CALCULUS MADE EASY", "THOMPSON", "517"), ("GEOGRAPHY", "STRABO", "913"), ("POETICS", "ARISTOTLE", "808.1"),
         ("MEDITATIONS", "AURELIUS", "188"), ("HISTORIES", "HERODOTUS", "938"), ("OPTICKS", "NEWTON", "535"), ("MICROGRAPHIA", "HOOKE", "578"), ("WALDEN", "THOREAU", "818.3"),
         ("GRAMMAR", "MURRAY", "425"), ("RHETORIC", "WHATELY", "808"), ("DIALOGUES", "HUME", "192"), ("PENSEES", "PASCAL", "239"), ("TALKS TO TEACHERS", "JAMES", "371"), ("SCHOOL AND SOCIETY", "DEWEY", "370.19"),
         ("ASTRONOMY", "HERSCHEL", "520"), ("BOTANY", "GRAY", "580"), ("GEOLOGY", "LYELL", "551"), ("ARITHMETIC", "COCKER", "511"), ("THE ADVANCEMENT OF LEARNING", "BACON", "192.1"), ("ON LIBERTY", "MILL", "323.4"),
         ("GREAT DIDACTIC", "COMENIUS", "371.3"), ("CONFESSIONS", "AUGUSTINE", "242"), ("WEALTH OF NATIONS", "SMITH", "330"), ("CHEMISTRY", "FARADAY", "540"), ("MECHANICS", "MACH", "531"), ("DICTIONARY", "JOHNSON", "423")]
SETS = [("HISTORY OF ENGLAND", "MACAULAY", "942"), ("DECLINE AND FALL", "GIBBON", "937"), ("WORKS", "SHAKESPEARE", "822.33"), ("TRANSACTIONS", "ROYAL SOCIETY", "506"), ("ENCYCLOPAEDIA", "", "032"), ("WORKS", "GOETHE", "832.6"),
        ("JOURNAL OF EDUCATION", "", "370.5"), ("COLLECTED PAPERS", "", "510.8"), ("LIVES", "PLUTARCH", "920"), ("NOVELS", "ELIOT", "823.8"), ("TRAVELS", "HAKLUYT", "910.8"), ("PROCEEDINGS", "MATH. SOC.", "510.6")]
rnd.shuffle(WORKS); rnd.shuffle(SETS); ROMAN = "I II III IV V VI VII VIII IX X XI XII XIII XIV".split()
# dyes, linear light; calf and morocco for leather, buckram for cloth, paper for wrappers
LEATHER = [(.085, .034, .016), (.060, .022, .012), (.115, .052, .024), (.030, .016, .011), (.075, .013, .012), (.018, .030, .020), (.15, .078, .036)]
CLOTH = [(.012, .020, .050), (.085, .012, .014), (.014, .036, .024), (.028, .030, .034), (.010, .010, .011), (.050, .030, .016), (.040, .054, .072), (.070, .024, .012), (.10, .070, .036), (.030, .036, .022), (.055, .018, .028), (.19, .155, .105)]
PAPER = [(.58, .53, .43), (.50, .47, .41), (.42, .36, .26), (.33, .36, .36), (.55, .46, .32)]
jit = lambda c, k=.16: tuple(max(.004, v * rnd.uniform(1 - k, 1 + k) * j) for j in [rnd.uniform(1 - k, 1 + k)] for v in c)


def binding(kind=None, many=False):
    kind = kind or rnd.choices(["leather", "cloth", "paper"], [.38, .52, 0 if many else .10])[0]
    b = dict(kind=kind, dye=jit(rnd.choice({"leather": LEATHER, "cloth": CLOTH, "paper": PAPER}[kind])), w=rnd.choice([24, 28, 32, 36, 40, 46, 54]) / 1000, h=rnd.choice([.180, .198, .212, .222, .235, .248, .262, .280]), d=rnd.uniform(.135, .20))
    if kind == "leather": b.update(w=max(b["w"], .030), bands=rnd.choice([4, 5, 5, 5]), round=rnd.uniform(.20, .30), patch=rnd.choice([(.10, .012, .010), (.012, .022, .014), (.012, .011, .010), (.11, .05, .02), None]), rich=rnd.random())
    elif kind == "cloth": b.update(round=rnd.uniform(.09, .20), style=rnd.choice(["across", "down", "down", "panel"]), white=rnd.random() < .22, rule=rnd.choice([0, 1, 2, 3]))
    else: b.update(round=rnd.uniform(0, .05), w=max(.018, b["w"] * .75), style="down", ink=rnd.choice([(.02, .02, .022), (.10, .02, .018), (.02, .035, .07)]))
    if b["w"] < .034 and kind == "cloth": b["style"] = "down"
    b["age"] = rnd.random(); return b


books = []
for si, z in ROWS:
    for bi, (a, b) in enumerate(zip(BAYS, BAYS[1:])):
        x, end = a + .0185, b - .0185; first = True
        while x < end - .02:
            red = si == 9 and bi == 1 and x > a + .50 and not any(k.get("pull", 0) > .05 for k in books)
            many = rnd.random() < .46 and not red; base = binding(None, many); n = rnd.randint(3, 9) if many else 1
            what = SETS[rnd.randrange(len(SETS))] if many else WORKS[rnd.randrange(len(WORKS))]
            if red: base = dict(binding("cloth"), dye=(.24, .012, .014), w=.044, h=.262, d=.205, round=.17, style="panel", white=False, rule=3, age=.25); what = ("THE GREAT DIDACTIC", "COMENIUS", "371.3")
            tag = rnd.random() < .62
            for v in range(n):
                k = dict(base, w=base["w"] * (rnd.uniform(.86, 1.16) if many else 1), h=min(base["h"] + rnd.uniform(-.0008, .0008), CLEAR), title=what[0], author=what[1], mark=what[2], vol=v + 1 if many else 0, tag=tag and rnd.random() < .93)
                k["dye"] = jit(base["dye"], .05) if many else base["dye"]
                if x + k["w"] > end: break
                k.update(x=x, z=z, pull=.105 if red else max(0, rnd.gauss(.004, .004)), lean=0.0 if red else rnd.gauss(0, .002), age=min(1, max(0, base["age"] + rnd.uniform(-.15, .15))), seed=rnd.random())
                books.append(k); x += k["w"] + (.0012 if red else rnd.uniform(.0002, .0012))
            if red: x += .001
            elif rnd.random() < .10 and end - x > .16:                                                                     # something is out: the neighbour leans into the place
                k = dict(books[-1]); g = rnd.uniform(.035, .06); t = math.atan2(g, books[-1]["h"]) * .92
                k.update(binding("cloth")); k.update(title="", author="", mark=rnd.choice(WORKS)[2], vol=0, tag=True, x=x + g + .006, z=z, lean=-t, pull=.003, seed=rnd.random(), h=min(k["h"], .23)); what = rnd.choice(WORKS); k.update(title=what[0], author=what[1], mark=what[2])
                if k["x"] + k["w"] < end: books.append(k); x = k["x"] + k["w"] + .002

img = np.zeros((H, W, 3), np.uint8); mask = np.zeros((H, W, 3), np.uint8)
srgb = lambda c: tuple(int(round(255 * (12.92 * v if v < .0031308 else 1.055 * v ** (1 / 2.4) - .055))) for v in c)


def spine(b):
    w, h = max(8, round(b["w"] * K)), round(b["h"] * K); c = Image.new("RGB", (w, h), srgb(b["dye"])); g = Image.new("L", (w, h), 0); p = Image.new("L", (w, h), 0)
    dc, dg, dp = ImageDraw.Draw(c), ImageDraw.Draw(g), ImageDraw.Draw(p); mm = 2; mid = w / 2; kind = b["kind"]
    gold = kind != "paper" and not b.get("white")
    def ink(xy, s, f, anchor="mm", put=None):
        if gold and put is None: dg.text(xy, s, font=f, fill=235, anchor=anchor)
        else: dc.text(xy, s, font=f, fill=srgb(put or (b["ink"] if kind == "paper" else (.55, .53, .48))), anchor=anchor)
    def rule(y, t=1, x0=0, x1=None, v=230):
        if gold: dg.rectangle([x0, round(y), w if x1 is None else x1, round(y) + t - 1], fill=v)
        else: dc.rectangle([x0, round(y), w if x1 is None else x1, round(y) + t - 1], fill=srgb(b["ink"] if kind == "paper" else (.5, .48, .43)))
    def lines(s, f, most):
        out = [""]
        for word in s.split():
            t = (out[-1] + " " + word).strip()
            if dc.textlength(t, font=f) <= most or not out[-1]: out[-1] = t
            else: out.append(word)
        return out
    def across(y, s, size, most, name=BOLD):
        """a title set across the spine, as large as it can be without breaking a word"""
        while size > 1.6 and max(dc.textlength(t, font=font(name, size)) for t in s.split() or [""]) > most: size -= .2
        f = font(name, size); ls = lines(s, f, most)
        for i, t in enumerate(ls): ink((mid, y + (i - (len(ls) - 1) / 2) * size * mm * 1.12), t, f)
        return len(ls) * size * mm * 1.12
    def down(y0, y1, s, size, name=BOLD):
        f = font(name, size)
        while dc.textlength(s, font=f) > (y1 - y0) and size > 2: size -= .3; f = font(name, size)
        L = int(dc.textlength(s, font=f)) + 8; t = Image.new("L", (L, w), 0); ImageDraw.Draw(t).text((L / 2, w / 2), s, font=f, fill=235, anchor="mm"); t = t.rotate(-90, expand=True); y = int((y0 + y1) / 2 - L / 2)
        if gold: g.paste(Image.new("L", t.size, 235), (0, y), t)
        else: c.paste(Image.new("RGB", t.size, srgb(b["ink"] if kind == "paper" else (.55, .53, .48))), (0, y), t)
    vol = ROMAN[min(b["vol"], 14) - 1] if b["vol"] else ""
    if kind == "leather":
        n = b["bands"]; ys = [h * (.115 + (.80 - .115) * i / (n - 1)) for i in range(n)]; b["at"] = [1 - y / h for y in ys]; room = [0] + ys + [h]
        for y in ys:
            for s in (-1, 1): rule(y + s * 3.4 * mm - .5, 1)
        for y in (2.2 * mm, h - 3 * mm): rule(y, 2)
        for i in range(len(room) - 1):
            t, o = room[i], room[i + 1]; c0 = (t + o) / 2; hh = (o - t) / 2 - 4.2 * mm
            if i == 1 or (i == 3 and vol and n > 4):
                if b["patch"]: dc.rectangle([0, c0 - hh, w, c0 + hh], fill=srgb(b["patch"])); dp.rectangle([0, c0 - hh, w, c0 + hh], fill=255); rule(c0 - hh + 2, 1); rule(c0 + hh - 3, 1)
                if i == 1: across(c0, b["title"] if len(b["title"]) < 18 else b["title"].split()[-1], min(6.0, b["w"] * 1000 * .2), w * .9)
                else: across(c0 - 3.4 * mm, "VOL.", 3, w * .8, SERIF); across(c0 + 1.8 * mm, vol, 5.6, w * .8)
            elif i == 2 and b["author"]: across(c0, b["author"], 3.6, w * .84)
            elif 0 < i < len(room) - 1 and b["rich"] > .35 and hh > 10:                                                  # a small tool in the middle, corners round it
                r = min(hh * .55, w * .2)
                for q in range(8):
                    A = q * math.pi / 4; e = r * (1 if q % 2 == 0 else .62); dg.line([mid, c0, mid + e * math.cos(A), c0 + e * math.sin(A)], fill=215, width=1); dg.ellipse([mid + e * math.cos(A) - 1.6, c0 + e * math.sin(A) - 1.6, mid + e * math.cos(A) + 1.6, c0 + e * math.sin(A) + 1.6], fill=220)
                if b["rich"] > .7: dg.rectangle([w * .14, c0 - hh + 2, w * .86, c0 + hh - 2], outline=200)
    else:
        for i in range(b.get("rule", 0)):
            for y in (5 * mm + i * 3.2 * mm, h - 6 * mm - i * 3.2 * mm): rule(y, 2 if i == 0 else 1)
        top, wide = h * .10, b["w"] * 1000
        if b["style"] == "across": across(h * .20, b["title"], min(6.2, wide * .17), w * .84); across(h * .36, b["author"], min(3.6, wide * .1), w * .8, SERIF); vol and across(h * .52, vol, 5, w * .8)
        elif b["style"] == "panel":
            dg.rectangle([w * .1, h * .105, w * .9, h * .36], outline=230 if gold else 0, width=2); across(h * .195, b["title"], min(5.4, wide * .15), w * .70); rule(h * .275, 1, int(w * .32), int(w * .68)); across(h * .315, b["author"], 2.9, w * .66, SERIF); vol and across(h * .5, vol, 5, w * .8)
        else: down(top + 6, h * .62, b["title"] + (("  " + vol) if vol else ""), min(7.5, wide * .30)); down(h * .64, h * .80, b["author"], min(4.6, wide * .2), SERIF) if b["author"] else None
    if b["tag"] and w > 34:                                                                                                  # the shelf mark: every one at the same height above the shelf
        t, o = h - round(38 * mm), h - round(17 * mm); x0, x1 = (1, w - 2) if w < 60 else (int(mid - 27), int(mid + 27)); y = b["age"]
        dc.rectangle([x0, t, x1, o], fill=srgb((.60 - .16 * y, .56 - .18 * y, .47 - .2 * y))); dp.rectangle([x0, t, x1, o], fill=255); dg.rectangle([x0, t, x1, o], fill=0)
        for i, s in enumerate([b["mark"], (b["author"] or b["title"])[:3], f"v.{b['vol']}" if b["vol"] else ""]): dc.text((mid, t + 9 + i * 12), s, font=font(TYPE, 4.6 if w >= 46 else 3.6), fill=(40, 38, 44), anchor="mm")
    x, y = round((b["x"] - X0) * K), round((Z1 - b["z"] - b["h"]) * K)
    if x < 0 or x + w > W or y < 0 or y + h > H: return
    n = np.random.default_rng(int(b["seed"] * 1e6)); a = np.asarray(c, np.float32)
    up = lambda q: np.asarray(Image.fromarray(np.float32(q)).resize((w, h), Image.BICUBIC), np.float32)
    v = np.linspace(0, 1, h)[:, None]; tone = 1 + .10 * up(n.standard_normal((9, 3))) + .05 * up(n.standard_normal((40, 6))) + (.12 * b["age"]) * (np.exp(-v / .03) + np.exp(-(1 - v) / .03)) - .10 * np.exp(-(1 - v) / .10)
    worn = up(n.random((h // 5 + 2, w // 5 + 2))) * .6 + up(n.random((h // 14 + 2, w // 14 + 2))) * .4                          # leaf lost where hands and neighbours rubbed it
    G = np.asarray(g, np.float32) * np.clip((worn - (.10 + .20 * b["age"])) / .22, .05, 1)
    img[y:y + h, x:x + w] = np.clip(a * tone[..., None], 0, 255); mask[y:y + h, x:x + w, 0] = np.clip(G, 0, 255); mask[y:y + h, x:x + w, 1] = np.asarray(p)


for b in books: spine(b)
Image.fromarray(img).save(f"{OUT}/spines.png"); Image.fromarray(mask).save(f"{OUT}/spines-mask.png")
json.dump(dict(view=[X0, X1, Z0, Z1], bays=BAYS, rows=[z for _, z in ROWS], books=books), open(f"{OUT}/books.json", "w")); print(len(books), "books", img.shape)
