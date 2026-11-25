"""Botanicals: the wreath that embraces the monogram, with a lotus cradling a gold heart at its foot.

Painted like a Rajasthani miniature: watercolour washes with darker pooled edges, pale midribs and fine
lateral veins, sepia ink outlines and gold-foil flower centres. Shiva's side (left) carries bilva leaves and
rose blossoms, Parvati's side (right) lotuses and crimson blossoms; gold berries are scattered through
both. Every id starts with "bt-".
"""

from __future__ import annotations

import math

from common import (
    BLUSH,
    BLUSH_LIGHT,
    CRIMSON,
    EMERALD,
    EMERALD_DEEP,
    GOLD,
    GOLD_DEEP,
    GOLD_LIGHT,
    INK,
    LEAF,
    MAROON,
    ROSE,
    linear,
    radial,
    rng,
)

LIGHT = (-0.7071, -0.7071)  # direction towards the light (upper left)


def f(v: float) -> str:
    """One decimal is plenty at 4x zoom and keeps the markup small."""
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


# ---------------------------------------------------------------- geometry helpers


def smooth(points, closed: bool = True) -> str:
    """Catmull-Rom spline through points as cubic Bézier path data (repeat a point for a sharp corner)."""
    n = len(points)
    if n < 3:
        return "M" + "L".join(f"{f(x)},{f(y)}" for x, y in points)
    out = [f"M{f(points[0][0])},{f(points[0][1])}"]
    last = n if closed else n - 1
    for i in range(last):
        p0 = points[(i - 1) % n] if (closed or i > 0) else points[0]
        p1 = points[i]
        p2 = points[(i + 1) % n]
        p3 = points[(i + 2) % n] if (closed or i + 2 < n) else points[-1]
        if p1 == p2:
            continue
        if p0 == p1:
            c1 = p1
        else:
            c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        if p2 == p3:
            c2 = p2
        else:
            c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        out.append(f"C{f(c1[0])},{f(c1[1])} {f(c2[0])},{f(c2[1])} {f(p2[0])},{f(p2[1])}")
    if closed:
        out.append("Z")
    return "".join(out)


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    return (
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    )


def sample(ctrl, n):
    return [bez(*ctrl, i / (n - 1)) for i in range(n)]


