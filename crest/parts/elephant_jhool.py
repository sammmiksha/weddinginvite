"""The elephant's velvet jhool: deep rose field in a maroon border, gold zari vine, medallion, paisleys and buti,
a scalloped gold edge and tassels. Drawn over the elephant's back, under the howdah and the ear."""

from __future__ import annotations

import math

from common import FOIL_STOPS, INK, MAROON, MAROON_DEEP, f, linear, radial, rng

from parts.elephant_geo import arclen, at, offset, sample, smooth_open, spline, thin

DRAPE = [
    (268, 664),
    (270, 700),
    (272, 740),
    (274, 776),
    (274, 793),
    (269, 801),
    (258, 803),
    (240, 806),
    (222, 803),
    (204, 807),
    (186, 804),
    (168, 807),
    (150, 804),
    (132, 806),
    (114, 802),
    (104, 798),
    (100, 788),
    (99, 760),
    (103, 726),
    (113, 702),
    (127, 684),
]
TOP = [(127, 684), (150, 669), (182, 661), (218, 659), (250, 663), (268, 664)]

BAND = 11.0
FIELD_IN = 12.6
MEDALLION = (186, 742)
PAISLEYS = [((141, 764), -28, 1.0, False), ((231, 764), 28, 1.0, True)]
ROSETTES = [(137, 712), (235, 712)]

# canonical boteh (paisley), bulb at origin, tip curling up and to the right
BOTEH_PTS = [(0, 10), (-7, 8.6), (-10.6, 3), (-10.6, -4), (-7.6, -11), (-2.2, -16.4), (2.6, -20.6), (4.6, -24.6),
             (3.2, -28.4, True), (8.4, -25.6), (10.6, -19), (10.8, -10), (10.6, -1.5), (8, 6)]
BOTEH = spline(BOTEH_PTS)


def _drape_poly():
    return sample(DRAPE, 1.2)


def outline_d() -> str:
    return spline(DRAPE + TOP[1:-1])


def field_poly():
    inner = offset(_drape_poly(), FIELD_IN)
    top = [(x, y + 4) for x, y in sample(TOP, 2)]
    return thin(inner, 4)[1:-1] + top[3:-3]


def _inside(poly, x, y):
    n = len(poly)
    inside = False
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def defs() -> str:
    return "".join(
        [
            linear("el-foil", FOIL_STOPS, 90, 560, 330, 900, True),
            linear("el-velvet", [(0, "#D7718A"), (0.3, "#BE4560"), (0.68, "#9A2440"), (1, "#701528")], 140, 670, 210, 815, True),
            linear("el-velBand", [(0, "#8A2028"), (0.5, MAROON), (1, MAROON_DEEP)], 120, 660, 200, 812, True),
            linear("el-foldDk", [(0, "#3A0A14", 0), (0.45, "#3A0A14", 0.35), (1, "#3A0A14", 0.75)], 0, 700, 0, 808, True),
            linear("el-foldLt", [(0, "#FFD9DF", 0), (0.5, "#FFD9DF", 0.25), (1, "#FFD9DF", 0.45)], 0, 700, 0, 808, True),
            radial("el-ruby", [(0, "#FF9AA0"), (0.35, "#D0283C"), (0.8, "#8C0E1E"), (1, "#5A0612")], 0.4, 0.35, 0.65),
            radial("el-emerald", [(0, "#A8F0C4"), (0.35, "#2E9E62"), (0.8, "#145E39"), (1, "#0B3A22")], 0.4, 0.35, 0.65),
            radial("el-pearl", [(0, "#FFFFFF"), (0.6, "#F4EEE2"), (1, "#C9BFAE")], 0.38, 0.32, 0.7),
            f'<clipPath id="el-cJhool"><path d="{outline_d()}"/></clipPath>',
        ]
    )


def cast_shadow() -> str:
    """Soft shadow the cloth throws on the belly and legs (drawn before the jhool)."""
    bottom = [(x, y + 5) for x, y in sample(DRAPE[4:17], 3)]
    d = smooth_open(bottom, 6)
    return (f'<g clip-path="url(#el-cBody)"><path d="{d}" stroke="#2E2628" stroke-width="9" fill="none" opacity="0.45" '
            f'filter="url(#el-b4)"/></g>'
            f'<g clip-path="url(#el-cFar)"><path d="{d}" stroke="#2E2628" stroke-width="12" fill="none" opacity="0.5" '
            f'filter="url(#el-b4)"/></g>')


