"""Small ornate gold howdah on the elephant's back: padded gaddi, jewelled platform, jali railing, slender pillars
with cusped arches, a fringed chhajja and an onion dome with a kalash finial. Gold parts carry the `foil` filter."""

from __future__ import annotations

import math

from common import INK, MAROON, MAROON_DEEP, f, linear, radial

from parts.elephant_geo import spline

GADDI = [
    (126, 668),
    (150, 662),
    (194, 660),
    (240, 660),
    (258, 662),
    (264, 668),
    (262, 677),
    (250, 680),
    (218, 676),
    (182, 677),
    (152, 684),
    (134, 693),
    (124, 690),
    (121, 680),
]

PLAT_X0, PLAT_X1 = 136, 252
RAIL_TOP, PLAT_TOP, PLAT_BOT = 628, 650, 662
POSTS = [140, 167, 194, 221, 248]
PILLARS = [143, 178.5, 213.5, 245]
EAVE_TOP, EAVE_BOT = 596, 603
DOME_BASE = 590


def defs() -> str:
    return "".join(
        [
            linear("el-gaddi", [(0, "#B23A52"), (0.5, "#8E1F33"), (1, "#5E1020")], 0, 0, 0.3, 1),
            linear("el-interior", [(0, "#2A0A10"), (0.6, "#4A141C"), (1, "#6A2028")], 0, 0, 0, 1),
            linear("el-curtain", [(0, "#E9A9AE"), (0.5, "#C9566A"), (1, "#8E2A3E")], 0, 0, 1, 0.3),
            linear("el-domeShade", [(0, "#FFF4C8", 0.35), (0.45, "#FFF4C8", 0), (0.7, "#3A2208", 0), (1, "#3A2208", 0.45)], 0, 0, 1, 0.25),
            radial("el-bolster", [(0, "#F0B4BB"), (0.6, "#C9566A"), (1, "#8E2A3E")], 0.4, 0.3, 0.7),
        ]
    )


def _ink(d, w=0.6, op=0.75):
    return f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{w}" stroke-opacity="{op}" stroke-linejoin="round"/>'


def gaddi() -> str:
    d = spline(GADDI)
    quilt = []
    for x in range(110, 280, 8):
        quilt.append(f"M{x} 660L{x - 22} 696M{x - 22} 660L{x} 696")
    out = [
        f'<g filter="url(#wc)"><path d="{d}" fill="url(#el-gaddi)"/></g>',
        f'<path d="{"".join(quilt)}" stroke="#4A0C18" stroke-width="0.4" opacity="0.3" clip-path="url(#el-cGaddi)"/>',
        f'<path d="M120 660H266V669H120Z" fill="#FFD3DC" opacity="0.12" clip-path="url(#el-cGaddi)" filter="url(#el-b2)"/>',
        _ink(d, 0.8, 0.8),
    ]
    # zari stripe with rosettes running along the pad
    stripe = [(x, _gaddi_bottom(x) - 6.5) for x in range(131, 260, 2)]
    trim = [f'<path d="M{" L".join(f"{f(x)} {f(y)}" for x, y in stripe)}" stroke="url(#el-foil)" stroke-width="1.1" fill="none"/>']
    for x, y in stripe[1::2]:
        trim.append(f'<circle cx="{f(x)}" cy="{f(y + 2.3)}" r="0.5"/>')
    for x in range(138, 258, 12):
        y = _gaddi_bottom(x) - 6.5 - 4.2
        if y > 664:
            trim.append("".join(f'<circle cx="{f(x + 1.5 * math.cos(math.radians(a)))}" cy="{f(y + 1.5 * math.sin(math.radians(a)))}" r="0.6"/>'
                                for a in range(0, 360, 60)))
            trim.append(f'<circle cx="{x}" cy="{f(y)}" r="0.7" fill="url(#el-ruby)"/>')
    out.append(f'<g filter="url(#foil)" fill="url(#el-foil)" clip-path="url(#el-cGaddi)">{"".join(trim)}</g>')
    # gold fringe (jhalar) of tiny drops along the lower edge of the pad
    drops = []
    for i in range(23):
        u = i / 22
        x = 128 + u * 130
        y = _gaddi_bottom(x)
        drops.append(f'<path d="M{f(x)} {f(y)}l-1.1 2.6a1.15 1.15 0 0 0 2.2 0Z"/>')
        drops.append(f'<circle cx="{f(x)}" cy="{f(y + 4.3)}" r="0.7"/>')
    out.append(f'<g filter="url(#foil)"><path d="{spline(GADDI[7:13], closed=False)}" stroke="url(#gFoilH)" stroke-width="1.6" fill="none"/>'
               f'<g fill="url(#el-foil)">{"".join(drops)}</g></g>')
    return "".join(out)


