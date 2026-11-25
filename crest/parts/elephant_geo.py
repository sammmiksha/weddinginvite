"""Geometry helpers for the elephant: Catmull-Rom splines, sampling, offsets and tapered tubes."""

from __future__ import annotations

import math

from common import f


def _pt(p):
    return (p[0], p[1])


def spline(points, closed: bool = True, tension: float = 1.0) -> str:
    """Smooth cubic path through `points`. A point given as (x, y, True) is a corner (no smoothing through it)."""
    n = len(points)
    P = [_pt(p) for p in points]
    corner = [len(p) > 2 and bool(p[2]) for p in points]

    def get(i):
        if closed:
            return P[i % n]
        return P[max(0, min(n - 1, i))]

    def tangent(i, out: bool):
        k = i % n if closed else max(0, min(n - 1, i))
        if corner[k]:
            q = get(i + 1) if out else get(i - 1)
            p = P[k]
            return ((q[0] - p[0]) / 3 * (1 if out else -1), (q[1] - p[1]) / 3 * (1 if out else -1))
        a, b = get(i - 1), get(i + 1)
        return ((b[0] - a[0]) / 6 * tension, (b[1] - a[1]) / 6 * tension)

    d = [f"M{f(P[0][0])} {f(P[0][1])}"]
    segs = n if closed else n - 1
    for i in range(segs):
        p1, p2 = get(i), get(i + 1)
        t1 = tangent(i, True)
        t2 = tangent(i + 1, False)
        c1 = (p1[0] + t1[0], p1[1] + t1[1])
        c2 = (p2[0] - t2[0], p2[1] - t2[1])
        d.append(f"C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}")
    if closed:
        d.append("Z")
    return "".join(d)


def sample(points, step: float = 1.5, closed: bool = False):
    """Dense polyline along the Catmull-Rom curve through `points` (corners ignored)."""
    P = [_pt(p) for p in points]
    n = len(P)

    def get(i):
        if closed:
            return P[i % n]
        return P[max(0, min(n - 1, i))]

    out = []
    segs = n if closed else n - 1
    for i in range(segs):
        p0, p1, p2, p3 = get(i - 1), get(i), get(i + 1), get(i + 2)
        length = math.dist(p1, p2)
        m = max(2, int(length / step))
        for j in range(m):
            t = j / m
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append((x, y))
    if not closed:
        out.append(P[-1])
    return out


def arclen(poly):
    s = [0.0]
    for a, b in zip(poly, poly[1:]):
        s.append(s[-1] + math.dist(a, b))
    return s


def normals(poly):
    """Unit normal (-dy, dx) at each vertex of a polyline."""
    out = []
    n = len(poly)
    for i in range(n):
        a = poly[max(0, i - 1)]
        b = poly[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        out.append((-dy / L, dx / L))
    return out


def at(poly, frac):
    """Point, unit tangent and unit normal at arc-length fraction `frac` along the polyline."""
    s = arclen(poly)
    target = frac * s[-1]
    for i in range(1, len(s)):
        if s[i] >= target:
            seg = s[i] - s[i - 1] or 1
            u = (target - s[i - 1]) / seg
            a, b = poly[i - 1], poly[i]
            x = a[0] + (b[0] - a[0]) * u
            y = a[1] + (b[1] - a[1]) * u
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy) or 1
            return (x, y), (dx / L, dy / L), (-dy / L, dx / L)
    a, b = poly[-2], poly[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1
    return b, (dx / L, dy / L), (-dy / L, dx / L)


def offset(poly, dist):
    """Offset a polyline along its normals; `dist` may be a number or a function of arc fraction."""
    s = arclen(poly)
    total = s[-1] or 1
    out = []
    for p, nrm, si in zip(poly, normals(poly), s):
        d = dist(si / total) if callable(dist) else dist
        out.append((p[0] + nrm[0] * d, p[1] + nrm[1] * d))
    return out


def thin(poly, every: float = 6.0):
    """Keep roughly one vertex per `every` units (for re-splining dense polylines)."""
    out = [poly[0]]
    acc = 0.0
    for a, b in zip(poly, poly[1:]):
        acc += math.dist(a, b)
        if acc >= every:
            out.append(b)
            acc = 0.0
    if out[-1] != poly[-1]:
        out.append(poly[-1])
    return out


def tube(center, width, step: float = 1.2):
    """Tapered tube around a centreline. Returns (closed outline path, left side, right side, centre polyline).
    `width(frac)` is the full width at arc fraction frac. The end cap is rounded."""
    c = sample(center, step)
    left = offset(c, lambda u: width(u) / 2)
    right = offset(c, lambda u: -width(u) / 2)
    end = c[-1]
    (ex, ey), (tx, ty), _ = at(c, 1.0)
    r = width(1.0) / 2
    cap = [(end[0] + tx * r * 0.9, end[1] + ty * r * 0.9)]
    outline = thin(left, 5) + cap + list(reversed(thin(right, 5)))
    return spline(outline, closed=True), left, right, c


def poly_d(poly, closed=False) -> str:
    d = "M" + " L".join(f"{f(x)} {f(y)}" for x, y in poly)
    return d + ("Z" if closed else "")


def smooth_open(poly, every: float = 5.0) -> str:
    return spline(thin(poly, every), closed=False)
