# Vision film: "Keep asking" (dandelion)

A 43 s silent film for the About page. Six shots of one dandelion clock, rendered in Blender (Cycles) through the `bpy` Python module. Subtitles are page text over the video (zh / en), not burned in.

| Shot | Name | Seconds |
| --- | --- | --- |
| 1 | believe: the whole clock, backlit | 8 |
| 2 | ask: one seed lets go, camera follows it up | 7 |
| 3 | explore: seeds adrift | 7 |
| 4 | make: a seed touches still water, rings spread | 7 |
| 5 | see: rack focus onto one seed's crown | 9 |
| 6 | keep: the clock with a gap, two seeds leaving | 8 |

## Render

Needs Python 3.13 with `pip install bpy` (Blender 5.x) and ffmpeg.

```
python film.py FRAMES_DIR 1920 1080 16 12                 # CPU, a proof
DEVICE=OPTIX python film.py FRAMES_DIR 3840 2160 16 24    # the published film: NVIDIA RTX (or CUDA / HIP / METAL)
python assemble.py FRAMES_DIR OUT_DIR 24
```

`film.py` skips frames that already exist, so it can be stopped and resumed, or run on several machines over a shared folder. Units are millimetres (1 Blender unit = 1 mm). The final uses the crisp look: no added haze, no extra depth of field (`DOFK` unset).

## On the page

`assets/about/`: `vision-4k.webm` (AV1, only for screens with more points than 1080p on machines that decode it with ease, `about.js`), `vision.webm` (AV1) and `vision.mp4` (H.264) at 1080p, the posters, and the subtitles. `cues.json` holds the lines and their times; `tools/build-about.mjs` puts them in the page. When the length or a shot's start changes (`assemble.py` prints them), move the cues and both `.vtt` files with them. The two WebM files of December 2026 were not encoded from the master: their fine detail comes from a first 4K encode, their plain areas (sky, water, whatever is out of focus) from `vision.mp4`, whose gradients were smooth.
