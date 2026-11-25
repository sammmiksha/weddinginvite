"""Mount Kailash behind the trishul, Shiva's crescent moon and the Ganga pouring from beneath it.

The range is a pale watercolour wash (lit snow faces, cool shaded faces, snow-streaked gullies) that
dissolves into the paper above the monogram; Parvati (parts/parvati.py) faces the moon across the trishul.
Ids start "sk-".
"""

from __future__ import annotations

import math

from common import GOLD_DEEP, f, linear, rng
from pen import spline, swash

FADE_Y = 462  # the range has dissolved into the paper by here, just above the monogram
# (apex x, apex y, half-width at the fade line, depth 0 far .. 1 near)
PEAKS = [
    (452, 356, 112, 0.0),
    (752, 350, 122, 0.0),
    (530, 322, 112, 0.5),
    (676, 318, 114, 0.5),
    (600, 284, 164, 1.0),
]
MOON = (462, 222, 33)


def _slope(r, ax, ay, side: int, hw: float, base: float, steps: int, jag: float) -> list[tuple[float, float]]:
    """Ridge from the apex down to the fade line on one side, steeper at the summit and spreading below,
    with small deterministic shoulders."""
    out = []
    for i in range(1, steps + 1):
        t = i / steps
        x, y = ax + side * hw * t**1.12, ay + (base - ay) * t
        if i < steps:
            x += r.uniform(-jag, jag)
            y += r.uniform(-jag, jag) * 0.5
        out.append((x, y))
    return out


def _poly(points) -> str:
    return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in points) + "Z"


def _line(points) -> str:
    return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in points)


def _peak(i: int, ax: float, ay: float, hw: float, depth: float) -> str:
    r = rng(300 + i)
    base = FADE_Y + 10
    left = _slope(r, ax, ay, -1, hw, base, 8, 2.5)
    right = _slope(r, ax, ay, 1, hw, base, 8, 2.5)
    silhouette = [(ax, ay)] + right + left[::-1]
    # the shaded east face, bounded by a crooked spine running down just right of the summit
    spine = [(ax + hw * 0.16 * (k / 7) ** 0.8 + r.uniform(-3, 3), ay + (base - ay) * k / 7) for k in range(1, 8)]
    shade = [(ax, ay)] + right + spine[::-1]
    # snow cap over the upper third, ragged where it meets the rock
    sy = ay + (base - ay) * 0.36
    lx = ax - hw * 0.36**1.12
    rx = ax + hw * 0.36**1.12
    edge = [(rx + (lx - rx) * k / 9, sy + (r.uniform(-3, 3) if k % 2 else r.uniform(4, 12))) for k in range(1, 9)]
    snow = (
        [(ax, ay)] + [p for p in right if p[1] < sy] + [(rx, sy)] + edge + [(lx, sy)]
        + [p for p in left if p[1] < sy][::-1]
    )
    # gullies: fine strokes from the ridges slanting in towards the spine, snow-filled below the cap
    gullies, streaks = [], []
    for side, ridge in ((1, right), (-1, left)):
        for k in range(1, 7):
            x0, y0 = ridge[k]
            dx = -side * r.uniform(10, 22) * (1 + k / 10)
            pts_ = [(x0, y0), (x0 + dx * 0.5 + r.uniform(-2, 2), y0 + 14 + k), (x0 + dx, y0 + 30 + 2 * k)]
            (gullies if side == 1 else streaks).append(_line(pts_))
    fade = f"sk-body{depth:g}".replace(".", "_")
    out = [
        f'<path d="{_poly(silhouette)}" fill="url(#{fade})"/>',
        f'<path d="{_poly(shade)}" fill="url(#sk-shade)" opacity="{f(0.5 + 0.4 * depth)}"/>',
        f'<path d="{_poly(snow)}" fill="#FFFDF8" opacity="{f(0.6 + 0.35 * depth)}"/>',
        f'<path d="{"".join(gullies)}" fill="none" stroke="#7F8496" stroke-width="0.9" stroke-linecap="round" '
        f'opacity="{f(0.25 + 0.25 * depth)}" mask="url(#sk-fade)"/>',
        f'<path d="{"".join(streaks)}" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" '
        f'opacity="0.7" mask="url(#sk-fade)"/>',
    ]
    return "".join(out)


