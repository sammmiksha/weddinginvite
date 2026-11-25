"""Royal procession elephant (left of the frame, facing right): grey Indian elephant with trunk raised in
salute, painted festival motifs, jewelled forehead ornament, velvet jhool with zari work and a gold howdah.

Band: front. Bounding box ≈ x 55–426, y 540–893 (ground shadow included). Ids are prefixed "el-".
"""

from __future__ import annotations

import math

from common import INK, f, linear, rng

from parts.elephant_geo import arclen, at, normals, offset, sample, smooth_open, spline, thin, tube

# warm slate greys for the skin
SKIN_HI = "#CFC9C3"
SKIN_LT = "#ADA7A3"
SKIN = "#8F8987"
SKIN_DK = "#6C6566"
SKIN_DEEP = "#4C4547"
LIGHT = (-0.6, -0.8)  # direction toward the light (upper left)

C = True  # corner flag for spline points

BODY = [
    (320, 650),
    (301, 659),
    (282, 667),
    (254, 668),
    (218, 662),
    (180, 664),
    (148, 672),
    (122, 686),
    (103, 704),
    (92, 728),
    (88, 756),
    (90, 788),
    (94, 826),
    (97, 856),
    (98, 870),
    (105, 880, C),
    (141, 880, C),
    (146, 874),
    (146, 862),
    (144, 838),
    (146, 810),
    (154, 788),
    (172, 780),
    (210, 785),
    (242, 782),
    (263, 777),
    (272, 794),
    (277, 830),
    (278, 860),
    (280, 873),
    (286, 880, C),
    (321, 880, C),
    (326, 874),
    (325, 860),
    (322, 834),
    (322, 808),
    (328, 790),
    (337, 781),
    (347, 777),
    (358, 764),
    (364, 734),
    (362, 704),
    (354, 680),
    (340, 661),
]

FAR_HIND = [
    (155, 772),
    (189, 774),
    (190, 816),
    (190, 854),
    (192, 866),
    (188, 875, C),
    (158, 875, C),
    (153, 868),
    (153, 840),
    (152, 806),
]

FAR_FRONT = [
    (230, 776),
    (272, 778),
    (274, 822),
    (274, 854),
    (276, 866),
    (272, 875, C),
    (238, 875, C),
    (233, 868),
    (234, 840),
    (232, 806),
]

# leg edges for wrinkles and anklets: (y, x_left, x_right)
LEGS = {
    "hind": [(792, 92, 152), (830, 94, 144), (858, 97, 146), (872, 98, 146), (880, 105, 141)],
    "front": [(796, 272, 324), (838, 277, 322), (866, 279, 325), (874, 280, 326), (880, 286, 321)],
    "farHind": [(800, 152, 190), (840, 153, 190), (862, 153, 191), (875, 158, 188)],
    "farFront": [(800, 232, 274), (840, 234, 274), (862, 233, 275), (875, 238, 272)],
}

EAR = [
    (309, 667),
    (292, 664),
    (275, 668),
    (263, 680),
    (259, 700),
    (262, 722),
    (271, 743),
    (283, 760),
    (294, 776),
    (300, 766),
    (303, 744),
    (306, 720),
    (311, 697),
    (314, 680),
]

TRUNK_C = [
    (346, 708),
    (356, 728),
    (363, 755),
    (374, 779),
    (392, 790),
    (409, 781),
    (417, 753),
    (417, 719),
    (411, 689),
    (400, 668),
    (388, 662),
    (383, 671),
    (390, 677),
]


def trunk_width(u: float) -> float:
    return 7.5 + 25 * (1 - u) ** 1.25


TAIL_C = [(100, 712), (93, 740), (89, 770), (87, 798), (84, 824)]


def leg_span(leg, y):
    rows = LEGS[leg]
    for (y0, a0, b0), (y1, a1, b1) in zip(rows, rows[1:]):
        if y0 <= y <= y1:
            u = (y - y0) / (y1 - y0)
            return a0 + (a1 - a0) * u, b0 + (b1 - b0) * u
    return rows[-1][1], rows[-1][2]


