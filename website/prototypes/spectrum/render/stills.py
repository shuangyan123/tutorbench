"""The site's published stills and moving pictures, each with the settings of its published frame, rendered
large enough for a 4K screen: covers 1980 x 2420, pictures as wide as the window 3840 px wide.
usage: python stills.py TEX_DIR OUT_DIR [--gpu] [--proof] [--list] [name ...]     (no name: all, in this order)
  TEX_DIR   what the *_tex.py and *_labels.py scripts write, one folder each; the pictures of 2026-12-26 share TEX_DIR/sheets
  --gpu     on an NVIDIA card through OptiX; the scripts themselves say CPU and stay as they are
  --proof   a fifth of the size and few samples, to compare with what is published
A picture that is already in OUT_DIR is kept, so an interrupted run goes on where it stopped.
tools/build-pictures.py turns the PNGs into the page's WebPs."""
import os, shutil, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
COVER = (1980, 2420)
NEW = "{T}/sheets"                                       # the *_texture.py scripts, press_tex.py and seedtray_tex.py all write into this one folder
GLASSES = "CARDPOS=0.0,0.01,0.0002 APOS=0.0,0.012,0.0236 KEYS=0.15 KEYPOS=-0.45,0.35,0.25 KEY=8 FOCUS=0,0.012,0.02 BPOS=-0.075,0.095,0.0108 CPOS=0.065,-0.072,0.0118 CROT=20 "
CABINET = "WIDE=6 TINT=1.3 SKY=1.0 SUN=12 FLOOR=0.60,0.66,0.80"
CABINET_CAM = "n=27 cam=-0.12,-0.98,0.74 tgt=-0.12,-0.02,-0.02 lens=48 expo=0.35 fstop=16 focus=0,0.05,0.09"
RECORDER = "WALL=0.74,0.81,0.95 SKY=1.1 WIN=105 FILL=9"
RECORDER_CAM = "n=32 cam=0.10,-0.56,0.20 tgt=0.012,0,0.092 lens=52 expo=0.7 fstop=11 focus=0.04,-0.03,0.09"
BLOCKS_CAM = "n=48 cam=-0.12,-0.80,0.20 tgt=-0.080,-0.01,0.062 lens=80 expo=-0.6 fstop=16 focus=0,-0.02,0.05"
KNOB = "KEYPOS=-0.16,0.15,0.17 KEYW=0.12 KEY=3 BACKPOS=-0.05,0.06,0.03 BACK=2.5 SKY=0.5 GLINT=0.6 CG=0.6 CB=0.03 DENS=18"