def tapered(center, w0, w1) -> str:
    """Closed outline of a stroke along `center` whose width eases from w0 to w1."""
    n = len(center)
    left, right = [], []
    for i, (x, y) in enumerate(center):
        a = center[max(i - 1, 0)]
        b = center[min(i + 1, n - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 1
        nx, ny = -dy / d, dx / d
        w = (w0 + (w1 - w0) * (i / (n - 1))) / 2
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    return smooth(left + right[::-1])


class Ids:
    def __init__(self):
        self.n = 0

    def __call__(self, kind):
        self.n += 1
        return f"bt-{kind}{self.n}"


# ---------------------------------------------------------------- leaves

LEAF_GRADS = {
    # base -> tip along the leaf (objectBoundingBox, leaf drawn pointing along +x)
    "A": [(0, "#0D3524"), (0.22, EMERALD_DEEP), (0.55, EMERALD), (0.85, "#4A9466"), (1, "#7FB58A")],
    "B": [(0, "#08261A"), (0.3, "#0F3B28"), (0.7, "#1A5A3D"), (1, "#3D8059")],
    "U": [(0, "#4E7E5E"), (0.35, "#79A283"), (0.8, "#A9C6A2"), (1, "#CFE0BE")],
    "S": [(0, "#2F5E3E"), (0.4, "#4C7F55"), (0.85, "#7FAA72"), (1, "#A3C48F")],
    "C": [(0, EMERALD_DEEP), (0.45, "#2C7650"), (0.85, LEAF), (1, "#7FB27A")],
}
# pigment that pools at the leaf's edge and in the shaded half, per gradient
LEAF_DARK = {"A": "#08281A", "B": "#061E13", "U": "#3D6B4C", "S": "#22482E", "C": "#0E3A26"}
VEIN = {"A": "#BCD9A8", "B": "#93BA92", "U": "#3F6E4E", "S": "#D6E7C0", "C": "#CBE2B4"}
MIDRIB = {"A": "#D9E8BF", "B": "#B2D0A5", "U": "#F2F6E2", "S": "#E2EDCB", "C": "#DDEBC4"}


def leaf_shape(L, W, bend, asym, kind, r, tip_curl, n):
    """Local leaf: base at origin pointing +x. Returns (midrib fn, width fn, midrib pts, left edge, right edge)."""
    p, q = {"banana": (0.6, 0.62), "sprig": (0.78, 0.82), "blade": (0.4, 0.8)}.get(kind, (0.72, 0.8))
    ph = r.uniform(0, 6.28)
    wav = 0.025 if kind == "banana" else 0.01

    def mid(t):
        return (L * t, bend * L * t * t + tip_curl * L * max(0.0, t - 0.7) ** 2 * 5)

    def width(t):
        base = math.sin(math.pi * t**p) ** q
        if kind == "banana":
            base = min(1.0, base * 1.1)
        return W * base * (1 + wav * math.sin(t * 19 + ph))

    def normal(t):
        x2, y2 = mid(min(1, t + 0.01))
        x1, y1 = mid(max(0, t - 0.01))
        dx, dy = x2 - x1, y2 - y1
        d = math.hypot(dx, dy) or 1
        return -dy / d, dx / d

    m, le, ri = [], [], []
    for i in range(n):
        t = (i / (n - 1)) ** 0.92
        x, y = mid(t)
        nx, ny = normal(t)
        w = width(t)
        m.append((x, y))
        le.append((x + nx * w * (1 + asym), y + ny * w * (1 + asym)))
        ri.append((x - nx * w * (1 - asym), y - ny * w * (1 - asym)))
    return mid, width, normal, m, le, ri


def slit(side, m, k, depth, back=3):
    """Banana-leaf tear: a sharp narrow cut from the edge in towards the midrib, along the veins."""
    ex, ey = side[k]
    mx, my = m[max(0, k - back)]
    inner = (ex + (mx - ex) * depth, ey + (my - ey) * depth)
    px, py = side[k - 1]
    qx, qy = side[k + 1]
    a = (ex + (px - ex) * 0.18, ey + (py - ey) * 0.18)
    b = (ex + (qx - ex) * 0.18, ey + (qy - ey) * 0.18)
    return side[:k] + [a, a, inner, inner, b, b] + side[k + 1 :]


def leaf(ids, defs, x, y, ang, L, W, *, kind="mango", g="A", bend=None, asym=0.06, seed=1, shadow=0.0,
         tip_curl=0.0, tears=0, ink=0.62) -> str:
    r = rng(seed)
    if bend is None:
        bend = 0.13 * math.cos(math.radians(ang))
    big = L >= 90
    n = 36 if kind == "banana" else max(9, min(26, int(L / 10)))
    mid, width, normal, m, le, ri = leaf_shape(L, W, bend, asym, kind, r, tip_curl, n)
    a = math.radians(ang)
    wy = (-math.sin(a), math.cos(a))  # local +y in world coordinates
    lit_left = wy[0] * LIGHT[0] + wy[1] * LIGHT[1] > 0
    # the shade only needs full resolution where it is not clipped by the leaf
    st = 2 if big else 1
    half = smooth(m[::st] + (ri if lit_left else le)[::-st], closed=True)
    # tears go after the half-shade so the shade keeps a clean shape (it is clipped by the leaf anyway)
    cuts = sorted(r.sample(range(int(n * 0.3), int(n * 0.85)), tears), reverse=True) if tears else []
    for k in cuts:
        if r.random() < 0.5:
            le = slit(le, m, k, r.uniform(0.45, 0.8))
        else:
            ri = slit(ri, m, k, r.uniform(0.45, 0.8))
    outline = smooth(le + ri[::-1][1:-1])
    pid = ids("lp")
    defs.append(f'<path id="{pid}" d="{outline}"/>')
    use = f'<use href="#{pid}"'

    dark = LEAF_DARK[g]
    tf = f"translate({f(x)} {f(y)}) rotate({f(ang)})"
    out = []
    if shadow:
        out.append(
            f'<g transform="translate({f(x + 5)} {f(y + 6)}) rotate({f(ang)})" opacity="{shadow}">'
            f'{use} fill="#0B2A1C" filter="url(#softShadow)"/></g>'
        )
    out.append(f'<g transform="{tf}">')
    if big:
        cid = ids("lc")
        defs.append(f'<clipPath id="{cid}">{use}/></clipPath>')
        out.append(f'<g filter="url(#wc)">{use} fill="url(#bt-lg{g})"/><g clip-path="url(#{cid})">')
        out.append(f'<path d="{half}" fill="{dark}" opacity="{0.24 if g != "U" else 0.16}"/>')
        # mottled blooms of pigment, as when a wash dries unevenly
        for _ in range(max(2, int(L / 55))):
            t = r.uniform(0.12, 0.8)
            bx, by = mid(t)
            by += r.uniform(-0.6, 0.6) * width(t)
            rad = r.uniform(0.35, 0.75) * W
            out.append(
                f'<ellipse cx="{f(bx)}" cy="{f(by)}" rx="{f(rad * 1.7)}" ry="{f(rad)}" fill="url(#bt-bloom)" '
                f'opacity="{f(r.uniform(0.25, 0.5))}"/>'
            )
        # a dry-brush highlight along the lit half near the tip
        hs = 1 if lit_left else -1
        hl = []
        for i in range(12):
            t = 0.35 + 0.55 * i / 11
            mx, my = mid(t)
            nx, ny = normal(t)
            w = width(t) * 0.42 * hs
            hl.append((mx + nx * w, my + ny * w))
        out.append(
            f'<path d="{smooth(hl, closed=False)}" fill="none" stroke="#E8F2D6" stroke-width="{f(W * 0.18)}" '
            f'stroke-linecap="round" opacity="0.08"/>'
        )
        # pigment pooled at the drying edge
        out.append(f'{use} fill="none" stroke="{dark}" stroke-width="{f(max(3, W * 0.14))}" opacity="0.3"/>')
        out.append("</g></g>")
    else:
        out.append(f'<g filter="url(#wc)">{use} fill="url(#bt-lg{g})"/>')
        out.append(f'<path d="{half}" fill="{dark}" opacity="0.22"/></g>')

    # lateral veins
    if kind == "banana":
        step, spread, reach = max(4.0, L / 58), 0.055, 0.95
    elif kind == "sprig":
        step, spread, reach = max(4.0, L / 7.5), 0.15, 0.8
    elif kind == "blade":
        step, spread, reach = L, 0.1, 0.5
    else:
        step, spread, reach = max(7.0, L / 17), 0.11, 0.88
    nv = int(L * 0.9 / step)
    veins = []
    for i in range(1, nv):
        t0 = i / nv * 0.93
        for s in (1, -1):
            t1 = min(0.99, t0 + spread + r.uniform(-0.008, 0.012))
            x0, y0 = mid(t0)
            xe, ye = mid(t1)
            nx, ny = normal(t1)
            w = width(t1) * reach * (1 + asym * s) * s
            ex, ey = xe + nx * w, ye + ny * w
            cx = x0 + (ex - x0) * 0.3
            cy = y0 + (ey - y0) * 0.55
            veins.append(f"M{f(x0)},{f(y0)}Q{f(cx)},{f(cy)} {f(ex)},{f(ey)}")
    if veins:
        out.append(
            f'<path d="{"".join(veins)}" fill="none" stroke="{VEIN[g]}" '
            f'stroke-width="{0.4 if kind == "banana" else 0.45}" stroke-linecap="round" '
            f'opacity="{0.55 if g != "U" else 0.6}"/>'
        )
    # midrib: pale tapered line with an ink shadow line along its shaded side
    if kind != "blade":
        nr = 14 if big else 7
        rib = [mid(i / nr * 0.97) for i in range(nr + 1)]
        out.append(f'<path d="{tapered(rib, max(1.3 if big else 0.7, W * 0.075), 0.25)}" fill="{MIDRIB[g]}" opacity="0.88"/>')
        if big:
            off = max(0.8, W * 0.045) * (-1 if lit_left else 1)
            out.append(
                f'<path d="{smooth([(px, py + off) for px, py in rib[:-2]], closed=False)}" fill="none" '
                f'stroke="{INK}" stroke-width="0.45" opacity="0.32"/>'
            )
        stalk = "#6E7A40" if kind == "sprig" else MIDRIB[g]
        out.append(f'<path d="M{f(-L * 0.06)},0H{f(L * 0.02)}" stroke="{stalk}" stroke-width="{f(max(1.0, W * 0.08))}"/>')
    out.append(
        f'{use} fill="none" stroke="{INK}" stroke-width="{0.85 if big else 0.55}" stroke-linejoin="round" '
        f'opacity="{ink}"/>'
    )
    out.append("</g>")
    return "".join(out)


# ---------------------------------------------------------------- petals and flowers


def petal_pts(l, w, tip="point", curl=0.0, n=10):
    """Outline of a petal pointing up (-y) from base (0,0)."""
    right, left = [], []
    for i in range(n + 1):
        t = i / n
        if tip == "point":
            prof = math.sin(math.pi * t**0.8) ** 0.75
        elif tip == "ogee":
            prof = math.sin(math.pi * t**0.58) ** 0.6
        else:
            prof = math.sin(math.pi * t**0.6) ** 0.5
        sh = curl * l * t * t
        right.append((w * prof + sh, -l * t))
        left.append((-w * prof + sh, -l * t))
    if tip in ("point", "ogee"):
        return right + left[::-1][1:-1]
    sh = curl * l
    if tip == "notch":
        cap_r = [(w * 0.66 + sh, -l * 0.94), (w * 0.34 + sh, -l), (sh, -l * 0.94), (sh, -l * 0.94)]
        cap_l = [(-w * 0.34 + sh, -l), (-w * 0.66 + sh, -l * 0.94)]
        return right[:-2] + cap_r + cap_l + left[::-1][2:-1]
    return right + left[::-1][1:-1]  # round


def petal(ids, defs, l, w, grad, *, tip="point", curl=0.0, veins=5, vein_col=ROSE, pool=ROSE, ink=0.55,
          ink_w=0.6) -> str:
    pid = ids("pp")
    n = 6 if l < 12 else 8 if l < 30 else 10
    defs.append(f'<path id="{pid}" d="{smooth(petal_pts(l, w, tip, curl, n))}"/>')
    use = f'<use href="#{pid}"'
    out = [f'{use} fill="url(#{grad})"/>']
    if l >= 20:
        # pigment pooled just inside the drying edge
        cid = ids("pc")
        defs.append(f'<clipPath id="{cid}">{use}/></clipPath>')
        out.append(
            f'<g clip-path="url(#{cid})">{use} fill="none" stroke="{pool}" stroke-width="{f(max(1.6, w * 0.26))}" '
            f'stroke-opacity="0.28"/></g>'
        )
    v = []
    for k in range(veins):
        s = -1 + 2 * (k + 0.5) / veins if veins > 1 else 0
        ex = s * w * 0.6 + curl * l * 0.8
        ey = -l * (0.86 - 0.14 * s * s)
        cx = s * w * 0.72 + curl * l * 0.2
        v.append(f"M{f(s * w * 0.08)},{f(-l * 0.05)}Q{f(cx)},{f(-l * 0.42)} {f(ex)},{f(ey)}")
    if v:
        out.append(
            f'<path d="{"".join(v)}" fill="none" stroke="{vein_col}" stroke-width="0.4" opacity="0.6" '
            f'stroke-linecap="round"/>'
        )
    out.append(f'{use} fill="none" stroke="{INK}" stroke-width="{ink_w}" stroke-linejoin="round" opacity="{ink}"/>')
    return "".join(out)


def rot(deg, x=0.0, y=0.0, s=1.0):
    t = f"translate({f(x)} {f(y)}) rotate({f(deg)})"
    if s != 1:
        t += f" scale({f(s)})"
    return t


def gold_centre(r, seed, rays=14, dots=True) -> str:
    """Gold-foil stamens: filaments with anther dots around a domed foil disk."""
    g = rng(seed)
    out = ['<g filter="url(#foil)">']
    fil, heads = [], []
    for i in range(rays):
        a = math.radians(i * 360 / rays + g.uniform(-6, 6))
        rr = r * g.uniform(1.6, 2.0)
        x1, y1 = math.cos(a) * r * 0.7, math.sin(a) * r * 0.7
        x2, y2 = math.cos(a) * rr, math.sin(a) * rr
        fil.append(f"M{f(x1)},{f(y1)}L{f(x2)},{f(y2)}")
        heads.append(f'<circle cx="{f(x2)}" cy="{f(y2)}" r="{f(max(0.5, r * 0.2))}"/>')
    out.append(
        f'<path d="{"".join(fil)}" stroke="{GOLD}" stroke-width="{f(max(0.35, r * 0.1))}" stroke-linecap="round"/>'
    )
    out.append(f'<g fill="url(#gFoilObj)" stroke="{GOLD_DEEP}" stroke-width="0.25">{"".join(heads)}</g>')
    out.append(f'<circle r="{f(r)}" fill="url(#bt-disk)" stroke="{GOLD_DEEP}" stroke-width="0.5"/>')
    if dots:
        dd = []
        for i in range(8):
            a = math.radians(i * 45 + 22)
            dd.append(f'<circle cx="{f(math.cos(a) * r * 0.55)}" cy="{f(math.sin(a) * r * 0.55)}" r="{f(r * 0.12)}"/>')
        dd.append(f'<circle r="{f(r * 0.14)}"/>')
        out.append(f'<g fill="{GOLD_DEEP}" opacity="0.8">{"".join(dd)}</g>')
    out.append("</g>")
    return "".join(out)


def mughal_blossom(ids, defs, x, y, R, seed, tilt=0.0, kind="rose") -> str:
    """Front-view Mughal rosette: whorls of ogee-tipped petals around a gold-foil centre."""
    g = rng(seed)
    outer, inner = ("bt-pmO", "bt-pmI") if kind == "rose" else ("bt-pmC", "bt-pmD")
    pool = ROSE if kind == "rose" else MAROON
    n = 8 if kind == "rose" else 5
    out = [f'<g transform="{rot(tilt, x, y)}">', '<g filter="url(#grain)">']
    for i in range(n):
        a = i * 360 / n + g.uniform(-3, 3)
        out.append(
            f'<g transform="rotate({f(a)})">'
            + petal(ids, defs, R, R * (0.36 if n == 8 else 0.5), outer, tip="ogee", curl=g.uniform(-0.03, 0.03),
                    veins=5, pool=pool)
            + "</g>"
        )
    for i in range(n):
        a = i * 360 / n + 180 / n + g.uniform(-3, 3)
        out.append(
            f'<g transform="rotate({f(a)})">'
            + petal(ids, defs, R * 0.7, R * (0.26 if n == 8 else 0.34), inner, tip="ogee",
                    curl=g.uniform(-0.03, 0.03), veins=4, vein_col=MAROON, pool=MAROON)
            + "</g>"
        )
    if kind == "rose":
        for i in range(5):
            out.append(
                f'<g transform="rotate({f(i * 72 + 10)})">'
                + petal(ids, defs, R * 0.42, R * 0.2, "bt-pmD", tip="ogee", veins=0, pool=MAROON, ink_w=0.5)
                + "</g>"
            )
    out.append(f'<circle r="{f(R * 0.27)}" fill="{MAROON}" opacity="0.45"/>')
    out.append("</g>")
    out.append(gold_centre(R * 0.2, seed + 7, rays=13 if kind == "rose" else 9))
    out.append("</g>")
    return "".join(out)


def lotus(ids, defs, x, y, s, tilt, seed) -> str:
    """Side-view lotus: back whorl, gold stamens and seed pod, then front petals and green receptacle."""
    g = rng(seed)
    out = [f'<g transform="{rot(tilt, x, y, s)}">', '<g filter="url(#grain)">']
    for a in (-56, -30, -8, 14, 36, 58):
        bx = math.sin(math.radians(a)) * 7
        c = -0.05 * math.copysign(1, a)
        out.append(
            f'<g transform="translate({f(bx)} -5) rotate({f(a + g.uniform(-3, 3))})">'
            + petal(ids, defs, 64 - abs(a) * 0.12, 17, "bt-ptB", curl=c, veins=6, pool=CRIMSON)
            + "</g>"
        )
    out.append("</g>")
    # stamens around the seed pod, standing up between the petals
    st = ['<g filter="url(#foil)">']
    fil, heads = [], []
    for i in range(17):
        u = -1 + 2 * i / 16
        x1 = u * 23 + g.uniform(-1.2, 1.2)
        y1 = -35 - (1 - u * u) * 9 + g.uniform(-1.5, 1.5)
        fil.append(f"M{f(u * 12)},-20Q{f(u * 20)},-27 {f(x1)},{f(y1)}")
        heads.append(
            f'<ellipse cx="{f(x1)}" cy="{f(y1)}" rx="1.3" ry="2.4" transform="rotate({f(u * 32)} {f(x1)} {f(y1)})"/>'
        )
    st.append(f'<path d="{"".join(fil)}" fill="none" stroke="{GOLD}" stroke-width="0.85" stroke-linecap="round"/>')
    st.append(f'<g fill="url(#gFoilObj)" stroke="{GOLD_DEEP}" stroke-width="0.3">{"".join(heads)}</g>')
    st.append(
        f'<path d="M-11,-20C-12,-30 -8,-35 0,-35C8,-35 12,-30 11,-20Z" fill="url(#bt-pod)" '
        f'stroke="{GOLD_DEEP}" stroke-width="0.6"/>'
    )
    st.append(f'<ellipse cx="0" cy="-34.4" rx="9" ry="2.3" fill="url(#gFoilH)" stroke="{GOLD_DEEP}" stroke-width="0.4"/>')
    st.append("".join(f'<circle cx="{u}" cy="-34.4" r="0.85" fill="{GOLD_DEEP}"/>' for u in (-5, -1.7, 1.7, 5)))
    st.append("</g>")
    out.append("".join(st))
    # front petals: outer flared pair, middle pair, then a low cupped centre petal
    out.append('<g filter="url(#grain)">')
    for a, l, w, c in ((-80, 46, 14, -0.14), (80, 46, 14, 0.14), (-50, 54, 17, -0.08), (50, 54, 17, 0.08),
                       (-24, 52, 17, -0.03), (24, 52, 17, 0.03)):
        bx = math.sin(math.radians(a)) * 9
        out.append(
            f'<g transform="translate({f(bx)} 0) rotate({f(a + g.uniform(-2, 2))})">'
            + petal(ids, defs, l, w, "bt-ptF", curl=c, veins=7)
            + "</g>"
        )
    out.append('<g transform="translate(0 3)">' + petal(ids, defs, 36, 16, "bt-ptF", veins=7) + "</g>")
    out.append(
        f'<path d="M-12,2C-10,11 -4,14 0,14C4,14 10,11 12,2C6,5 -6,5 -12,2Z" fill="url(#bt-sepal)" '
        f'stroke="{INK}" stroke-width="0.6" stroke-opacity="0.6"/>'
    )
    out.append("</g></g>")
    return "".join(out)


def lotus_bud(ids, defs, x, y, s, tilt) -> str:
    out = [f'<g transform="{rot(tilt, x, y, s)}" filter="url(#grain)">']
    out.append('<g transform="rotate(-16)">' + petal(ids, defs, 36, 10, "bt-ptB", veins=3, pool=CRIMSON) + "</g>")
    out.append('<g transform="rotate(16)">' + petal(ids, defs, 36, 10, "bt-ptB", veins=3, pool=CRIMSON) + "</g>")
    out.append(petal(ids, defs, 42, 13, "bt-ptF", veins=5))
    out.append('<g transform="translate(-2 1) rotate(-7)">' + petal(ids, defs, 31, 8, "bt-ptF", curl=-0.05, veins=3) + "</g>")
    out.append(
        f'<path d="M-8,2C-6,8 -3,10 0,10C3,10 6,8 8,2C4,4 -4,4 -8,2Z" fill="url(#bt-sepal)" '
        f'stroke="{INK}" stroke-width="0.55" stroke-opacity="0.6"/>'
    )
    out.append("</g>")
    return "".join(out)


def small_bud(ids, defs, x, y, s, tilt, grad="bt-pmC") -> str:
    """Closed rosebud with a green calyx."""
    return (
        f'<g transform="{rot(tilt, x, y, s)}" filter="url(#grain)">'
        + petal(ids, defs, 14, 5.5, grad, veins=2, ink_w=0.5, pool=MAROON)
        + '<g transform="rotate(-24)">' + petal(ids, defs, 9, 3, "bt-sepal", veins=0, ink_w=0.45, pool=EMERALD) + "</g>"
        + '<g transform="rotate(24)">' + petal(ids, defs, 9, 3, "bt-sepal", veins=0, ink_w=0.45, pool=EMERALD) + "</g>"
        + "</g>"
    )


def tiny_blossom(ids, defs, x, y, R, seed, grad="bt-pmO", inner="bt-pmI", rot0=0.0) -> str:
    g = rng(seed)
    out = [f'<g transform="{rot(rot0 + g.uniform(0, 72), x, y)}"><g filter="url(#grain)">']
    for i in range(5):
        out.append(
            f'<g transform="rotate({f(i * 72)})">'
            + petal(ids, defs, R, R * 0.58, grad, tip="notch", veins=3, ink_w=0.45, ink=0.5)
            + "</g>"
        )
    for i in range(5):
        out.append(
            f'<g transform="rotate({f(i * 72 + 36)})">'
            + petal(ids, defs, R * 0.55, R * 0.3, inner, tip="round", veins=0, ink_w=0.35, ink=0.4, pool=MAROON)
            + "</g>"
        )
    out.append("</g>")
    out.append(gold_centre(R * 0.22, seed, rays=8, dots=False))
    out.append("</g>")
    return "".join(out)


def stem(ctrl, w0, w1, n=26) -> tuple[str, str, list]:
    """Tapered stem. Returns (ink contour, painted body, centreline); draw every contour of a branching
    plant before any body so that the joins merge seamlessly."""
    c = sample(ctrl, n)
    d = tapered(c, w0, w1)
    off = w0 * 0.12
    hi = [(x - off, y - off) for x, y in c[: int(n * 0.85)]]
    ink = f'<path d="{d}" fill="{INK}" stroke="{INK}" stroke-width="1.2" stroke-linejoin="round"/>'
    body = (
        f'<path d="{d}" fill="url(#bt-stem)" filter="url(#grain)"/>'
        f'<path d="{smooth(hi, closed=False)}" fill="none" stroke="#B9C48F" stroke-width="{f(max(0.4, w0 * 0.18))}" '
        f'opacity="0.55" stroke-linecap="round"/>'
    )
    return ink, body, c


def stems_markup(parts) -> str:
    return f'<g opacity="0.6">{"".join(p[0] for p in parts)}</g>' + "".join(p[1] for p in parts)


def angle_at(c, i):
    a = c[max(i - 1, 0)]
    b = c[min(i + 1, len(c) - 1)]
    return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))


