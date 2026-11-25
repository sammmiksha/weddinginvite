"""The crest for the sky above the venue painting (public/assets/decor/crest-sky.webp).

crest-core.webp is the crest's paint lifted off its paper, so most of it is partly transparent: on the hero's
blue sky that lets the blue through and the artwork looks washed out. This makes it festive and bright without
moving or repainting anything — every line, caption and position stays exactly where it is:

1. Paint firmed up: each pixel's opacity strengthened (soft edges stay soft), so the sky no longer greys it.
2. Brighter and more colourful: a vibrance lift (muted colours gain the most, already-vivid ones barely move, so
   nothing turns neon), a little more light, and a gentle contrast curve for clean highlights.
3. Monogram: the K·क recoloured a rich deep green, keeping its own shading, with a thin bright gold edge.
4. Car: the olive-grey body becomes a glossy emerald; its white headlights and dark glass are left as they are.

Run from the project root: python crest/decor/build_crest_sky.py
"""

import os

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SRC = os.path.join(ROOT, "public", "assets", "decor", "crest-core.webp")
OUT = os.path.join(ROOT, "public", "assets", "decor", "crest-sky.webp")

# opacity a -> 1 - (1 - a)^FIRM: faint wash stays faint, half-transparent paint becomes nearly solid
FIRM = 1.8
VIBRANCE = 1.3  # saturation gain, weighted to muted colours: s + VIBRANCE * s * (1 - s)
BRIGHTNESS = 1.1
CONTRAST = 0.18  # strength of the S-curve on value

# where the monogram and the car sit in the 1254px crest (found from the artwork's colours)
MONOGRAM_BOX = (370, 470, 870, 780)  # left, top, right, bottom
CAR_BOX = (895, 670, 1102, 768)
DEEP_GREEN_HUE = 0.40  # ~145 degrees
EMERALD_HUE = 0.42  # ~150 degrees
GOLD_TOP = np.array([0.96, 0.82, 0.42])
GOLD_FOOT = np.array([0.76, 0.55, 0.20])


def rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    nz = d > 1e-6
    rc = np.where(nz, (mx - r) / np.where(nz, d, 1), 0)
    gc = np.where(nz, (mx - g) / np.where(nz, d, 1), 0)
    bc = np.where(nz, (mx - b) / np.where(nz, d, 1), 0)
    h = np.where(r == mx, bc - gc, np.where(g == mx, 2 + rc - bc, 4 + gc - rc))
    h = np.where(nz, (h / 6) % 1, 0)
    s = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    return np.stack([h, s, mx], -1)


def hsv_to_rgb(hsv):
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    i = np.floor(h * 6).astype(int) % 6
    f = h * 6 - np.floor(h * 6)
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    choices = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]
    out = np.zeros(h.shape + (3,))
    for k, (r, g, b) in enumerate(choices):
        m = i == k
        out[m] = np.stack([r[m], g[m], b[m]], -1)
    return out


def box_mask(shape, box):
    m = np.zeros(shape, bool)
    l, t, r, b = box
    m[t:b, l:r] = True
    return m


crest = np.asarray(Image.open(SRC).convert("RGBA"), dtype=np.float64) / 255
raw, a0 = crest[..., :3], crest[..., 3]
H, W = a0.shape

# 1. The lifted paint stores dark, fully saturated colour under partial opacity: it only looks right over its
# white paper. Take what each pixel looks like on that paper, then rebuild it at the firmer opacity so it looks
# the same over the sky (lighter colour, less sky showing through) instead of darker.
seen = raw * a0[..., None] + (1 - a0[..., None])
alpha = 1 - (1 - a0) ** FIRM
rgb = np.clip((seen - (1 - alpha[..., None])) / np.maximum(alpha[..., None], 1e-6), 0, 1)

hsv = rgb_to_hsv(rgb)
h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]

# the monogram: its dark green, inside its box (taken before the colour lift changes the greens)
dark_green = (rgb[..., 1] > rgb[..., 0] + 0.03) & (rgb[..., 1] >= rgb[..., 2]) & (v < 0.5) & (alpha > 0.5)
mono = dark_green & box_mask(alpha.shape, MONOGRAM_BOX)
labels, n = ndi.label(mono)
sizes = ndi.sum(mono, labels, range(1, n + 1))
mono = np.isin(labels, 1 + np.flatnonzero(sizes > 150))  # the letters, their tail and the heart; not stray specks

# the car's body: muted olive-greys in its box, not the bright headlights or the dark glass
car = box_mask(alpha.shape, CAR_BOX) & (alpha > 0.6) & (s < 0.45) & (v > 0.12) & (v < 0.85) & (h > 0.11) & (h < 0.47)

# 2. brighter and more colourful everywhere
s = np.clip(s + VIBRANCE * s * (1 - s), 0, 1)
v = np.clip(v * BRIGHTNESS, 0, 1)
v = np.clip(v + CONTRAST * v * (1 - v) * (v - 0.35) * 2, 0, 1)

# 3. the monogram in a rich deep green, keeping its own light and shade
h = np.where(mono, DEEP_GREEN_HUE, h)
s = np.where(mono, 0.68, s)
v = np.where(mono, np.clip(0.2 + v * 0.55, 0.2, 0.42), v)

# 4. the car in glossy emerald
h = np.where(car, EMERALD_HUE, h)
s = np.where(car, np.clip(0.42 + s * 1.2, 0, 0.82), s)
v = np.where(car, np.clip(v * 1.06, 0, 1), v)

out_rgb = hsv_to_rgb(np.stack([h, s, v], -1))

# the monogram's gold edge: a ring just outside its strokes, lit from above, softened by a hair
grown = ndi.binary_dilation(mono, iterations=3)
ring = ndi.gaussian_filter((grown & ~mono).astype(np.float64), 0.7)
ring = np.clip(ring * 1.6, 0, 1) * (1 - mono)
y = np.linspace(0, 1, H)[:, None, None]
gold = GOLD_TOP * (1 - y) + GOLD_FOOT * y
out_rgb = out_rgb * (1 - ring[..., None]) + gold * ring[..., None]
alpha = np.maximum(alpha, ring)

img = Image.fromarray(np.dstack([out_rgb, alpha[..., None]]).__mul__(255).round().clip(0, 255).astype(np.uint8), "RGBA")
img.save(OUT, "WEBP", quality=92, method=6)
print(f"{OUT}  {img.size[0]}x{img.size[1]}  {os.path.getsize(OUT) // 1024} KB  monogram px {int(mono.sum())}  car px {int(car.sum())}")
