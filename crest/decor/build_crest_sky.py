"""The crest for the sky above the venue painting (public/assets/decor/crest-sky.webp).

crest-core.webp is the crest's paint lifted off its paper, so most of it is partly transparent: on the hero's
blue sky that lets the blue through and the artwork looks washed out. Here the paint is firmed up (each pixel's
opacity strengthened, soft edges kept soft) and its colours made a little richer and brighter, so the crest sits
on the sky as vivid, solid paint: the deep green monogram, warm faces, bright flowers.

Run from the project root: python crest/decor/build_crest_sky.py
"""

import os

import numpy as np
from PIL import Image, ImageEnhance

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SRC = os.path.join(ROOT, "public", "assets", "decor", "crest-core.webp")
OUT = os.path.join(ROOT, "public", "assets", "decor", "crest-sky.webp")

# opacity a -> 1 - (1 - a)^FIRM: faint wash stays faint, half-transparent paint becomes nearly solid
FIRM = 1.8
SATURATION = 1.15
BRIGHTNESS = 1.05

crest = Image.open(SRC).convert("RGBA")
alpha = np.asarray(crest.getchannel("A"), dtype=np.float32) / 255
rgb = crest.convert("RGB")
rgb = ImageEnhance.Color(rgb).enhance(SATURATION)
rgb = ImageEnhance.Brightness(rgb).enhance(BRIGHTNESS)
firm = 1 - (1 - alpha) ** FIRM
out = Image.fromarray(np.dstack([np.asarray(rgb), (firm * 255).round().astype(np.uint8)]), "RGBA")
out.save(OUT, "WEBP", quality=90, method=6)
print(f"{OUT}  {out.size[0]}x{out.size[1]}  {os.path.getsize(OUT) // 1024} KB")
