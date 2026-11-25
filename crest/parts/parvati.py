"""Parvati in profile, drawn as fine sepia-gold line art, gazing across at Shiva's trishul and moon.

Eyes lowered, hair flowing back over a soft watercolour wash, with a maang tikka and matha patti, a bindi,
a nose ring, a jhumka and a gold flower in her hair. Drawn in a local box (face at x≈10-35, hair to x≈115,
height ≈165) and placed by ORIGIN/SCALE. Ids start "pv-".
"""

from __future__ import annotations

from common import CRIMSON, GOLD_DEEP, f, linear, rng
from pen import spline, swash

ORIGIN = (680, 128)
SCALE = 1.2

PROFILE = [
    (31, 29), (25, 39), (22, 49), (22, 56), (19, 62), (14, 71), (11, 76), (14, 79), (18, 80), (17, 83),
    (13, 85), (15, 87), (18, 88), (15, 90), (16, 93), (18, 97), (17, 101), (21, 105), (30, 107),
]
NECK = [(32, 108), (33, 118), (36, 132)]
NAPE = [(64, 94), (62, 112), (64, 130)]
BROW = [(24, 57), (30, 54.5), (38, 56)]
EYE = [(25, 64), (30, 66.5), (37, 64.5)]
SCALP = [(31, 29), (38, 19), (52, 12), (70, 12), (85, 21), (94, 37)]
STRANDS = [
    ([(94, 37), (100, 60), (95, 86), (104, 112), (100, 140), (112, 166)], 3.4),
    ([(86, 30), (91, 58), (85, 86), (92, 112), (87, 140), (96, 162)], 2.8),
    ([(97, 46), (107, 72), (105, 98), (115, 124), (113, 150)], 2.4),
    ([(76, 23), (80, 50), (74, 76), (79, 100), (74, 122)], 2.2),
    ([(66, 36), (70, 56), (66, 74)], 1.6),
]
HAIRLINE = [(31, 30), (42, 28), (54, 32), (62, 42)]
HAIR_WASH = [
    (31, 29), (38, 19), (52, 12), (70, 12), (86, 21), (98, 40), (110, 76), (116, 128), (113, 168), (94, 164),
    (86, 128), (80, 100), (68, 78), (62, 54), (50, 36), (40, 31),
]


def _line(points) -> str:
    return "M" + "L".join(f"{f(x)} {f(y)}" for x, y in points)


def _strokes() -> str:
    lines = [
        swash(PROFILE, 2.8, 1.5, nib=30, taper=(0.08, 0.1), per=8),
        swash(NECK, 2.6, 0.8, nib=-30, taper=(0.1, 0.6)),
        swash(NAPE, 2.4, 0.8, nib=-30, taper=(0.3, 0.5)),
        swash(BROW, 2.2, 0.6, nib=60, taper=(0.3, 0.5)),
        swash(EYE, 2.6, 0.7, nib=60, taper=(0.25, 0.35)),
        swash(SCALP, 3.4, 0.9, nib=-30, taper=(0.1, 0.1)),
        swash(HAIRLINE, 1.6, 0.5, nib=-30, taper=(0.2, 0.5)),
    ]
    lines += [swash(pts_, w, 0.6, nib=-30, taper=(0.15, 0.55)) for pts_, w in STRANDS]
    # lashes: three short strokes falling from the lowered lid
    lash = "".join(swash([(x, 65.6 + (x - 25) * 0.02), (x - 1.6, 69.4)], 1.1, 0.4, nib=0, taper=(0, 0.6)) for x in (28, 31, 34))
    return f'<path d="{"".join(lines) + lash}" fill="url(#pv-ink)"/>'


def _jewels() -> str:
    gold = f'fill="url(#gFoilObj)" stroke="{GOLD_DEEP}" stroke-width="0.4"'
    # maang tikka: chain from the parting down to a teardrop on the forehead, ruby at its heart
    chain = spline([(50, 13), (42, 18), (34, 26), (29, 33)], 6)
    beads = "".join(f'<circle cx="{f(x)}" cy="{f(y)}" r="0.9"/>' for x, y in chain[::2])
    # matha patti: a beaded chain along the hairline
    patti = spline([(30, 34), (44, 36), (58, 38), (72, 33), (84, 26)], 8)
    pbeads = "".join(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(1.1 if k % 3 else 1.6)}"/>' for k, (x, y) in enumerate(patti[::3]))
    # jhumka under the ear (hidden by hair but for its bell)
    jhumka = (
        "M60 82L58 86C56 88 56 92 58 94L68 94C70 92 70 88 68 86L66 82Z"
    )
    jdots = "".join(f'<circle cx="{x}" cy="96.5" r="1"/>' for x in (58.5, 61, 63.5, 66, 68.5))
    # gold flower pinned in the hair
    r = rng(77)
    flower = "".join(
        f'<ellipse cx="88" cy="22" rx="3.4" ry="6.6" transform="rotate({f(k * 72 + r.uniform(-4, 4))} 88 22) translate(0 -5)"/>'
        for k in range(5)
    )
    return (
        f'<g filter="url(#foil)">'
        f'<path d="{_line(chain)}" fill="none" stroke="{GOLD_DEEP}" stroke-width="0.7"/>'
        f'<g {gold}>{beads}</g>'
        f'<path d="M29 33C26 36 26 40 29 42C32 40 32 36 29 33Z" {gold}/>'
        f'<path d="{_line(patti)}" fill="none" stroke="{GOLD_DEEP}" stroke-width="0.6"/>'
        f'<g {gold}>{pbeads}</g>'
        f'<path d="M63 74L63 82" stroke="{GOLD_DEEP}" stroke-width="0.8"/>'
        f'<path d="{jhumka}" {gold}/><g {gold}>{jdots}</g>'
        f'<circle cx="12.6" cy="81.5" r="4.2" fill="none" stroke="url(#gFoilObj)" stroke-width="1.1"/>'
        f'<g {gold}>{flower}</g><circle cx="88" cy="22" r="2.4" fill="{CRIMSON}"/>'
        "</g>"
        f'<circle cx="29" cy="38" r="1.3" fill="{CRIMSON}"/>'
        f'<circle cx="25.6" cy="46" r="1.8" fill="{CRIMSON}"/>'
        f'<path d="M50 13L56 12" stroke="{CRIMSON}" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>'
    )


def render() -> dict:
    x, y = ORIGIN
    defs = linear("pv-ink", [(0, "#6E4A1C"), (0.5, "#8F6A28"), (1, "#7A5821")], 0, 0, 1, 1) + linear(
        "pv-wash", [(0, "#B9B2C6", 0.55), (0.6, "#C9C4D3", 0.35), (1, "#D9D5E0", 0)], 0, 0, 0.3, 1
    )
    body = (
        f'<g transform="translate({x} {y}) scale({SCALE})">'
        f'<path d="M{"L".join(f"{f(a)} {f(b)}" for a, b in HAIR_WASH)}Z" fill="url(#pv-wash)" filter="url(#wc)"/>'
        + _strokes()
        + _jewels()
        + "</g>"
    )
    return {"defs": defs, "back": body}
