"""Festival paint and jewellery for the elephant: painted pink/white/gold motifs on the face, trunk, ear and legs,
the jewelled mathapatti with chains and pendant drops, a kalgi plume, gold tusk rings, anklets with tiny bells
and a neck bell."""

from __future__ import annotations

import math

from common import BLUSH_LIGHT, CRIMSON, INK, f, rng

from parts.elephant_geo import arclen, at, offset, sample, smooth_open, tube
from parts.elephant_jhool import jewel

PINK = "#E58FA2"
PINK_DEEP = "#C24D6A"
WHITE = "#FBF6EC"

PLATE_C = [(320, 661), (331, 671), (341, 689), (348, 710), (353, 731), (357, 751)]


def plate_width(u):
    if u < 0.38:
        return 11 + 8 * (u / 0.38) ** 0.7
    return 4.5 + 14.5 * ((1 - u) / 0.62) ** 0.8


# ---------- small painted elements ----------

def _dot(x, y, r, fill):
    return f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{fill}"/>'


def flower(x, y, r, petal=PINK, edge=WHITE, centre="url(#gFoilObj)", n=5, rot=0.0):
    out = []
    for k in range(n):
        a = math.radians(rot + k * 360 / n)
        px, py = x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55
        out.append(f'<ellipse cx="{f(px)}" cy="{f(py)}" rx="{f(r * 0.52)}" ry="{f(r * 0.34)}" '
                   f'transform="rotate({f(math.degrees(a))} {f(px)} {f(py)})" fill="{petal}" stroke="{edge}" stroke-width="{f(max(0.3, r * 0.08))}"/>')
    out.append(_dot(x, y, r * 0.3, centre))
    return "".join(out)


def dots_along(poly, spacing, r, fill, start=0.0, end=1.0):
    s = arclen(poly)
    total = s[-1]
    out = []
    d = start * total
    while d <= end * total:
        (x, y), _, _ = at(poly, d / total)
        out.append(_dot(x, y, r, fill))
        d += spacing
    return "".join(out)


# ---------- painted motifs ----------

def trunk_paint(trunk_c, trunk_width) -> str:
    _, left, right, c = tube(trunk_c, trunk_width)
    s = arclen(c)
    total = s[-1]
    out = []
    # rows of dots following both edges of the trunk
    edge_l = offset(c, lambda u: trunk_width(u) * 0.36)
    edge_r = offset(c, lambda u: -trunk_width(u) * 0.36)
    out.append(dots_along(edge_l, 3.2, 0.62, WHITE, 0.2, 0.86))
    out.append(dots_along(edge_r, 3.2, 0.62, WHITE, 0.2, 0.86))
    edge_l2 = offset(c, lambda u: trunk_width(u) * 0.24)
    edge_r2 = offset(c, lambda u: -trunk_width(u) * 0.24)
    out.append(dots_along(edge_l2, 4.4, 0.5, PINK, 0.22, 0.84))
    out.append(dots_along(edge_r2, 4.4, 0.5, PINK, 0.22, 0.84))
    # central vine with leaves and small flowers
    stem = []
    d = 0.22 * total
    period = 13.0
    while d <= 0.86 * total:
        u = d / total
        (x, y), t, n = at(c, u)
        w = trunk_width(u) * 0.12 * math.sin(2 * math.pi * d / period)
        stem.append((x + n[0] * w, y + n[1] * w))
        d += 1.0
    out.append(f'<path d="{smooth_open(stem, 3)}" stroke="url(#el-foil)" stroke-width="0.7" fill="none"/>')
    d = 0.24 * total
    k = 0
    while d <= 0.84 * total:
        u = d / total
        (x, y), t, n = at(c, u)
        tw = trunk_width(u)
        if k % 3 == 1:
            out.append(flower(x, y, min(3.6, tw * 0.22), PINK, WHITE, "url(#gFoilObj)", 5, k * 23))
        else:
            side = 1 if k % 2 == 0 else -1
            lx, ly = x + n[0] * side * tw * 0.13, y + n[1] * side * tw * 0.13
            ang = math.degrees(math.atan2(t[1], t[0])) + 40 * side
            out.append(f'<ellipse cx="{f(lx)}" cy="{f(ly)}" rx="{f(min(2.6, tw * 0.15))}" ry="{f(min(1.1, tw * 0.07))}" '
                       f'transform="rotate({f(ang)} {f(lx)} {f(ly)})" fill="{PINK_DEEP}" stroke="{WHITE}" stroke-width="0.3"/>')
            out.append(_dot(x - n[0] * side * tw * 0.1, y - n[1] * side * tw * 0.1, 0.55, WHITE))
        d += period / 2
        k += 1
    # three painted bands of white dots and pink triangles across the trunk
    for u0 in (0.2, 0.87):
        (x, y), t, n = at(c, u0)
        tw = trunk_width(u0) / 2
        for j in range(-4, 5):
            v = j / 4.6
            px, py = x + n[0] * tw * v, y + n[1] * tw * v
            out.append(_dot(px, py, 0.7, WHITE))
            qx, qy = px + t[0] * 2.2, py + t[1] * 2.2
            out.append(_dot(qx, qy, 0.55, PINK_DEEP))
    return f'<g filter="url(#grain)" opacity="0.93">{"".join(out)}</g>'