# ---------------------------------------------------------------- compositions


class Plant:
    """Collects one plant's stems (all ink contours drawn before any body, so joins merge), leaves and flowers."""

    def __init__(self, ids, defs, seed: int):
        self.ids, self.defs = ids, defs
        self.stems, self.leaves, self.flowers = [], [], []
        self.seed = seed

    def stem(self, ctrl, w0, w1, n=26):
        ink, body, c = stem(ctrl, w0, w1, n)
        self.stems.append((ink, body))
        return c

    def leaves_on(self, c, idxs, L, W, sides=(1, -1), g="C", spread=50, curl=0.0, kind="sprig"):
        for k, i in enumerate(idxs):
            sd = sides[k % len(sides)]
            self.seed += 1
            gg = g if isinstance(g, str) else g[k % len(g)]
            self.leaves.append(
                leaf(self.ids, self.defs, c[i][0], c[i][1], angle_at(c, i) + sd * spread, L, W, kind=kind, g=gg,
                     bend=0.09 * sd, asym=0.0, seed=self.seed, ink=0.58, tip_curl=curl * sd)
            )

    def bilva(self, x, y, ang, L):
        """Shiva's bilva: three leaflets from one point, the middle one longest."""
        for da, s, g in ((-48, 0.78, "U"), (48, 0.78, "C"), (0, 1.0, "A")):
            self.seed += 1
            self.leaves.append(
                leaf(self.ids, self.defs, x, y, ang + da, L * s, L * s * 0.36, kind="mango", g=g,
                     bend=0.06 * (1 if da >= 0 else -1), asym=0.04, seed=self.seed, ink=0.58)
            )

    def markup(self) -> str:
        return stems_markup(self.stems) + "".join(self.leaves + self.flowers)


