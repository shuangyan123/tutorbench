"""Drops of ink dried on paper: six of them in a row, for the plates that count (look.css, .heat).
usage: python blots.py OUT_DIR      (needs numpy and pillow)"""
import os, sys
import numpy as np
from PIL import Image
S, K, n = 210, 3, 6
rng = np.random.default_rng(23)
def blur(a, r):     # Gaussian, through the frequencies: no steps in a soft tone
    f = np.fft.fftfreq(a.shape[0]); g = np.exp(-2 * (np.pi * r) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * g).real
def noise(N, r):
    b = blur(rng.random((N, N)), r); return (b - b.mean()) / b.std()
step = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def drop(i):
    N = S * K; y, x = np.mgrid[0:N, 0:N] / N - .5
    x, y = x + rng.normal(0, .004), y + rng.normal(0, .004)
    turn = np.arctan2(y, x); R = .385 + sum(rng.normal(0, .0085 / k ** .8) * np.cos(k * turn + rng.random() * 6.3) for k in range(2, 9))
    # the edge follows the cloth of the paper: long fibres pull the ink out a little
    fibre = noise(N, 2.2 * K) * .0032 + noise(N, 7 * K) * .0046 + blur(noise(N, .8 * K), 1) * .0014
    r = np.hypot(x, y * (1 + rng.normal(0, .02))) + fibre
    inside = 1 - step(r, R - .006, R + .005)
    deep = np.clip(1 - r / R, 0, 1)
    rim = np.exp(-((r - (R - .012)) / .011) ** 2)                               # pigment gathers where the drop dried last
    pool = noise(N, 34 * K) * .06 + noise(N, 11 * K) * .035 + noise(N, 1.1 * K) * .022
    tone = .845 + .16 * rim - .13 * step(deep, .05, .42) + .08 * step(deep, .5, 1) + pool
    a = np.clip(inside * np.clip(tone, .45, .985), 0, 1)
    halo = np.exp(-np.clip(r - R, 0, None) / .008) * (1 - inside) * .16          # a breath of wet around it
    for _ in range(rng.integers(0, 3)):                                          # what splashed off
        t, d, q = rng.random() * 6.3, R + .028 + rng.random() * .045, .004 + rng.random() * .008
        a = np.maximum(a, (1 - step(np.hypot(x - np.cos(t) * d, y - np.sin(t) * d) + fibre * .5, q, q + .004)) * .82)
    a = np.maximum(a, halo)
    ink, thin = np.array([28, 31, 58.]), np.array([57, 65, 124.])
    mix = np.clip((tone - .62) / .3, 0, 1)[..., None]
    rgb = thin * (1 - mix) + ink * mix
    out = np.dstack([rgb, a * 255]).clip(0, 255)
    pre = np.dstack([out[..., :3] * a[..., None], a * 255]).clip(0, 255).astype("uint8")
    small = np.asarray(Image.fromarray(pre, "RGBA").resize((S, S), Image.LANCZOS), float); al = np.maximum(small[..., 3:] / 255, 1e-3)
    return np.dstack([np.clip(small[..., :3] / al, 0, 255), small[..., 3]]).astype("uint8")
Image.fromarray(np.hstack([drop(i) for i in range(n)]), "RGBA").save(os.path.join(sys.argv[1], "blots.webp"), quality=82, alpha_quality=88, method=6)
