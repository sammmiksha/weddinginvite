"""Shiva's trishul with the damru tied on with a maroon ribbon, standing on the monogram's shirorekha.

Gold foil throughout; the damru's drums are maroon with ivory skins and gold lacing. Ids start "tr-".
"""

from __future__ import annotations

from common import CRIMSON, GOLD_DEEP, GOLD_LIGHT, IVORY, MAROON, MAROON_DEEP, f, linear, radial

X = 600
TIP = 206  # point of the central blade
FORK = 296  # where the three tines meet the collar
FOOT = 470  # the shaft ends behind the shirorekha
DAMRU_Y = 356


def _blade() -> str:
    """Central spear: a slim leaf with a pointed tip and a waisted neck."""
    return (
        f"M{X} {TIP}"
        f"C{X + 6} {TIP + 18} {X + 14} {TIP + 34} {X + 13} {TIP + 50}"
        f"C{X + 12} {TIP + 64} {X + 5} {TIP + 72} {X + 4} {FORK - 4}"
        f"L{X - 4} {FORK - 4}"
        f"C{X - 5} {TIP + 72} {X - 12} {TIP + 64} {X - 13} {TIP + 50}"
        f"C{X - 14} {TIP + 34} {X - 6} {TIP + 18} {X} {TIP}Z"
    )


def _prong(s: int) -> str:
    """Side tine curving out and up from the fork to a point that flicks outward (s = +1 right, -1 left)."""
    def p(x, y):
        return f"{f(X + s * x)} {f(y)}"

    return (
        f"M{p(4, FORK + 4)}"
        f"C{p(34, FORK + 6)} {p(58, FORK - 4)} {p(60, FORK - 34)}"
        f"C{p(61, FORK - 52)} {p(56, FORK - 66)} {p(62, FORK - 84)}"  # tip
        f"C{p(50, FORK - 70)} {p(47, FORK - 54)} {p(47, FORK - 38)}"
        f"C{p(46, FORK - 20)} {p(32, FORK - 9)} {p(4, FORK - 9)}Z"
    )


def _collar() -> str:
    """Banded collar under the fork and a bead below it."""
    y = FORK
    return (
        f'<rect x="{X - 16}" y="{y - 6}" width="32" height="9" rx="4.5"/>'
        f'<rect x="{X - 11}" y="{y + 4}" width="22" height="6" rx="3"/>'
        f'<circle cx="{X}" cy="{y + 18}" r="7"/>'
        f'<rect x="{X - 7}" y="{y + 26}" width="14" height="5" rx="2.5"/>'
    )


def _damru() -> str:
    """Hourglass drum lying across the shaft: maroon shells, ivory skins, gold rims and V lacing."""
    y, half, face_r = DAMRU_Y, 30, 19
    out = []
    for s in (-1, 1):
        fx = X + s * half
        shell = (
            f"M{f(fx)} {f(y - face_r)}L{X + s * 4} {f(y - 4)}L{X + s * 4} {f(y + 4)}L{f(fx)} {f(y + face_r)}Z"
        )
        out.append(f'<path d="{shell}" fill="url(#tr-shell)" stroke="{GOLD_DEEP}" stroke-width="0.8"/>')
        lace = "".join(
            f"M{f(fx)} {f(y + k * face_r / 2.2)}L{X + s * 6} {f(y + k * 2)}" for k in (-2, -1, 0, 1, 2)
        )
        out.append(f'<path d="{lace}" stroke="url(#gFoilObj)" stroke-width="0.9" fill="none" opacity="0.9"/>')
        out.append(
            f'<ellipse cx="{f(fx)}" cy="{y}" rx="5" ry="{face_r}" fill="url(#tr-skin)" stroke="url(#gFoilV)" '
            f'stroke-width="2.4"/>'
        )
    return f'<g filter="url(#grain)">{"".join(out)}</g>'


