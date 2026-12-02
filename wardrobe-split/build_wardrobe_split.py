"""Layers for the wardrobe posters' split entrance (src/components/Wardrobe.tsx): each poster cut into an empty
stage, the women and the men, so each group can walk into the poster from its own side.

The posters are flattened 9:16 images. Every guest is a "sticker" with a white outline, and those outlines (with a
few seed points per guest) are enough for a watershed to separate the guests from the background and from each
other. Where two guests touch with no outline between them, a hand-traced polyline settles the boundary.

The background behind the guests is filled with LaMa (big-mask inpainting, ONNX, 512x512). Download the model once:
  https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx  ->  %TEMP%/lama/lama_fp32.onnx

The layers are full poster size, so they stack on the poster's own box with no offsets. At rest the three
recompose the original: each pixel belongs to exactly one guest or the stage. The men's layer runs a pixel under
the women's (the women are on top) so their shared edge has no seam. Props standing in front of a guest (a
harmonium, a flower plate) stay on the stage.

Run from the project root: python wardrobe-split/build_wardrobe_split.py [key ...]  (no keys: every poster)
"""

import os
import sys

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image
from skimage.segmentation import watershed

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "public", "assets", "wardrobe")
OUT = os.path.join(HERE, "..", "public", "assets", "wardrobe", "split")
MODEL = os.path.join(os.environ.get("TEMP", "/tmp"), "lama", "lama_fp32.onnx")
BG = 99