def ink(d, w=1.0, op=0.85, extra=""):
    return (f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{w}" stroke-opacity="{op}" '
            f'stroke-linecap="round" stroke-linejoin="round"{extra}/>')


def defs() -> str:
    out = [
        linear("el-skin", [(0, SKIN_HI), (0.28, SKIN_LT), (0.6, SKIN), (1, SKIN_DK)], 120, 650, 300, 900, True),
        linear("el-skinFar", [(0, SKIN), (0.5, SKIN_DK), (1, SKIN_DEEP)], 140, 780, 240, 880, True),
        linear("el-ear", [(0, SKIN_LT), (0.55, SKIN), (1, SKIN_DK)], 310, 670, 255, 790, True),
        linear("el-tusk", [(0, "#FFFDF4"), (0.5, "#F3EAD3"), (1, "#D9C9A6")], 0, 0, 0, 1),
        '<filter id="el-b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>',
        '<filter id="el-b4" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>',
        '<filter id="el-b8" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>',
        # skin mottle: fine pitted texture and broad watercolour blooms
        '<filter id="el-mottle" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">'
        '<feTurbulence type="fractalNoise" baseFrequency="0.2" numOctaves="2" seed="17" result="n"/>'
        '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.24  0 0 0 0 0.21  0 0 0 0 0.21  2.4 0 0 0 -1.05"/>'
        "</filter>",
        '<filter id="el-bloom" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">'
        '<feTurbulence type="fractalNoise" baseFrequency="0.016" numOctaves="3" seed="29" result="n"/>'
        '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.3  0 0 0 0 0.27  0 0 0 0 0.28  2.2 0 0 0 -0.95"/>'
        "</filter>",
        f'<clipPath id="el-cBody"><path d="{spline(BODY)}"/></clipPath>',
        f'<clipPath id="el-cEar"><path d="{spline(EAR)}"/></clipPath>',
        f'<clipPath id="el-cFar"><path d="{spline(FAR_HIND)}"/><path d="{spline(FAR_FRONT)}"/></clipPath>',
    ]
    trunk_d, *_ = tube(TRUNK_C, trunk_width)
    out.append(f'<clipPath id="el-cTrunk"><path d="{trunk_d}"/></clipPath>')
    out.append(f'<clipPath id="el-cTrunkArea"><path d="{spline(BODY)}"/><rect x="359" y="703" width="80" height="119"/>'
               '<rect x="366" y="630" width="70" height="90"/><rect x="300" y="738" width="140" height="80"/></clipPath>')
    return "".join(out)


def far_legs() -> str:
    paint = [
        f'<path d="{spline(FAR_HIND)}" fill="url(#el-skinFar)"/>',
        f'<path d="{spline(FAR_FRONT)}" fill="url(#el-skinFar)"/>',
        '<g clip-path="url(#el-cFar)">',
        # shade where the body overhangs, light down the left edge
        f'<rect x="140" y="766" width="160" height="34" fill="{SKIN_DEEP}" opacity="0.55" filter="url(#el-b8)"/>',
        f'<rect x="151" y="796" width="6" height="78" fill="{SKIN_LT}" opacity="0.35" filter="url(#el-b2)"/>',
        f'<rect x="231" y="796" width="6" height="78" fill="{SKIN_LT}" opacity="0.35" filter="url(#el-b2)"/>',
        '<rect x="140" y="760" width="160" height="120" fill="#000" filter="url(#el-mottle)" opacity="0.3"/>',
        "</g>",
    ]
    lines = [ink(spline(FAR_HIND), 0.9, 0.7), ink(spline(FAR_FRONT), 0.9, 0.7)]
    lines += wrinkles_leg("farHind", 11, 0.32) + wrinkles_leg("farFront", 12, 0.32)
    lines += toenails([(165, 875), (175, 875), (184, 875)], 0.85) + toenails([(247, 875), (257, 875), (266, 875)], 0.85)
    return f'<g filter="url(#wc)">{"".join(paint)}</g>' + "".join(lines)