def face_paint() -> str:
    out = []
    # dotted arcs over the forehead dome, above the eye
    for k, rr in enumerate((15, 19.5)):
        arc = [(334 + rr * math.cos(math.radians(a)), 690 + rr * 0.95 * math.sin(math.radians(a))) for a in range(196, 292, 3)]
        out.append(dots_along(arc, 2.9 + k * 0.4, 0.62, WHITE if k == 0 else PINK))
    out.append(flower(324, 679, 4.6, PINK, WHITE, "url(#gFoilObj)", 6, 10))
    out.append(_dot(316, 690, 0.8, WHITE) + _dot(313, 684, 0.6, PINK))
    # painted lotus on the cheek, with dot halo and trailing vine toward the mouth
    cx, cy = 327, 752
    for k in range(7):
        a = math.radians(-90 + (k - 3) * 26)
        tipx, tipy = cx + math.cos(a) * 10, cy + math.sin(a) * 10
        bx, by = cx + math.cos(a) * 1.5, cy + math.sin(a) * 1.5
        nx, ny = -math.sin(a), math.cos(a)
        w = 3.4 if k in (2, 3, 4) else 2.8
        d = (f"M{f(bx)} {f(by)}C{f(bx + nx * w + (tipx - bx) * 0.5)} {f(by + ny * w + (tipy - by) * 0.5)} "
             f"{f(tipx + nx * 0.8)} {f(tipy + ny * 0.8)} {f(tipx)} {f(tipy)}"
             f"C{f(tipx - nx * 0.8)} {f(tipy - ny * 0.8)} {f(bx - nx * w + (tipx - bx) * 0.5)} {f(by - ny * w + (tipy - by) * 0.5)} {f(bx)} {f(by)}Z")
        out.append(f'<path d="{d}" fill="{PINK if k % 2 else PINK_DEEP}" stroke="{WHITE}" stroke-width="0.45"/>')
    out.append(f'<path d="M{cx - 8} {cy + 1.5}Q{cx} {cy + 5} {cx + 8} {cy + 1.5}" stroke="url(#el-foil)" stroke-width="1.1" fill="none"/>')
    out.append(_dot(cx, cy - 1, 1.6, "url(#gFoilObj)"))
    halo = [(cx + 14 * math.cos(math.radians(a)), cy + 2 + 13 * math.sin(math.radians(a))) for a in range(190, 352, 4)]
    out.append(dots_along(halo, 2.8, 0.58, WHITE))
    out.append(_dot(cx - 6.5, cy + 8, 0.7, WHITE) + _dot(cx - 2.5, cy + 10.5, 0.75, PINK) + _dot(cx + 1.5, cy + 8.5, 0.6, WHITE))
    # dots beneath the eye
    under = [(334 + 9 * math.cos(math.radians(a)), 704 + 8 * math.sin(math.radians(a))) for a in range(40, 150, 6)]
    out.append(dots_along(under, 2.6, 0.5, WHITE))
    return f'<g filter="url(#grain)" opacity="0.93">{"".join(out)}</g>'


