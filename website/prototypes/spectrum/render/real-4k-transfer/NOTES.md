# Pictures redone on the graphics card, 26 December 2026

Temporary hand-over: the scene scripts, their textures and this note are here; the finished pictures are in
`../masters-transfer/real-4k/`. Remove both folders once everything has its place. Cameras and framing are the
published ones, so nothing on the pages has to move.

## How to render

`stills.py --gpu` as published, with these three rows; every other setting is the published one:

```python
    "rack": ("tubes", "{T}/tubes", (3840, 1687), 128, "INK=0,1,2,11 INKD=150 COUNT=24 STEP=20.5 SKY=0.55 SUN=7 SUNDIR=0.26,0.80,0.74 EXPO=0.35 FSTOP=16 CAM=0,-1.25,0.36 TGT=0,-0.04,0.066 LENS=85 FOCUS=0,-0.008,0.09"),
    "catalogue": ("catalogue", "{T}/cards", (1350, 1650), 192, "TINT=1.3 SKY=0.9 SUN=11 FLOOR=0.60,0.66,0.80 EXPO=0.0 FSTOP=7"),
    "recorder": ("recorder", "{T}/rec", (900, 1100), 224, RECORDER + " EXPO=0.7 FSTOP=5.6"),
```

The scripts expect to lie together in `render/`. The textures in `textures/` go into `TEX_DIR` (`cards rec meas cloche tubes knit.png`). The scans are
fetched by `fetch_scans.py` into the folder named by the environment variable `SCANS`; all are CC0, none is in
the repository:

- Poly Haven (polyhaven.com/license): `silver_oak_veneer_01`, `washed_grey_oak_veneer`, `sapele_veneer` at 4K, `oak_veneer_01` at 8K
- ambientCG (docs.ambientcg.com/license): `Terrazzo001`, `Marble012`, `Plaster001`, `Paper001` at 4K

`textures/` was made by the repository's own `*_tex.py` and `*_labels.py` scripts and `knit_texture.py`; nothing in it comes from outside.

New shared scripts: `scans.py` (a scan at its true size, brought to a given mean colour; texture coordinates for
boards; `timber()` for boxes that have none) and `sunthrough.py` (follows sunlight through the filled test tubes).
`frames.py` has one changed line: it gives the scene script its `__file__`, so that the scene can import `scans`.

## Pictures

Times are for an RTX 4060 Laptop.

| Master | Script | Size | Samples | Time | Scans |
| --- | --- | --- | --- | --- | --- |
| `rack.png` | `tubes.py` | 3840 x 1687 | 128 | 555 s, most of it the light map on the processor | none |
| `cabinet.png` | `catalogue.py` through `frames.py` (`cabinet`) | 3840 x 2240 | 160 | 84 s | silver_oak_veneer_01, Terrazzo001 |
| `catalogue.png` | `catalogue.py` | 1350 x 1650 | 192 | 26 s | the same |
| `recorder-wide.png` | `recorder.py` through `frames.py` (`recorder-wide`) | 2280 x 2100 | 192 | 60 s | sapele_veneer, Marble012, Plaster001 |
| `recorder.png` | `recorder.py` | 900 x 1100 | 224 | 15 s | the same |
| `fence.png` | `plates.py` (`fence`) | 3840 x 1600 | 128 | 61 s | washed_grey_oak_veneer |
| `measure.png` | `measure.py` | 1980 x 2420 | 192 | 45 s | none |
| `classroom.png` | `classroom.py` | 2430 x 1350 | 192 | 78 s | silver_oak_veneer_01 |
| `hooks.png` | `hooks.py` | 1980 x 2420 | 160 | 83 s | oak_veneer_01 |
| `cloche.png` | `cloche.py` | 1350 x 1650 | 256 | 21 s | none |

What changed:

- **rack** (Run): the shadows of the tubes were solid grey. The empty glass above the water now lets the sun
  through. What the water does with the light is worked out by `sunthrough.py` and laid on the paper and the
  shelves: bright curves under the round feet, blue light under the blue tubes. The first run writes that map
  (65 MB, about 8 minutes on the processor) into `TEX_DIR/tubes`; later runs read it. `INKD` is 150.
- **cabinet, catalogue** (Cases, Data): the window bars were shorter than the opening, by 9 cm and 4 cm, and their
  shadows ended in the middle of the light. They now reach from side to side. Scanned oak, every board from
  another place of the scan; a terrazzo floor instead of a flat colour, kept faint because the headline lies on it;
  handled brass; a readable label. `catalogue` is lit like the large picture; it was much darker.
- **recorder-wide, recorder** (Trials, Data): a marble bench instead of blurred clouds, a real mahogany-family
  veneer, a plaster wall. `recorder` is lit like the large picture; it was much darker.
- **fence** (essay "After you have beaten everyone"): the two lights in the sky looked like two suns. They are now
  floodlights on masts, each where the glow was. The fence and the crates go on into the mist instead of stopping
  at a straight edge; scanned grey boards.
- **measure** (Work with us): the tape looked like brass because its edges were smoothed into its flat face. It is
  flat again, with the weave of the glass fibre.
- **classroom** (essay "Why teaching does not scale"): grain in the board's frame, the chalk ledge, the rail and the
  desks; the ledge has brackets, a lip, chalk and a duster.
- **hooks** (scarf): the wool no longer shines, the fringe is plied yarn with loose hairs, the rail is scanned oak.
- **cloche** (Models): the label was burnt out by the lamp and out of focus; it can be read now.

## Ready-made web sizes

`../masters-transfer/real-4k/assets/` mirrors `assets/` and can be copied over it. It was written by
`tools/build-pictures.py` with its published sizes and qualities. It also holds what has no master here:

- **The moving parts.** `cases/drawer(-l)` (28 frames) and `results/drum(-l)` (32 frames) were rendered again to
  match the new `cabinet` and `recorder-wide`; the old frames no longer fit over them. Their edges are blended into
  the stills in the same folder, so use the two together. The PNG frames (105 MB) stay on the render machine.
- **Cooler greys.** `method/price-tag*`, `community/three-readers*` and `community/glasses` are the published
  pictures, not rendered again. Only their neutral greys lean towards the page's lavender (`cool()` below).

```python
def cool(im, share=.6):
    """what is grey in a picture leans towards the lavender of the page it lies on; what has a colour of its own keeps it"""
    a = np.asarray(im.convert("RGB"), np.float32); own = np.clip((a.max(-1) - a.min(-1)) / 46, 0, 1)[..., None]
    return Image.fromarray(np.uint8(np.clip(a * (1 + share * (1 - own) ** 1.5 * (np.array((.962, .975, 1.062), np.float32) - 1)), 0, 255)))
```

## Still to do on the pages

- `build-cases.mjs` and `data/cases/index.html`: the cabinet stands on a pale blue *terrazzo* floor (淡蓝色的水磨石地面).
- `build-placeholders.py`, `build-menu.py cases community work`, and the share cards `cases models trials community work
  essay-robots` read these pictures and have to be run again.
- The website build and its checks have not been run with these pictures.