# name: (script, what stands before OUT, size, samples, env)
STILLS = {
    # the essays' covers
    "pool": ("pool", "", COVER, 96, "CN=5200"),
    "doorbells": ("doorbells", "", COVER, 128, ""),
    "stones": ("stones", "", COVER, 160, "CAMX=0.5 CAMY=-0.7 CAMZ=0.7 LX=0.0 LY=1.8 FOCAL=45 FSTOP=1.4 SUNEL=12 WAVE=0.09 HAZE=0.14"),
    "eraser": ("eraser", NEW, COVER, 256, ""),
    "hooks": ("hooks", "{T}/knit.png", COVER, 160, ""),
    "hourglass": ("hourglass", "", COVER, 192, ""),
    "chalk": ("chalk", NEW, COVER, 256, ""),
    "vine": ("vine", "", COVER, 160, "ENVROT=240 FOCAL=85 CAMX=-0.06 CAMY=-0.62 CAMZ=1.05 LX=0.015 LY=0 LZ=1.2 FSTOP=2.4 SUNAZ=118 SUNEL=24 TRANS=0.55 EXPO=-0.25"),
    "musicbox": ("musicbox", "", COVER, 192, "CAMD=0.17 CAMEL=22 CAMAZ=-33 FOCAL=100 FSTOP=4 SNOW=1.4 KEY=1.4"),
    "lens": ("lens", "", COVER, 160, ""),
    "timeclock": ("timeclock", "", COVER, 192, "FONT={T}/fonts/DejaVuSans.ttf MONO={T}/fonts/DejaVuSansMono.ttf"),
    "compass": ("compass", NEW, COVER, 256, ""),
    "podium": ("podium", NEW, COVER, 320, ""),
    "piano": ("piano", "", COVER, 192, "TEX_DIR={T}/piano"),
    "ladder": ("ladder", NEW, COVER, 320, ""),
    # the sections' covers
    "measure": ("measure", "{T}/meas", COVER, 192, ""),
    "catalogue": ("catalogue", "{T}/cards", (1350, 1650), 192, "TINT=1.3 SKY=0.9 SUN=11 FLOOR=0.60,0.66,0.80 EXPO=0.0 FSTOP=7"),
    "recorder": ("recorder", "{T}/rec", (900, 1100), 224, RECORDER + " EXPO=0.7 FSTOP=5.6"),
    "cloche": ("cloche", "{T}/cloche", (1350, 1650), 256, ""),
    "seedtray": ("seedtray", NEW, (1350, 1650), 256, ""),
    "glasses": ("perspectives", "{T}/persp", (900, 1100), 224, GLASSES + "CAM=0.0,-0.19,0.25 TGT=0.0,0.03,0.0 LENS=45"),     # the menu and the link previews
    "press": ("press", NEW, (3840, 2304), 256, ""),
    # as wide as the window
    "tracing": ("vellum", "{T}/vellum", (3840, 1344), 160, "VEIL=0.72 CURL=3 PENCIL=0.05,0.0,0.0042 PENROT=160 KEY=4 FILL=1.5 SKY=0.2 CAM=0.03,-0.17,0.22 TGT=0.0,0.065,0 FOCUS=0,0.07,0"),
    "fence": ("plates", "fence", (3840, 1600), 128, ""),
    "marks": ("plates", "marks", (3840, 1600), 128, ""),
    "city": ("plates", "city", (3840, 1600), 128, ""),
    "maze": ("plates", "maze", (3840, 1600), 128, "CAM=-1.8,-10.2,9.2 TGT=1.2,8.6,0 LENS=33 SUN=9 SKY=1.3 EXPO=0.5"),
    "three-readers": ("perspectives", "{T}/persp", (3840, 2160), 160, GLASSES + "CAM=-0.05,-0.30,0.38 TGT=-0.066,0.010,0.0 LENS=40 FSTOP=11"),
    "seedtray-wide": ("seedtray", NEW, (3840, 1600), 256, "CAM=-0.10,-0.40,0.20 TGT=0.0,0.02,0.035 LENS=46 FSTOP=14"),
    "rack": ("tubes", "{T}/tubes", (3840, 1687), 128, "INK=0,1,2,11 INKD=150 COUNT=24 STEP=20.5 SKY=0.55 SUN=7 SUNDIR=0.26,0.80,0.74 EXPO=0.35 FSTOP=16 CAM=0,-1.25,0.36 TGT=0,-0.04,0.066 LENS=85 FOCUS=0,-0.008,0.09"),
    # plates inside a page
    "price-tag": ("pricetag", "{T}/tag", (3200, 2000), 256, ""),
    "classroom": ("classroom", "", (2430, 1350), 192, ""),
    "graphpaper": ("graphpaper", NEW, (2430, 1350), 256, ""),
}
# name: (move, textures, size, samples, frames: from to step, env, options)
MOVES = {
    "cabinet": ("drawer", "{T}/cards", (3840, 2240), 160, "0 0 1", CABINET, CABINET_CAM),
    "wring-still": ("wring", "{T}/gauge", (3840, 2160), 160, "0 48 48", "", BLOCKS_CAM),
    "recorder-wide": ("drum", "{T}/rec", (2280, 2100), 192, "0 0 1", RECORDER, RECORDER_CAM),
    "wring": ("wring", "{T}/gauge", (3840, 2160), 96, "0 48 1", "", BLOCKS_CAM + " border=0.63,0.12,0.82,1.0"),
    "drawer": ("drawer", "{T}/cards", (3840, 2240), 96, "0 27 1", CABINET, CABINET_CAM + " border=0.51,0.46,0.96,1.0"),
    "drum": ("drum", "{T}/rec", (2280, 2100), 96, "0 31 1", RECORDER, RECORDER_CAM + " border=0.48,0.28,0.88,0.74"),
    "knob": ("knob", "{T}/sel", (640, 640), 128, "0 24 1", KNOB, "n=24 cam=0,-0.10,0.19 tgt=0.002,-0.004,0 lens=85 focus=0,0,0.01"),
}
# the Archive's rock faces and its postcards come from a script of their own, all of them in one run:
# name: (parts, samples, env, env of a proof)
ARCHIVE = {
    "strips": ("strip", 96, "ARCHIVE_LW=3840 ARCHIVE_EV=-0.92", "ARCHIVE_LW=768"),
    "cards": ("layer blank specimen", 128, "ARCHIVE_X=2 ARCHIVE_LW=2000", "ARCHIVE_X=1 ARCHIVE_LW=800"),
}
GPU_ON = '''import bpy
def on():
    """turns the NVIDIA card on for Cycles; stops rather than fall back to the processor"""
    p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices: d.use = d.type == "OPTIX"
    if not any(d.use for d in p.devices): raise SystemExit("no OptiX device")
    return "GPU"
'''