def berries(x, y, ang, n, seed, length=30) -> str:
    """Spray of gold berries on hair-fine gold stalks fanning out along `ang`."""
    r = rng(seed)
    stalks, beads = [], []
    for k in range(n):
        a = math.radians(ang + (k - (n - 1) / 2) * 17 + r.uniform(-5, 5))
        L = length * r.uniform(0.7, 1.05)
        ex, ey = x + math.cos(a) * L, y + math.sin(a) * L
        mx, my = x + math.cos(a + 0.18) * L * 0.55, y + math.sin(a + 0.18) * L * 0.55
        stalks.append(f"M{f(x)},{f(y)}Q{f(mx)},{f(my)} {f(ex)},{f(ey)}")
        beads.append(f'<circle cx="{f(ex)}" cy="{f(ey)}" r="{f(r.uniform(2.6, 3.6))}"/>')
    return (
        f'<g filter="url(#foil)"><path d="{"".join(stalks)}" fill="none" stroke="{GOLD}" stroke-width="0.9" '
        f'stroke-linecap="round"/><g fill="url(#gFoilObj)" stroke="{GOLD_DEEP}" stroke-width="0.4">{"".join(beads)}'
        "</g></g>"
    )


def heart_lotus(ids, defs, x, y, s, seed) -> str:
    """The side-view lotus with a gold-foil heart rising from its cup in place of the seed pod."""
    g = rng(seed)
    out = [f'<g transform="{rot(0, x, y, s)}">', '<g filter="url(#grain)">']
    for a in (-64, -40, -16, 16, 40, 64):
        bx = math.sin(math.radians(a)) * 7
        c = -0.05 * math.copysign(1, a)
        out.append(
            f'<g transform="translate({f(bx)} -5) rotate({f(a + g.uniform(-3, 3))})">'
            + petal(ids, defs, 62 - abs(a) * 0.12, 17, "bt-ptB", curl=c, veins=6, pool=CRIMSON)
            + "</g>"
        )
    out.append("</g>")
    hp = (
        "M0,-18C-3,-24 -16,-30 -16,-42C-16,-50 -9,-54 -4,-53C-2,-52.5 -0.6,-51 0,-48.6"
        "C0.6,-51 2,-52.5 4,-53C9,-54 16,-50 16,-42C16,-30 3,-24 0,-18Z"
    )
    out.append(
        f'<path d="{hp}" fill="url(#gFoilObj)" stroke="{GOLD_DEEP}" stroke-width="0.7" filter="url(#foil)"/>'
        f'<path d="M-9,-45C-9,-49 -6,-50 -4,-49.5" fill="none" stroke="#FFF6D6" stroke-width="1.2" '
        'stroke-linecap="round" opacity="0.8"/>'
    )
    out.append('<g filter="url(#grain)">')
    for a, l, w, c in ((-84, 44, 14, -0.14), (84, 44, 14, 0.14), (-54, 52, 17, -0.08), (54, 52, 17, 0.08),
                       (-27, 48, 16, -0.03), (27, 48, 16, 0.03)):
        bx = math.sin(math.radians(a)) * 9
        out.append(
            f'<g transform="translate({f(bx)} 0) rotate({f(a + g.uniform(-2, 2))})">'
            + petal(ids, defs, l, w, "bt-ptF", curl=c, veins=7)
            + "</g>"
        )
    out.append('<g transform="translate(0 3)">' + petal(ids, defs, 30, 15, "bt-ptF", veins=7) + "</g>")
    out.append(
        f'<path d="M-12,2C-10,11 -4,14 0,14C4,14 10,11 12,2C6,5 -6,5 -12,2Z" fill="url(#bt-sepal)" '
        f'stroke="{INK}" stroke-width="0.6" stroke-opacity="0.6"/>'
    )
    out.append("</g></g>")
    return "".join(out)


