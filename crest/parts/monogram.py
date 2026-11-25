"""The K·क monogram, the Om above the crest and the tagline beneath it.

Koshal's Latin "K" (Cormorant Garamond, the site's heading face) and Krishna's Devanagari "क" (Martel Bold)
share one long shirorekha and a heart between them; broad-nib swashes curl out of the K's waist and sweep
from the क's foot under both letters. All lettering is outlined glyphs (crest/glyphs.py). Ids start "mg-".
"""

from __future__ import annotations

import glyphs
from common import GOLD_DEEP, MAROON, f, linear
from pen import spiral, swash

CX = 600
BASE = 702  # baseline of both letters
K_SIZE = 404  # Cormorant cap height 0.625 em -> K stands 252 tall
K_X = 262  # K origin
KA_SIZE = 352
KA_X = 622  # क origin
KA_TOP = BASE - 246  # top of the क's shirorekha
HEART = (571, BASE - 118, 23)  # centre and half-width of the heart between the letters
BAR_X = 548  # the shirorekha, drawn on to the left, ends in a point here
OM = (600, 40, 132)  # centre x, top y, size
TAGLINE_Y = (1028, 1070)


def heart(cx: float, cy: float, r: float) -> str:
    """Heart of half-width r centred on (cx, cy), lobes up, a fine point below."""
    pts_ = [
        (0, 0.98), (-0.26, 0.62), (-1, 0.22), (-1, -0.3), (-1, -0.72), (-0.7, -0.96), (-0.42, -0.96),
        (-0.2, -0.96), (-0.04, -0.82), (0, -0.6), (0.04, -0.82), (0.2, -0.96), (0.42, -0.96), (0.7, -0.96),
        (1, -0.72), (1, -0.3), (1, 0.22), (0.26, 0.62), (0, 0.98),
    ]
    p = [(cx + x * r, cy + y * r) for x, y in pts_]
    d = f"M{f(p[0][0])} {f(p[0][1])}"
    for i in range(1, len(p), 3):
        a, b, c = p[i], p[i + 1], p[i + 2]
        d += f"C{f(a[0])} {f(a[1])} {f(b[0])} {f(b[1])} {f(c[0])} {f(c[1])}"
    return d + "Z"


def letters() -> str:
    k = glyphs.glyph(glyphs.CORMORANT, "K", K_SIZE, K_X, BASE, wght=700)
    ka_y = KA_TOP + 0.657 * KA_SIZE  # Martel's shirorekha top sits 0.657 em above its origin
    ka = glyphs.glyph(glyphs.MARTEL, "क", KA_SIZE, KA_X, ka_y)
    return k + ka


def bar() -> str:
    """The क's shirorekha drawn on to the left over the heart, ending in a fine point just past the K's arm."""
    top, th = KA_TOP, 0.089 * KA_SIZE
    x1 = KA_X + 0.1 * KA_SIZE
    x0 = BAR_X
    return (
        f"M{f(x0)} {f(top + th * 0.55)}"
        f"C{f(x0 + 14)} {f(top + th * 0.2)} {f(x0 + 30)} {f(top)} {f(x0 + 60)} {f(top)}"
        f"L{f(x1)} {f(top)}L{f(x1)} {f(top + th)}L{f(x0 + 60)} {f(top + th)}"
        f"C{f(x0 + 34)} {f(top + th)} {f(x0 + 16)} {f(top + th * 0.85)} {f(x0)} {f(top + th * 0.55)}Z"
    )