def toenails(spots, op=1.0):
    out = []
    for x, y in spots:
        d = f"M{f(x - 4.4)} {f(y)}C{f(x - 4.2)} {f(y - 5.2)} {f(x + 4.2)} {f(y - 5.2)} {f(x + 4.4)} {f(y)}Z"
        out.append(f'<path d="{d}" fill="#E9E0CF" fill-opacity="{op}" stroke="{INK}" stroke-width="0.6" stroke-opacity="0.7"/>')
    return out


def wrinkles_leg(leg, seed, op):
    r = rng(seed)
    out = []
    y = 802
    while y < 873:
        a, b = leg_span(leg, y)
        w = b - a
        x0 = a + w * r.uniform(0.04, 0.3)
        x1 = a + w * r.uniform(0.62, 0.97)
        sag = r.uniform(1.2, 3.0)
        # creases break into two strokes now and then, like a brush lifting off
        if r.random() < 0.35:
            xm = x0 + (x1 - x0) * r.uniform(0.4, 0.6)
            d = (f"M{f(x0)} {f(y)}Q{f((x0 + xm) / 2)} {f(y + sag * 0.8)} {f(xm)} {f(y + sag * 0.9)}"
                 f"M{f(xm + 2)} {f(y + sag * 0.7)}Q{f((xm + x1) / 2)} {f(y + sag * 0.8)} {f(x1)} {f(y + r.uniform(-0.6, 0.6))}")
        else:
            d = f"M{f(x0)} {f(y)}Q{f((x0 + x1) / 2)} {f(y + sag)} {f(x1)} {f(y + r.uniform(-0.6, 0.6))}"
        out.append(ink(d, r.uniform(0.45, 0.7), op * r.uniform(0.6, 1.0)))
        # knee and ankle creases are denser
        dense = 826 < y < 846 or y > 860
        gap = r.uniform(2.6, 4.0) if dense else r.uniform(5.5, 8.5)
        # fine net of skin cracks between creases
        for _ in range(r.randint(2, 4)):
            tx = a + w * r.uniform(0.12, 0.88)
            ty = y + sag * 0.5 + 0.6
            out.append(ink(f"M{f(tx)} {f(ty)}l{f(r.uniform(-0.8, 0.8))} {f(gap * r.uniform(0.35, 0.8))}", 0.35, op * 0.35))
        y += gap
    return out