def velvet() -> str:
    folds_dk = [222, 186, 150, 258]
    folds_lt = [240, 204, 168, 128]
    shade = []

    def wedge(x, top, half):
        return (f"M{x - 1} {top}C{x - half * 0.4} {top + 40} {x - half * 0.85} {top + 70} {x - half} 814"
                f"L{x + half} 814C{x + half * 0.85} {top + 70} {x + half * 0.4} {top + 40} {x + 1} {top}Z")

    for x in folds_dk:
        shade.append(f'<path d="{wedge(x, 712, 7)}" fill="url(#el-foldDk)" opacity="0.8" filter="url(#el-b4)"/>')
    for x in folds_lt:
        shade.append(f'<path d="{wedge(x, 724, 4.5)}" fill="url(#el-foldLt)" opacity="0.65" filter="url(#el-b4)"/>')
    # light falls from the upper left: sheen over the rump and shadow toward the front, under the ear
    shade.append('<ellipse cx="120" cy="720" rx="22" ry="40" fill="#FFD3DC" opacity="0.22" filter="url(#el-b8)"/>')
    shade.append('<ellipse cx="170" cy="700" rx="60" ry="16" fill="#FFD3DC" opacity="0.16" filter="url(#el-b8)"/>')
    shade.append('<rect x="252" y="660" width="26" height="150" fill="#2A0610" opacity="0.35" filter="url(#el-b8)"/>')
    shade.append('<rect x="90" y="788" width="190" height="24" fill="#2A0610" opacity="0.28" filter="url(#el-b4)"/>')
    # fine pile texture
    shade.append('<rect x="95" y="655" width="185" height="160" fill="#000" filter="url(#el-mottle)" opacity="0.06"/>')
    field = spline(field_poly())
    return (f'<g filter="url(#wc)"><path d="{outline_d()}" fill="url(#el-velBand)"/>'
            f'<path d="{field}" fill="url(#el-velvet)"/>'
            f'<g clip-path="url(#el-cJhool)">{"".join(shade)}</g></g>')


