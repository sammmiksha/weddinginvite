"""Outlines lettering from the OFL fonts in crest/fonts/ into SVG path data, so the crest never depends on
web fonts at render time.

    Cormorant Garamond (variable, wght 300-700): the Latin "K" and the tagline, the site's heading face
    Martel Bold: the Devanagari "क"
    Tiro Devanagari Hindi: the Om
"""

from __future__ import annotations

from functools import cache
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FONTS = Path(__file__).parent / "fonts"
CORMORANT = "CormorantGaramond[wght].ttf"
MARTEL = "Martel-Bold.ttf"
TIRO = "TiroDevanagariHindi-Regular.ttf"


@cache
def font(name: str, wght: int | None = None) -> TTFont:
    f = TTFont(FONTS / name)
    if wght is not None:
        f = instantiateVariableFont(f, {"wght": wght})
    return f


def _glyph_name(f: TTFont, ch: str) -> str:
    name = f.getBestCmap().get(ord(ch))
    if name is None:
        raise KeyError(f"{ch!r} not in font")
    return name


def bounds(name: str, ch: str, size: float, wght: int | None = None) -> tuple[float, float, float, float]:
    """(x0, y0, x1, y1) of the glyph drawn at `size` with its origin at (0, 0), in SVG (y-down) units."""
    f = font(name, wght)
    gs = f.getGlyphSet()
    pen = BoundsPen(gs)
    gs[_glyph_name(f, ch)].draw(pen)
    x0, y0, x1, y1 = pen.bounds
    k = size / f["head"].unitsPerEm
    return x0 * k, -y1 * k, x1 * k, -y0 * k


def glyph(name: str, ch: str, size: float, x: float, y: float, wght: int | None = None) -> str:
    """Path data for one glyph at `size` (em) with its origin (left side bearing, baseline) at (x, y)."""
    f = font(name, wght)
    gs = f.getGlyphSet()
    k = size / f["head"].unitsPerEm
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    gs[_glyph_name(f, ch)].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
    return pen.getCommands()


def advance(name: str, ch: str, size: float, wght: int | None = None) -> float:
    f = font(name, wght)
    return f["hmtx"][_glyph_name(f, ch)][0] * size / f["head"].unitsPerEm


def line(name: str, text: str, size: float, cx: float, y: float, tracking: float = 0.0, wght: int | None = None) -> str:
    """A line of text centred on cx at baseline y, `tracking` em added after every letter but the last."""
    adv = [advance(name, ch, size, wght) for ch in text]
    width = sum(adv) + tracking * size * (len(text) - 1)
    x = cx - width / 2
    out = []
    for ch, a in zip(text, adv):
        if not ch.isspace():
            out.append(glyph(name, ch, size, x, y, wght))
        x += a + tracking * size
    return "".join(out)
