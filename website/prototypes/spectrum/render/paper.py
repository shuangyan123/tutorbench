# The grain of the site's white sheets (assets/light/paper.webp): short fibres and a fine tooth, lit from the
# upper left, as a transparent tile the page lays over the sheet's own colour (--paper in spectrum.css).
# usage: python paper.py OUT.webp [2]   2: the same sheet with twice the points, for a screen of 1.5x and more (paper-2x.webp)
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = int(sys.argv[2]) if len(sys.argv) > 2 else 1
r = np.random.default_rng(7); N = 300 * S
def blur(a, s):
    k = np.fft.fftfreq(N); g = np.exp(-2 * (np.pi * s) ** 2 * (k[:, None] ** 2 + k[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))
def noise(s):
    b = blur(r.standard_normal((N, N)), s * S); return (b - b.mean()) / b.std()
im = Image.new("L", (N, N), 0); d = ImageDraw.Draw(im)
for _ in range(110):
    x, y = r.uniform(0, N, 2); a = r.uniform(0, np.pi); L = r.uniform(8, 30) * S; c = r.uniform(-.05, .05) / S; pts = []
    for _k in range(10): pts.append((x, y)); x += np.cos(a) * L / 10; y += np.sin(a) * L / 10; a += c * L / 10 * r.uniform(.4, 1.6)
    v = int(r.uniform(50, 150))
    for ox in (-N, 0, N):
        for oy in (-N, 0, N): d.line([(p + ox, q + oy) for p, q in pts], fill=v, width=S)
fibre = np.asarray(im.filter(ImageFilter.GaussianBlur(.6 * S ** .5)), float) / 255
h = (.5 * noise(1.1) if S == 1 else .32 * noise(.55) + .42 * noise(1.1)) + .6 * noise(2.4) + .6 * noise(8)
tooth = np.roll(h, S, 0) + np.roll(h, S, 1) - np.roll(h, -S, 0) - np.roll(h, -S, 1); tooth /= tooth.std()
v = tooth * 1.7 - fibre * 10
alpha = np.clip(np.abs(v) / 255 * 2.1, 0, .15); alpha = np.round(alpha * 255 / 2) * 2
out = np.zeros((N, N, 4), np.uint8); out[..., :3] = np.where((v < 0)[..., None], (58, 66, 104), (255, 255, 255)); out[..., 3] = alpha.astype(np.uint8)
Image.fromarray(out).save(sys.argv[1], quality=1, alpha_quality=20, method=6)