def branch(ids, defs, side: int) -> tuple[Plant, dict]:
    """One arm of the wreath, from the lotus at the foot round the monogram to a lotus bud at the top.
    side -1 is the left arm; +1 mirrors it. Returns the plant and its stems' centrelines by name, so each
    side can set its own flowers on them."""
    X = (lambda x: x) if side < 0 else (lambda x: 1200 - x)
    A = (lambda a: a) if side < 0 else (lambda a: 180 - a)

    def P(pts_):
        return tuple((X(x), y) for x, y in pts_)

    p = Plant(ids, defs, 200 if side < 0 else 400)
    low = p.stem(P(((560, 902), (420, 936), (196, 884), (150, 700))), 7, 5.2)
    up = p.stem(P(((150, 700), (118, 560), (156, 420), (262, 296))), 5.2, 2.2)
    inner = p.stem(P(((360, 918), (262, 880), (214, 800), (222, 712))), 3.4, 1.6)
    tw1 = p.stem(P(((236, 870), (196, 884), (150, 882), (108, 850))), 3, 1.4)
    tw2 = p.stem(P(((134, 580), (104, 556), (88, 520), (92, 482))), 3, 1.4)
    tw3 = p.stem(P(((166, 416), (196, 394), (212, 370), (214, 338))), 2.6, 1.3)
    s = (1, -1) if side < 0 else (-1, 1)
    # pale back leaves, then darker front ones offset so the two rows interleave
    p.leaves_on(low, [2, 6, 10, 14, 18, 22], 62, 13, sides=s, g="U", spread=40, curl=0.05)
    p.leaves_on(low, [4, 8, 12, 16, 20, 24], 50, 10.5, sides=s[::-1], g=("C", "A", "S"), spread=52, curl=0.04)
    p.leaves_on(up, [2, 7, 12, 17, 21], 56, 12, sides=s, g="U", spread=38, curl=0.05)
    p.leaves_on(up, [4, 9, 14, 19, 23], 46, 9.5, sides=s[::-1], g=("C", "S", "A"), spread=50, curl=0.04)
    p.leaves_on(inner, [6, 12, 18], 40, 8.5, sides=s, g=("S", "C"), spread=50)
    p.leaves_on(tw1, [9, 18], 32, 6.4, sides=s, g="S")
    p.leaves_on(tw2, [9, 18], 30, 6, sides=s, g=("U", "C"))
    p.leaves_on(tw3, [12], 28, 5.4, sides=s[1:], g="S")
    f_ = p.flowers
    f_.append(berries(X(108), 850, A(200), 5, 211 + side))
    f_.append(berries(X(92), 482, A(250), 4, 212 + side, 26))
    f_.append(berries(X(214), 338, A(300), 4, 213 + side, 24))
    f_.append(berries(X(222), 712, A(290), 3, 214 + side, 22))
    f_.append(lotus_bud(ids, defs, X(262), 296, 1.0, -side * 40))
    return p, {"low": low, "up": up, "inner": inner}