def ear_paint(ear_pts) -> str:
    out = []
    poly = sample(ear_pts, 1.2, closed=True)
    # border rows: white then pink, inside the free edge of the ear (skip the attached front edge)
    n = len(poly)
    free = poly[int(n * 0.05):int(n * 0.68)]
    out.append(dots_along(offset(free, -3.4), 3.0, 0.62, WHITE))
    out.append(dots_along(offset(free, -6.2), 3.6, 0.55, PINK))
    out.append(dots_along(offset(free, -8.6), 5.2, 0.45, WHITE))
    out.append(flower(284, 724, 5.2, PINK, WHITE, "url(#gFoilObj)", 6, 0))
    for k, (x, y) in enumerate([(275, 706), (293, 740), (281, 743), (292, 706)]):
        out.append(flower(x, y, 2.2, PINK_DEEP if k % 2 else PINK, WHITE, WHITE, 5, k * 30))
    return f'<g filter="url(#grain)" opacity="0.92">{"".join(out)}</g>'


def leg_paint(leg_span) -> str:
    """Painted bands above the anklets: white dot rows framing small pink flowers and pink chevrons."""
    out = []
    for leg, y0, op in (("hind", 834, 0.95), ("front", 836, 0.95), ("farHind", 832, 0.6), ("farFront", 832, 0.6)):
        a, b = leg_span(leg, y0)
        row = []
        w = b - a
        sag = 2.2

        def y_at(u, dy):
            return y0 + dy + sag * math.sin(math.pi * u)

        for i in range(1, 16):
            u = i / 16
            x = a + w * u
            row.append(_dot(x, y_at(u, -5.2), 0.55, WHITE))
            row.append(_dot(x, y_at(u, 6.2), 0.5, WHITE))
        for i in range(1, 8):
            u = i / 8
            x = a + w * u
            y = y_at(u, 0)
            if i % 2:
                row.append(flower(x, y, 2.3, PINK, WHITE, "url(#gFoilObj)", 5, i * 17))
            else:
                row.append(f'<path d="M{f(x - 1.6)} {f(y - 1.2)}L{f(x)} {f(y + 1.2)}L{f(x + 1.6)} {f(y - 1.2)}" stroke="{PINK_DEEP}" '
                           f'stroke-width="0.7" fill="none" stroke-linejoin="round"/>')
                row.append(_dot(x, y - 2.6, 0.5, WHITE))
        out.append(f'<g opacity="{op}">{"".join(row)}</g>')
    return f'<g filter="url(#grain)">{"".join(out)}</g>'


# ---------- jewellery ----------

def _ink(d, w=0.6, op=0.75):
    return f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{w}" stroke-opacity="{op}" stroke-linecap="round" stroke-linejoin="round"/>'


def drop(x, y, length, grad, scale=1.0):
    """Gold-capped gem drop hanging from (x, y)."""
    out = []
    beads = max(1, int(length / 2.4))
    for i in range(beads):
        out.append(f'<circle cx="{f(x)}" cy="{f(y + 0.9 + i * 2.2)}" r="{f(0.75 * scale)}" fill="{"url(#gFoilObj)" if i % 2 == 0 else "url(#el-pearl)"}"/>')
    yt = y + beads * 2.2 + 0.2
    r = 1.7 * scale
    d = (f"M{f(x)} {f(yt)}C{f(x + r * 1.1)} {f(yt + r * 0.9)} {f(x + r * 1.1)} {f(yt + r * 2.6)} {f(x)} {f(yt + r * 2.8)}"
         f"C{f(x - r * 1.1)} {f(yt + r * 2.6)} {f(x - r * 1.1)} {f(yt + r * 0.9)} {f(x)} {f(yt)}Z")
    out.append(f'<path d="{d}" fill="url(#{grad})" stroke="{INK}" stroke-width="0.3" stroke-opacity="0.6"/>')
    out.append(f'<path d="M{f(x - r * 0.75)} {f(yt + r * 0.7)}Q{f(x)} {f(yt - r * 0.2)} {f(x + r * 0.75)} {f(yt + r * 0.7)}" '
               f'stroke="url(#gFoilObj)" stroke-width="{f(0.9 * scale)}" fill="none"/>')
    out.append(_dot(x - r * 0.3, yt + r * 1.5, 0.35 * scale, "#FFFFFF"))
    return "".join(out)