def body() -> str:
    body_d = spline(BODY)
    shade = [
        # belly and leg shadow
        f'<ellipse cx="210" cy="794" rx="140" ry="18" fill="{SKIN_DEEP}" opacity="0.55" filter="url(#el-b8)"/>',
        f'<rect x="128" y="792" width="20" height="90" fill="{SKIN_DEEP}" opacity="0.45" filter="url(#el-b4)"/>',
        f'<rect x="306" y="796" width="22" height="86" fill="{SKIN_DEEP}" opacity="0.45" filter="url(#el-b4)"/>',
        f'<rect x="97" y="792" width="7" height="82" fill="{SKIN_HI}" opacity="0.45" filter="url(#el-b2)"/>',
        f'<rect x="279" y="800" width="7" height="76" fill="{SKIN_HI}" opacity="0.45" filter="url(#el-b2)"/>',
        # hind thigh mass and stifle
        f'<path d="M160 750C160 780 156 800 150 826" stroke="{SKIN_DEEP}" stroke-width="12" fill="none" opacity="0.35" filter="url(#el-b4)"/>',
        # shoulder / elbow
        f'<path d="M268 750C272 780 270 794 268 814" stroke="{SKIN_DEEP}" stroke-width="10" fill="none" opacity="0.3" filter="url(#el-b4)"/>',
        # throat and under-jaw
        f'<ellipse cx="338" cy="788" rx="20" ry="14" fill="{SKIN_DEEP}" opacity="0.5" filter="url(#el-b4)"/>',
        f'<ellipse cx="334" cy="748" rx="14" ry="22" fill="{SKIN_DK}" opacity="0.35" filter="url(#el-b8)"/>',
        # light on the back, crown and rump
        f'<path d="M108 700C148 672 200 662 250 670C280 676 300 662 320 656" stroke="{SKIN_HI}" stroke-width="12" '
        f'fill="none" opacity="0.55" filter="url(#el-b4)"/>',
        f'<ellipse cx="326" cy="672" rx="16" ry="11" fill="#E4DFD9" opacity="0.55" filter="url(#el-b4)"/>',
        f'<ellipse cx="106" cy="728" rx="10" ry="26" fill="{SKIN_HI}" opacity="0.4" filter="url(#el-b4)"/>',
        # texture
        '<rect x="80" y="640" width="290" height="245" fill="#000" filter="url(#el-bloom)" opacity="0.07"/>',
        '<rect x="80" y="640" width="290" height="245" fill="#000" filter="url(#el-mottle)" opacity="0.16"/>',
    ]
    paint = f'<g filter="url(#wc)"><path d="{body_d}" fill="url(#el-skin)"/><g clip-path="url(#el-cBody)">{"".join(shade)}</g></g>'
    lines = [ink(body_d, 1.15, 0.85)]
    # inner contours: elbow, stifle, crease at the neck and the cheek
    lines.append(ink("M263 777C267 763 268 752 266 740", 0.8, 0.45))
    lines.append(ink("M154 788C159 777 161 763 159 748", 0.8, 0.45))
    lines.append(ink("M146 810C149 800 151 794 154 788", 0.7, 0.4))
    lines.append(ink("M328 790C325 783 326 776 330 770", 0.7, 0.35))
    lines += wrinkles_leg("hind", 3, 0.5) + wrinkles_leg("front", 4, 0.5)
    lines += toenails([(117, 880), (128, 880), (138, 880)]) + toenails([(296, 880), (307, 880), (317, 880)])
    return paint + "".join(lines)


def tail() -> str:
    def tw(u):
        return 5.4 - 3.0 * u

    d, left, right, c = tube(TAIL_C, tw)
    end = c[-1]
    r = rng(41)
    hairs = []
    for i in range(44):
        x0 = end[0] + r.uniform(-1.6, 1.6)
        y0 = end[1] - r.uniform(1, 5)
        spread = r.uniform(-1, 1)
        L = r.uniform(14, 25) * (1 - 0.25 * abs(spread))
        x1, y1 = x0 + spread * 7, y0 + L
        cx = x0 + spread * 1.5 + r.uniform(-1.5, 1.5)
        hairs.append(
            f'<path d="M{f(x0)} {f(y0)}Q{f(cx)} {f(y0 + L * 0.55)} {f(x1)} {f(y1)}" stroke="{SKIN_DEEP if i % 3 else INK}" '
            f'stroke-width="{f(r.uniform(0.35, 0.8))}" fill="none" stroke-linecap="round" opacity="{f(r.uniform(0.6, 0.95))}"/>'
        )
    rings = []
    for k in range(12):
        u = 0.12 + k * 0.065
        p, t, n = at(c, u)
        w = tw(u) / 2
        rings.append(ink(f"M{f(p[0] - n[0] * w)} {f(p[1] - n[1] * w)}L{f(p[0] + n[0] * w * 0.5)} {f(p[1] + n[1] * w * 0.5)}", 0.4, 0.35))
    sides = ink(smooth_open(left[4:], 4), 0.75, 0.8) + ink(smooth_open(right[4:], 4), 0.75, 0.8)
    # small gold ring with a bead where the tuft begins
    p, t, n = at(c, 0.9)
    w = tw(0.9) / 2 + 0.8
    band = (f'<path d="M{f(p[0] - n[0] * w)} {f(p[1] - n[1] * w)}L{f(p[0] + n[0] * w)} {f(p[1] + n[1] * w)}" '
            f'stroke="url(#el-foil)" stroke-width="2.2"/><circle cx="{f(p[0])}" cy="{f(p[1] + 2.2)}" r="0.9" fill="url(#el-ruby)"/>')
    return (f'<g filter="url(#wc)"><path d="{d}" fill="url(#el-skinFar)"/></g>' + sides
            + "".join(rings) + "".join(hairs) + f'<g filter="url(#foil)">{band}</g>')