def bud_on(ids, defs, c, i, turn: float, grad="bt-pmC") -> str:
    """Closed bud on centreline `c` at sample i, pointing `turn` degrees off the stem's heading."""
    x, y = c[i]
    # small_bud points up (-y); rotate(θ) points it along θ - 90°
    return small_bud(ids, defs, x, y, 0.85, angle_at(c, i) + turn + 90, grad)


def left_branch(ids, defs) -> str:
    """Shiva's side: bilva leaves, rose blossoms and a lotus."""
    p, c = branch(ids, defs, -1)
    p.bilva(146, 650, 200, 56)
    p.bilva(214, 820, 150, 48)
    p.bilva(150, 470, 214, 46)
    p.bilva(262, 884, 100, 40)
    f_ = p.flowers
    f_.append(mughal_blossom(ids, defs, 170, 770, 50, 221, tilt=-8))
    f_.append(lotus(ids, defs, 120, 596, 1.05, -40, 222))
    f_.append(mughal_blossom(ids, defs, 268, 890, 30, 226, tilt=14, kind="crimson"))
    f_.append(mughal_blossom(ids, defs, 136, 494, 24, 227, tilt=-20))
    x, y = c["low"][7]
    f_.append(tiny_blossom(ids, defs, x, y, 12, 223))
    f_.append(tiny_blossom(ids, defs, 222, 704, 11, 224, grad="bt-pmC", inner="bt-pmD"))
    f_.append(tiny_blossom(ids, defs, 164, 416, 10, 225, grad="bt-pmC", inner="bt-pmD"))
    for i, r in ((5, 9), (16, 9)):
        x, y = c["up"][i]
        f_.append(tiny_blossom(ids, defs, x, y, r, 228 + i))
    f_.append(bud_on(ids, defs, c["low"], 3, -90))
    f_.append(bud_on(ids, defs, c["up"], 11, -90, "bt-pmO"))
    return p.markup()