def swashes() -> str:
    """Scroll leaving the K's waist to the left, and the tail continuing the क's lower hook back under the heart."""
    curl = [(K_X + 60, BASE - 118), (K_X + 10, BASE - 98), (K_X - 40, BASE - 104), (K_X - 76, BASE - 138)]
    curl += spiral(K_X - 50, BASE - 160, 34, 9, 140, 0.85, 12)[1:]
    # the tail leaves the क's lower hook through its slanted end (Martel's outline: a 40.5-unit cut at 39.4°,
    # the stroke heading 123°): the nib is held along that cut at the hook's full width, so the stroke
    # continues the letter without a seam
    tail = [
        (KA_X + 252, BASE - 41.8), (KA_X + 233.4, BASE - 13.3), (KA_X + 196, BASE + 26), (KA_X + 120, BASE + 48),
        (KA_X + 30, BASE + 52), (HEART[0] + 36, BASE + 44), (HEART[0] + 4, BASE + 34), (HEART[0] - 4, BASE + 18),
        (HEART[0] + 8, BASE + 6),
    ]
    return (
        swash(curl, 21, 1.4, nib=-35, taper=(0.12, 0.4))
        + swash(tail, 40.5, 1.4, nib=39.4, taper=(0, 0.72))
    )


def om() -> str:
    cx, top, size = OM
    x0, y0, x1, y1 = glyphs.bounds(glyphs.TIRO, "\u0950", size)
    return glyphs.glyph(glyphs.TIRO, "\u0950", size, cx - (x0 + x1) / 2, top - y0)


def om_drop() -> str:
    """Small gold pendant between the Om and the trishul: a dot over a slim lozenge."""
    cx, top, size = OM
    y = top + size * 0.82
    return (
        f'<g fill="url(#gFoilObj)" filter="url(#foil)">'
        f'<circle cx="{cx}" cy="{f(y + 10)}" r="3"/>'
        f'<path d="M{cx} {f(y + 18)}L{cx + 5} {f(y + 30)}L{cx} {f(y + 44)}L{cx - 5} {f(y + 30)}Z"/>'
        "</g>"
    )


def tagline() -> str:
    y1, y2 = TAGLINE_Y
    t = glyphs.line(glyphs.CORMORANT, "TOGETHER IN EVERY VIEW,", 33, CX, y1, tracking=0.16, wght=500)
    t += glyphs.line(glyphs.CORMORANT, "FOREVER IN EVERY VOW.", 33, CX, y2, tracking=0.16, wght=500)
    # gold rule either side of a small heart beneath
    hy = y2 + 34
    rule = (
        f"M{CX - 26} {hy}C{CX - 70} {hy - 1} {CX - 110} {hy + 1} {CX - 150} {hy}"
        f"M{CX + 26} {hy}C{CX + 70} {hy - 1} {CX + 110} {hy + 1} {CX + 150} {hy}"
    )
    return (
        f'<path d="{t}" fill="{MAROON}"/>'
        f'<path d="{rule}" fill="none" stroke="url(#gFoilH)" stroke-width="1.6" stroke-linecap="round" filter="url(#foil)"/>'
        f'<g fill="url(#gFoilObj)" filter="url(#foil)">'
        f'<path d="M{CX - 156} {hy}l-5 -4l-5 4l5 4Z"/><path d="M{CX + 156} {hy}l5 -4l5 4l-5 4Z"/></g>'
        f'<path d="{heart(CX, hy, 9)}" fill="{MAROON}"/>'
    )


def render() -> dict:
    defs = linear("mg-mar", [(0, "#9C2B27"), (0.5, "#89211E"), (1, "#6A1416")], 520, KA_TOP, 680, BASE + 80,
                  user_space=True)
    ink = 'fill="url(#mg-mar)"'
    body = (
        f'<path d="{om()}" fill="url(#gFoilObj)" stroke="{GOLD_DEEP}" stroke-width="0.6" filter="url(#foil)"/>'
        + om_drop()
        + f'<path d="{swashes()}" {ink}/>'
        + f'<path d="{letters()}" {ink}/>'
        + f'<path d="{bar()}" {ink}/>'
        + f'<path d="{heart(*HEART)}" {ink}/>'
        + tagline()
    )
    return {"defs": defs, "middle": body}