def _gaddi_bottom(x):
    pts_ = [(124, 690), (134, 693), (152, 684), (182, 677), (218, 676), (250, 680), (262, 677)]
    for (x0, y0), (x1, y1) in zip(pts_, pts_[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0) - 1.2
    return pts_[-1][1]


def platform() -> str:
    x0, x1 = PLAT_X0, PLAT_X1
    out = [
        # main beam with mouldings
        f'<path d="M{x0 - 3} {PLAT_TOP}H{x1 + 3}L{x1 + 1} {PLAT_BOT}H{x0 - 1}Z" fill="url(#el-foil)"/>',
        f'<rect x="{x0 - 4}" y="{PLAT_TOP - 1.6}" width="{x1 - x0 + 8}" height="2.4" fill="url(#gFoilV)"/>',
        f'<rect x="{x0}" y="{PLAT_TOP + 2.2}" width="{x1 - x0}" height="6.2" fill="{MAROON_DEEP}"/>',
    ]
    jewels = []
    k = 0
    x = x0 + 4.5
    while x < x1 - 2:
        grad = "el-ruby" if k % 2 == 0 else "el-emerald"
        jewels.append(f'<rect x="{f(x - 2.4)}" y="{PLAT_TOP + 2.8}" width="4.8" height="5" rx="0.8" fill="url(#gFoilObj)"/>')
        jewels.append(f'<ellipse cx="{f(x)}" cy="{PLAT_TOP + 5.3}" rx="1.5" ry="1.8" fill="url(#{grad})"/>')
        jewels.append(f'<circle cx="{f(x + 4.6)}" cy="{PLAT_TOP + 5.3}" r="0.75" fill="url(#el-pearl)"/>')
        x += 9.2
        k += 1
    out += jewels
    beads = "".join(f'<circle cx="{f(x0 + 1 + i * 2.6)}" cy="{PLAT_BOT - 1.2}" r="0.9"/>' for i in range(int((x1 - x0) / 2.6)))
    out.append(f'<g fill="url(#gFoilV)">{beads}</g>')
    out.append(_ink(f"M{x0 - 3} {PLAT_TOP}H{x1 + 3}L{x1 + 1} {PLAT_BOT}H{x0 - 1}Z", 0.7, 0.8))
    out.append(_ink(f"M{x0 - 4} {PLAT_TOP - 1.6}H{x1 + 4}", 0.5, 0.6))
    return "".join(out)


def railing() -> str:
    out = []
    top, bot = RAIL_TOP + 3, PLAT_TOP - 1.6
    # maroon backing and jali bays with cusped arch frames
    out.append(f'<rect x="{POSTS[0]}" y="{top}" width="{POSTS[-1] - POSTS[0]}" height="{bot - top}" fill="{MAROON}"/>')
    jali = []
    for a, b in zip(POSTS, POSTS[1:]):
        l, r = a + 2.6, b - 2.6
        cx = (l + r) / 2
        spring = top + 8
        # cusped (multifoil) arch outline
        arch = (f"M{f(l)} {f(bot - 1)}V{f(spring)}"
                f"C{f(l)} {f(spring - 3)} {f(l + 3)} {f(spring - 4)} {f(l + 5)} {f(spring - 3.6)}"
                f"C{f(l + 6)} {f(spring - 6.5)} {f(cx - 4)} {f(top + 2.2)} {f(cx)} {f(top + 1.2)}"
                f"C{f(cx + 4)} {f(top + 2.2)} {f(r - 6)} {f(spring - 6.5)} {f(r - 5)} {f(spring - 3.6)}"
                f"C{f(r - 3)} {f(spring - 4)} {f(r)} {f(spring - 3)} {f(r)} {f(spring)}V{f(bot - 1)}Z")
        out.append(f'<path d="{arch}" fill="#4A0E16"/>')
        # diamond lattice inside the arch
        for i in range(-6, 8):
            jali.append(f"M{f(l + i * 3.2)} {f(bot)}L{f(l + i * 3.2 + 18)} {f(top)}")
            jali.append(f"M{f(l + i * 3.2)} {f(top)}L{f(l + i * 3.2 + 18)} {f(bot)}")
        out.append(f'<clipPath id="el-cJali{int(a)}"><path d="{arch}"/></clipPath>')
        out.append(f'<path d="{"".join(jali)}" stroke="url(#el-foil)" stroke-width="0.55" clip-path="url(#el-cJali{int(a)})"/>')
        jali = []
        out.append(f'<path d="{arch}" fill="none" stroke="url(#el-foil)" stroke-width="1.2"/>')
        out.append(f'<circle cx="{f(cx)}" cy="{f(top + 4.6)}" r="1" fill="url(#el-ruby)"/>')
    # rails and posts
    out.append(f'<rect x="{POSTS[0] - 2}" y="{RAIL_TOP}" width="{POSTS[-1] - POSTS[0] + 4}" height="3.2" fill="url(#gFoilV)"/>')
    out.append(_ink(f"M{POSTS[0] - 2} {RAIL_TOP}h{POSTS[-1] - POSTS[0] + 4}v3.2h-{POSTS[-1] - POSTS[0] + 4}Z", 0.5, 0.7))
    for x in POSTS:
        out.append(f'<rect x="{x - 1.6}" y="{RAIL_TOP}" width="3.2" height="{PLAT_TOP - RAIL_TOP}" fill="url(#gFoilH)"/>')
        out.append(_ink(f"M{x - 1.6} {RAIL_TOP + 3}V{PLAT_TOP - 1.6}M{x + 1.6} {RAIL_TOP + 3}V{PLAT_TOP - 1.6}", 0.4, 0.6))
    out.append(_ink(f"M{POSTS[0]} {RAIL_TOP + 3}H{POSTS[-1]}", 0.4, 0.5))
    return "".join(out)


def pavilion() -> str:
    """Pillars, cusped arches and the shaded interior with a bolster and tied-back curtains."""
    out = []
    y_top = EAVE_BOT
    spring = 615
    floor = RAIL_TOP
    # interior shade
    out.append(f'<rect x="{PILLARS[0]}" y="{y_top}" width="{PILLARS[-1] - PILLARS[0]}" height="{floor - y_top}" fill="url(#el-interior)"/>')
    # bolster cushions on the seat
    for a, b in zip(PILLARS, PILLARS[1:]):
        out.append(f'<rect x="{f(a + 3)}" y="{floor - 7.5}" width="{f(b - a - 6)}" height="7.5" rx="3.6" fill="url(#el-bolster)"/>')
        out.append(_ink(f"M{f(a + 6)} {floor - 7.5}h{f(b - a - 12)}", 0.4, 0.5))
        bands = "".join(f'<rect x="{f(a + 3 + k * (b - a - 6) / 4 - 0.5)}" y="{floor - 7.5}" width="1" height="7.5" fill="url(#el-foil)"/>'
                        for k in (1, 2, 3))
        out.append(bands)
    # tied-back curtains in each opening
    for a, b in zip(PILLARS, PILLARS[1:]):
        l, r = a + 2, b - 2
        cl = f"M{f(l)} {y_top + 3}C{f(l + 9)} {y_top + 6} {f(l + 6)} 614 {f(l + 3)} 620L{f(l)} 621Z"
        cr = f"M{f(r)} {y_top + 3}C{f(r - 9)} {y_top + 6} {f(r - 6)} 614 {f(r - 3)} 620L{f(r)} 621Z"
        out.append(f'<path d="{cl}" fill="url(#el-curtain)"/><path d="{cr}" fill="url(#el-curtain)"/>')
        out.append(_ink(cl, 0.45, 0.6) + _ink(cr, 0.45, 0.6))
        out.append(f'<circle cx="{f(l + 3.5)}" cy="617.5" r="0.9" fill="url(#el-foil)"/><circle cx="{f(r - 3.5)}" cy="617.5" r="0.9" fill="url(#el-foil)"/>')
    gold = []
    # cusped arches (gold spandrels between pillars)
    for a, b in zip(PILLARS, PILLARS[1:]):
        l, r = a + 1.6, b - 1.6
        cx = (l + r) / 2
        w = r - l
        arch = (f"M{f(l)} {spring}"
                f"C{f(l + 0.5)} {spring - 3} {f(l + w * 0.12)} {spring - 4.5} {f(l + w * 0.17)} {spring - 4}"
                f"C{f(l + w * 0.17)} {spring - 7.5} {f(l + w * 0.3)} {spring - 9} {f(l + w * 0.36)} {spring - 8.6}"
                f"C{f(l + w * 0.38)} {spring - 11.5} {f(cx - 1.5)} {y_top + 1.2} {f(cx)} {y_top + 0.6}"
                f"C{f(cx + 1.5)} {y_top + 1.2} {f(r - w * 0.38)} {spring - 11.5} {f(r - w * 0.36)} {spring - 8.6}"
                f"C{f(r - w * 0.3)} {spring - 9} {f(r - w * 0.17)} {spring - 7.5} {f(r - w * 0.17)} {spring - 4}"
                f"C{f(r - w * 0.12)} {spring - 4.5} {f(r - 0.5)} {spring - 3} {f(r)} {spring}")
        spandrel = arch + f"V{y_top}H{f(l)}Z"
        gold.append(f'<path d="{spandrel}" fill="url(#el-foil)" fill-rule="evenodd"/>')
        gold.append(_ink(arch, 0.55, 0.8))
        gold.append(f'<circle cx="{f(l + w * 0.12)}" cy="{y_top + 3.2}" r="0.9" fill="url(#el-emerald)"/>'
                    f'<circle cx="{f(r - w * 0.12)}" cy="{y_top + 3.2}" r="0.9" fill="url(#el-emerald)"/>')
    # pillars: vase base, slim shaft with rings, bracket capital
    for x in PILLARS:
        p = (f"M{f(x - 3)} {floor}L{f(x - 3.2)} {floor - 2}C{f(x - 3.6)} {floor - 4.5} {f(x - 1.4)} {floor - 6} {f(x - 1.3)} {floor - 7}"
             f"L{f(x - 1.2)} {y_top + 5}L{f(x - 3.4)} {y_top + 3}L{f(x - 3.4)} {y_top}H{f(x + 3.4)}V{y_top + 3}L{f(x + 1.2)} {y_top + 5}"
             f"L{f(x + 1.3)} {floor - 7}C{f(x + 1.4)} {floor - 6} {f(x + 3.6)} {floor - 4.5} {f(x + 3.2)} {floor - 2}L{f(x + 3)} {floor}Z")
        gold.append(f'<path d="{p}" fill="url(#gFoilH)"/>')
        gold.append(_ink(p, 0.45, 0.75))
        for yy in (y_top + 8, 612, floor - 9):
            gold.append(f'<rect x="{f(x - 1.8)}" y="{yy}" width="3.6" height="1.1" fill="url(#gFoilV)"/>')
    return "".join(out), "".join(gold)


def eave() -> str:
    x0, x1 = PLAT_X0 - 4, PLAT_X1 + 4
    d = f"M{x0 + 6} {EAVE_TOP}H{x1 - 6}L{x1} {EAVE_BOT}H{x0}Z"
    out = [f'<path d="{d}" fill="url(#gFoilV)"/>', _ink(d, 0.6, 0.8)]
    out.append(_ink(f"M{x0 + 3} {EAVE_TOP + 3.5}H{x1 - 3}", 0.35, 0.5))
    # dentils and a fringe of tiny pendants under the eave
    dent = "".join(f'<rect x="{f(x0 + 2 + i * 3.4)}" y="{EAVE_BOT}" width="1.8" height="1.6"/>' for i in range(int((x1 - x0 - 3) / 3.4)))
    out.append(f'<g fill="url(#gFoilV)">{dent}</g>')
    drops = []
    for i in range(int((x1 - x0 - 4) / 4.2) + 1):
        x = x0 + 2.5 + i * 4.2
        drops.append(f'<path d="M{f(x)} {EAVE_BOT + 1.6}v1.4"/>')
    out.append(f'<g stroke="url(#el-foil)" stroke-width="0.5">{"".join(drops)}</g>')
    pend = "".join(f'<circle cx="{f(x0 + 2.5 + i * 4.2)}" cy="{EAVE_BOT + 4}" r="0.85" fill="url(#el-{"ruby" if i % 3 == 0 else "pearl"})"/>'
                   for i in range(int((x1 - x0 - 4) / 4.2) + 1))
    out.append(pend)
    # corner pinnacles (guldasta)
    for x in (x0 + 5, x1 - 5):
        g = (f"M{f(x - 1.6)} {EAVE_TOP}L{f(x - 1.1)} {EAVE_TOP - 7}C{f(x - 3.4)} {EAVE_TOP - 8.5} {f(x - 2.6)} {EAVE_TOP - 12.5} {f(x)} {EAVE_TOP - 15}"
             f"C{f(x + 2.6)} {EAVE_TOP - 12.5} {f(x + 3.4)} {EAVE_TOP - 8.5} {f(x + 1.1)} {EAVE_TOP - 7}L{f(x + 1.6)} {EAVE_TOP}Z")
        out.append(f'<path d="{g}" fill="url(#gFoilObj)"/>' + _ink(g, 0.45, 0.75))
        out.append(f'<circle cx="{f(x)}" cy="{EAVE_TOP - 16.4}" r="1.1" fill="url(#gFoilObj)"/>')
    return "".join(out)


def dome() -> str:
    cx = (PLAT_X0 + PLAT_X1) / 2
    base = DOME_BASE
    top = 556
    half_b = 22
    half_w = 33
    left = [(cx - 31, base - 6), (cx - 33.5, base - 14), (cx - 29, base - 22), (cx - 18, base - 28), (cx - 7.5, base - 31.5),
            (cx - 2.2, top + 1.6)]
    right = [(2 * cx - x, y) for x, y in reversed(left)]
    d = spline([(cx - half_b, base, True)] + left + [(cx, top, True)] + right + [(cx + half_b, base, True)])
    out = [f'<clipPath id="el-cDome"><path d="{d}"/></clipPath>',
           f'<path d="{d}" fill="url(#gFoilObj)"/>', f'<path d="{d}" fill="url(#el-domeShade)"/>']
    # ribs converging on the finial
    ribs = []
    for k in (-0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8):
        bx = cx + k * half_b
        mx = cx + k * half_w * 1.02
        ribs.append(f"M{f(bx)} {base}C{f(cx + k * 30)} {base - 8} {f(mx)} {base - 18} {f(cx + k * 20)} {base - 27}"
                    f"S{f(cx + k * 2)} {top + 3} {f(cx)} {top}")
    out.append(f'<path d="{"".join(ribs)}" stroke="#7A5821" stroke-width="0.5" fill="none" opacity="0.75" clip-path="url(#el-cDome)"/>')
    # lotus petal band at the base of the dome
    petals = []
    n = 11
    for i in range(n):
        x0 = cx - half_b + 1 + i * (2 * half_b - 2) / n
        x1 = x0 + (2 * half_b - 2) / n
        xm = (x0 + x1) / 2
        petals.append(f"M{f(x0)} {base}C{f(x0)} {base - 4} {f(xm - 1)} {base - 6.5} {f(xm)} {base - 7}C{f(xm + 1)} {base - 6.5} {f(x1)} {base - 4} {f(x1)} {base}")
    out.append(f'<path d="{"".join(petals)}" stroke="#6B4A18" stroke-width="0.5" fill="none" opacity="0.85"/>')
    gems = "".join(f'<circle cx="{f(cx - half_b + 1 + (i + 0.5) * (2 * half_b - 2) / n)}" cy="{base - 3}" r="0.85" '
                   f'fill="url(#el-{"ruby" if i % 2 == 0 else "emerald"})"/>' for i in range(n))
    out.append(gems)
    out.append(_ink(d, 0.75, 0.85))
    # drum under the dome
    drum = f"M{f(cx - half_b - 2)} {base}H{f(cx + half_b + 2)}L{f(cx + half_b + 4)} {EAVE_TOP}H{f(cx - half_b - 4)}Z"
    out.insert(0, f'<path d="{drum}" fill="url(#gFoilH)"/>' + _ink(drum, 0.5, 0.7))
    beads = "".join(f'<circle cx="{f(cx - half_b + i * 3)}" cy="{(base + EAVE_TOP) / 2}" r="0.9"/>' for i in range(int(2 * half_b / 3) + 1))
    out.insert(1, f'<g fill="#F6E6AE">{beads}</g>')
    # finial: inverted lotus, amalaka disc, kalash and spike
    fin = (f"M{f(cx - 4.5)} {top + 1}C{f(cx - 3)} {top - 2} {f(cx - 1.5)} {top - 2.5} {f(cx)} {top - 2.5}"
           f"C{f(cx + 1.5)} {top - 2.5} {f(cx + 3)} {top - 2} {f(cx + 4.5)} {top + 1}Z")
    out.append(f'<path d="{fin}" fill="url(#gFoilObj)"/>' + _ink(fin, 0.4, 0.7))
    out.append(f'<ellipse cx="{f(cx)}" cy="{top - 3.6}" rx="3.2" ry="1.2" fill="url(#gFoilH)" stroke="{INK}" stroke-width="0.35" stroke-opacity="0.6"/>')
    out.append(f'<circle cx="{f(cx)}" cy="{top - 7}" r="2.6" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.4" stroke-opacity="0.7"/>')
    out.append(f'<path d="M{f(cx - 1.5)} {top - 9.2}L{f(cx)} {top - 14.5}L{f(cx + 1.5)} {top - 9.2}Z" fill="url(#gFoilObj)" stroke="{INK}" stroke-width="0.35" stroke-opacity="0.7"/>')
    out.append(f'<circle cx="{f(cx)}" cy="{top - 15.2}" r="0.9" fill="url(#el-pearl)"/>')
    return "".join(out)


def render() -> str:
    clip = f'<clipPath id="el-cGaddi"><path d="{spline(GADDI)}"/></clipPath>'
    inner, pillars = pavilion()
    gold = railing() + platform() + pillars + eave() + dome()
    shadow = (f'<path d="M{PLAT_X0} {PLAT_BOT}H{PLAT_X1}L{PLAT_X1 + 6} {PLAT_BOT + 8}H{PLAT_X0 + 6}Z" fill="#2A0610" '
              f'opacity="0.35" filter="url(#el-b2)"/>')
    return (f"<defs>{clip}</defs>" + gaddi() + shadow + inner + f'<g filter="url(#foil)">{gold}</g>')
