"""Textures for the Docs cover (vellum.py): the first page of the repository's own docs/quickstart.md, set and printed in the
site's typefaces, and what somebody drew on the sheet of tracing paper that lies on it: a line round each part, a number, a
word. Both are in the page's own coordinates (A4), so the pencil sits on the print it traces.
usage: python3 vellum_tex.py QUICKSTART_MD FONT_DIR OUTDIR      (FONT_DIR: newsreader, cormorant-garamond, geist-mono as .ttf)"""
import os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from hand import Hand, spline, tooth

SRC, FONTS, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
PX = int(os.environ.get("PX", "20")); W, H = 210 * PX, 297 * PX                                         # pixels to a millimetre
def font(name, mm, **axes):
    f = ImageFont.truetype(f"{FONTS}/{name}.ttf", int(mm * PX))
    if axes: f.set_variation_by_axes([axes[k] for k in axes])
    return f
H1, H2 = font("cormorant-garamond", 11.4, wght=600), font("cormorant-garamond", 7.2, wght=600)
TEXT, BOLD, CODE = font("newsreader", 3.75, wght=400, opsz=11), font("newsreader", 3.4, wght=600, opsz=10), font("geist-mono", 3.05, wght=400)
page = Image.new("L", (W, H), 0); d = ImageDraw.Draw(page)                                               # 255 = all the ink there is
tint = Image.new("L", (W, H), 0); g = ImageDraw.Draw(tint)
L, R = 25 * PX, W - 27 * PX; y = 25 * PX; at = {}

def runs(text):
    """the words of a paragraph and the face each is set in: `code` is the typewriter's"""
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text); out = []
    for k, part in enumerate(text.split("`")):
        for w in ([part] if k % 2 else part.split()): out.append((w, k % 2 == 1))
    glued = []
    for w, c in out:                                                                                      # a comma after code stays on it, a bracket before it too
        if glued and (glued[-1][-1][0] == "(" or re.fullmatch(r"[.,;:)]+.*", w) and glued[-1][-1][1]): glued[-1].append((w, c))
        else: glued.append([(w, c)])
    return glued
def paragraph(text, y):
    lines, line, width = [], [], 0; space = d.textlength(" ", font=TEXT)
    for word in runs(text):
        n = sum(d.textlength(w, font=CODE if c else TEXT) for w, c in word)
        if line and width + space + n > R - L: lines.append(line); line, width = [], 0
        line.append(word); width += n + (space if len(line) > 1 else 0)
    lines.append(line)
    for ln in lines:
        x = L
        for word in ln:
            for w, c in word: d.text((x, y + 3.6 * PX), w, font=CODE if c else TEXT, fill=236, anchor="ls"); x += d.textlength(w, font=CODE if c else TEXT)
            x += space
        y += 5.7 * PX
    return y

lines = open(SRC, encoding="utf8").read().split("\n"); i = 0; para = []
def flush():
    global y, para
    if para: y = paragraph(" ".join(para), y) + 2.6 * PX; para = []
