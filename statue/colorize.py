"""Colour the original plaster statue (system Python: numpy, scipy, Pillow).

Input:  original/statue_plaster_original.glb - the headless-mannequin sculpture (geometry, UV atlas,
        2K normal + AO maps with all embroidery relief), left untouched.
Output: ../public/assets/statue.glb - same geometry and maps plus a 2K base-colour texture and a 2K
        metallic/roughness texture painted from original/colour_reference.png (pink lehenga, sage kurta).

How: every UV island of the original atlas is matched to its garment piece from shapes.py (the same
parametric geometry that built it), filled with that garment's colour, and the embroidery relief
(read back from the normal map) is tinted as zari.

    python colorize.py
    npx -y @gltf-transform/cli@4 webp ../public/assets/statue.glb ../public/assets/statue.glb --quality 90
    npx -y @gltf-transform/cli@4 meshopt ../public/assets/statue.glb ../public/assets/statue.glb
    blender -b --factory-startup --python render_preview.py   (optional: original/preview_*.png)
"""

import io
import json
import os
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import binary_erosion, distance_transform_edt
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

import shapes as S

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "original", "statue_plaster_original.glb")
OUT = os.path.join(HERE, "..", "public", "assets", "statue.glb")
SIZE = 2048

# sRGB albedo per garment, from the reference photo (sampled, lifted out of its shade)
COLOURS = {
    "pink": (198, 118, 124),  # lehenga, dusty rose
    "choli": (190, 104, 112),
    "rose": (190, 104, 112),  # choli sleeves
    "dupatta": (214, 96, 118),  # deeper rose pink
    "sage": (146, 166, 116),  # sherwani-kurta
    "stole": (136, 156, 106),
    "sage_light": (160, 176, 136),  # churidar
    "plaster": (232, 226, 214),  # mannequin neck stumps and arm caps stay matte plaster
    "gold": (212, 175, 100),
}
ZARI = {"bride": (222, 188, 132), "groom": (214, 196, 146)}  # champagne gold-silver thread work
ROUGH = {"fabric": 0.78, "plaster": 0.92, "zari": 0.38, "gold": 0.30}
METAL = {"fabric": 0.0, "plaster": 0.0, "zari": 0.55, "gold": 1.0}


def read_glb(path):
    data = open(path, "rb").read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67 and version == 2
    jlen, _ = struct.unpack_from("<II", data, 12)
    doc = json.loads(data[20:20 + jlen])
    blen, _ = struct.unpack_from("<II", data, 20 + jlen)
    return doc, bytearray(data[28 + jlen:28 + jlen + blen])


def write_glb(path, doc, bin_):
    while len(bin_) % 4:
        bin_.append(0)
    doc["buffers"][0]["byteLength"] = len(bin_)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(bin_), 0x004E4942) + bytes(bin_))


def accessor(doc, bin_, i):
    a = doc["accessors"][i]
    bv = doc["bufferViews"][a["bufferView"]]
    comp = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    arr = np.frombuffer(bin_, comp, a["count"] * n, off)
    return arr.reshape(a["count"], n) if n > 1 else arr


def image_bytes(doc, bin_, index):
    bv = doc["bufferViews"][doc["images"][index]["bufferView"]]
    off = bv.get("byteOffset", 0)
    return bytes(bin_[off:off + bv["byteLength"]])


def add_image(doc, bin_, png_bytes, name):
    while len(bin_) % 8:
        bin_.append(0)
    doc["bufferViews"].append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(png_bytes)))
    bin_ += png_bytes
    doc["images"].append(dict(name=name, mimeType="image/png", bufferView=len(doc["bufferViews"]) - 1))
    doc["textures"].append(dict(source=len(doc["images"]) - 1, sampler=doc["textures"][0].get("sampler", 0)))
    return len(doc["textures"]) - 1


def label_islands(pos, uv, tri):
    """Garment piece name per UV island (majority vote of the nearest piece surface)."""
    pieces = S.build_all()
    names = list(pieces)
    pts, lab = [], []
    for k, name in enumerate(names):
        p = pieces[name]["points"].reshape(-1, 3)
        pts.append(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1))  # Z-up -> glTF Y-up
        lab.append(np.full(len(p), k))
    tree = cKDTree(np.concatenate(pts))
    lab = np.concatenate(lab)
    cent = pos[tri].mean(1)
    _, nn = tree.query(cent)
    tri_piece = lab[nn]
    n = len(pos)
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n))
    _, comp = connected_components(g, directed=False)
    isl = comp[tri[:, 0]]
    piece = np.empty(len(tri), int)
    for i in np.unique(isl):
        m = isl == i
        piece[m] = np.bincount(tri_piece[m]).argmax()
    return [names[k] for k in piece], pieces


