"""Prepares the opening screen's artwork from the client's crest.

    python crest/decor/build_decor.py

From crest/source/kk-crest-client.png (watercolour on ivory paper) it divides out the paper (measured locally)
so the paper becomes pure white and grain too faint to be paint is cleared, then lifts the paint off that white
(colour-to-alpha): washes become translucent, so the crest reads as painted straight onto whatever paper lies
beneath it on the page. Writes to public/assets/decor/:

    crest-core.webp     the crest without its four corner bouquets (Shiva & Parvati, monogram, wreath, tagline)
    ganesh.webp         the Ganesh blessing recoloured to the crest's forest green, trimmed to its artwork
"""

from __future__ import annotations

import warnings
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "crest" / "source" / "kk-crest-client.png"
OUT = ROOT / "public" / "assets" / "decor"
BLOCK = 48  # the paper map is measured in blocks this size


def paper_map(img: np.ndarray) -> np.ndarray:
    """The crest's paper colour at every pixel: the median of the pale, unsaturated pixels in each block,
    painted blocks filled in from their neighbours, smoothly enlarged."""
    h, w, _ = img.shape
    gh, gw = -(-h // BLOCK), -(-w // BLOCK)
    grid = np.full((gh, gw, 3), np.nan, np.float32)
    lum, chroma = img.mean(2), img.max(2) - img.min(2)
    for i in range(gh):
        for j in range(gw):
            sl = (slice(i * BLOCK, (i + 1) * BLOCK), slice(j * BLOCK, (j + 1) * BLOCK))
            paper = (lum[sl] > 0.86) & (chroma[sl] < 0.075)
            if paper.mean() > 0.25:
                grid[i, j] = np.median(img[sl][paper], axis=0)
    with np.errstate(invalid="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN neighbourhoods while filling
        while np.isnan(grid[..., 0]).any():
            holes = np.isnan(grid[..., 0])
            pad = np.pad(grid, ((1, 1), (1, 1), (0, 0)), constant_values=np.nan)
            near = np.nanmean(np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]]), axis=0)
            grid[holes] = near[holes]
    small = Image.fromarray((np.clip(grid, 0, 1) * 255).astype(np.uint8), "RGB")
    return np.asarray(small.resize((w, h), Image.BICUBIC)).astype(np.float32) / 255


def normalise(img: np.ndarray, paper: np.ndarray, lo: float = 0.02, hi: float = 0.09) -> np.ndarray:
    """Divide out the paper, then ease anything less than `lo`–`hi` below paper white (grain) to white."""
    n = np.clip(img / np.maximum(paper, 1e-3), 0, 1)
    s = np.clip((1 - n.min(2) - lo) / (hi - lo), 0, 1)
    s = s * s * (3 - 2 * s)
    return 1 - (1 - n) * s[..., None]


def ellipse(xx, yy, cx, cy, rx, ry, feather: float = 0.12) -> np.ndarray:
    """1 inside the ellipse, 0 outside, with a soft edge `feather` wide (in ellipse radii)."""
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return np.clip((1 + feather - d) / (2 * feather), 0, 1)


def paint(n: np.ndarray) -> Image.Image:
    """Colour-to-alpha against white: the least opacity that explains each pixel as paint over white paper,
    with the paint's colour un-mixed."""
    alpha = 1 - n.min(2)
    color = np.clip(1 - (1 - n) / np.clip(alpha, 1e-4, 1)[..., None], 0, 1)
    color[alpha < 1e-3] = 1
    return Image.fromarray((np.dstack([color, alpha]) * 255).round().astype(np.uint8), "RGBA")


def save(im: Image.Image, name: str, quality: int = 82) -> None:
    im.save(OUT / name, "WEBP", quality=quality, alpha_quality=70, method=6)
    print(f"wrote public/assets/decor/{name} {im.size}")


def crest_layers() -> None:
    img = np.asarray(Image.open(SOURCE).convert("RGB")).astype(np.float32) / 255
    h, w, _ = img.shape
    n = normalise(img, paper_map(img))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # each corner bouquet: a quarter-ellipse from its corner, plus a flat one along the edge for stray leaves;
    # the radii stop short of the trishul, Parvati's hair, the hobby labels and the tagline ornament
    bouquets = (
        np.maximum(ellipse(xx, yy, 0, 0, 315, 330), ellipse(xx, yy, 0, 0, 460, 80)),
        np.maximum(ellipse(xx, yy, w, 0, 410, 320), ellipse(xx, yy, w, 0, 480, 90)),
        np.maximum(ellipse(xx, yy, 0, h, 320, 280), ellipse(xx, yy, 0, h, 390, 70)),
        np.maximum(ellipse(xx, yy, w, h, 300, 280), ellipse(xx, yy, w, h, 390, 70)),
    )
    core = 1 - (1 - n) * (1 - np.clip(sum(bouquets), 0, 1))[..., None]
    save(paint(core), "crest-core.webp")


def ganesh() -> None:
    src = Image.open(ROOT / "public" / "assets" / "PV_Paridhi_Vatsal_Logo_2.png").convert("RGBA")
    a = src.getchannel("A")
    green = Image.new("RGBA", src.size, (47, 74, 51, 255))
    green.putalpha(a)
    green = green.crop(a.point(lambda v: 255 if v > 10 else 0).getbbox())
    green.thumbnail((640, 640))
    save(green, "ganesh.webp")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    crest_layers()
    ganesh()


if __name__ == "__main__":
    main()