def _ribbon() -> str:
    """Maroon ribbon knotted round the drum's waist, its two tails lifting in the breeze."""
    y = DAMRU_Y
    left = (
        f"M{X - 3} {y + 3}C{X - 14} {y + 24} {X - 30} {y + 32} {X - 27} {y + 54}"
        f"C{X - 24} {y + 70} {X - 38} {y + 78} {X - 52} {y + 80}"
        f"L{X - 44} {y + 70}L{X - 56} {y + 67}"
        f"C{X - 41} {y + 64} {X - 35} {y + 58} {X - 37} {y + 48}"
        f"C{X - 39} {y + 34} {X - 18} {y + 22} {X - 8} {y + 3}Z"
    )
    right = (
        f"M{X + 3} {y + 3}C{X + 12} {y + 22} {X + 32} {y + 30} {X + 34} {y + 52}"
        f"C{X + 36} {y + 70} {X + 52} {y + 78} {X + 64} {y + 78}"
        f"L{X + 54} {y + 70}L{X + 64} {y + 64}"
        f"C{X + 52} {y + 64} {X + 44} {y + 58} {X + 42} {y + 46}"
        f"C{X + 38} {y + 26} {X + 16} {y + 16} {X + 8} {y + 1}Z"
    )
    loops = (
        f"M{X} {y}C{X - 10} {y - 18} {X - 26} {y - 14} {X - 22} {y - 4}C{X - 18} {y + 4} {X - 8} {y + 2} {X} {y}Z"
        f"M{X} {y}C{X + 10} {y - 18} {X + 26} {y - 14} {X + 22} {y - 4}C{X + 18} {y + 4} {X + 8} {y + 2} {X} {y}Z"
    )
    return (
        f'<g filter="url(#grain)" stroke="{MAROON_DEEP}" stroke-width="0.7" stroke-linejoin="round">'
        f'<path d="{left}" fill="url(#tr-ribbon)"/><path d="{right}" fill="url(#tr-ribbon)"/>'
        f'<path d="{loops}" fill="{CRIMSON}"/>'
        f'<ellipse cx="{X}" cy="{y}" rx="6" ry="7" fill="{MAROON}"/>'
        "</g>"
    )


def render() -> dict:
    defs = (
        linear("tr-shaft", [(0, "#7E5B22"), (0.3, GOLD_LIGHT), (0.55, "#C99E48"), (1, "#6F4F1C")], 0, 0, 1, 0)
        + linear("tr-shell", [(0, CRIMSON), (0.5, MAROON), (1, MAROON_DEEP)], 0, 0, 0, 1)
        + radial("tr-skin", [(0, "#FFFBF1"), (0.7, IVORY), (1, "#E5D3AE")], 0.4, 0.4, 0.7)
        + linear("tr-ribbon", [(0, CRIMSON), (0.6, MAROON), (1, MAROON_DEEP)], 0, 0, 1, 1)
        + radial("tr-halo", [(0, "#FFF4D2", 0.9), (0.55, "#F7E2A8", 0.35), (1, "#F7E2A8", 0)])
    )
    gold = f'fill="url(#gFoilV)" stroke="{GOLD_DEEP}" stroke-width="0.7" filter="url(#foil)"'
    body = (
        f'<ellipse cx="{X}" cy="{TIP + 70}" rx="92" ry="96" fill="url(#tr-halo)"/>'
        f'<rect x="{X - 4.2}" y="{FORK}" width="8.4" height="{FOOT - FORK}" fill="url(#tr-shaft)" '
        f'stroke="{GOLD_DEEP}" stroke-width="0.6"/>'
        f'<path d="{_blade()}{_prong(1)}{_prong(-1)}" {gold}/>'
        f'<path d="M{X} {TIP + 16}L{X} {FORK - 8}" stroke="{GOLD_DEEP}" stroke-width="0.8" opacity="0.7"/>'
        f'<g {gold}>{_collar()}</g>'
        + _damru()
        + _ribbon()
    )
    return {"defs": defs, "back": body}