def _buti(x, y, r, five):
    """Tiny zari buti: five seed dots round a pearl, or a gold lozenge on alternate rows."""
    rot = 45
    if five:
        return "".join(
            f'<circle cx="{f(x + math.cos(math.radians(rot + 72 * k)) * r * 1.15)}" '
            f'cy="{f(y + math.sin(math.radians(rot + 72 * k)) * r * 1.15)}" r="{f(r * 0.48)}"/>'
            for k in range(5)
        ) + f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r * 0.42)}" fill="url(#el-pearl)"/>'
    return (f'<path d="M{f(x)} {f(y - r * 1.5)}L{f(x + r)} {f(y)}L{f(x)} {f(y + r * 1.5)}L{f(x - r)} {f(y)}Z" fill="none" '
            f'stroke="url(#el-foil)" stroke-width="0.5"/><circle cx="{f(x)}" cy="{f(y)}" r="{f(r * 0.38)}"/>')


def buti() -> str:
    inner = offset(_drape_poly(), FIELD_IN + 5)
    guard = thin(inner, 4)[1:-1] + [(x, y + 9) for x, y in sample(TOP, 2)][3:-3]
    out = []
    mx, my = MEDALLION
    row = 0
    y = 694.0
    while y < 800:
        x = 108.0 + (6 if row % 2 else 0)
        while x < 270:
            ok = _inside(guard, x, y) and math.hypot(x - mx, y - my) > 32
            for (px, py), *_ in PAISLEYS:
                ok = ok and math.hypot(x - px, (y - py) * 0.9) > 20
            for rx, ry in ROSETTES:
                ok = ok and math.hypot(x - rx, y - ry) > 11
            if ok:
                out.append(_buti(x, y, 1.15, row % 2 == 1))
            x += 12
        y += 10.5
        row += 1
    return f'<g fill="url(#el-foil)">{"".join(out)}</g>'


def band_work() -> str:
    """Gold piping either side of the maroon border and a running zari vine with leaves and dots inside it."""
    base = _drape_poly()
    outer = offset(base, 1.0)
    inner = offset(base, BAND + 0.6)
    mid = offset(base, BAND / 2 + 0.5)
    dots = offset(base, FIELD_IN + 1.9)
    out = [
        f'<path d="{smooth_open(outer, 4)}" stroke="url(#el-foil)" stroke-width="2" fill="none"/>',
        f'<path d="{smooth_open(inner, 4)}" stroke="url(#el-foil)" stroke-width="1.5" fill="none"/>',
        f'<path d="{smooth_open(offset(base, BAND + 2.3), 4)}" stroke="url(#el-foil)" stroke-width="0.5" fill="none" opacity="0.9"/>',
    ]
    # vine: sinuous stem with alternating leaves and three-dot clusters
    s = arclen(mid)
    total = s[-1]
    stem = []
    step = 1.0
    period = 15.0
    amp = 2.6
    d = 0.0
    while d <= total:
        (x, y), t, n = at(mid, d / total)
        w = amp * math.sin(2 * math.pi * d / period)
        stem.append((x + n[0] * w, y + n[1] * w))
        d += step
    out.append(f'<path d="{smooth_open(stem, 3)}" stroke="url(#el-foil)" stroke-width="0.85" fill="none"/>')
    leaves = []
    k = 0
    d = period / 4
    while d < total - 2:
        (x, y), t, n = at(mid, d / total)
        side = 1 if k % 2 == 0 else -1
        w = amp * side
        px, py = x + n[0] * w, y + n[1] * w
        # leaf points away from the stem crest, tilted along the band
        ang = math.degrees(math.atan2(t[1], t[0]))
        lx, ly = px - n[0] * side * 2.6 + t[0] * 1.2, py - n[1] * side * 2.6 + t[1] * 1.2
        leaves.append(f'<ellipse cx="{f(lx)}" cy="{f(ly)}" rx="2.5" ry="1.05" transform="rotate({f(ang + 35 * side)} {f(lx)} {f(ly)})"/>')
        # trefoil of dots on the opposite side
        qx, qy = x - n[0] * w * 0.2 + t[0] * 3.75, y - n[1] * w * 0.2 + t[1] * 3.75
        for dx, dy in ((0, 0), (1.3, 0.9), (-1.3, 0.9)):
            leaves.append(f'<circle cx="{f(qx + dx * t[0] - dy * n[0] * side)}" cy="{f(qy + dx * t[1] - dy * n[1] * side)}" r="0.6"/>')
        d += period / 2
        k += 1
    out.append(f'<g fill="url(#el-foil)">{"".join(leaves)}</g>')
    # row of seed pearls on the field just inside the border
    s2 = arclen(dots)
    pearls = []
    d = 1.0
    while d < s2[-1]:
        (x, y), _, _ = at(dots, d / s2[-1])
        pearls.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="0.65"/>')
        d += 3.1
    out.append(f'<g fill="url(#el-foil)">{"".join(pearls)}</g>')
    return "".join(out)


def medallion() -> str:
    cx, cy = MEDALLION
    out = []
    dots = "".join(
        f'<circle cx="{f(cx + 27 * math.cos(math.radians(a)))}" cy="{f(cy + 27 * math.sin(math.radians(a)))}" r="0.85"/>'
        for a in range(0, 360, 10)
    )
    out.append(f'<g fill="url(#el-foil)">{dots}</g>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="23.5" fill="{MAROON_DEEP}" stroke="url(#el-foil)" stroke-width="1.5"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="21.3" fill="none" stroke="url(#el-foil)" stroke-width="0.45"/>')
    # 12 gold lotus petals with rose petals behind them
    for k in range(12):
        a = math.radians(k * 30 + 15)
        out.append(_petal(cx, cy, a, 9.5, 19.5, 4.4, "#B53A55", 0.5))
    for k in range(12):
        a = math.radians(k * 30)
        out.append(_petal(cx, cy, a, 9, 20.5, 5.2, "url(#el-foil)", 0.55, vein=True))
    out.append(f'<circle cx="{cx}" cy="{cy}" r="9.4" fill="{MAROON}" stroke="url(#el-foil)" stroke-width="1.1"/>')
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        out.append(_petal(cx, cy, a, 3.6, 8.4, 2.8, "url(#el-foil)", 0.4))
    out.append(jewel(cx, cy, 3.4, "el-ruby"))
    pearls = "".join(
        f'<circle cx="{f(cx + 11.6 * math.cos(math.radians(a)))}" cy="{f(cy + 11.6 * math.sin(math.radians(a)))}" r="0.75" fill="url(#el-pearl)"/>'
        for a in range(0, 360, 20)
    )
    out.append(pearls)
    return "".join(out)


def _petal(cx, cy, a, r0, r1, w, fill, sw, vein=False):
    ca, sa = math.cos(a), math.sin(a)
    nx, ny = -sa, ca
    b = (cx + ca * r0, cy + sa * r0)
    t = (cx + ca * r1, cy + sa * r1)
    m = (cx + ca * (r0 + (r1 - r0) * 0.45), cy + sa * (r0 + (r1 - r0) * 0.45))
    d = (f"M{f(b[0])} {f(b[1])}C{f(m[0] + nx * w)} {f(m[1] + ny * w)} {f(t[0] + nx * w * 0.25)} {f(t[1] + ny * w * 0.25)} {f(t[0])} {f(t[1])}"
         f"C{f(t[0] - nx * w * 0.25)} {f(t[1] - ny * w * 0.25)} {f(m[0] - nx * w)} {f(m[1] - ny * w)} {f(b[0])} {f(b[1])}Z")
    out = f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{sw}" stroke-opacity="0.55"/>'
    if vein:
        v0 = (cx + ca * (r0 + 2.5), cy + sa * (r0 + 2.5))
        v1 = (cx + ca * (r1 - 3), cy + sa * (r1 - 3))
        out += f'<path d="M{f(v0[0])} {f(v0[1])}L{f(v1[0])} {f(v1[1])}" stroke="{MAROON}" stroke-width="0.5" opacity="0.7"/>'
    return out


def jewel(x, y, r, grad, setting=True):
    out = ""
    if setting:
        out += f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r + 1.1)}" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.35" stroke-opacity="0.6"/>'
    out += f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="url(#{grad})"/>'
    out += f'<circle cx="{f(x - r * 0.35)}" cy="{f(y - r * 0.38)}" r="{f(max(0.35, r * 0.22))}" fill="#FFFFFF" opacity="0.85"/>'
    return out


