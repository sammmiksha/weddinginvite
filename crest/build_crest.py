"""Composes the wedding crest from its parts and renders the web and print files.

    python crest/build_crest.py                       # web crest (webp), vector master and print PNG
    python crest/build_crest.py --preview             # crest/out/composite-all.png (fast check)
    python crest/build_crest.py --preview trishul     # crest/out/composite-trishul.png + part-trishul.png
    python crest/build_crest.py --preview trishul --zoom 500 150 700 420
                                                      # + crest/out/zoom-trishul.png: region (x0 y0 x1 y1) at 4x

Parts live in crest/parts/<name>.py and expose `render() -> dict` with optional keys:
    "defs"   gradients/filters/symbols (ids prefixed with the part's prefix)
    "back"   Kailash, moon, trishul and the wreath's branches
    "middle" the monogram, Om and tagline
    "front"  drawn over the lettering
All geometry is in the crest's coordinate space, a 1200-unit-wide sheet (see WEB_BOX).
The royal elephant (parts/elephant*.py) is no longer in the crest; it is rendered on its own for the date reveal.
Rendering uses headless Chrome, the same engine that shows the crest on the site.
"""

from __future__ import annotations

import argparse
import importlib
import subprocess
import sys
import traceback
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

from common import GOLD_DEEP, MAROON, PAPER, shared_defs  # noqa: E402

PART_ORDER = ["sky", "parvati", "trishul", "botanicals", "monogram"]
BANDS = ["back", "middle", "front"]
WEB_BOX = (36, 16, 1128, 1122)
# print sheet: crest centred on handmade paper with the hashtag beneath it
PRINT_BOX = (-110, -110, 1420, 1500)
CHROME_PATHS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


def load_parts(only: list[str] | None = None, strict: bool = True) -> dict[str, dict]:
    """Imports and renders the named parts (default: the crest's) in z-order. With strict=False a part that
    fails (say, mid-edit by someone else) is skipped with a warning instead of stopping the preview."""
    parts = {}
    for name in only or PART_ORDER:
        try:
            module = importlib.import_module(f"parts.{name}")
            parts[name] = module.render()
        except ModuleNotFoundError as e:
            if e.name == f"parts.{name}":
                continue  # part not written yet
            if strict:
                raise
            print(f"!! part {name} skipped: {e}", file=sys.stderr)
        except Exception:
            print(f"!! part {name} failed:", file=sys.stderr)
            traceback.print_exc()
            if strict:
                raise
    return parts


def crest_body(parts: dict[str, dict]) -> tuple[str, str]:
    defs = shared_defs() + "".join(p.get("defs", "") for p in parts.values())
    body = "".join(p.get(band, "") for band in BANDS for p in parts.values())
    return defs, body