def ear() -> str:
    d = spline(EAR)
    # inner fold line running parallel to the top and back edge
    fold = smooth_open(offset(sample(EAR[1:9], 1.5), -4.5), 6)
    rim = sample(EAR[1:10], 1.5)
    shade = [
        # rolled rim catching the light, with the hollow just inside it in shadow
        f'<path d="{smooth_open(offset(rim, -7.5), 6)}" stroke="{SKIN_DEEP}" stroke-width="7" fill="none" opacity="0.38" filter="url(#el-b4)"/>',
        f'<path d="{smooth_open(offset(rim, -2.2), 6)}" stroke="{SKIN_HI}" stroke-width="3" fill="none" opacity="0.55" filter="url(#el-b2)"/>',
        f'<path d="M309 676C304 708 300 745 296 776" stroke="{SKIN_HI}" stroke-width="7" fill="none" opacity="0.4" filter="url(#el-b2)"/>',
        f'<ellipse cx="292" cy="760" rx="12" ry="20" fill="{SKIN_DEEP}" opacity="0.25" filter="url(#el-b4)"/>',
        '<rect x="245" y="660" width="75" height="135" fill="#000" filter="url(#el-mottle)" opacity="0.2"/>',
    ]
    shadow = f'<path d="{d}" transform="translate(4 4)" fill="{SKIN_DEEP}" opacity="0.35" filter="url(#el-b4)" clip-path="url(#el-cBody)"/>'
    paint = f'<g filter="url(#wc)"><path d="{d}" fill="url(#el-ear)"/><g clip-path="url(#el-cEar)">{"".join(shade)}</g></g>'
    r = rng(57)
    veins = []
    for k in range(7):
        x0, y0 = 304 - k * 1.2, 690 + k * 11
        x1, y1 = x0 - r.uniform(18, 32), y0 + r.uniform(4, 16)
        veins.append(ink(f"M{f(x0)} {f(y0)}Q{f((x0 + x1) / 2)} {f(y0 + r.uniform(-4, 2))} {f(x1)} {f(y1)}", 0.5, 0.25))
    return shadow + paint + ink(d, 1.0, 0.85) + ink(fold, 0.6, 0.45) + "".join(veins)


