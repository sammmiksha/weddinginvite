"""Calligraphic strokes shared by the crest's parts: Catmull-Rom curves, spirals and broad-nib swashes."""

from __future__ import annotations

import math

from common import f


def spline(points, per: int = 14) -> list[tuple[float, float]]:
    """Dense Catmull-Rom samples through `points` (open curve)."""
    out = []
    n = len(points)
    for i in range(n - 1):
        p0 = points[max(i - 1, 0)]
        p1, p2 = points[i], points[i + 1]
        p3 = points[min(i + 2, n - 1)]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(
                tuple(
                    0.5
                    * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                       + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)
                    for j in (0, 1)
                )
            )
    out.append(points[-1])
    return out


def spiral(cx: float, cy: float, r0: float, r1: float, a0: float, turns: float, n: int = 10) -> list[tuple[float, float]]:
    """Points of a spiral from radius r0 at angle a0 (degrees) winding `turns` (signed) down to r1."""
    pts_ = []
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0 + 360 * turns * t)
        r = r0 + (r1 - r0) * t
        pts_.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts_


def _poly(points) -> str:
    """Closed subpath, always wound the same way so overlapping pieces union under the nonzero rule."""
    area = sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]))
    if area < 0:
        points = points[::-1]
    return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in points) + "Z"


def swash(points, wmax: float, wmin: float = 1.4, nib: float = -35, taper=(0.18, 0.22), per: int = 14) -> str:
    """Broad-nib stroke through `points`: the nib (a `wmax` long edge held at `nib` degrees) swept along the
    curve, so the stroke is thick across the nib and hairline along it, plus a `wmin` hairline core. The nib
    narrows to a point over the first/last `taper` fractions of the length."""
    c = spline(points, per)
    n = len(c)
    nx, ny = math.cos(math.radians(nib)), math.sin(math.radians(nib))
    ease = []
    for i in range(n):
        t = i / (n - 1)
        e = 1.0
        if taper[0] and t < taper[0]:
            e = math.sin(math.pi / 2 * t / taper[0])
        if taper[1] and t > 1 - taper[1]:
            e = min(e, math.sin(math.pi / 2 * (1 - t) / taper[1]))
        ease.append(0.06 + 0.94 * e)
    out = []
    for i in range(n - 1):
        (x0, y0), (x1, y1) = c[i], c[i + 1]
        h0, h1 = wmax / 2 * ease[i], wmax / 2 * ease[i + 1]
        out.append(_poly([(x0 + nx * h0, y0 + ny * h0), (x1 + nx * h1, y1 + ny * h1),
                          (x1 - nx * h1, y1 - ny * h1), (x0 - nx * h0, y0 - ny * h0)]))
    left, right = [], []
    for i, (x, y) in enumerate(c):
        a, b = c[max(i - 1, 0)], c[min(i + 1, n - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 1
        w = wmin / 2 * ease[i]
        left.append((x - dy / d * w, y + dx / d * w))
        right.append((x + dy / d * w, y - dx / d * w))
    out.append(_poly(left + right[::-1]))
    return "".join(out)