def right_branch(ids, defs) -> str:
    """Parvati's side: lotuses and crimson blossoms."""
    p, c = branch(ids, defs, 1)
    f_ = p.flowers
    f_.append(lotus(ids, defs, 1036, 778, 1.3, 22, 421))
    f_.append(mughal_blossom(ids, defs, 1080, 604, 40, 422, tilt=10, kind="crimson"))
    f_.append(lotus(ids, defs, 934, 892, 0.75, 70, 426))
    f_.append(lotus(ids, defs, 1070, 474, 0.8, 34, 427))
    x, y = c["low"][7]
    f_.append(mughal_blossom(ids, defs, x, y, 15, 423, tilt=-6))
    f_.append(tiny_blossom(ids, defs, 978, 704, 11, 424))
    f_.append(tiny_blossom(ids, defs, 1036, 416, 10, 425))
    for i, r in ((5, 9), (16, 9)):
        x, y = c["up"][i]
        f_.append(tiny_blossom(ids, defs, x, y, r, 428 + i, grad="bt-pmC", inner="bt-pmD"))
    f_.append(bud_on(ids, defs, c["low"], 3, 90, "bt-pmO"))
    f_.append(bud_on(ids, defs, c["up"], 15, 90))
    return p.markup()


def foot(ids, defs) -> str:
    """Leaves fanning either side of the heart lotus, which hides where the two branches meet."""
    p = Plant(ids, defs, 600)
    for side in (-1, 1):
        for k, (ang, L) in enumerate(((168, 70), (196, 58), (148, 52))):
            a = ang if side < 0 else 180 - ang
            p.seed += 1
            p.leaves.append(
                leaf(ids, defs, 600 + side * 16, 900, a, L, L * 0.2, kind="sprig", g=("A", "U", "C")[k],
                     bend=0.1 * side, asym=0.0, seed=p.seed, ink=0.58)
            )
    p.flowers.append(heart_lotus(ids, defs, 600, 902, 1.45, 601))
    return p.markup()