def eye() -> str:
    cx, cy = 334, 703
    parts = [
        f'<ellipse cx="{cx}" cy="{cy}" rx="4.2" ry="2.6" transform="rotate(-12 {cx} {cy})" fill="#F1E8DA"/>',
        f'<circle cx="{cx + 0.6}" cy="{cy}" r="2.2" fill="#3C281F"/>',
        f'<circle cx="{cx + 1.2}" cy="{cy - 0.8}" r="0.6" fill="#FFF"/>',
        ink(f"M{cx - 5.2} {cy + 0.6}Q{cx} {cy - 4.6} {cx + 5} {cy - 0.6}", 0.9, 0.95),
        ink(f"M{cx - 4.6} {cy + 1.2}Q{cx} {cy + 3.6} {cx + 4.6} {cy - 0.2}", 0.6, 0.7),
        ink(f"M{cx - 6.2} {cy - 1.8}Q{cx} {cy - 7} {cx + 5.6} {cy - 3}", 0.55, 0.5),
    ]
    for k, rr in enumerate((9, 12, 15.5)):
        a0, a1 = math.radians(150 + k * 6), math.radians(235 - k * 4)
        x0, y0 = cx + rr * math.cos(a0), cy + rr * 0.8 * math.sin(a0)
        x1, y1 = cx + rr * math.cos(a1), cy + rr * 0.8 * math.sin(a1)
        parts.append(ink(f"M{f(x0)} {f(y0)}A{rr} {rr * 0.8} 0 0 1 {f(x1)} {f(y1)}", 0.5, 0.35 - k * 0.06))
        b0, b1 = math.radians(20 + k * 5), math.radians(110 - k * 8)
        x0, y0 = cx + rr * math.cos(b0), cy + rr * 0.75 * math.sin(b0)
        x1, y1 = cx + rr * math.cos(b1), cy + rr * 0.75 * math.sin(b1)
        parts.append(ink(f"M{f(x0)} {f(y0)}A{rr} {rr * 0.75} 0 0 1 {f(x1)} {f(y1)}", 0.5, 0.3 - k * 0.06))
    return "".join(parts)


def mouth() -> str:
    d = "M339 782C344 778 350 775 356 773C356 778 351 783 344 785C341 785 340 784 339 782Z"
    return (f'<path d="{d}" fill="#8E7C7C" filter="url(#wc)"/>' + ink(d, 0.7, 0.7)
            + ink("M341 783C346 781 350 778 355 775", 0.45, 0.45))


def trunk() -> str:
    d, left, right, c = tube(TRUNK_C, trunk_width)
    n = normals(c)
    # shading slides around the tube following the light: offsets for highlight and shadow lines
    hi, lo = [], []
    s = arclen(c)
    for p, nr, si in zip(c, n, s):
        u = si / s[-1]
        w = trunk_width(u) / 2
        k = nr[0] * LIGHT[0] + nr[1] * LIGHT[1]  # >0: left side faces the light
        k = max(-1.0, min(1.0, k * 1.4))
        hi.append((p[0] + nr[0] * w * 0.55 * k, p[1] + nr[1] * w * 0.55 * k))
        lo.append((p[0] - nr[0] * w * 0.8 * k, p[1] - nr[1] * w * 0.8 * k))
    k0 = int(len(c) * 0.12)
    shade = [
        f'<path d="{smooth_open(lo[k0:], 5)}" stroke="{SKIN_DEEP}" stroke-width="9" fill="none" opacity="0.5" filter="url(#el-b4)"/>',
        f'<path d="{smooth_open(hi[k0:], 5)}" stroke="{SKIN_HI}" stroke-width="6" fill="none" opacity="0.55" filter="url(#el-b2)"/>',
        '<rect x="340" y="730" width="90" height="80" fill="#000" filter="url(#el-mottle)" opacity="0.15"/>',
    ]
    paint = (f'<g clip-path="url(#el-cTrunkArea)"><g filter="url(#wc)"><path d="{d}" fill="url(#el-skin)"/>'
             f'<g clip-path="url(#el-cTrunk)">{"".join(shade)}</g></g></g>')
    # ink only the sides and the tip, not the base where the trunk grows out of the face
    (ex, ey), (tx, ty), tip_n = at(c, 1.0)
    rr = trunk_width(1.0) / 2
    cap = (ex + tx * rr * 0.9, ey + ty * rr * 0.9)
    outline = thin(left[int(len(left) * 0.2):], 5) + [cap] + list(reversed(thin(right, 5)))
    lines = [ink(spline(outline, closed=False), 1.1, 0.85)]
    # transverse wrinkles, densest on the underside
    r = rng(23)
    total = s[-1]
    dist = total * 0.12
    while dist < total * 0.96:
        u = dist / total
        p, t, nr = at(c, u)
        w = trunk_width(u) / 2
        a = r.uniform(-1.0, -0.35)
        b = r.uniform(0.1, 0.95)
        p0 = (p[0] + nr[0] * w * a, p[1] + nr[1] * w * a)
        p1 = (p[0] + nr[0] * w * b, p[1] + nr[1] * w * b)
        bow = w * 0.18
        cpt = ((p0[0] + p1[0]) / 2 + t[0] * bow, (p0[1] + p1[1]) / 2 + t[1] * bow)
        lines.append(ink(f"M{f(p0[0])} {f(p0[1])}Q{f(cpt[0])} {f(cpt[1])} {f(p1[0])} {f(p1[1])}",
                         f(r.uniform(0.4, 0.65)), f(r.uniform(0.28, 0.5))))
        dist += r.uniform(2.6, 3.8) * (0.6 + 0.6 * (1 - u))
    lines.append(ink(f"M{f(cap[0] - tx * 2.5 - tip_n[0] * 1.6)} {f(cap[1] - ty * 2.5 - tip_n[1] * 1.6)}"
                     f"l{f(tip_n[0] * 3.2)} {f(tip_n[1] * 3.2)}", 0.6, 0.6))
    return paint + "".join(lines)