def main():
    doc, bin_ = read_glb(SRC)
    prim = doc["meshes"][0]["primitives"][0]
    pos = accessor(doc, bin_, prim["attributes"]["POSITION"]).astype(float)
    uv = accessor(doc, bin_, prim["attributes"]["TEXCOORD_0"]).astype(float)
    tri = accessor(doc, bin_, prim["indices"]).reshape(-1, 3).astype(int)
    tri_names, pieces = label_islands(pos, uv, tri)

    # garment colour + figure per triangle, rasterised into the atlas
    col = Image.new("RGB", (SIZE, SIZE), COLOURS["plaster"])
    kind = Image.new("L", (SIZE, SIZE), 0)  # 0 plaster, 1 fabric-bride, 2 fabric-groom, 3 gold
    cov = Image.new("L", (SIZE, SIZE), 0)
    dc, dk, dv = ImageDraw.Draw(col), ImageDraw.Draw(kind), ImageDraw.Draw(cov)
    px = np.stack([uv[:, 0] * SIZE, uv[:, 1] * SIZE], 1)  # glTF uv: v down, matches image rows
    counts = {}
    cent = pos[tri].mean(1)
    for t, name, ce in zip(tri, tri_names, cent):
        c = pieces[name]["color"]
        if name == "bride_torso" and S.choli_mask(ce[0] - S.BRIDE_X, -ce[2], ce[1]) < 0.5:
            c = "plaster"  # bare mannequin midriff and neckline
        counts[c] = counts.get(c, 0) + 1
        poly = [tuple(px[i]) for i in t]
        dc.polygon(poly, fill=COLOURS[c])
        dv.polygon(poly, fill=255)
        bride = name.startswith(("skirt", "bride", "dupatta"))
        dk.polygon(poly, fill=0 if c == "plaster" else 3 if c == "gold" else 1 if bride else 2)
    print("triangles per colour", counts)
    col = np.asarray(col).astype(float)
    kind = np.asarray(kind)
    # texels safely inside an island; everything else (island borders, gutters) copies its nearest one, so
    # seams and mipmaps never show gutter colour or the normal map's edge artefacts as zari
    inside = binary_erosion(np.asarray(cov) > 0, iterations=2)
    _, (iy, ix) = distance_transform_edt(~inside, return_indices=True)

    # embroidery relief from the original tangent-space normal map
    ni = 0 if "normal" in doc["images"][0].get("name", "normal") else 1
    nimg = np.asarray(Image.open(io.BytesIO(image_bytes(doc, bin_, ni))).convert("RGB")).astype(float) / 255
    nz = nimg[..., 2] * 2 - 1
    tilt = np.degrees(np.arccos(np.clip(nz, -1, 1)))
    relief = 0.85 * np.clip((tilt - 13) / 12, 0, 1) * inside
    relief = np.asarray(Image.fromarray((relief * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
                        .filter(ImageFilter.GaussianBlur(1.0))).astype(float) / 255
    relief *= (kind == 1) | (kind == 2)
    zari = np.where((kind == 1)[..., None], ZARI["bride"], ZARI["groom"])
    base = col * (1 - relief[..., None]) + zari * relief[..., None]

    rough = np.full(kind.shape, ROUGH["fabric"])
    metal = np.zeros(kind.shape)
    rough[kind == 0] = ROUGH["plaster"]
    rough[kind == 3], metal[kind == 3] = ROUGH["gold"], METAL["gold"]
    rough = rough * (1 - relief) + ROUGH["zari"] * relief
    metal = metal * (1 - relief) + METAL["zari"] * relief
    orm = np.stack([np.ones_like(rough), rough, metal], -1)
    base, orm = base[iy, ix], orm[iy, ix]

    def png(a):
        b = io.BytesIO()
        Image.fromarray(np.clip(a * 255 if a.max() <= 1.0 else a, 0, 255).astype(np.uint8)).save(b, "PNG")
        return b.getvalue()

    Image.fromarray(base.astype(np.uint8)).save(os.path.join(HERE, "original", "basecolor_2k.png"))
    tb = add_image(doc, bin_, png(base), "basecolor_2k")
    tm = add_image(doc, bin_, png(orm), "metal_rough_2k")
    mat = doc["materials"][0]
    mat["name"] = "PaintedSculpture"
    pbr = mat.setdefault("pbrMetallicRoughness", {})
    pbr["baseColorTexture"] = {"index": tb}
    pbr["metallicRoughnessTexture"] = {"index": tm}
    pbr["baseColorFactor"] = [1, 1, 1, 1]
    pbr["metallicFactor"] = 1.0
    pbr["roughnessFactor"] = 1.0
    mat.pop("extensions", None)  # drop the plaster's KHR_materials_specular tweak
    doc["extensionsUsed"] = [e for e in doc.get("extensionsUsed", []) if e != "KHR_materials_specular"]
    if not doc["extensionsUsed"]:
        doc.pop("extensionsUsed")
    write_glb(OUT, doc, bin_)
    print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB")


if __name__ == "__main__":
    main()