def _moon() -> str:
    x, y, r = MOON
    return (
        f'<g mask="url(#sk-crescent)"><circle cx="{x}" cy="{y}" r="{r}" fill="url(#gFoilObj)" '
        f'stroke="{GOLD_DEEP}" stroke-width="1.2" filter="url(#foil)"/></g>'
    )


def _ganga() -> str:
    """The Ganga pouring from beneath Shiva's moon: a pale watercolour wash with several wavy streams of blue
    and white flowing down behind the western peaks."""
    x, y, _ = MOON
    course = spline([(x + 2, y + 30), (x - 10, y + 58), (x - 48, y + 74), (x - 70, y + 100), (x - 104, y + 116),
                     (x - 128, y + 146)], 6)
    band = swash([course[0], course[8], course[16], course[24], course[-1]], 34, 8, nib=70, taper=(0.3, 0.35))

    def stream(offset: float, amp: float, freq: float) -> list[tuple[float, float]]:
        out = []
        n = len(course)
        for i, (px, py) in enumerate(course):
            a, b = course[max(i - 1, 0)], course[min(i + 1, n - 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            d = math.hypot(dx, dy) or 1
            o = offset + amp * math.sin(i / n * math.pi * freq)
            out.append((px - dy / d * o, py + dx / d * o))
        return out[::2]

    blues = [stream(-11, 3, 3), stream(-3, 4, 4), stream(6, 3, 3.5), stream(13, 2.5, 3)]
    whites = [stream(-7, 3.5, 3.5), stream(2, 3, 4)]
    return (
        '<g filter="url(#wc)">'
        f'<path d="{band}" fill="url(#sk-water)" opacity="0.5"/>'
        f'<path d="{"".join(swash(s, 4.6, 0.8, nib=70, taper=(0.25, 0.45)) for s in blues)}" fill="#7FA0B8" opacity="0.8"/>'
        f'<path d="{"".join(swash(s, 3, 0.6, nib=70, taper=(0.3, 0.5)) for s in whites)}" fill="#FFFFFF" opacity="0.9"/>'
        "</g>"
    )


def render() -> dict:
    x, y, r = MOON
    defs = (
        "".join(
            linear(f"sk-body{d:g}".replace(".", "_"), [(0, top), (0.55, mid), (1, mid, 0)], 0, 230, 0, FADE_Y,
                   user_space=True)
            for d, top, mid in ((0.0, "#E3E1E4", "#D2CFD6"), (0.5, "#DCDADF", "#C6C3CD"), (1.0, "#D5D3DA", "#B9B7C4"))
        )
        + linear("sk-shade", [(0, "#9EA4B4"), (0.6, "#AEB2C0", 0.8), (1, "#AEB2C0", 0)], 0, 260, 0, FADE_Y,
                 user_space=True)
        + linear("sk-fadeg", [(0, "#fff"), (0.5, "#fff"), (1, "#000")], 0, 230, 0, FADE_Y, user_space=True)
        + f'<mask id="sk-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height="{FADE_Y + 20}">'
        f'<rect width="1200" height="{FADE_Y + 20}" fill="url(#sk-fadeg)"/></mask>'
        + linear("sk-water", [(0, "#B7CCDA"), (0.6, "#C8D9E3"), (1, "#DCE7EC", 0.4)], 0, 0, 1, 1)
        + f'<mask id="sk-crescent" maskUnits="userSpaceOnUse" x="{x - r - 4}" y="{y - r - 4}" width="{2 * r + 8}" '
        f'height="{2 * r + 8}"><circle cx="{x}" cy="{y}" r="{r + 2}" fill="#fff"/>'
        f'<circle cx="{x + 13}" cy="{y - 11}" r="{r - 3}" fill="#000"/></mask>'
        '<filter id="sk-soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.9"/></filter>'
    )
    peaks = "".join(_peak(i, *p) for i, p in enumerate(PEAKS))
    body = f'<g filter="url(#sk-soft)"><g filter="url(#wc)">{peaks}</g></g>' + _ganga() + _moon()
    return {"defs": defs, "back": body}