# Per poster, in the poster's own pixels:
# - women / men: seed points per guest (key -> points inside that guest)
# - bg_top: every row above this is background; bg: background pockets between and beside the guests
# - splits: (a, b, polyline) where a and b touch without an outline: left of the line is a, right is b; a and b
#   are guests, or "women" and "men" for every guest of that group in the line's rows
# - floor: (x_max, y_min) background below a hem that stands on the floor with no outline
# - outline (optional): (min channel, max spread) for an outline pixel; the default is a crisp white outline
# - front (optional): polygons of props standing in front of the guests with no outline; always background
POSTERS = {
    "wedding": {
        "women": {
            "maroon-lehenga": [(92, 1275), (112, 847), (61, 1071), (102, 1479), (40, 1500), (100, 1505)],
            "gold-saree": [(286, 1326), (265, 1010), (255, 1530), (337, 1173)],
            "green-lehenga": [(469, 1275), (449, 928), (490, 1530), (428, 1071)],
        },
        "men": {
            "cream-sherwani": [(612, 1122), (607, 877), (602, 1326), (653, 1020)],
            "green-sherwani": [(796, 918), (770, 745), (857, 1020)],
            "maroon-sherwani": [(755, 1377), (760, 1020), (816, 1530), (714, 1224)],
        },
        "bg_top": 650,
        "bg": [(194, 918), (337, 969), (510, 877), (663, 847), (887, 898), (31, 1581), (15, 918), (60, 1560), (140, 1585)]
        + [(897, y) for y in range(880, 1101, 30)],
        "splits": [
            (
                "green-lehenga",
                "cream-sherwani",
                [(525, 1050), (532, 1120), (540, 1150), (545, 1200), (552, 1250), (562, 1300), (570, 1350),
                 (577, 1380), (585, 1400), (597, 1450), (601, 1500), (607, 1550), (615, 1600)],
            ),
        ],
        "floor": [("maroon-lehenga", 155, 1522)],
    },
    "birad": {
        "women": {
            "yellow-saree": [(102, 1327), (87, 1041), (61, 1531)],
            "red-saree": [(235, 969), (245, 816), (306, 1122)],
            "green-saree": [(337, 1378), (337, 1092), (306, 1531)],
        },
        "men": {
            "mustard-kurta": [(653, 969), (653, 755), (633, 1102)],
            "maroon-kurta": [(837, 918), (827, 776), (878, 1020)],
            "cream-kurta": [(520, 1276), (505, 949), (571, 1480)],
            "olive-kurta": [(765, 1378), (755, 1051), (837, 1531)],
        },
        "bg_top": 700,
        # the last three: the brass lamp and flower plate in front of the yellow saree
        "bg": [(388, 816), (429, 878), (745, 776), (893, 816), (15, 969), (61, 1551), (122, 1571), (20, 1500)],
        "splits": [],
        "floor": [],
    },
    "bhajan": {
        "women": {
            "seated-lehenga": [(102, 1327), (112, 1092), (204, 1480), (232, 1320)],
            "orange-anarkali": [(194, 969), (209, 806), (255, 1173), (300, 1315)],
            "yellow-saree": [(398, 1173), (372, 847), (449, 1276), (330, 1290)],
        },
        "men": {
            "cream-jacket": [(531, 969), (526, 786), (551, 1173)],
            "orange-jacket": [(755, 969), (735, 755), (816, 1122), (840, 1150), (850, 1220)],
            "seated-jacket": [(663, 1173), (633, 1031), (796, 1327), (806, 1378), (570, 1310), (600, 1290), (720, 1380),
                              (821, 1260)],
        },
        "bg_top": 690,
        # between the heads, then the props in front: harmonium, dholak, cushions, marigold bowl, diyas, carpet
        "bg": [(286, 816), (449, 816), (633, 765), (888, 816), (41, 918), (408, 1408), (337, 1357), (510, 1429),
               (612, 1429), (541, 1449), (704, 1449), (61, 1480), (122, 1551), (878, 1122), (878, 1276), (847, 1469),
               (449, 1500), (531, 1561), (745, 1582), (306, 1571), (663, 1551), (878, 1571)],
        # a soft glow instead of a crisp outline, and no edge at all down the yellow saree's pallu
        "splits": [
            (
                "women",
                "men",
                [(430, 700), (435, 820), (440, 880), (455, 930), (470, 980), (480, 1030), (490, 1080), (498, 1130),
                 (505, 1180), (510, 1230), (515, 1280), (520, 1310), (520, 1600)],
            ),
        ],
        "floor": [],
        "outline": (200, 60),
        # the harmonium's lid and keys meet the saris with no edge; the seated lehenga's hem runs over its left side
        "front": [[(290, 1321), (546, 1333), (546, 1500), (345, 1500), (300, 1380), (288, 1335)]],
    },
    "maayra": {
        "women": {
            "magenta-lehenga": [(92, 1327), (97, 1041), (153, 1480)],
            "pink-lehenga": [(235, 1020), (235, 837), (276, 1173)],
            "pink-saree": [(337, 1378), (362, 1102), (306, 1531)],
            "rose-saree": [(827, 918), (821, 806), (852, 1020)],
        },
        "men": {
            "blush-jacket": [(643, 918), (648, 776), (612, 1071)],
            "pink-jacket": [(531, 1276), (505, 969), (551, 1531)],
            "magenta-jacket": [(776, 1327), (745, 1071), (816, 1531)],
        },
        "bg_top": 720,
        # the last three: the flowers in front of the magenta lehenga
        "bg": [(388, 918), (429, 1000), (510, 888), (735, 776), (41, 1510), (122, 1571), (204, 1582)],
        "splits": [
            (
                "pink-saree",
                "pink-jacket",
                [(378, 1100), (385, 1140), (390, 1160), (420, 1230), (450, 1290), (475, 1360), (485, 1380),
                 (492, 1450), (497, 1520), (500, 1600)],
            ),
        ],
        "floor": [],
    },
    "sangeet": {
        "women": {
            "gold-saree": [(102, 1327), (92, 1051), (82, 1531)],
            "black-gown": [(255, 980), (240, 816), (286, 1122)],
            "silver-lehenga": [(337, 1378), (352, 1102), (306, 1531)],
            # the last two: her lehenga, showing past the black bandhgala at the right edge
            "pink-lehenga": [(816, 939), (816, 796), (847, 1071), (893, 1250), (893, 1400)],
        },
        "men": {
            "gold-sherwani": [(633, 918), (648, 755), (612, 1071)],
            "tuxedo": [(520, 1276), (510, 949), (531, 1531)],
            "black-bandhgala": [(776, 1327), (755, 1051), (816, 1531)],
        },
        "bg_top": 710,
        "bg": [(378, 898), (429, 867), (490, 898), (714, 776), (15, 969)],
        "splits": [],
        "floor": [],
    },
    "carnival": {
        "women": {
            "red-poshak": [(112, 1327), (133, 1071), (204, 1480)],
            "yellow-poshak": [(245, 969), (260, 867), (296, 1071)],
            "pink-poshak": [(429, 1173), (439, 918), (408, 1378)],
            "green-poshak": [(571, 1429), (592, 1153), (510, 1531)],
        },
        "men": {
            "cream-angrakha": [(571, 969), (546, 806), (612, 1071), (527, 900)],
            "maroon-angrakha": [(806, 969), (770, 806), (867, 1071)],
            "seated-angrakha": [(755, 1276), (704, 1020), (796, 1429)],
        },
        "bg_top": 740,
        # the camel and the crowd, then the painted chest in the bottom-left corner
        "bg": [(61, 969), (153, 816), (180, 918), (347, 918), (474, 867), (663, 816), (888, 867), (20, 1173),
               (41, 1480), (92, 1561)],
        "splits": [
            (
                "pink-poshak",
                "cream-angrakha",
                [(477, 900), (497, 930), (515, 980), (535, 1030), (542, 1070), (542, 1095), (542, 1120)],
            ),
        ],
        "floor": [],
    },
}


