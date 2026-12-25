# the plan the arch follows, in blue pencil: elevation, joints, dimension lines (no words)
import math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np
W, H = 3000, 2000; rng = np.random.default_rng(4)
im = Image.new("RGB", (W, H), (244, 247, 252)); d = ImageDraw.Draw(im, "RGBA"); ink = (38, 70, 142)
def line(p, w=5, a=235): d.line(p, fill=(*ink, a), width=round(w * 1.7), joint="curve")
for x in range(0, W, 60): d.line([(x, 0), (x, H)], fill=(120, 150, 205, 46 if x % 300 else 92), width=2)
for y in range(20, H, 60): d.line([(0, y), (W, y)], fill=(120, 150, 205, 46 if (y - 20) % 300 else 92), width=2)
cx, cy, r0, r1 = 1500, 1330, 640, 934
arc = lambda r, a0=0, a1=180: [(cx + r * math.cos(math.radians(t)), cy - r * math.sin(math.radians(t))) for t in np.linspace(a0, a1, 160)]
line(arc(r0), 8); line(arc(r1), 8)
for i in range(10):
    t = math.radians(i * 20); line([(cx + r0 * math.cos(t), cy - r0 * math.sin(t)), (cx + r1 * math.cos(t), cy - r1 * math.sin(t))], 7)
    if i in (4, 5): line([(cx, cy), (cx + r0 * math.cos(t), cy - r0 * math.sin(t))], 3, 130)
for s in (-1, 1):
    a, b = cx + s * r0, cx + s * r1; line([(a, cy), (a, cy + 330), (b, cy + 330), (b, cy), (a, cy)], 7); line([(a - s * 40, cy + 330), (b + s * 40, cy + 330), (b + s * 40, cy + 390), (a - s * 40, cy + 390), (a - s * 40, cy + 330)], 6)
line([(330, cy + 390), (W - 330, cy + 390)], 8)
for t in np.arange(cy - r1 - 120, cy + 480, 52): line([(cx, t), (cx, t + 34 if int(t / 52) % 3 else t + 10)], 3, 150)
y = cy + 520; line([(cx - r0, y), (cx + r0, y)], 4, 190)
for x in (cx - r0, cx + r0): line([(x, cy + 410), (x, y + 30)], 3, 150); line([(x - 16, y + 16), (x + 16, y - 16)], 6)
line(arc(r0 - 120, 100, 170), 3, 150)
im = im.filter(ImageFilter.GaussianBlur(.8)); n = rng.normal(0, 2.0, (H, W, 1)); im = Image.fromarray(np.clip(np.asarray(im, np.float32) + n, 0, 255).astype("uint8")); im.save("plan.png")
