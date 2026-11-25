"""Web versions of the hero's venue painting (the mandap, colonnades and lotus pool behind the crest).

Source: mandap-original.jpg (2720x1536), the client's own artwork. Its sky runs down to the mandap's canopy at
46.5% of the height and is a flat #c6dcf1 at the top edge; CrestHero extends that sky upward behind the crest.

Two versions:
- wide: the whole painting (computers and tablets), at two sizes for srcset;
- phone: the centre 44% of the width, full height, so the mandap stays large on a narrow screen.

Run from the project root: python venue/build_venue.py
"""

import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "assets", "venue")
os.makedirs(OUT, exist_ok=True)

src = Image.open(os.path.join(HERE, "mandap-original.jpg")).convert("RGB")
W, H = src.size

CROPS = {
    # (left, top, right, bottom) in the original's pixels, then the widths to export
    "mandap-wide": ((0, 0, W, H), (1600, 2400)),
    "mandap-phone": ((round(W * 0.28), 0, round(W * 0.72), H), (800,)),
}

for name, (box, widths) in CROPS.items():
    crop = src.crop(box)
    for w in widths:
        h = round(crop.height * w / crop.width)
        path = os.path.join(OUT, f"{name}-{w}.webp")
        crop.resize((w, h), Image.LANCZOS).save(path, "WEBP", quality=82, method=6)
        print(f"{name}-{w}.webp  {w}x{h}  {os.path.getsize(path) // 1024} KB")
