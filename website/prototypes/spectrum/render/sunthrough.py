"""The sun behind a row of filled test tubes: what the water does with its light. Every tube is a lens (a cylinder with a round foot,
glass and water as one body); photons are followed through as many of them as they meet, bent, split by Fresnel's law and tinted by the
length they went through coloured water, until they land on the paper. Cycles blocks the sun at the tubes; this map is the light it lacks.
All lengths in millimetres, the tubes stand along x at y = 0."""
import math
import numpy as np


class Bench:
    def __init__(self, xs, R, foot, top, ior, ink, sigma, solids, sun, angle):
        self.xs, self.R, self.zc, self.top, self.ior = np.asarray(xs, np.float32), R, foot + R, top, ior
        self.sigma = np.zeros((len(xs), 3), np.float32); self.sigma[list(ink)] = sigma      # absorption per mm
        self.solids = solids                                                                 # boxes that stop light: (lo, hi)
        d = np.array(sun, float); self.d = -d / np.linalg.norm(d); self.angle = math.radians(angle) / 2

    def enter(self, p, d):
        """where rays from outside first meet the full part of a tube: distance, normal, which tube"""
        n = len(p); best = np.full(n, np.inf, np.float32); N = np.zeros((n, 3), np.float32); who = np.full(n, -1, np.int32)
        a = d[:, 0] ** 2 + d[:, 1] ** 2 + 1e-12
        for k, x in enumerate(self.xs):
            ox = p[:, 0] - x; b = ox * d[:, 0] + p[:, 1] * d[:, 1]; c = ox * ox + p[:, 1] ** 2 - self.R ** 2; q = b * b - a * c; i = np.nonzero((q > 0) & (c > 0) & (b < 0))[0]
            if not len(i): continue
            r = np.sqrt(q[i]); t0 = (-b[i] - r) / a[i]; t1 = (-b[i] + r) / a[i]; z0 = p[i, 2] + t0 * d[i, 2]; z1 = p[i, 2] + t1 * d[i, 2]
            t = np.full(len(i), np.inf, np.float32); m = np.zeros((len(i), 3), np.float32)
            side = (z0 >= self.zc) & (z0 <= self.top); t[side] = t0[side]; m[side, 0] = (ox[i] + t0 * d[i, 0])[side] / self.R; m[side, 1] = (p[i, 1] + t0 * d[i, 1])[side] / self.R
            over = (z0 > self.top) & (z1 < self.top) & (d[i, 2] < 0); tt = (self.top - p[i, 2]) / np.where(abs(d[i, 2]) < 1e-9, 1e-9, d[i, 2]); t[over] = tt[over]; m[over] = (0, 0, 1)
            w = ~side & ~over; oz = p[i, 2] - self.zc; B = b[i] + oz * d[i, 2]; C = ox[i] ** 2 + p[i, 1] ** 2 + oz ** 2 - self.R ** 2; Q = B * B - C; ok = w & (Q > 0)
            ts = -B - np.sqrt(np.maximum(Q, 0)); zs = p[i, 2] + ts * d[i, 2]; ok &= (zs < self.zc) & (ts > 1e-3); t[ok] = ts[ok]
            m[ok, 0] = (ox[i] + ts * d[i, 0])[ok] / self.R; m[ok, 1] = (p[i, 1] + ts * d[i, 1])[ok] / self.R; m[ok, 2] = (zs - self.zc)[ok] / self.R
            nearer = t < best[i]; j = i[nearer]; best[j] = t[nearer]; N[j] = m[nearer]; who[j] = k
        return best, N, who

    def leave(self, p, d, k):
        """where a ray inside tube k meets its wall from within"""
        ox = p[:, 0] - self.xs[k]; a = d[:, 0] ** 2 + d[:, 1] ** 2 + 1e-12; b = ox * d[:, 0] + p[:, 1] * d[:, 1]; c = ox * ox + p[:, 1] ** 2 - self.R ** 2
        t = (-b + np.sqrt(np.maximum(b * b - a * c, 0))) / a; z = p[:, 2] + t * d[:, 2]; N = np.stack([(ox + t * d[:, 0]) / self.R, (p[:, 1] + t * d[:, 1]) / self.R, 0 * t], 1)
        up = z > self.top; tt = (self.top - p[:, 2]) / np.where(abs(d[:, 2]) < 1e-9, 1e-9, d[:, 2]); t = np.where(up, tt, t); N[up] = (0, 0, 1)
        low = z < self.zc; oz = p[:, 2] - self.zc; B = b + oz * d[:, 2]; C = ox * ox + p[:, 1] ** 2 + oz ** 2 - self.R ** 2; ts = -B + np.sqrt(np.maximum(B * B - C, 0)); t = np.where(low, ts, t)
        q = p + t[:, None] * d; N[low] = np.stack([q[:, 0] - self.xs[k], q[:, 1], q[:, 2] - self.zc], 1)[low] / self.R
        return np.maximum(t, 0), N

    def stopped(self, p, d, t):
        """whether a box stands in the way before the distance t"""
        out = np.zeros(len(p), bool)
        for lo, hi in self.solids:
            with np.errstate(divide="ignore", invalid="ignore"): u = (np.array(lo, np.float32) - p) / d; v = (np.array(hi, np.float32) - p) / d
            a = np.fmin(u, v).max(1); b = np.fmax(u, v).min(1); out |= (b > np.maximum(a, 1e-3)) & (np.maximum(a, 0) < t) & (a > -1e-3)
        return out

    def light(self, box, cell, photons, seed=0, batch=3_000_000):
        """the light on the paper (z = 0) and on the tops of the first two boxes, in x0, x1, y0, y1 of `box`, one value every `cell` mm,
        as a share of the sun's own light there"""
        x0, x1, y0, y1 = box; nx, ny = round((x1 - x0) / cell), round((y1 - y0) / cell); sheets = np.zeros((3, ny, nx, 3)); rng = np.random.default_rng(seed); done = 0
        reach = self.top * abs(self.d[1] / self.d[2]) + self.R; side = self.top * abs(self.d[0] / self.d[2]) + self.R + 4
        X0, X1, Y0, Y1 = self.xs[0] - side, self.xs[-1] + side, -reach - self.R, self.R + 2; area = (X1 - X0) * (Y1 - Y0)
        while done < photons:
            n = batch; done += n; e = np.linalg.norm(np.cross(self.d, (1.0, 0, 0))); u = np.cross(self.d, (1.0, 0, 0)) / e; v = np.cross(self.d, u)
            r = self.angle * np.sqrt(rng.random(n)); f = rng.random(n) * 2 * math.pi; d = self.d + (r * np.cos(f))[:, None] * u + (r * np.sin(f))[:, None] * v; d /= np.linalg.norm(d, axis=1)[:, None]
            land = np.stack([rng.uniform(X0, X1, n), rng.uniform(Y0, Y1, n), np.zeros(n)], 1); p = (land - d * (self.top + 20) / abs(d[:, 2:3])).astype(np.float32); d = d.astype(np.float32); w = np.ones((n, 3), np.float32); met = np.zeros(n, bool)
            for step in range(7):
                t, N, k = self.enter(p, d); hit = np.isfinite(t); down = d[:, 2] < -1e-4; tz = np.where(down, -p[:, 2] / np.where(down, d[:, 2], -1), np.inf)
                blocked = self.stopped(p, d, np.where(hit, t, np.where(down, tz, 1e4)))
                for s, z in enumerate((0.0, *(hi[2] for _, hi in self.solids[:2]))):           # where it lands: on the paper, or on a shelf of the rack
                    if s: ts = np.where(down, (z - p[:, 2]) / np.where(down, d[:, 2], -1), np.inf); lo, hi = self.solids[s - 1]; q = p + np.where(np.isfinite(ts), ts, 0)[:, None] * d; fall = met & down & (ts > 1e-3) & (ts < t) & (q[:, 0] > lo[0]) & (q[:, 0] < hi[0]) & (q[:, 1] > lo[1]) & (q[:, 1] < hi[1])
                    else: fall = ~hit & down & met & ~blocked; q = p + np.where(fall, tz, 0)[:, None] * d
                    q = q[fall]; i = np.floor((q[:, 0] - x0) / cell).astype(int); j = np.floor((q[:, 1] - y0) / cell).astype(int); ok = (i >= 0) & (i < nx) & (j >= 0) & (j < ny)
                    for c in range(3): sheets[s, ..., c] += np.bincount(j[ok] * nx + i[ok], w[fall][ok, c], nx * ny).reshape(ny, nx)
                go = hit & ~blocked; p, d, w, N, k, t = p[go], d[go], w[go], N[go], k[go], t[go]
                if not len(p): break
                p = p + t[:, None] * d; cos = -(d * N).sum(1).clip(-1, 0); T, F = bend(d, N, cos, 1 / self.ior); back = rng.random(len(p)) < F
                R_ = d + 2 * cos[:, None] * N; out_p, out_d, out_w = [p[back] + 2e-3 * N[back]], [R_[back]], [w[back]]
                p, d, w, k = (p - 2e-3 * N)[~back], T[~back], w[~back], k[~back]
                for _ in range(5):                                                               # inside: out, or back in from the wall
                    if not len(p): break
                    t, N = self.leave(p, d, k); p = p + t[:, None] * d; w = w * np.exp(-self.sigma[k] * t[:, None]); cos = (d * N).sum(1).clip(0, 1); T, F = bend(d, -N, cos, self.ior); back = rng.random(len(p)) < F
                    o = ~back; out_p.append(p[o] + 2e-3 * N[o]); out_d.append(T[o]); out_w.append(w[o]); d = np.where(back[:, None], d - 2 * cos[:, None] * N, d)[back]; p = (p - 2e-3 * N)[back]; w, k = w[back], k[back]
                p, d, w = np.concatenate(out_p).astype(np.float32), np.concatenate(out_d).astype(np.float32), np.concatenate(out_w).astype(np.float32); d /= np.linalg.norm(d, axis=1)[:, None]; met = np.ones(len(p), bool)
        return sheets * (area / done) / cell ** 2