def bar_sprig(ids, defs) -> str:
    """A leafy sprig sprouting from the monogram's shirorekha above the क, as in the client's reference."""
    p = Plant(ids, defs, 700)
    c = p.stem(((826, 462), (830, 436), (846, 414), (872, 398)), 3, 1.3, n=18)
    p.leaves_on(c, [4, 8, 12, 15], 30, 7, sides=(-1, 1), g=("C", "S", "A", "U"), spread=48, curl=0.04)
    p.flowers.append(lotus_bud(ids, defs, 872, 398, 0.62, 58))
    return p.markup()


def washes() -> str:
    """Soft watercolour blooms of blush and sage pooled behind the wreath's flowers."""
    blobs = [
        (176, 780, 96, 70, "#F1C4C0"), (128, 590, 64, 86, "#D8E3CC"), (1040, 770, 104, 72, "#F1C4C0"),
        (1074, 600, 64, 84, "#D8E3CC"), (600, 892, 150, 46, "#F3D3CB"), (300, 900, 80, 34, "#D8E3CC"),
        (900, 900, 80, 34, "#D8E3CC"), (186, 400, 44, 70, "#F1D6CF"), (1014, 400, 44, 70, "#F1D6CF"),
    ]
    return (
        '<g filter="url(#bt-wash)" opacity="0.6">'
        + "".join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{c}"/>' for x, y, rx, ry, c in blobs)
        + "</g>"
    )


def gradient_defs() -> str:
    d = [linear(f"bt-lg{k}", v, 0, 0, 1, 0) for k, v in LEAF_GRADS.items()]
    d.append(radial("bt-bloom", [(0, "#071F14", 0.55), (0.6, "#0B2A1C", 0.18), (1, "#0B2A1C", 0)]))
    # petals are drawn pointing up: y=0 is the tip, y=1 the base
    d.append(linear("bt-ptF", [(0, ROSE), (0.25, BLUSH), (0.62, BLUSH_LIGHT), (1, "#FFF6EF")], 0, 0, 0, 1))
    d.append(linear("bt-ptB", [(0, "#B23E57"), (0.35, ROSE), (0.8, BLUSH), (1, BLUSH_LIGHT)], 0, 0, 0, 1))
    d.append(linear("bt-pmO", [(0, BLUSH_LIGHT), (0.3, BLUSH), (0.75, ROSE), (1, "#A8384E")], 0, 0, 0, 1))
    d.append(linear("bt-pmI", [(0, BLUSH), (0.5, ROSE), (1, CRIMSON)], 0, 0, 0, 1))
    d.append(linear("bt-pmC", [(0, "#D46A78"), (0.35, CRIMSON), (1, MAROON)], 0, 0, 0, 1))
    d.append(linear("bt-pmD", [(0, ROSE), (0.5, CRIMSON), (1, "#5A1013")], 0, 0, 0, 1))
    d.append(linear("bt-sepal", [(0, "#6FA06A"), (0.5, LEAF), (1, EMERALD_DEEP)], 0, 0, 0, 1))
    d.append(linear("bt-pod", [(0, GOLD_LIGHT), (0.5, "#C9B062"), (1, "#7E8A3A")], 0, 0, 0, 1))
    d.append(radial("bt-disk", [(0, GOLD_LIGHT), (0.45, "#D9B862"), (0.8, GOLD), (1, GOLD_DEEP)], 0.38, 0.35, 0.7))
    d.append(linear("bt-stem", [(0, "#7F8A4C"), (0.5, "#5E6B36"), (1, "#3F4A26")], 0, 0, 1, 1))
    d.append(
        '<filter id="bt-wash" x="-30%" y="-30%" width="160%" height="160%">'
        '<feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="9" result="n"/>'
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="40" xChannelSelector="R" yChannelSelector="G"/>'
        '<feGaussianBlur stdDeviation="10"/></filter>'
    )
    return "".join(d)


def render() -> dict:
    ids = Ids()
    defs = [gradient_defs()]
    back = washes() + left_branch(ids, defs) + right_branch(ids, defs) + foot(ids, defs) + bar_sprig(ids, defs)
    return {"defs": "".join(defs), "back": back}