def segment(rgb: np.ndarray, spec: dict) -> tuple[np.ndarray, dict[str, int]]:
    """A label per pixel: BG, or the guest's index (1-based) in women + men."""
    h, w, _ = rgb.shape
    px = rgb.astype(np.int16)
    hi, lo = px.max(2), px.min(2)
    min_lo, max_spread = spec.get("outline", (225, 28))
    outline = ((lo >= min_lo) & (hi - lo <= max_spread)).astype(np.float32)
    ridge = cv2.GaussianBlur(outline, (0, 0), 1.2)

    ids = {name: k + 1 for k, name in enumerate([*spec["women"], *spec["men"]])}
    markers = np.zeros((h, w), np.int32)
    markers[: spec["bg_top"]] = BG
    for x, y in spec["bg"]:
        cv2.circle(markers, (x, y), 4, BG, -1)
    for name, pts in {**spec["women"], **spec["men"]}.items():
        for x, y in pts:
            cv2.circle(markers, (x, y), 4, ids[name], -1)
    lab = watershed(ridge, markers)

    # a split names two guests, or "women" and "men" to divide every guest in its rows by gender
    group = {"women": [ids[n] for n in spec["women"]], "men": [ids[n] for n in spec["men"]]}
    for a, b, line in spec["splits"]:
        a_ids, b_ids = group.get(a, [ids.get(a)]), group.get(b, [ids.get(b)])
        ys = np.array([p[1] for p in line])
        rows = np.arange(ys.min(), min(h, ys.max() + 1))
        edge = np.interp(rows, ys, [p[0] for p in line])
        sub = lab[rows]
        both = np.isin(sub, a_ids + b_ids)
        left = np.arange(w)[None, :] < edge[:, None]
        sub[both & left & ~np.isin(sub, a_ids)] = a_ids[0]
        sub[both & ~left & ~np.isin(sub, b_ids)] = b_ids[0]
        lab[rows] = sub

    yy, xx = np.mgrid[0:h, 0:w]
    for name, x_max, y_min in spec["floor"]:
        lab[(lab == ids[name]) & (yy > y_min) & (xx < x_max)] = BG
    for poly in spec.get("front", []):
        prop = np.zeros((h, w), np.uint8)
        cv2.fillPoly(prop, [np.array(poly, np.int32)], 1)
        lab[prop > 0] = BG
    return lab, ids