ALL = [*STILLS, *ARCHIVE, *MOVES]


def on_the_card():
    """a copy of the scripts that renders on the graphics card"""
    to = tempfile.mkdtemp(prefix="stills-")
    for f in os.listdir(HERE):
        if f.endswith(".json"): shutil.copy(os.path.join(HERE, f), to)
        if not f.endswith(".py"): continue
        text = open(os.path.join(HERE, f), encoding="utf8").read()
        if f != "stills.py": text = text.replace('device = "CPU"', 'device = __import__("gpu_on").on()')
        open(os.path.join(to, f), "w", encoding="utf8", newline="\n").write(text)
    open(os.path.join(to, "gpu_on.py"), "w", encoding="utf8").write(GPU_ON)
    return to


def main():
    flags = [a for a in sys.argv[1:] if a.startswith("--")]; rest = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--list" in flags: print("\n".join(ALL)); return
    tex, out = (os.path.abspath(p).replace("\\", "/") for p in rest[:2]); names = rest[2:] or ALL
    proof = "--proof" in flags; gpu = "--gpu" in flags; scripts = on_the_card() if gpu else HERE
    os.makedirs(out, exist_ok=True); failed = []
    for name in names:
        if name in ARCHIVE:
            parts, spp, env, small = ARCHIVE[name]; t = time.time()
            if proof: spp, env = 24, f"{env} {small}"
            with open(os.path.join(out, name + ".log"), "w", encoding="utf8") as f:
                code = subprocess.run([sys.executable, os.path.join(scripts, "archive_parts.py"), os.path.join(out, name), str(spp), tex + "/rock", *parts.split()], stdout=f, stderr=subprocess.STDOUT, env={**os.environ, **dict(v.split("=", 1) for v in env.split())}).returncode
            if code: failed.append(name)
            print(f"{name}  {time.time() - t:.0f} s{'  FAILED' if code else ''}", flush=True); continue
        still = name in STILLS
        script, before, (w, h), spp, *more = (STILLS if still else MOVES)[name]
        frames, env, options = ("", more[0], "") if still else more
        if proof: w, h, spp = w // 5, h // 5, 24
        if proof and not still: a, b, s = frames.split(); frames = f"{a} {b} {max(1, int(b) - int(a))}"
        goal = os.path.join(out, name + ".png" if still else name)
        if still and os.path.exists(goal): print(name, "is there", flush=True); continue
        fill = lambda s: [p.replace("{T}", tex) for p in s.split()]
        size = [str(w), str(h), str(spp)]
        if still: line = [os.path.join(scripts, script + ".py"), *fill(before), goal[:-4] + ".part.png", *size]
        else: line = [os.path.join(scripts, "frames.py"), script, *fill(before), goal, *size, *frames.split(), *options.split()]
        t = time.time(); log = os.path.join(out, name + ".log")
        with open(log, "w", encoding="utf8") as f:
            code = subprocess.run([sys.executable, *line], stdout=f, stderr=subprocess.STDOUT, env={**os.environ, **dict(v.split("=", 1) for v in fill(env))}).returncode
        if still and code == 0 and os.path.exists(goal[:-4] + ".part.png"): os.replace(goal[:-4] + ".part.png", goal)
        if code or (still and not os.path.exists(goal)): failed.append(name)
        print(f"{name}  {w} x {h}, {spp} samples, {time.time() - t:.0f} s{'  FAILED, see ' + log if name in failed else ''}", flush=True)
    if gpu: shutil.rmtree(scripts, ignore_errors=True)
    if failed: sys.exit("failed: " + ", ".join(failed))


main()