def paper_layer(box) -> tuple[str, str]:
    x, y, w, h = box
    defs = (
        '<filter id="paperTex" x="0" y="0" width="100%" height="100%">'
        '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="4" seed="8" result="mottle"/>'
        '<feColorMatrix in="mottle" type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.43  0 0 0 0 0.25  0 0 0 0.09 0"/>'
        "</filter>"
        '<filter id="paperFiber" x="0" y="0" width="100%" height="100%">'
        '<feTurbulence type="fractalNoise" baseFrequency="0.9 0.06" numOctaves="2" seed="4" result="fib"/>'
        '<feColorMatrix in="fib" type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.52  0 0 0 0 0.36  0 0 0 0.07 -0.01"/>'
        "</filter>"
        '<radialGradient id="paperGlow" cx="0.5" cy="0.45" r="0.75">'
        '<stop offset="0" stop-color="#FFFBF1"/><stop offset="0.7" stop-color="#F6EEDC"/><stop offset="1" stop-color="#EADDC2"/>'
        "</radialGradient>"
    )
    body = (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#paperGlow)"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" filter="url(#paperTex)"/>'
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" filter="url(#paperFiber)"/>'
    )
    return defs, body


def hashtag_layer() -> str:
    """#ItsKrishalKnot in maroon italic serif with a small gold flourish either side (print sheet only)."""
    flourish = (
        "M0 0C-18 -10 -40 -10 -58 0C-70 7 -84 6 -92 -2C-84 -12 -70 -10 -64 -2"
        "M-58 0C-66 10 -82 14 -96 8M-104 0L-110 -5L-116 0L-110 5Z"
    )
    gold = 'fill="none" stroke="url(#gFoilH)" stroke-width="2.2" stroke-linecap="round" filter="url(#foil)"'
    return (
        f'<text x="600" y="1244" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" '
        f'font-style="italic" font-weight="500" font-size="92" fill="{MAROON}" letter-spacing="1">#ItsKrishalKnot</text>'
        f'<g transform="translate(278 1214)"><path d="{flourish}" {gold}/><circle cx="12" cy="0" r="4" fill="{GOLD_DEEP}"/></g>'
        f'<g transform="translate(922 1214) scale(-1 1)"><path d="{flourish}" {gold}/><circle cx="12" cy="0" r="4" fill="{GOLD_DEEP}"/></g>'
    )


def svg_doc(box, defs: str, body: str, title: bool = True) -> str:
    x, y, w, h = box
    head = (
        "<title>Koshal &amp; Krishna wedding crest</title>"
        "<desc>Lettering outlined from Cormorant Garamond, Martel and Tiro Devanagari Hindi "
        "(SIL Open Font License 1.1).</desc>"
        if title
        else ""
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" width="{w}" height="{h}">'
        f"{head}<defs>{defs}</defs>{body}</svg>"
    )


def chrome() -> str:
    for p in CHROME_PATHS:
        if Path(p).exists():
            return p
    raise SystemExit("Chrome or Edge not found")


def render_png(svg: str, out: Path, css_w: float, css_h: float, scale: float, background: str | None = None) -> None:
    """Rasterises inline SVG with headless Chrome (fonts from Google Fonts, transparent unless `background`)."""
    out.parent.mkdir(parents=True, exist_ok=True)
    html = HERE / "out" / f"_render_{out.stem}.html"
    html.parent.mkdir(parents=True, exist_ok=True)
    bg = background or "transparent"
    html.write_text(
        "<!doctype html><html><head><meta charset='utf-8'>"
        "<link rel='stylesheet' href='https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,500&display=block'>"
        f"<style>html,body{{margin:0;background:{bg};overflow:hidden}}svg{{display:block;width:{css_w}px;height:{css_h}px}}</style>"
        f"</head><body>{svg}</body></html>",
        encoding="utf-8",
    )
    subprocess.run(
        [
            chrome(),
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--default-background-color=00000000",
            f"--force-device-scale-factor={scale}",
            f"--window-size={round(css_w)},{round(css_h)}",
            "--virtual-time-budget=6000",
            f"--screenshot={out.resolve()}",
            html.resolve().as_uri(),
        ],
        check=True,
        capture_output=True,
    )
    html.unlink(missing_ok=True)


def preview(parts_only: list[str], zoom: list[float] | None) -> None:
    """Writes composite-<tag>.png (whole crest), part-<name>.png (each named part alone) and zoom-<tag>.png.
    The tag is the named parts, so several people can preview different parts at once without clobbering."""
    tag = "-".join(parts_only) or "all"
    parts = load_parts(strict=False)
    defs, body = crest_body(parts)
    pdefs, pbody = paper_layer(WEB_BOX)
    full = svg_doc(WEB_BOX, defs + pdefs, pbody + body)
    render_png(full, HERE / "out" / f"composite-{tag}.png", WEB_BOX[2], WEB_BOX[3], 1)
    print(f"wrote crest/out/composite-{tag}.png")
    for name in parts_only:
        alone = load_parts([name])
        d, b = crest_body(alone)
        render_png(svg_doc(WEB_BOX, d + pdefs, pbody + b), HERE / "out" / f"part-{name}.png", WEB_BOX[2], WEB_BOX[3], 1)
        print(f"wrote crest/out/part-{name}.png")
    if zoom:
        x0, y0, x1, y1 = zoom
        box = (x0, y0, x1 - x0, y1 - y0)
        render_png(svg_doc(box, defs + pdefs, pbody + body), HERE / "out" / f"zoom-{tag}.png", x1 - x0, y1 - y0, 4)
        print(f"wrote crest/out/zoom-{tag}.png")


def build() -> None:
    from PIL import Image

    parts = load_parts()
    defs, body = crest_body(parts)

    web_svg = svg_doc(WEB_BOX, defs, body)
    # the vector master (with every filter) lives with the print files; the site shows the client's artwork
    # instead (crest/source/kk-crest-client.png, cut up by crest/decor/build_decor.py), not this one
    (ROOT / "print" / "kk-crest.svg").write_text(web_svg, encoding="utf-8")
    print("wrote print/kk-crest.svg")

    # the date-reveal scene flanks its panels with the royal elephant from the previous crest, on its own
    el_defs, el_body = crest_body(load_parts(["elephant"]))
    el_box = (50, 532, 382, 366)
    el_tmp = HERE / "out" / "elephant.png"
    render_png(svg_doc(el_box, el_defs, el_body, title=False), el_tmp, el_box[2], el_box[3], 1.6)
    Image.open(el_tmp).save(ROOT / "public" / "assets" / "elephant.webp", "WEBP", quality=88, method=6)
    print("wrote public/assets/elephant.webp")

    pdefs, pbody = paper_layer(PRINT_BOX)
    print_svg = svg_doc(PRINT_BOX, defs + pdefs, pbody + body + hashtag_layer())
    out = ROOT / "print" / "kk-crest-print.png"
    # 1420 css px × 2.1127 ≈ 3000 px wide
    render_png(print_svg, out, PRINT_BOX[2], PRINT_BOX[3], 3000 / PRINT_BOX[2], background=PAPER)
    print("wrote print/kk-crest-print.png")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", nargs="*", metavar="PART", help="render previews only (optionally parts alone)")
    ap.add_argument("--zoom", nargs=4, type=float, metavar=("X0", "Y0", "X1", "Y1"))
    args = ap.parse_args()
    if args.preview is not None or args.zoom:
        preview(args.preview or [], args.zoom)
    else:
        build()
