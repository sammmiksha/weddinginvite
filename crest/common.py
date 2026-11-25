"""Shared palette, gradients, filters and small helpers for every crest part.

Every crest part draws in the crest's global coordinate space (build_crest.WEB_BOX); the elephant keeps the
previous crest's space and is rendered on its own.
Ids defined here are available to every part; a part's own ids must start with its prefix (e.g. "el-").
"""

from __future__ import annotations

import math
import random

# Royal miniature palette.
MAROON = "#7A1A1C"
MAROON_DEEP = "#5A1013"
CRIMSON = "#A3202B"
ROSE = "#C9566A"
BLUSH = "#E9A9AE"
BLUSH_LIGHT = "#F6D9D6"
GOLD = "#C79A45"
GOLD_DEEP = "#8F6A28"
GOLD_LIGHT = "#F3DF9E"
EMERALD = "#1F6B4A"
EMERALD_DEEP = "#12452F"
LEAF = "#3F8452"
SAPPHIRE = "#1D4E9E"
TEAL = "#167A80"
BRONZE = "#9A6A2E"
IVORY = "#FBF6EA"
IVORY_DEEP = "#F1E6CF"
PAPER = "#F6EEDC"
INK = "#3A2420"  # fine sepia ink line used for outlines

FOIL_STOPS = [
    (0, "#7E5B22"),
    (0.14, "#C49A45"),
    (0.27, "#F3DF9E"),
    (0.38, "#C99E48"),
    (0.52, "#8F6A28"),
    (0.66, "#D9B862"),
    (0.78, "#F6E6AE"),
    (0.9, "#B88C3A"),
    (1, "#7A5821"),
]


def f(v: float) -> str:
    """Compact number for path data."""
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def pts(points) -> str:
    return " ".join(f"{f(x)},{f(y)}" for x, y in points)


def rng(seed: int) -> random.Random:
    """Deterministic randomness so every build draws the same crest."""
    return random.Random(seed)


def polar(cx: float, cy: float, r: float, deg: float) -> tuple[float, float]:
    a = math.radians(deg)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def stops(pairs) -> str:
    out = []
    for p in pairs:
        offset, color = p[0], p[1]
        opacity = f' stop-opacity="{p[2]}"' if len(p) > 2 else ""
        out.append(f'<stop offset="{offset}" stop-color="{color}"{opacity}/>')
    return "".join(out)


def linear(id_: str, pairs, x1=0, y1=0, x2=0, y2=1, user_space: bool = False) -> str:
    units = ' gradientUnits="userSpaceOnUse"' if user_space else ""
    return f'<linearGradient id="{id_}"{units} x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">{stops(pairs)}</linearGradient>'


def radial(id_: str, pairs, cx=0.5, cy=0.5, r=0.5, fx=None, fy=None, user_space: bool = False) -> str:
    units = ' gradientUnits="userSpaceOnUse"' if user_space else ""
    focus = f' fx="{fx}" fy="{fy}"' if fx is not None else ""
    return f'<radialGradient id="{id_}"{units} cx="{cx}" cy="{cy}" r="{r}"{focus}>{stops(pairs)}</radialGradient>'


def shared_defs() -> str:
    """Gradients and filters every part may reference by id."""
    return "".join(
        [
            # gold foil: large userSpace sweep for big strokes, bounding-box versions for small objects
            linear("gFoil", FOIL_STOPS, 360, 80, 840, 880, user_space=True),
            linear("gFoilWide", FOIL_STOPS, 60, 40, 1140, 960, user_space=True),
            linear("gFoilObj", FOIL_STOPS, 0, 0, 1, 1),
            linear("gFoilV", FOIL_STOPS, 0, 0, 0, 1),
            linear("gFoilH", FOIL_STOPS, 0, 0, 1, 0),
            # watercolor / gouache: soft edge wobble plus paper grain soaked into the pigment
            '<filter id="wc" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB">'
            '<feTurbulence type="fractalNoise" baseFrequency="0.018 0.024" numOctaves="2" seed="5" result="lo"/>'
            '<feDisplacementMap in="SourceGraphic" in2="lo" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d"/>'
            '<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="12" result="n"/>'
            '<feColorMatrix in="n" type="matrix" values="0.45 0 0 0 0.27  0.45 0 0 0 0.27  0.45 0 0 0 0.27  0 0 0 0 1" result="g"/>'
            '<feBlend in="g" in2="d" mode="soft-light" result="b"/>'
            '<feComposite in="b" in2="d" operator="in"/>'
            "</filter>",
            # finer pigment grain without edge wobble, for detailed gouache areas that must stay crisp
            '<filter id="grain" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">'
            '<feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="3" seed="21" result="n"/>'
            '<feColorMatrix in="n" type="matrix" values="0.4 0 0 0 0.3  0.4 0 0 0 0.3  0.4 0 0 0 0.3  0 0 0 0 1" result="g"/>'
            '<feBlend in="g" in2="SourceGraphic" mode="soft-light" result="b"/>'
            '<feComposite in="b" in2="SourceGraphic" operator="in"/>'
            "</filter>",
            # metallic foil: fine sparkle grain and a specular glint on gold areas
            '<filter id="foil" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">'
            '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="3" result="n"/>'
            '<feColorMatrix in="n" type="matrix" values="0.6 0 0 0 0.2  0.6 0 0 0 0.2  0.6 0 0 0 0.2  0 0 0 0 1" result="g"/>'
            '<feBlend in="g" in2="SourceGraphic" mode="soft-light" result="b"/>'
            '<feComposite in="b" in2="SourceGraphic" operator="in" result="c"/>'
            '<feGaussianBlur in="SourceAlpha" stdDeviation="0.8" result="blur"/>'
            '<feSpecularLighting in="blur" surfaceScale="2.2" specularConstant="0.9" specularExponent="22" lighting-color="#FFF6D6" result="spec">'
            '<feDistantLight azimuth="235" elevation="48"/></feSpecularLighting>'
            '<feComposite in="spec" in2="SourceAlpha" operator="in" result="specIn"/>'
            '<feComposite in="c" in2="specIn" operator="arithmetic" k1="0" k2="1" k3="0.55" k4="0"/>'
            "</filter>",
            # very soft contact shadow, for grounding objects (keep it subtle)
            '<filter id="softShadow" x="-20%" y="-20%" width="140%" height="160%">'
            '<feGaussianBlur stdDeviation="6"/></filter>',
        ]
    )