def paisley(pos, rot, scale, mirror) -> str:
    x, y = pos
    sx = -scale if mirror else scale
    tr = f"translate({x} {y}) rotate({rot}) scale({sx} {scale})"
    out = [
        f'<path d="{BOTEH}" fill="{MAROON}" stroke="url(#gFoilObj)" stroke-width="1.3"/>',
        f'<path d="{BOTEH}" transform="translate(0.4 -1.2) scale(0.66)" fill="#C24A63" stroke="url(#gFoilObj)" stroke-width="0.9"/>',
        f'<path d="{BOTEH}" transform="translate(0.6 -1.6) scale(0.34)" fill="url(#gFoilObj)"/>',
    ]
    ring = sample(BOTEH_PTS, 0.8, closed=True)
    # dotted aura outside the boteh and seed pearls inside the maroon band
    aura = offset(ring, -3.3)
    inner = [(px * 0.83 + 0.2, py * 0.83 - 0.6) for px, py in ring]
    dots = []
    for poly, step, r in ((aura, 2.9, 0.72), (inner, 2.2, 0.42)):
        s = arclen(poly)
        d = 0.0
        while d < s[-1] - 1:
            (px, py), _, _ = at(poly, d / s[-1])
            dots.append(f'<circle cx="{f(px)}" cy="{f(py)}" r="{r}"/>')
            d += step
    out.append(f'<g fill="url(#gFoilObj)">{"".join(dots)}</g>')
    out.append(f'<circle cx="0.5" cy="2" r="1.5" fill="url(#el-ruby)"/>')
    return f'<g transform="{tr}">{"".join(out)}</g>'


def rosette(x, y) -> str:
    out = []
    for k in range(8):
        a = math.radians(k * 45)
        out.append(_petal(x, y, a, 1.5, 6.5, 2.4, "url(#el-foil)", 0.35))
    out.append(jewel(x, y, 1.6, "el-emerald"))
    return "".join(out)


def _bottom_points(step=10.6):
    poly = sample(DRAPE[4:16], 1.0)
    s = arclen(poly)
    total = s[-1]
    pts_ = []
    d = 2.0
    while d <= total - 1:
        p, t, n = at(poly, d / total)
        pts_.append((p, t, n))
        d += step
    return pts_


