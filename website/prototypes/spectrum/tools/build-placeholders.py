#!/usr/bin/env python3
"""Tiny stand-ins for the site's pictures: tools/placeholders.json.

While a picture is on its way, the page shows a blurred stand-in of it in the same place (spectrum.css,
img[data-soft]). Each stand-in is the picture itself at 20 pixels wide, as a WebP of about 120 bytes; the site build
writes it into the page beside the picture (src/cli/spectrum-site.ts, withPlaceholders). Pictures under 200 pixels
wide, drawings (SVG) and cut-outs with transparent parts have none.

usage: python3 tools/build-placeholders.py        (Pillow; run it after adding or replacing a picture)
"""
import base64
import io
import json
import re
from pathlib import Path

from PIL import Image

PROTO = Path(__file__).resolve().parent.parent


def stand_in(path):
    im = Image.open(path)
    if "A" in im.getbands() and im.getchannel("A").getextrema()[0] < 250:
        return None
    im = im.convert("RGB")
    small = im.resize((20, max(2, round(20 * im.height / im.width))), Image.Resampling.BOX)
    out = io.BytesIO()
    small.save(out, "WEBP", quality=46, method=6)
    return base64.b64encode(out.getvalue()).decode()


def main():
    found = {}
    for page in sorted(PROTO.rglob("*.html")):
        html = page.read_text(encoding="utf-8")
        for tag in re.findall(r"<img\b[^>]*>", html):
            src = re.search(r'\bsrc="([^"]+\.(?:webp|png|jpe?g))"', tag)
            width = re.search(r'\bwidth="(\d+)"', tag)
            if not src or not width or int(width[1]) < 200 or src[1].startswith(("http", "data:")):
                continue
            file = (page.parent / src[1]).resolve()
            key = file.relative_to(PROTO).as_posix()
            if key not in found and file.exists():
                found[key] = stand_in(file)
    kept = {k: v for k, v in sorted(found.items()) if v}
    out = PROTO / "tools" / "placeholders.json"
    out.write_text(json.dumps(kept, indent=0) + "\n", encoding="utf-8")
    print(f"{len(kept)} pictures, {out.stat().st_size} bytes; without one: {', '.join(k for k, v in found.items() if not v)}")


if __name__ == "__main__":
    main()