def smooth(a, s):
    """a Gaussian blur, s in cells"""
    k = np.exp(-.5 * (np.arange(-int(3 * s) - 1, int(3 * s) + 2) / s) ** 2); k /= k.sum(); r = len(k) // 2
    for ax in (0, 1): b = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(3)], mode="edge"); a = sum(w * np.take(b, np.arange(i, i + a.shape[ax]), ax) for i, w in enumerate(k))
    return a


def settle(m):
    """takes the grain of the count out: little where the light is drawn together into lines, more where it is spread thin"""
    fine, wide = smooth(m, .8), smooth(m, 3.2); lines = np.clip((smooth(m, 1.6).mean(-1, keepdims=True) - .55) / .5, 0, 1); return fine * lines + wide * (1 - lines)


def bend(d, N, cos, eta):
    """Snell and Fresnel: the bent direction, and the share thrown back (1 where nothing gets out)"""
    s2 = eta ** 2 * (1 - cos ** 2); full = s2 >= 1; ct = np.sqrt(np.maximum(1 - s2, 0)); T = eta * d + (eta * cos - ct)[:, None] * N
    rs = (eta * cos - ct) / (eta * cos + ct + 1e-9); rp = (cos - eta * ct) / (cos + eta * ct + 1e-9); return T, np.where(full, 1.0, (rs ** 2 + rp ** 2) / 2)


if __name__ == "__main__":      # a look at the map alone: python sunthrough.py OUT.png [PHOTONS]
    import sys, time
    from PIL import Image
    xs = [(k - 11.5) * 20.5 for k in range(24)]; L = 20.5 * 23 + 50; t = time.time()
    posts = [((x - 4, -13, 4), (x + 4, 13, 46)) for x in (-L / 2 + 6, L / 2 - 6, -123, 0, 123)]
    b = Bench(xs, 8.0, 4.0, 72.9, 1.4, (0, 1, 2, 11), 0.1 * (1 - np.array((.10, .42, .62))), [((-L / 2, -15, 0), (L / 2, 15, 4)), ((-L / 2, -15, 46), (L / 2, 15, 50)), *posts], (.26, .80, .74), .8)
    m = settle(b.light((-330, 330, -150, 20), .25, int(float(sys.argv[2])) if len(sys.argv) > 2 else 12_000_000)[0]); print(m.max(), m.mean(), round(time.time() - t), "s")
    Image.fromarray(np.uint8(255 * np.clip(m[::-1] / 1.5, 0, 1) ** (1 / 2.2))).save(sys.argv[1])