while i < len(lines) and y < H - 34 * PX:
    s = lines[i]
    if s.startswith("# "): d.text((L, y + 9 * PX), s[2:], font=H1, fill=250, anchor="ls"); at["title"] = (L, y, L + d.textlength(s[2:], font=H1), y + 11 * PX); y += 17 * PX
    elif s.startswith("## "): flush(); y += 5 * PX; d.text((L, y + 6 * PX), s[3:], font=H2, fill=250, anchor="ls"); at.setdefault("runs", (L, y, L + d.textlength(s[3:], font=H2), y + 7.4 * PX)); y += 12 * PX
    elif s.startswith("```"):
        flush(); j = i + 1; code = []
        while not lines[j].startswith("```"): code.append(lines[j]); j += 1
        y += PX; h = (len(code) * 5.4 + 7.4) * PX; g.rectangle([L, y, R, y + h], fill=255); d.line([(L, y), (L, y + h)], fill=200, width=max(2, PX // 4))
        for k, c in enumerate(code): d.text((L + 6 * PX, y + (7.4 + 5.4 * k) * PX), c, font=CODE, fill=246, anchor="ls")
        at["code"] = (L, y, R, y + h); y += h + 5 * PX; i = j
    elif s.startswith("|"):
        flush(); y0 = y; first = True
        while lines[i].startswith("|"):
            if "---" not in lines[i]:
                a, b = (c.strip().strip("`") for c in lines[i].strip("|").split("|")); f = BOLD if first else CODE
                d.text((L, y + 4 * PX), a, font=f, fill=240, anchor="ls"); d.text((L + 112 * PX, y + 4 * PX), b, font=f, fill=240, anchor="ls")
                d.line([(L, y + 6.3 * PX), (R, y + 6.3 * PX)], fill=230 if first else 120, width=max(1, PX // (6 if first else 10))); y += 7.2 * PX; first = False
            i += 1
        at["table"] = (L, y0, R, y); y += 5 * PX; i -= 1
    elif s.strip(): para.append(s)
    else: flush()
    i += 1
flush(); d.text((L, H - 15 * PX), "docs/quickstart.md", font=CODE, fill=150, anchor="ls"); d.text((R, H - 15 * PX), "1", font=TEXT, fill=190, anchor="rs")

grain = tooth(W, H, 5, PX / 12); fine = np.asarray(page.filter(ImageFilter.GaussianBlur(PX * .018)), np.float32) / 255
ink = np.clip(fine * (1.04 - .22 * (1 - grain) ** 2), 0, 1)[..., None]                                    # ink sits thinner in the sheet's hollows
sheet = np.array([.955, .958, .965], np.float32) * (1 - .018 * (1 - grain[..., None])); wash = (np.asarray(tint, np.float32) / 255)[..., None]
sheet = sheet * (1 - wash) + sheet * np.array([.905, .93, .945], np.float32) * wash
Image.fromarray(np.uint8(np.clip(sheet * (1 - ink) + np.array([.075, .085, .12], np.float32) * ink, 0, 1) * 255)).save(f"{OUT}/page.jpg", quality=95)

# ---- the tracing: a soft pencil, quick lines gone over twice where they matter
pen = Hand(W, H, seed=11, width=PX * .42, wobble=.018, slant=.12); r = pen.r
def rule(x0, y0, x1, y1, press=.9, twice=False):
    n = 5; bend = r.uniform(-.5, .5) * PX
    p = [(x0 + (x1 - x0) * t + r.gauss(0, .10) * PX, y0 + (y1 - y0) * t + r.gauss(0, .10) * PX) for t in np.linspace(0, 1, n)]; p[2] = (p[2][0] + bend * (abs(y1 - y0) > abs(x1 - x0)), p[2][1] + bend * (abs(x1 - x0) > abs(y1 - y0)))
    pen.line(spline(p, .8), press)
    if twice: pen.line(spline([(x + r.gauss(0, .16) * PX, y + r.gauss(.12, .16) * PX) for x, y in p], .8), press * .7)
def box(b, pad=2.6, over=3.2, twice=False):
    x0, y0, x1, y1 = b[0] - pad * PX, b[1] - pad * PX, b[2] + pad * PX, b[3] + pad * PX; o = lambda: r.uniform(.5, 1.2) * over * PX
    rule(x0 - o(), y0, x1 + o(), y0, twice=twice); rule(x1, y0 - o(), x1, y1 + o()); rule(x1 + o(), y1, x0 - o(), y1, twice=twice); rule(x0, y1 + o(), x0, y0 - o())
def number(n, x, y, size=8.4):
    s = size * PX; a = np.linspace(-.4, 2 * np.pi + .25, 40) - np.pi / 2; k = 1 + .05 * np.sin(a * 2 + n)
    pen.line(spline(list(zip(x + np.cos(a) * s * .74 * k, y + np.sin(a) * s * .70)), .8), .85); pen.write(str(n), x - s * .22, y + s * .33, s * .64, 1.05)
mx = R + 13 * PX; mid = lambda k: (at[k][1] + at[k][3]) / 2
box(at["title"], 2.2, 4); box(at["code"], 1.6, 3.4, twice=True); box(at["runs"], 1.6, 3); box((*at["table"][:3], at["table"][3]), 2.2, 3)
for n, k in enumerate(("title", "code", "table"), 1):
    x1 = at[k][2] + (2.6 if k == "title" else 2) * PX; rule(x1 + 1.5 * PX, mid(k), mx - 7.4 * PX, mid(k) + r.uniform(-1, 1) * PX, .75); number(n, mx, mid(k))
rule(mx, mid("title") + 8 * PX, mx + PX, mid("code") - 8 * PX, .8); rule(mx + PX, mid("code") + 8 * PX, mx, mid("table") - 8 * PX, .8)
pen.write("start here", at["title"][2] + 9 * PX, mid("title") - 3.4 * PX, 5.2 * PX, .9, .03)
trace = np.clip(pen.a * (.62 + .95 * tooth(W, H, 9, PX / 14)), 0, 1)
smudge = np.asarray(Image.fromarray(np.uint8(np.clip(pen.a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(PX * 1.1)), np.float32) / 255
trace = np.maximum(trace, np.clip(smudge * .16, 0, .1))
Image.fromarray(np.uint8(trace * 255)).save(f"{OUT}/trace.png")
print({k: tuple(round(v / PX, 1) for v in b) for k, b in at.items()}, "margin", mx / PX)