def inpaint(rgb: np.ndarray, hole: np.ndarray, sess: ort.InferenceSession) -> np.ndarray:
    """The poster with `hole` filled by LaMa; only the rows from the hole's top down go through the model."""
    top = max(0, int(np.argmax(hole.any(1))) - 48)
    part, mask = rgb[top:], hole[top:]
    h, w = mask.shape
    x = cv2.resize(part, (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    m = (cv2.resize(mask.astype(np.uint8) * 255, (512, 512), interpolation=cv2.INTER_NEAREST) > 127).astype(np.float32)
    x *= 1 - m[..., None]
    out = sess.run(None, {"image": x.transpose(2, 0, 1)[None], "mask": m[None, None]})[0][0].transpose(1, 2, 0)
    fill = cv2.resize(out.clip(0, 255), (w, h), interpolation=cv2.INTER_CUBIC)
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 2)[..., None]
    plate = rgb.astype(np.float32)
    plate[top:] = plate[top:] * (1 - soft) + fill * soft
    return plate.clip(0, 255).astype(np.uint8)


def disk(r: int) -> np.ndarray:
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def alpha(mask: np.ndarray) -> np.ndarray:
    """A hard mask with a half-pixel feather, as 8-bit alpha."""
    return (cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.6) * 255).round().clip(0, 255).astype(np.uint8)


def save(path: str, img: Image.Image) -> None:
    img.save(path, "WEBP", quality=84, alpha_quality=100, method=6)
    print(f"{os.path.basename(path)}  {img.width}x{img.height}  {os.path.getsize(path) // 1024} KB")


def grow(mask: np.ndarray, r: int) -> np.ndarray:
    return cv2.dilate(mask.astype(np.uint8), disk(r)) > 0


def take_outlines(rgb: np.ndarray, women: np.ndarray, men: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The watershed splits each white outline down its middle; this gives the guests its outer half back, growing
    each group a pixel at a time through the near-white pixels around it."""
    px = rgb.astype(np.int16)
    hi, lo = px.max(2), px.min(2)
    whiteish = (lo >= 185) & (hi - lo <= 50)
    for _ in range(8):
        free = whiteish & ~(women | men)
        add_w = grow(women, 1) & free
        add_m = grow(men, 1) & free & ~add_w
        if not (add_w.any() or add_m.any()):
            break
        women, men = women | add_w, men | add_m
    return women, men


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    sess = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])
    for key in sys.argv[1:] or POSTERS:
        spec = POSTERS[key]
        rgb = np.array(Image.open(os.path.join(SRC, f"{key}.jpg")).convert("RGB"))
        lab, ids = segment(rgb, spec)
        women = np.isin(lab, [ids[n] for n in spec["women"]])
        men = np.isin(lab, [ids[n] for n in spec["men"]])
        women, men = take_outlines(rgb, women, men)
        guests = women | men

        # the stage: every guest gone, with room for the outlines' soft outer edge
        plate = inpaint(rgb, cv2.dilate(guests.astype(np.uint8), disk(7)) > 0, sess)
        save(os.path.join(OUT, f"{key}-stage.webp"), Image.fromarray(plate))

        # each group takes a 2px rim on the background side, where the outline fades into the poster; the men
        # also run 1px under the women, who stand on top, so the shared edge never shows a gap
        rim = grow(guests, 2) & ~guests
        w_mask = women | (grow(women, 2) & rim)
        m_mask = men | (grow(men, 2) & rim) | (grow(men, 1) & women)
        for name, mask in (("women", w_mask), ("men", m_mask)):
            layer = np.dstack([rgb, alpha(mask)])
            save(os.path.join(OUT, f"{key}-{name}.webp"), Image.fromarray(layer, "RGBA"))


if __name__ == "__main__":
    main()
