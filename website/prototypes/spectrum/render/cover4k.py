"""Issue 1's kaleidoscope for 4K screens: the 120 wedges of render_k.sh at 2160 px on the graphics card, folded to 1800.
usage: python cover4k.py RENDER_DIR OUT_DIR [--cpu] [--size 2160] [--spp 128] [frame ...]
RENDER_DIR holds mandala.py and fold.py. Frames already there are skipped, so it can be stopped and started again."""
import os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
a = sys.argv[1:]
def opt(name, default):
    if name not in a: return default
    i = a.index(name); v = int(a[i + 1]); del a[i:i + 2]; return v
cpu = "--cpu" in a; a = [x for x in a if x != "--cpu"]; size, spp = opt("--size", 2160), opt("--spp", 128)
src, out, frames = os.path.abspath(a[0]), os.path.abspath(a[1]), [int(x) for x in a[2:]] or [0, 119, 28] + list(range(120))
W, F = os.path.join(out, "wedges"), os.path.join(out, "frames"); os.makedirs(W, exist_ok=True); os.makedirs(F, exist_ok=True)
text = open(os.path.join(src, "mandala.py"), encoding="utf8").read()
if not cpu:
    assert 'cy.device = "CPU"' in text
    text = text.replace('cy.device = "CPU"', 'p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()\n'
        'for d in p.devices: d.use = d.type == "OPTIX"\nassert any(d.use for d in p.devices), "no OptiX card"\ncy.denoiser = "OPENIMAGEDENOISE"; cy.device = "GPU"')
script = os.path.join(out, "mandala_card.py"); open(script, "w", encoding="utf8").write(text)
pool, jobs = ThreadPoolExecutor(2), []
def fold(k):
    o = os.path.join(F, f"K_{k:03d}.webp"); t = o + ".tmp.png"
    subprocess.run([sys.executable, os.path.join(src, "fold.py"), os.path.join(W, f"K_{k:03d}.png"), t, "1800" if size > 1800 else str(size), "30", "--png"], check=True)
    from PIL import Image
    Image.open(t).save(o + ".tmp", "WEBP", quality=88, method=6, alpha_quality=95); os.remove(t); os.replace(o + ".tmp", o)
done = set()
for k in frames:
    if k in done: continue
    done.add(k); o = os.path.join(W, f"K_{k:03d}.png"); t0 = time.time()
    if not os.path.exists(o):
        env = dict(os.environ, PAL="cool", SEED="3", ANGLE="30", SWEEP="15", WEDGE="1", TURN=str(15 * k / 119))
        r = subprocess.run([sys.executable, script, o + ".tmp.png", str(size), str(spp)], env=env, capture_output=True, text=True, encoding="utf8", errors="replace")
        if not os.path.exists(o + ".tmp.png"): sys.exit(f"frame {k} failed:\n{r.stdout[-1500:]}\n{r.stderr[-1500:]}")
        os.replace(o + ".tmp.png", o)
    if not os.path.exists(os.path.join(F, f"K_{k:03d}.webp")): jobs.append(pool.submit(fold, k))
    print(f"frame {k}: {time.time() - t0:.0f} s, {len(done)} looked at", flush=True)
for j in jobs: j.result()
print("ALL DONE", len(os.listdir(F)), "frames", flush=True)