def tusk(center, w0, fill, op=0.85) -> str:
    d, left, right, c = tube(center, lambda u: 1.6 + (w0 - 1.6) * (1 - u) ** 0.8, step=0.8)
    p0, t0, n0 = at(c, 0.05)
    shine = smooth_open(offset(c[int(len(c) * 0.08):int(len(c) * 0.85)], lambda u: -w0 * 0.18 * (1 - u)), 4)
    return (f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="0.8" stroke-opacity="{op}"/>'
            f'<path d="{shine}" stroke="#FFFFFF" stroke-width="1.2" fill="none" opacity="0.7" stroke-linecap="round"/>')


NEAR_TUSK = [(348, 771), (361, 781), (376, 786), (391, 782)]
FAR_TUSK = [(352, 764), (364, 771), (378, 773), (389, 768)]


def far_tusk() -> str:
    return tusk(FAR_TUSK, 6, "#DCCFB4", 0.7)


def tusks() -> str:
    return tusk(NEAR_TUSK, 7.5, "url(#el-tusk)")


def render() -> dict:
    from parts import elephant_howdah as howdah
    from parts import elephant_jhool as jhool
    from parts import elephant_orn as orn

    shadow = '<ellipse cx="210" cy="882" rx="160" ry="9" fill="#5A4A3C" opacity="0.28" filter="url(#softShadow)"/>'
    anklets = (orn.anklet(*leg_span("farHind", 846), 846, 0.8) + orn.anklet(*leg_span("farFront", 846), 846, 0.8)
               + orn.anklet(*leg_span("hind", 850), 850) + orn.anklet(*leg_span("front", 850), 850))
    chains, plate, plume = orn.head_jewels()
    front = [
        shadow,
        far_legs(),
        body(),
        orn.leg_paint(leg_span),
        f'<g filter="url(#foil)">{anklets}</g>',
        tail(),
        mouth(),
        far_tusk(),
        f'<g filter="url(#foil)">{orn.tusk_gold(FAR_TUSK, 6, rings=(0.5,), cap=True)}</g>',
        trunk(),
        orn.trunk_paint(TRUNK_C, trunk_width),
        orn.face_paint(),
        eye(),
        f'<g filter="url(#foil)">{chains}</g>',
        f'<g filter="url(#foil)">{plate}</g>',
        plume,
        jhool.cast_shadow(),
        jhool.render(),
        howdah.render(),
        f'<g filter="url(#foil)">{orn.neck_bell()}</g>',
        ear(),
        orn.ear_paint(EAR),
        tusks(),
        f'<g filter="url(#foil)">{orn.tusk_gold(NEAR_TUSK, 7.5)}</g>',
    ]
    return {"defs": defs() + jhool.defs() + howdah.defs(), "front": "".join(front)}
