"""Derives the opening-screen pieces from the original cover art in cover/original/ (Pillow + numpy):

  public/assets/cover-velvet.webp   plain velvet: the band of cover-bg.png between its baked-in title and "Tap to open"
  public/assets/cover-corner.png    the top-left gold corner, keyed off the maroon onto transparency (CSS mirrors it)
  public/assets/envelope-royal.webp the velvet envelope with its fleur-de-lis row painted over with its own velvet
  public/assets/envelope/*.webp     that envelope cut into the layers the opening animation moves, all on the same
                                    canvas so they stack back into it: back (the dark inside), pocket (the front
                                    below the flap), flap and flap-back (its inside face), and the seal on its own

    python cover/build_cover.py
"""

import os

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "original")
OUT = os.path.join(HERE, "..", "public", "assets")

bg = Image.open(os.path.join(SRC, "cover-bg.png")).convert("RGB")
bg.crop((0, 560, 1080, 1440)).save(os.path.join(OUT, "cover-velvet.webp"), quality=90, method=6)

# corner: alpha from how far green rises above the maroon, colour un-mixed from the maroon behind it
c = np.asarray(bg.crop((0, 0, 330, 330))).astype(float)
maroon, gold = np.array([72, 12, 16.0]), np.array([236, 196, 110.0])
a = np.clip((c[..., 1] - maroon[1]) / (gold[1] - maroon[1]), 0, 1)
a = np.where(a < 0.06, 0, a)
rgb = np.clip((c - (1 - a[..., None]) * maroon) / np.maximum(a[..., None], 1e-3), 0, 255)
Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), "RGBA").save(os.path.join(OUT, "cover-corner.png"), optimize=True)

# envelope: cover the fleur-de-lis row (y 1268-1368) with the plain velvet between the seal and the row
env = Image.open(os.path.join(SRC, "envelope-velvet.png")).convert("RGBA")
y0, y1 = 1268, 1368
h = y1 - y0
patch = np.asarray(env.crop((0, 1188, env.width, 1266)).resize((env.width, h), Image.LANCZOS)).astype(float)
e = np.asarray(env).astype(float)
w = np.ones(h)
w[:16], w[-16:] = np.linspace(0, 1, 16), np.linspace(1, 0, 16)
e[y0:y1, :, :3] = e[y0:y1, :, :3] * (1 - w[:, None, None]) + patch[..., :3] * w[:, None, None]
out = Image.fromarray(e.astype(np.uint8), "RGBA")
royal = out.crop(out.getbbox())
royal.save(os.path.join(OUT, "envelope-royal.webp"), quality=92, method=6)

# ---- the envelope's moving layers (coordinates on the 881x907 envelope-royal canvas) ----
LAYERS = os.path.join(OUT, "envelope")
os.makedirs(LAYERS, exist_ok=True)
r = np.asarray(royal).astype(float)
H, W = r.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]

# the flap: a V from the top corners down to its point hidden under the seal, drawn 4x and scaled down to anti-alias
APEX = (443, 640)
big = Image.new("L", (W * 4, H * 4), 0)
ImageDraw.Draw(big).polygon([(0, 0), (W * 4, 0), (W * 4, 14 * 4), (APEX[0] * 4, APEX[1] * 4), (0, 14 * 4)], fill=255)
flap_a = np.asarray(big.resize((W, H), Image.LANCZOS)).astype(float) / 255

# the seal: wax and glint are the only gold/white there, so green separates them from the red velvet
SEAL, SEAL_R = (437, 560), 112
in_seal = (xx - SEAL[0]) ** 2 + (yy - SEAL[1]) ** 2 <= SEAL_R**2
seal_a = np.clip((r[..., 1] - 50) / 40, 0, 1) * in_seal

# velvet under the seal: flap velvet from above it, pocket velvet from below, feathered into the edge
SHIFT = 230
fill = r.copy()
up, down = np.roll(r, SHIFT, axis=0), np.roll(r, -SHIFT, axis=0)
fill[..., :3] = np.where((flap_a > 0.5)[..., None], up[..., :3], down[..., :3])
dist = np.sqrt((xx - SEAL[0]) ** 2 + (yy - SEAL[1]) ** 2)
k = np.clip((SEAL_R + 8 - dist) / 16, 0, 1)[..., None]
bare = r.copy()
bare[..., :3] = r[..., :3] * (1 - k) + fill[..., :3] * k


def layer(rgb, alpha, name):
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 255)]).astype(np.uint8), "RGBA").save(
        os.path.join(LAYERS, name), quality=90, method=6
    )


# inside of the envelope: the same velvet in shadow, deepest at the bottom of the V
shade = 0.42 - 0.14 * np.clip(yy / APEX[1], 0, 1)
layer(bare[..., :3] * shade[..., None], bare[..., 3], "back.webp")
layer(bare[..., :3], bare[..., 3] * (1 - flap_a), "pocket.webp")
layer(bare[..., :3], bare[..., 3] * flap_a, "flap.webp")
layer(bare[..., :3] * 0.5, bare[..., 3] * flap_a, "flap-back.webp")
x0, y0 = SEAL[0] - SEAL_R, SEAL[1] - SEAL_R
seal = np.dstack([r[..., :3], r[..., 3] * seal_a])[y0 : y0 + 2 * SEAL_R, x0 : x0 + 2 * SEAL_R]
layer(seal[..., :3], seal[..., 3], "seal.webp")
print(f"seal box: left {x0 / W:.4%} top {y0 / H:.4%} width {2 * SEAL_R / W:.4%}; flap hinge at {14 / H:.4%}")