def bead_chain(poly, spacing=2.4, r=0.95, pearls=True):
    s = arclen(poly)
    total = s[-1]
    out = []
    d = 0.0
    i = 0
    while d <= total:
        (x, y), _, _ = at(poly, d / total)
        fill = "url(#el-pearl)" if pearls and i % 2 else "url(#gFoilObj)"
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{fill}" stroke="{INK}" stroke-width="0.2" stroke-opacity="0.5"/>')
        d += spacing
        i += 1
    return "".join(out)


def head_jewels() -> tuple[str, str, str]:
    """Returns (chains drawn before the plate, plate with drops and plume holder, the plume itself)."""
    chains = []
    crown = sample([(322, 660), (314, 664), (306, 668)], 1)
    chains.append(bead_chain(crown, 2.4, 0.95))
    cheek = sample([(347, 718), (338, 731), (326, 734), (314, 731), (304, 727)], 1)
    chains.append(bead_chain(cheek, 2.4, 0.95))
    for k in range(1, 6):
        (x, y), _, _ = at(cheek, k / 6)
        chains.append(drop(x, y + 0.6, 2.4 + (k % 2) * 2.2, "el-ruby" if k % 2 else "el-emerald", 0.75))
    plate_d, left, right, c = tube(PLATE_C, plate_width, step=0.8)
    inner_d, *_ = tube(PLATE_C, lambda u: max(1.0, plate_width(u) - 4.6), step=0.8)
    out = [
        f'<path d="{plate_d}" fill="url(#el-foil)"/>',
        f'<path d="{inner_d}" fill="{CRIMSON}"/>',
        f'<path d="{inner_d}" fill="none" stroke="#5A1013" stroke-width="0.5" opacity="0.8"/>',
    ]
    # gold filigree in the crimson field: a running scroll with dots
    scroll = []
    total = arclen(c)[-1]
    d = 0.06 * total
    while d < 0.9 * total:
        u = d / total
        (x, y), t, n = at(c, u)
        w = max(1.0, plate_width(u) - 4.6) / 2
        scroll.append((x + n[0] * w * 0.55 * math.sin(d / 2.2), y + n[1] * w * 0.55 * math.sin(d / 2.2)))
        d += 0.6
    out.append(f'<path d="{smooth_open(scroll, 2)}" stroke="url(#gFoilObj)" stroke-width="0.55" fill="none"/>')
    # pearl border along both rims
    out.append(dots_along(offset(c, lambda u: plate_width(u) / 2 - 1.2), 2.3, 0.6, "url(#el-pearl)", 0.03, 0.93))
    out.append(dots_along(offset(c, lambda u: -plate_width(u) / 2 + 1.2), 2.3, 0.6, "url(#el-pearl)", 0.03, 0.93))
    # stones: emerald, a large ruby in a pearl ring, emerald, small ruby
    for u, r, grad in ((0.12, 2.3, "el-emerald"), (0.75, 2.1, "el-emerald"), (0.9, 1.3, "el-ruby")):
        (x, y), _, _ = at(c, u)
        out.append(jewel(x, y, r, grad))
    (x, y), t, n = at(c, 0.43)
    ang = math.degrees(math.atan2(t[1], t[0]))
    out.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="5.6" ry="4.6" transform="rotate({f(ang)} {f(x)} {f(y)})" fill="url(#gFoilObj)" '
               f'stroke="{INK}" stroke-width="0.4" stroke-opacity="0.7"/>')
    ring = "".join(_dot(x + math.cos(math.radians(a)) * 5.0 * math.cos(math.radians(ang)) - math.sin(math.radians(a)) * 4.0 * math.sin(math.radians(ang)),
                        y + math.cos(math.radians(a)) * 5.0 * math.sin(math.radians(ang)) + math.sin(math.radians(a)) * 4.0 * math.cos(math.radians(ang)),
                        0.55, "url(#el-pearl)") for a in range(0, 360, 30))
    out.append(f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="3.6" ry="2.8" transform="rotate({f(ang)} {f(x)} {f(y)})" fill="url(#el-ruby)"/>')
    out.append(ring)
    out.append(_dot(x - 1.2, y - 1.0, 0.7, "#FFFFFF"))
    out.append(_ink(plate_d, 0.7, 0.85))
    # pendant drops hanging from the lower rear edge and from the tip
    drops = []
    for k, u in enumerate((0.58, 0.68, 0.78, 0.88)):
        (x, y), t, n = at(c, u)
        w = plate_width(u) / 2
        px, py = x - n[0] * w, y - n[1] * w
        drops.append(drop(px, py, 3.0 + k * 1.6, "el-ruby" if k % 2 == 0 else "el-emerald", 0.85))
    (x, y), t, n = at(c, 1.0)
    drops.append(drop(x + t[0] * 2, y + t[1] * 2, 6, "el-ruby", 1.05))
    out += drops
    # kalgi: jewelled plume holder at the crown with three egret feathers sweeping back
    kx, ky = 319, 655
    feathers = []
    for k, (dx, dy, w) in enumerate(((-18, -9, 2.6), (-9, -20, 2.4), (-15, -17, 3.0))):
        ctrl = [(kx, ky - 2), (kx + dx * 0.25, ky + dy * 0.6), (kx + dx * 0.7, ky + dy * 0.98), (kx + dx, ky + dy * 0.9)]
        fd, fl, fr, fc = tube(ctrl, lambda u, w=w: 0.5 + w * math.sin(math.pi * min(1.0, u * 1.15)) ** 0.7, step=0.6)
        feathers.append(f'<path d="{fd}" fill="{WHITE}" stroke="{INK}" stroke-width="0.4" stroke-opacity="0.55"/>')
        feathers.append(f'<path d="{fd}" fill="{BLUSH_LIGHT}" opacity="0.35" transform="translate(0.4 0.5)"/>')
        feathers.append(_ink(smooth_open(fc, 3), 0.3, 0.5))
        r = rng(91 + k)
        for j in range(8):
            v = 0.2 + j * 0.09
            (bx, by), t, n = at(fc, v)
            ww = 0.5 + w * math.sin(math.pi * min(1.0, v * 1.15)) ** 0.7
            for side in (1, -1):
                ex, ey = bx + n[0] * side * ww * 0.5 + t[0] * 1.2, by + n[1] * side * ww * 0.5 + t[1] * 1.2
                feathers.append(_ink(f"M{f(bx)} {f(by)}L{f(ex)} {f(ey)}", 0.22, 0.4 * r.uniform(0.7, 1)))
    holder = (f"M{kx - 3} {ky + 3}L{kx - 2} {ky - 2}C{kx - 1} {ky - 4} {kx + 1} {ky - 4} {kx + 2} {ky - 2}L{kx + 3} {ky + 3}Z")
    out.append(f'<path d="{holder}" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.4" stroke-opacity="0.7"/>')
    out.append(jewel(kx, ky + 0.4, 1.2, "el-ruby", False))
    return "".join(chains), "".join(out), "".join(feathers)


def tusk_gold(center, w0, rings=(0.36, 0.58), cap=True) -> str:
    _, _, _, c = tube(center, lambda u: 1.6 + (w0 - 1.6) * (1 - u) ** 0.8, step=0.6)
    out = []
    for u in rings:
        (x, y), t, n = at(c, u)
        w = (1.6 + (w0 - 1.6) * (1 - u) ** 0.8) / 2 + 0.7
        h = 1.4
        quad = [(x + n[0] * w - t[0] * h, y + n[1] * w - t[1] * h), (x + n[0] * w + t[0] * h, y + n[1] * w + t[1] * h),
                (x - n[0] * w + t[0] * h, y - n[1] * w + t[1] * h), (x - n[0] * w - t[0] * h, y - n[1] * w - t[1] * h)]
        d = "M" + " L".join(f"{f(a)} {f(b)}" for a, b in quad) + "Z"
        out.append(f'<path d="{d}" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.4" stroke-opacity="0.75" stroke-linejoin="round"/>')
        out.append(_dot(x, y, 0.6, "url(#el-ruby)"))
    if cap:
        (x, y), t, n = at(c, 0.86)
        (ex, ey), te, _ = at(c, 1.0)
        w = (1.6 + (w0 - 1.6) * 0.14 ** 0.8) / 2 + 0.4
        d = (f"M{f(x + n[0] * w)} {f(y + n[1] * w)}L{f(ex + te[0] * 1.2)} {f(ey + te[1] * 1.2)}"
             f"L{f(x - n[0] * w)} {f(y - n[1] * w)}Z")
        out.append(f'<path d="{d}" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.4" stroke-opacity="0.75" stroke-linejoin="round"/>')
        out.append(_dot(ex + te[0] * 1.8, ey + te[1] * 1.8, 0.9, "url(#gFoilObj)"))
    return "".join(out)


def bell(x, y, s=1.0) -> str:
    """Tiny gold bell hanging from (x, y)."""
    d = (f"M{f(x - 0.4 * s)} {f(y)}h{f(0.8 * s)}l0 {f(0.5 * s)}C{f(x + 1.6 * s)} {f(y + 0.8 * s)} {f(x + 1.7 * s)} {f(y + 2.4 * s)} "
         f"{f(x + 2.1 * s)} {f(y + 3.4 * s)}L{f(x - 2.1 * s)} {f(y + 3.4 * s)}C{f(x - 1.7 * s)} {f(y + 2.4 * s)} {f(x - 1.6 * s)} "
         f"{f(y + 0.8 * s)} {f(x - 0.4 * s)} {f(y + 0.5 * s)}Z")
    return (f'<path d="{d}" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="{f(0.28 * s)}" stroke-opacity="0.75"/>'
            f'<circle cx="{f(x)}" cy="{f(y + 3.9 * s)}" r="{f(0.6 * s)}" fill="#8F6A28"/>'
            f'<path d="M{f(x - 1.5 * s)} {f(y + 2.9 * s)}H{f(x + 1.5 * s)}" stroke="#7A5821" stroke-width="{f(0.25 * s)}"/>')


def anklet(xl, xr, y, op=1.0, n_bells=None) -> str:
    sag = 2.4
    w = xr - xl
    xl -= 0.8
    xr += 0.8
    top = f"M{f(xl)} {f(y)}Q{f((xl + xr) / 2)} {f(y + sag * 2)} {f(xr)} {f(y)}"
    band = (f"M{f(xl)} {f(y)}Q{f((xl + xr) / 2)} {f(y + sag * 2)} {f(xr)} {f(y)}L{f(xr)} {f(y + 4)}"
            f"Q{f((xl + xr) / 2)} {f(y + 4 + sag * 2)} {f(xl)} {f(y + 4)}Z")
    out = [f'<path d="{band}" fill="url(#gFoilV)" stroke="{INK}" stroke-width="0.45" stroke-opacity="0.75"/>']
    out.append(f'<path d="{top}" transform="translate(0 2)" stroke="#7A5821" stroke-width="0.35" fill="none"/>')
    nb = n_bells or max(5, int(w / 5.2))
    beads, bells = [], []
    for i in range(nb + 1):
        u = (i + 0.5) / (nb + 1)
        x = xl + (xr - xl) * u
        yy = y + 2 + sag * 2 * 2 * u * (1 - u)
        beads.append(_dot(x, yy, 0.75, "url(#el-ruby)" if i % 2 else "url(#el-pearl)"))
    for i in range(nb):
        u = (i + 0.5) / nb
        x = xl + 1.5 + (xr - xl - 3) * u
        yy = y + 4 + sag * 2 * 2 * u * (1 - u)
        bells.append(bell(x, yy - 0.2, 1.05))
    return f'<g opacity="{op}">{"".join(out)}{"".join(beads)}{"".join(bells)}</g>'


def neck_bell() -> str:
    chain = sample([(300, 758), (306, 774), (316, 785), (326, 786), (333, 780)], 1)
    out = [bead_chain(chain, 2.3, 1.0, pearls=False)]
    x, y = 318, 788
    s = 2.4
    out.append(f'<path d="M{x} {y - 1.5}v2.5" stroke="url(#el-foil)" stroke-width="1.2"/>')
    out.append(bell(x, y + 0.6, s))
    out.append(_dot(x, y + 5.3, 0.9, "url(#el-ruby)"))
    return "".join(out)