def scallops_and_tassels() -> str:
    pts_ = _bottom_points()
    arcs = []
    insets = []
    for (p0, t0, n0), (p1, t1, n1) in zip(pts_, pts_[1:]):
        # n points inward (up); scallop bulges outward (down)
        mx, my = (p0[0] + p1[0]) / 2 - n0[0] * 5.2, (p0[1] + p1[1]) / 2 - n0[1] * 5.2
        d = (f"M{f(p0[0])} {f(p0[1])}C{f(p0[0] - n0[0] * 4.6)} {f(p0[1] - n0[1] * 4.6)} {f(mx - t0[0] * 3.2)} {f(my - t0[1] * 3.2)} {f(mx)} {f(my)}"
             f"C{f(mx + t0[0] * 3.2)} {f(my + t0[1] * 3.2)} {f(p1[0] - n1[0] * 4.6)} {f(p1[1] - n1[1] * 4.6)} {f(p1[0])} {f(p1[1])}Z")
        arcs.append(d)
        cx, cy = (p0[0] + p1[0]) / 2 - n0[0] * 2.3, (p0[1] + p1[1]) / 2 - n0[1] * 2.3
        insets.append((cx, cy))
    out = [f'<path d="{"".join(arcs)}" fill="url(#el-foil)" stroke="{INK}" stroke-width="0.5" stroke-opacity="0.75"/>']
    inner_arcs = []
    for (p0, t0, n0), (p1, t1, n1) in zip(pts_, pts_[1:]):
        mx, my = (p0[0] + p1[0]) / 2 - n0[0] * 3.3, (p0[1] + p1[1]) / 2 - n0[1] * 3.3
        a0 = (p0[0] + (p1[0] - p0[0]) * 0.18, p0[1] + (p1[1] - p0[1]) * 0.18)
        a1 = (p0[0] + (p1[0] - p0[0]) * 0.82, p0[1] + (p1[1] - p0[1]) * 0.82)
        inner_arcs.append(f"M{f(a0[0])} {f(a0[1])}Q{f(mx)} {f(my + (my - (p0[1] + p1[1]) / 2) * 0.6)} {f(a1[0])} {f(a1[1])}")
    out.append(f'<path d="{"".join(inner_arcs)}" stroke="{MAROON_DEEP}" stroke-width="0.45" fill="none" opacity="0.6"/>')
    for i, (cx, cy) in enumerate(insets):
        grad = "el-ruby" if i % 2 == 0 else "el-emerald"
        out.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="1.05" fill="url(#{grad})"/>')
    tassels = []
    r = rng(77)
    for i, (p, t, n) in enumerate(pts_):
        tassels.append(tassel(p[0], p[1] + 0.5, 10.5 + r.uniform(-0.8, 0.8), r.uniform(-4, 4), i))
    return "".join(out) + "".join(tassels)


def tassel(x, y, length, sway, i) -> str:
    rad = math.radians(sway)
    def rot(dx, dy):
        return x + dx * math.cos(rad) - dy * math.sin(rad), y + dx * math.sin(rad) + dy * math.cos(rad)
    out = []
    c0 = rot(0, 2.8)
    out.append(f'<path d="M{f(x)} {f(y)}L{f(c0[0])} {f(c0[1])}" stroke="url(#el-foil)" stroke-width="0.8"/>')
    b = rot(0, 3.8)
    out.append(f'<circle cx="{f(b[0])}" cy="{f(b[1])}" r="1.55" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.3" stroke-opacity="0.6"/>')
    m = rot(0, 5.9)
    out.append(f'<circle cx="{f(m[0])}" cy="{f(m[1])}" r="1.05" fill="{MAROON if i % 2 else "#1F6B4A"}"/>')
    # skirt of threads
    top_l, top_r = rot(-1.3, 6.6), rot(1.3, 6.6)
    bot_l, bot_r = rot(-2.6, length), rot(2.6, length)
    d = (f"M{f(top_l[0])} {f(top_l[1])}L{f(top_r[0])} {f(top_r[1])}Q{f(rot(2.2, length * 0.75)[0])} {f(rot(2.2, length * 0.75)[1])} "
         f"{f(bot_r[0])} {f(bot_r[1])}L{f(bot_l[0])} {f(bot_l[1])}Q{f(rot(-2.2, length * 0.75)[0])} {f(rot(-2.2, length * 0.75)[1])} "
         f"{f(top_l[0])} {f(top_l[1])}Z")
    out.append(f'<path d="{d}" fill="url(#gFoilV)" stroke="{INK}" stroke-width="0.3" stroke-opacity="0.55"/>')
    threads = []
    for k in range(5):
        u = -1.0 + k * 0.5
        a, bb = rot(u * 1.0, 7.2), rot(u * 2.3, length - 0.3)
        threads.append(f"M{f(a[0])} {f(a[1])}L{f(bb[0])} {f(bb[1])}")
    out.append(f'<path d="{"".join(threads)}" stroke="#7A5821" stroke-width="0.3" opacity="0.8"/>')
    band = rot(-1.6, 7.4), rot(1.6, 7.4)
    out.append(f'<path d="M{f(band[0][0])} {f(band[0][1])}L{f(band[1][0])} {f(band[1][1])}" stroke="{MAROON}" stroke-width="0.9"/>')
    return "".join(out)


def render() -> str:
    gold = (band_work() + buti() + medallion()
            + "".join(paisley(p, rot, s, m) for p, rot, s, m in PAISLEYS)
            + "".join(rosette(x, y) for x, y in ROSETTES))
    edge = f'<path d="{outline_d()}" fill="none" stroke="{INK}" stroke-width="0.9" stroke-opacity="0.8"/>'
    return (velvet() + f'<g filter="url(#foil)">{gold}</g>' + edge
            + f'<g filter="url(#foil)">{scallops_and_tassels()}</g>')
