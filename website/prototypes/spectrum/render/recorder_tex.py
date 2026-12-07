# Chart paper for render/recorder.py, the Model Trials cover: one sheet that wraps the recorder's drum.
# A drum recorder's chart: value lines across, time lines as arcs (the pen swings on an arm), a heading
# band with the public dataset it will record. Nothing is plotted: no public trial has run yet.
# usage: python3 recorder_tex.py OUT_DIR
import math, os, sys
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
PX = 14                                  # pixels per mm
WMM, HMM = 292.0, 92.0                   # the drum's circumference x its paper height
W, H = int(WMM * PX), int(HMM * PX)
PAPER = (240, 238, 230); INK = (122, 112, 150); INK_L = (178, 172, 196); TEXT = (70, 64, 92)
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
SERIF = "/usr/share/fonts/truetype/freefont/FreeSerif.ttf"
im = Image.new("RGB", (W, H), PAPER); d = ImageDraw.Draw(im)

TOP, BOT = 15.0, 84.0                    # the printed field, mm from the top edge
LEFT, RIGHT = 30.0, 284.0
ARM = 150.0                              # pen-arm length: the radius of every time arc
def arc_x(x0, ymm):                      # where the time line through x0 (at mid-height) is at height ymm
    mid = (TOP + BOT) / 2
    return x0 + ARM - math.sqrt(max(ARM ** 2 - (ymm - mid) ** 2, 0))

# value lines: a light one every 2 mm, a firmer one every 10
for k in range(0, int((BOT - TOP) / 2) + 1):
    y = (TOP + 2 * k) * PX; firm = k % 5 == 0
    d.line([(LEFT * PX, y), (RIGHT * PX, y)], fill=INK if firm else INK_L, width=3 if firm else 1)
# time lines: an arc every 4 mm, a firmer one at each of the 12 sections
step = (RIGHT - LEFT - 12) / 72
for k in range(0, 73):
    x0 = LEFT + 6 + k * step; firm = k % 6 == 0
    pts = [(arc_x(x0, TOP + j * (BOT - TOP) / 40) * PX, (TOP + j * (BOT - TOP) / 40) * PX) for j in range(41)]
    d.line(pts, fill=INK if firm else INK_L, width=3 if firm else 1)
    if firm:
        n = k // 6
        f = ImageFont.truetype(MONO, int(2.4 * PX))
        lab = f"{n:02d}"
        d.text((arc_x(x0, BOT + 3) * PX - d.textlength(lab, font=f) / 2, (BOT + 1.6) * PX), lab, font=f, fill=TEXT)
# heading band
f = ImageFont.truetype(MONO, int(2.6 * PX)); fs = ImageFont.truetype(SERIF, int(4.2 * PX))
d.text((LEFT * PX, 4.2 * PX), "Trial record", font=fs, fill=TEXT)
d.text((LEFT * PX + 44 * PX, 5.6 * PX), "tutor-eval-v0.2a@0.2a.6  ·  48 public cases  ·  public trials: 0", font=f, fill=TEXT)
d.line([(LEFT * PX, 12.2 * PX), (RIGHT * PX, 12.2 * PX)], fill=INK, width=2)
# value scale at the left of the field
for k in range(0, 8):
    y = TOP + 10 * k
    if y > BOT: break
    lab = f"{70 - 10 * k}"
    d.text(((LEFT + 1.2) * PX, (y + 0.6) * PX), lab, font=ImageFont.truetype(MONO, int(2.0 * PX)), fill=TEXT)
# a fine paper tooth, so the sheet is not a flat print
import random
random.seed(5)
px = im.load()
for _ in range(W * H // 18):
    x = random.randrange(W); y = random.randrange(H); r, g, b = px[x, y]; t = random.randint(-6, 4)
    px[x, y] = (r + t, g + t, b + t)
im.save(os.path.join(OUT, "chart.png"))
print("chart", W, H)
