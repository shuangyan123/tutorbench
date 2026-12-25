#!/usr/bin/env python3
"""Packs the frames of each moving picture into one AV1 file, a reel.

A moving picture (the cover's kaleidoscope, scrub.js, results.js, micro.js) is a folder of numbered WebP frames.
Neighboring frames are almost the same picture, and a folder of separate files pays for all of it every time: the
cover weighed 17 MB, and each frame was a request of its own. A reel keeps only what changes from one frame to the
next, in one file or a few, a fifth to a tenth of the weight. reel.js decodes it (WebCodecs) and hands the frames to the page
exactly as the folder would; a browser that cannot decode AV1 that way still gets the folder, so keep both.

A reel is one or more IVF files (the plainest container there is: a header, then each frame's bytes behind their
length), each with a key frame first and nowhere else, so each can be fetched and decoded without the others: the cover's
come one after another as the reader turns the glass. Three things in the header are ours: the width and height are the
picture's own, without the padding the codec needs; the last, otherwise unused word is the number of the file's first
frame; and behind the usual 32 bytes stand 48 more (the header says so itself), the mean colors of the first frame in
four by four fields. reel-worker.js compares them with what the browser decoded, and a browser that gets colors wrong is
given the folder instead.

    python3 website/prototypes/spectrum/tools/build-reels.py [name ...]     needs ffmpeg with SVT-AV1, Pillow and numpy

Run it after any change to the frames; tests/spectrum-site.test.ts compares the reel's record with the folder's.
"""
import glob
import hashlib
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, "..", "assets"))
RECORD = os.path.join(HERE, "reels.json")
# folder, the frames in it, constant quality (lower is finer), frames in one file
REELS = [
    # decoded whole around the reader's place: short files keep that small
    ("cover", "K_*.webp", 38, 8),
    ("cover-m", "K_*.webp", 36, 8),
    ("method/wring", "[0-9][0-9].webp", 27, 49),
    ("method/wring-l", "[0-9][0-9].webp", 27, 49),
    ("cases/drawer", "[0-9][0-9].webp", 27, 28),
    ("cases/drawer-l", "[0-9][0-9].webp", 27, 28),
    ("results/drum", "[0-9][0-9].webp", 27, 32),
    ("results/drum-l", "[0-9][0-9].webp", 27, 32),
    # the arch plays by the clock, both ways and up to 60 frames a second, so in short files; the frames for 4K screens
    # (arch/u) stay a folder: a processor needs longer for one of them as a video than the clock gives it
    ("arch/f", "[0-9][0-9][0-9].webp", 34, 8),
    ("arch/m", "[0-9][0-9][0-9].webp", 34, 12),
]
AROUND = (205, 214, 236)   # what lies outside the eyepiece: the page's own light, so its edge costs nothing


def frame(path: str) -> np.ndarray:
    """A frame's colors, padded to an even width and height by repeating its last column and row."""
    rgba = np.asarray(Image.open(path).convert("RGBA"))
    rgb = np.where(rgba[..., 3:] > 0, rgba[..., :3], np.array(AROUND, np.uint8))
    return np.pad(rgb, ((0, rgb.shape[0] % 2), (0, rgb.shape[1] % 2), (0, 0)), mode="edge").astype(np.uint8)


def folder_hash(files: list) -> str:
    digest = hashlib.sha256()
    for path in files:
        with open(path, "rb") as handle:
            digest.update(handle.read())
    return digest.hexdigest()[:16]


def means(rgb: np.ndarray) -> bytes:
    """The mean color of each of four by four fields, row by row."""
    rows = [np.array_split(row, 4, axis=1) for row in np.array_split(rgb.astype(np.float64), 4, axis=0)]
    return bytes(int(round(value)) for row in rows for field in row for value in field.mean((0, 1)))


def encode(files: list, first: int, quality: int, out: str) -> None:
    width, height = Image.open(files[0]).size
    # full-range color with the page's own transfer curve: the browser has nothing to convert but the matrix
    # four tiles a frame: a decoder works on them side by side, and a frame is there in under half the time
    encoder = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{width + width % 2}x{height + height % 2}", "-r", "30", "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=pc:flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p",
         "-color_range", "pc", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1",
         "-c:v", "libsvtav1", "-preset", "4", "-crf", str(quality), "-g", str(len(files)), "-svtav1-params", "tune=1:scd=0:lp=2:tile-columns=1:tile-rows=1", "-f", "ivf", out],
        stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    still = b""
    for path in files:
        rgb = frame(path)
        still = still or means(rgb[:height, :width])
        encoder.stdin.write(rgb.tobytes())
    encoder.stdin.close()
    if encoder.wait():
        sys.exit(f"{out}: ffmpeg failed")
    with open(out, "rb") as handle:
        ivf = handle.read()
    head = bytearray(ivf[:32])
    head[6:8] = (32 + len(still)).to_bytes(2, "little")
    head[12:14], head[14:16] = width.to_bytes(2, "little"), height.to_bytes(2, "little")
    head[24:28], head[28:32] = len(files).to_bytes(4, "little"), first.to_bytes(4, "little")
    with open(out, "wb") as handle:
        handle.write(bytes(head) + still + ivf[32:])


def build(name: str, pattern: str, quality: int, size: int) -> dict:
    files = sorted(glob.glob(os.path.join(ASSETS, name, pattern)))
    for old in glob.glob(os.path.join(ASSETS, name, "reel-*.ivf")):
        os.remove(old)
    parts = [(files[at:at + size], at, os.path.join(ASSETS, name, f"reel-{at // size:02d}.ivf")) for at in range(0, len(files), size)]
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda part: encode(part[0], part[1], quality, part[2]), parts))
    before, after = sum(map(os.path.getsize, files)), sum(os.path.getsize(part[2]) for part in parts)
    print(f"{name}: {len(files)} frames, {before // 1024} KB -> {after // 1024} KB in {len(parts)} files ({before / after:.1f} times smaller)")
    return {"frames": len(files), "per": size, "source": folder_hash(files)}


def main() -> None:
    record = {}
    if os.path.exists(RECORD):
        with open(RECORD, encoding="utf8") as handle:
            record = json.load(handle)
    chosen = [reel for reel in REELS if not sys.argv[1:] or reel[0] in sys.argv[1:]]
    for name, pattern, quality, size in chosen:
        record[name] = build(name, pattern, quality, size)
    with open(RECORD, "w", encoding="utf8") as handle:
        json.dump({name: record[name] for name, *_ in REELS if name in record}, handle, indent=1)
        handle.write("\n")


if __name__ == "__main__":
    main()
