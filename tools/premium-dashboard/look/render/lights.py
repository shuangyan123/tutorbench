# Observatory: the five small windows in Settings ("light on the desk"), look/lights.webp. The tulips of the desk in its four
# lights (look/desk-<light>-0.webp), and first the four of them side by side for the light that follows the clock.
# python look/render/lights.py   (needs Pillow)
from pathlib import Path
from PIL import Image

LOOK = Path(__file__).resolve().parent.parent
LIGHTS = ["morning", "day", "evening", "night"]
BOX = (196, 60, 868, 900)      # of the desk's 1760 x 1440: the vase and what stands in it
W, H = 224, 280                # one window, three times its size on the page

shots = [Image.open(LOOK / f"desk-{light}-0.webp").convert("RGB").crop(BOX).resize((W, H), Image.LANCZOS) for light in LIGHTS]
sheet = Image.new("RGB", (W * 5, H))
for i, shot in enumerate(shots):
    left = W * i // 4
    sheet.paste(shot.crop((left, 0, W * (i + 1) // 4, H)), (left, 0))
    sheet.paste(shot, (W * (i + 1), 0))
sheet.save(LOOK / "lights.webp", quality=84, method=6)
print(sheet.size, (LOOK / "lights.webp").stat().st_size)
