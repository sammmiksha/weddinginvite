"""Realistic bride & groom with MPFB (MakeHuman for Blender). Run inside Blender with the MPFB extension
enabled (no --factory-startup):

    blender -b --python statue/humans.py -- prep     render neutral faces + export target deltas for face fitting
    blender -b --python statue/humans.py -- test     build both humans with fitted faces, render checks
"""

import importlib
import json
import math
import os
import sys

import bpy
import numpy as np


def dynamic_import(absolute_package_str, key):
    for amod in list(sys.modules):
        if amod.endswith(absolute_package_str):
            return getattr(importlib.import_module(amod), key)
    raise ValueError(absolute_package_str)


HumanService = dynamic_import("mpfb.services.humanservice", "HumanService")
TargetService = dynamic_import("mpfb.services.targetservice", "TargetService")
AssetService = dynamic_import("mpfb.services.assetservice", "AssetService")
LocationService = dynamic_import("mpfb.services.locationservice", "LocationService")
HumanObjectProperties = dynamic_import("mpfb.entities.objectproperties", "HumanObjectProperties")

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "build")
FIT_GROUPS = ("head", "chin", "cheek", "eyes", "nose", "mouth", "forehead", "eyebrows")
EXPRESSION_UNITS = ("mouth-corner-puller", "mouth-open", "mouth-upward-retraction", "mouth-retraction",
                    "mouth-elevation", "mouth-depression", "eye-left-slit", "eye-right-slit",
                    "eyebrows-left-up", "eyebrows-right-up", "eyebrows-left-inner-up", "eyebrows-right-inner-up")

HUMANS = {
    "bride": dict(macros=dict(gender=0.0, age=0.47, muscle=0.42, weight=0.74, height=0.64, proportions=0.55,
                              african=0.12, asian=0.48, caucasian=0.40, cupsize=0.62, firmness=0.5),
                  skin="young_asian_female.mhmat", hair=None, eyebrows="eyebrow010.mhclo", ethnic="asian"),
    "groom": dict(macros=dict(gender=1.0, age=0.5, muscle=0.52, weight=0.74, height=0.6, proportions=0.6,
                              african=0.12, asian=0.43, caucasian=0.45),
                  skin="young_asian_male.mhmat", hair="short02.mhclo", eyebrows="eyebrow001.mhclo", ethnic="asian"),
}


def make_human(who, with_assets=True, rig=False):
    spec = HUMANS[who]
    h = HumanService.create_human()
    h.name = who.capitalize()
    for k, v in spec["macros"].items():
        HumanObjectProperties.set_value(k, v, entity_reference=h)
    TargetService.reapply_macro_details(h)
    HumanService.set_character_skin(AssetService.find_asset_absolute_path(spec["skin"], asset_subdir="skins"), h,
                                    skin_type="GAMEENGINE")
    if rig:  # before the assets, so MPFB rigs them too
        HumanService.add_builtin_rig(h, "default")
    if with_assets:
        for subdir, fname, atype in (("eyes", "high-poly.mhclo", "Eyes"), ("eyebrows", spec["eyebrows"], "Eyebrows"),
                                     ("eyelashes", "eyelashes02.mhclo", "Eyelashes"),
                                     ("teeth", "teeth_base.mhclo", "Teeth"), ("tongue", "tongue01.mhclo", "Tongue")):
            HumanService.add_mhclo_asset(AssetService.find_asset_absolute_path(fname, asset_subdir=subdir), h,
                                         asset_type=atype, material_type="GAMEENGINE")
        brown = os.path.join(LocationService.get_user_data(), "eyes", "materials", "brown_eye.png")
        for ob in bpy.data.objects:
            if ob.parent in (h, h.parent) and ob is not h and "high-poly" in ob.name and os.path.exists(brown):
                for slot in ob.material_slots:
                    for n in slot.material.node_tree.nodes:
                        if n.type == "TEX_IMAGE" and n.image is not None and "eye" in n.image.name.lower():
                            n.image = bpy.data.images.load(brown)
    return h


def candidate_targets(ethnic):
    data = json.load(open(LocationService.get_mpfb_data("targets/target.json")))
    out = []
    for g in FIT_GROUPS:
        for cat in data[g]["categories"]:
            for t in cat["targets"]:
                out.append((t, TargetService.target_full_path(t)))
    root = LocationService.get_mpfb_data(f"targets/expression/units/{ethnic}")
    for u in EXPRESSION_UNITS:
        out.append(("expr-" + u, os.path.join(root, f"{u}.target.gz")))
    return [(n, p) for n, p in out if p and os.path.exists(p)]


def evaluated_coords(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    ob.evaluated_get(dg).to_mesh_clear()
    return co.reshape(-1, 3) @ np.array(ob.matrix_world)[:3, :3].T + np.array(ob.matrix_world)[:3, 3]


def setup_render(res):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = res
    if "Cam" not in bpy.data.objects:
        cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
        sc.collection.objects.link(cam)
        sc.camera = cam
        sc.world = bpy.data.worlds.new("W")
        sc.world.use_nodes = True
        sc.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.9, 0.9, 0.9, 1)
        sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    return bpy.data.objects["Cam"]


def prep():
    """Neutral front render of each face (for landmark correspondence) + target deltas for fitting."""
    for who in HUMANS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        h = make_human(who)
        base = evaluated_coords(h)
        head_z = base[:, 2].max()
        head_idx = np.nonzero(base[:, 2] > head_z - 0.30)[0]
        ctr = base[head_idx][base[head_idx, 2] > head_z - 0.25].mean(0)
        cam = setup_render((1024, 1024))
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = 0.32
        cam.location = (ctr[0], ctr[1] - 1.0, head_z - 0.12)
        cam.rotation_euler = (math.radians(90), 0, 0)
        bpy.context.scene.render.filepath = os.path.join(BUILD, f"fit_{who}_render.png")
        bpy.ops.render.render(write_still=True)
        # pixel coordinates of every vertex (x right, y down)
        s = 1024 / 0.32
        px = (base[:, 0] - cam.location.x) * s + 512
        py = 512 - (base[:, 2] - cam.location.z) * s
        # deltas of candidate targets on the head region
        names, deltas = [], []
        for name, path in candidate_targets(HUMANS[who]["ethnic"]):
            TargetService.load_target(h, path, weight=1.0, name="fit_" + name)
            co = evaluated_coords(h)
            deltas.append((co - base)[head_idx])
            TargetService.set_target_value(h, "fit_" + name, 0.0, delete_target_on_zero=True)
            names.append(name)
        np.savez_compressed(os.path.join(BUILD, f"fit_{who}_prep.npz"), base=base, px=px, py=py,
                            head_idx=head_idx, deltas=np.stack(deltas), names=np.array(names),
                            cam=np.array([cam.location.x, cam.location.z, s]))
        print("PREP", who, len(names), "targets", len(head_idx), "head verts")


# --------------------------------------------------------------------------------------------
# faces from the photos


def apply_face(h, who):
    fit = json.load(open(os.path.join(BUILD, f"face_{who}.json")))
    paths = dict(candidate_targets(HUMANS[who]["ethnic"]))
    for name, w in fit["weights"].items():
        TargetService.load_target(h, paths[name], weight=w, name="face_" + name)
    return fit


def mesh_coords(ob):
    """Vertex positions with all shape keys mixed in (no modifiers), world space."""
    me = ob.data
    n = len(me.vertices)
    kbs = me.shape_keys.key_blocks
    basis = np.empty(n * 3, np.float32)
    kbs[0].data.foreach_get("co", basis)
    co = basis.copy()
    tmp = np.empty(n * 3, np.float32)
    for kb in kbs[1:]:
        if kb.value == 0 or kb.mute:
            continue
        kb.data.foreach_get("co", tmp)
        co += kb.value * (tmp - basis)
    co = co.reshape(-1, 3)
    M = np.array(ob.matrix_world)
    return co @ M[:3, :3].T + M[:3, 3]


def to_face(a):
    return np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)


def vertex_normals(co, me):
    me.calc_loop_triangles()
    tris = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", tris)
    tris = tris.reshape(-1, 3)
    fn = np.cross(co[tris[:, 1]] - co[tris[:, 0]], co[tris[:, 2]] - co[tris[:, 0]])
    vn = np.zeros_like(co)
    for k in range(3):
        np.add.at(vn, tris[:, k], fn)
    return vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)


FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176,
             149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]


def inside_polygon(x, y, poly, grow=1.0):
    """1.0 for points inside the polygon (scaled about its centroid by grow), else 0.0 (ray casting)."""
    c = poly.mean(0)
    p = c + (poly - c) * grow
    inside = np.zeros(len(x), bool)
    for i in range(len(p)):
        (x1, y1), (x2, y2) = p[i], p[(i + 1) % len(p)]
        cross = ((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1)
        inside ^= cross
    return inside.astype(float)


# sRGB skin tones the photos are balanced to (warm indoor photos are darker than daylight skin)
SKIN_TARGET = {"bride": (0.76, 0.55, 0.44), "groom": (0.70, 0.49, 0.38)}

GENTLE_SMILE = {"mouth-corner-puller": 0.40, "mouth-open": 0.0, "mouth-retraction": 0.06,
                "mouth-upward-retraction": 0.05, "mouth-elevation": 0.0, "mouth-depression": 0.0,
                "eye-left-slit": 0.12, "eye-right-slit": 0.12, "eyebrows-left-up": 0.05, "eyebrows-right-up": 0.05,
                "eyebrows-left-inner-up": 0.0, "eyebrows-right-inner-up": 0.0}


def set_expression(h, who, values):
    """Replace the photo-fitted expression with a soft one (the photo texture follows the mesh)."""
    paths = dict(candidate_targets(HUMANS[who]["ethnic"]))
    for unit, v in values.items():
        name = "face_expr-" + unit
        if TargetService.has_target(h, name):
            TargetService.set_target_value(h, name, v)
        elif v > 0:
            TargetService.load_target(h, paths["expr-" + unit], weight=v, name=name)


def find_diffuse_node(mat):
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None and "diffuse" in n.image.name.lower():
            return n
    return next(n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image is not None)


def image_mean(img, uv):
    """Mean colour of a Blender image at the given UVs (small copy for speed)."""
    small = img.copy()
    small.scale(512, 512)
    px = np.empty(512 * 512 * 4, np.float32)
    small.pixels.foreach_get(px)
    px = px.reshape(512, 512, 4)
    bpy.data.images.remove(small)
    ix = np.clip((uv[:, 0] * 511).astype(int), 0, 511)
    iy = np.clip((uv[:, 1] * 511).astype(int), 0, 511)
    return px[iy, ix, :3].mean(0)


def beard_mask(co, mouth):
    """Short boxed beard over jaw, chin and cheeks (rest pose, face toward -Y), soft edges, lips kept clear."""
    top = co[:, 2].max()
    head = co[:, 2] > top - 0.30
    cx = co[head, 0].mean()
    front = head & (np.abs(co[:, 0] - cx) < 0.012)
    tip = np.argmin(np.where(front, co[:, 1], np.inf))
    tip_y, tip_z = co[tip, 1], co[tip, 2]
    below = front & (co[:, 2] < tip_z - 0.04) & (co[:, 2] > tip_z - 0.11)
    chin = np.argmin(np.where(below, co[:, 1], np.inf))  # most forward point under the mouth
    chin_y, chin_z = co[chin, 1], co[chin, 2] - 0.02
    ear_band = head & (np.abs(co[:, 2] - (tip_z + 0.01)) < 0.02)
    ear_x = np.abs(co[ear_band, 0] - cx).max()
    ear_y = co[ear_band][np.argmax(np.abs(co[ear_band, 0] - cx)), 1]
    dx = np.abs(co[:, 0] - cx)
    z_top = tip_z - 0.014 + 0.55 * np.clip(dx - 0.028, 0, None)
    # under the jaw the beard stops a few centimetres behind the chin
    z_bot = chin_z - 0.03 * np.clip(1 - (co[:, 1] - chin_y) / 0.06, 0, 1)
    m = (smooth01(z_top - co[:, 2], 0.006) * smooth01(co[:, 2] - z_bot, 0.008)
         * smooth01((ear_y + 0.004) - co[:, 1], 0.006) * smooth01(ear_x * 0.97 - dx, 0.006)
         * smooth01((chin_y + 0.075) - co[:, 1], 0.012) * head)
    return np.clip(m * (1 - np.clip(mouth * 1.5, 0, 1)), 0, 1) * 0.75


def smooth01(x, width):
    t = np.clip(x / width, 0, 1)
    return t * t * (3 - 2 * t)


def hair_cap_mask(co):
    """Sleek centre-parted hair painted on the scalp (it shows between the veil's edge and the forehead)."""
    top = co[:, 2].max()
    head = co[:, 2] > top - 0.30
    cx = co[head, 0].mean()
    front = head & (np.abs(co[:, 0] - cx) < 0.012)
    tip = np.argmin(np.where(front, co[:, 1], np.inf))
    tip_y, tip_z = co[tip, 1], co[tip, 2]
    dx = np.abs(co[:, 0] - cx)
    # hairline: high at the forehead centre, sweeping down past the temples to above the ears, low at the nape
    behind = np.clip((co[:, 1] - (tip_y + 0.09)) / 0.05, 0, 1)
    line = tip_z + 0.088 - 0.022 * smooth01(dx - 0.02, 0.05) - 0.10 * behind
    m = smooth01(co[:, 2] - line, 0.006) * head
    parting = np.exp(-((co[:, 0] - cx) / 0.0012) ** 2) * (co[:, 1] < tip_y + 0.09)
    return np.clip(m * (1 - 0.25 * parting), 0, 1)


# how much of the photo goes onto the face: the groom's photos carry his beard and moustache;
# the bride's are too small and soft (about 100 px across the face), so her face keeps the clean skin,
# fitted to her photos in shape only, with her hair painted on the scalp.
PHOTO_WEIGHT = {"bride": 0.0, "groom": 1.0}
PAINT_COLOR = {"bride": (0.0055, 0.0034, 0.0025, 1.0), "groom": (0.016, 0.010, 0.007, 1.0)}


def project_photos(h, who, fit, res=4096):
    """Bake the frontal photo onto the skin texture over the face (soft-edged), tinting the rest of the
    skin to the photo's skin tone. The body keeps its own UVs; the photo is mapped through the fitted camera."""
    view = fit["photos"][0]
    photo = bpy.data.images.load(view["path"])
    W, H = photo.size
    R = np.array(view["R"])
    co = mesh_coords(h)
    vn = vertex_normals(co, h.data)
    head = co[:, 2] > co[:, 2].max() - 0.28
    cx = co[head, 0].mean()

    def proj(c, n):
        f = to_face(c) @ R.T
        pix = view["s"] * f[:, :2] + np.array(view["t"])
        return pix[:, 0], -pix[:, 1], (to_face(n) @ R.T)[:, 2]

    px, py, facing = proj(co, vn)
    # the side of the face turned away from the camera borrows the mirrored, better-lit side
    mco = co * [-1, 1, 1] + [2 * cx, 0, 0]
    mpx, mpy, mfacing = proj(mco, vn * [-1, 1, 1])
    use_m = mfacing > facing + 0.12
    px, py, facing = np.where(use_m, mpx, px), np.where(use_m, mpy, py), np.maximum(facing, mfacing)
    uv_photo = np.stack([px / W, 1 - py / H], -1)
    oval = np.array(view["oval"])
    c = oval.mean(0)
    ang = np.arctan2(py - c[1], px - c[0])
    oang = np.arctan2(oval[:, 1] - c[1], oval[:, 0] - c[0])
    orad = np.hypot(oval[:, 0] - c[0], oval[:, 1] - c[1])
    order = np.argsort(oang)
    edge = np.interp(ang, oang[order], orad[order], period=2 * np.pi)
    q = np.hypot(px - c[0], py - c[1]) / edge
    near = co[:, 1] < np.median(co[:, 1])  # front half of the body only (the back of the head projects too)
    mouth = inside_polygon(px, py, np.array(view["mouth"]), grow=1.25)
    mask = (np.clip((0.80 - q) / 0.16, 0, 1) * np.clip((facing - 0.25) / 0.35, 0, 1) * near
            * (1 - mouth))
    me = h.data
    attr = me.color_attributes.new("photomask", "FLOAT_COLOR", "POINT")
    attr.data.foreach_set("color", np.repeat((mask * PHOTO_WEIGHT[who])[:, None], 4, 1).astype(np.float32).ravel())
    paint = beard_mask(co, mouth) if who == "groom" else hair_cap_mask(co)
    battr = me.color_attributes.new("beardmask", "FLOAT_COLOR", "POINT")
    battr.data.foreach_set("color", np.repeat(paint[:, None], 4, 1).astype(np.float32).ravel())
    uvl = me.uv_layers.new(name="photo")
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", lv)
    uvl.data.foreach_set("uv", uv_photo[lv].astype(np.float32).ravel())
    # skin tone of the photo on the cheeks vs the skin texture there
    body_mat = me.materials[0]
    dnode = find_diffuse_node(body_mat)
    skin_img = dnode.image
    base_uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get("uv", base_uv)
    base_uv = base_uv.reshape(-1, 2)
    core = np.nonzero(mask[lv] > 0.95)[0]
    mouth_y = np.array(view["mouth"])[:, 1].min()
    ring = np.nonzero((mask[lv] > 0.25) & (mask[lv] < 0.85) & (py[lv] < mouth_y))[0]  # above the beard line
    tex_col = image_mean(skin_img, base_uv[core])
    photo_col = image_mean(photo, uv_photo[lv][core])
    want = np.array(SKIN_TARGET[who])
    tint_srgb = np.clip(want / np.maximum(tex_col, 1e-3), 0.3, 1.5)
    tint = tint_srgb ** 2.2  # sRGB ratio -> linear factor
    # the photo is matched to the tinted skin where they meet, so the blend has no visible seam
    ring_tex = image_mean(skin_img, base_uv[ring]) * tint_srgb
    ring_photo = image_mean(photo, uv_photo[lv][ring])
    gain = np.clip(ring_tex / np.maximum(ring_photo, 1e-3), 0.6, 2.2) ** 2.2
    print("SKIN", who, "texture", tex_col.round(3), "photo", photo_col.round(3), "tint", tint.round(3),
          "gain", gain.round(3))
    # bake material: tinted skin, photo over the face through the mask
    bm = bpy.data.materials.new("bake_skin")
    bm.use_nodes = True
    nt = bm.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    uv0 = nt.nodes.new("ShaderNodeUVMap")
    uv0.uv_map = me.uv_layers[0].name
    t_skin = nt.nodes.new("ShaderNodeTexImage")
    t_skin.image = skin_img
    uv1 = nt.nodes.new("ShaderNodeUVMap")
    uv1.uv_map = "photo"
    t_photo = nt.nodes.new("ShaderNodeTexImage")
    t_photo.image = photo
    t_photo.extension = "EXTEND"
    gain_mix = nt.nodes.new("ShaderNodeMix")
    gain_mix.data_type = "RGBA"
    gain_mix.blend_type = "MULTIPLY"
    gain_mix.inputs["Factor"].default_value = 1.0
    gain_mix.inputs["B"].default_value = (*gain.tolist(), 1.0)
    tint_mix = nt.nodes.new("ShaderNodeMix")
    tint_mix.data_type = "RGBA"
    tint_mix.blend_type = "MULTIPLY"
    tint_mix.inputs["Factor"].default_value = 1.0
    tint_mix.inputs["B"].default_value = (*tint.tolist(), 1.0)
    mattr = nt.nodes.new("ShaderNodeVertexColor")
    mattr.layer_name = "photomask"
    over = nt.nodes.new("ShaderNodeMix")
    over.data_type = "RGBA"
    target = nt.nodes.new("ShaderNodeTexImage")
    target.image = bpy.data.images.new(f"{who}_skin", res, res, alpha=False)
    nt.links.new(uv0.outputs["UV"], t_skin.inputs["Vector"])
    nt.links.new(uv1.outputs["UV"], t_photo.inputs["Vector"])
    nt.links.new(t_skin.outputs["Color"], tint_mix.inputs["A"])
    nt.links.new(tint_mix.outputs["Result"], over.inputs["A"])
    nt.links.new(t_photo.outputs["Color"], gain_mix.inputs["A"])
    # brighten skin tones only: dark hair (beard, moustache, brows) keeps its depth
    bw = nt.nodes.new("ShaderNodeRGBToBW")
    lum = nt.nodes.new("ShaderNodeMapRange")
    lum.inputs["From Min"].default_value = 0.025
    lum.inputs["From Max"].default_value = 0.10
    keep = nt.nodes.new("ShaderNodeMix")
    keep.data_type = "RGBA"
    nt.links.new(t_photo.outputs["Color"], bw.inputs["Color"])
    nt.links.new(bw.outputs["Val"], lum.inputs["Value"])
    nt.links.new(lum.outputs["Result"], keep.inputs["Factor"])
    nt.links.new(t_photo.outputs["Color"], keep.inputs["A"])
    nt.links.new(gain_mix.outputs["Result"], keep.inputs["B"])
    nt.links.new(keep.outputs["Result"], over.inputs["B"])
    nt.links.new(mattr.outputs["Color"], over.inputs["Factor"])
    battr_n = nt.nodes.new("ShaderNodeVertexColor")
    battr_n.layer_name = "beardmask"
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 900.0
    noise.inputs["Detail"].default_value = 2.0
    nt.links.new(uv0.outputs["UV"], noise.inputs["Vector"])
    speck = nt.nodes.new("ShaderNodeMath")
    speck.operation = "MULTIPLY_ADD"
    speck.inputs[1].default_value = 0.3
    speck.inputs[2].default_value = 0.70
    nt.links.new(noise.outputs["Fac"], speck.inputs[0])
    bfac = nt.nodes.new("ShaderNodeMath")
    bfac.operation = "MULTIPLY"
    bfac.use_clamp = True
    nt.links.new(battr_n.outputs["Color"], bfac.inputs[0])
    nt.links.new(speck.outputs["Value"], bfac.inputs[1])
    beard_mix = nt.nodes.new("ShaderNodeMix")
    beard_mix.data_type = "RGBA"
    beard_mix.inputs["B"].default_value = PAINT_COLOR[who]
    nt.links.new(over.outputs["Result"], beard_mix.inputs["A"])
    nt.links.new(bfac.outputs["Value"], beard_mix.inputs["Factor"])
    nt.links.new(beard_mix.outputs["Result"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    nt.nodes.active = target
    saved = [s.material for s in h.material_slots]
    for s in h.material_slots:
        s.material = bm
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 1
    sc.render.bake.margin = 16
    sc.render.bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.select_all(action="DESELECT")
    h.select_set(True)
    bpy.context.view_layer.objects.active = h
    bpy.ops.object.bake(type="EMIT")
    for s, m in zip(h.material_slots, saved):
        s.material = m
    baked = target.image
    baked.filepath_raw = os.path.join(BUILD, f"skin_{who}.png")
    baked.file_format = "PNG"
    baked.save()
    dnode.image = baked
    bpy.data.materials.remove(bm)
    print("PROJECTED", who, int(np.count_nonzero(mask > 0.5)), "face verts")


def test():
    for who in HUMANS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        h = make_human(who)
        for ob in list(bpy.data.objects):  # photo brows replace the eyebrow mesh
            if ob.parent in (h, h.parent) and ob is not h and "eyebrow" in ob.name:
                bpy.data.objects.remove(ob)
        fit = apply_face(h, who)
        project_photos(h, who, fit)
        set_expression(h, who, GENTLE_SMILE)
        co = mesh_coords(h)
        top = co[:, 2].max()
        ctr = co[co[:, 2] > top - 0.25].mean(0)
        cam = setup_render((900, 900))
        sc = bpy.context.scene
        sc.cycles.samples = 48
        sc.view_settings.view_transform = "AgX"
        sun = bpy.data.objects.new("Key", bpy.data.lights.new("Key", "SUN"))
        sun.data.energy = 2.5
        sun.rotation_euler = (math.radians(60), 0, math.radians(-25))
        sc.collection.objects.link(sun)
        cam.data.type = "PERSP"
        cam.data.lens = 85
        for tag, yaw in (("front", 0), ("34", 35)):
            a = math.radians(yaw)
            cam.location = (ctr[0] + 0.9 * math.sin(a), ctr[1] - 0.9 * math.cos(a), top - 0.11)
            cam.rotation_euler = (math.radians(90), 0, a)
            sc.render.filepath = os.path.join(BUILD, f"face_{who}_{tag}.png")
            bpy.ops.render.render(write_still=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, f"human_{who}.blend"))


# --------------------------------------------------------------------------------------------
# pose and export

# statue placement shared with shapes.py: (x, y, yaw degrees; positive yaw turns the front toward +X).
# Groom on the viewer's left, bride on the right, shoulders touching, turned toward each other.
PLACEMENT = {"groom": (-0.205, 0.02, 14.0), "bride": (0.205, 0.0, -14.0)}


def place_xy(p, who):
    x, y, yaw = PLACEMENT[who]
    a = math.radians(yaw)
    c, s = math.cos(a), math.sin(a)
    return np.array([c * p[0] - s * p[1] + x, s * p[0] + c * p[1] + y, p[2]])


def unplace_xy(p, who):
    x, y, yaw = PLACEMENT[who]
    a = math.radians(yaw)
    c, s = math.cos(a), math.sin(a)
    q = np.array([p[0] - x, p[1] - y])
    return np.array([c * q[0] + s * q[1], -s * q[0] + c * q[1], p[2]])


def bone_pos(rig, name, tail=False):
    b = rig.data.bones[name]
    return np.array(rig.matrix_world @ (b.tail_local if tail else b.head_local))


def forward_axis(rig, name, world_dir=(0, -1, 0)):
    """Name of the bone's local axis that points closest to world_dir in rest pose (for track constraints)."""
    M = np.array(rig.data.bones[name].matrix_local)[:3, :3]
    d = np.array(world_dir, float)
    dots = M.T @ d
    k = int(np.argmax(np.abs(dots)))
    axis = "XYZ"[k]
    return ("TRACK_" if dots[k] > 0 else "TRACK_NEGATIVE_") + axis


def empty(name, pos):
    e = bpy.data.objects.new(name, None)
    e.location = tuple(float(v) for v in pos)
    bpy.context.scene.collection.objects.link(e)
    return e


def pose_human(rig, who, spec):
    """IK the arms to their targets, aim the wrists, curl the fingers, turn head and eyes toward the partner."""
    pb = rig.pose.bones
    cons = []
    for side in ("L", "R"):
        arm = spec["arms"][side]
        t = empty(f"{who}_ik_{side}", arm["wrist"])
        p = empty(f"{who}_pole_{side}", arm["pole"])
        c = pb[f"lowerarm02.{side}"].constraints.new("IK")
        c.target, c.pole_target, c.chain_count, c.pole_angle = t, p, 4, math.radians(arm.get("pole_angle", -90))
        cons.append((f"lowerarm02.{side}", c))
        ft = empty(f"{who}_aim_{side}", arm["fingers_to"])
        c = pb[f"wrist.{side}"].constraints.new("DAMPED_TRACK")
        c.target, c.track_axis = ft, "TRACK_Y"
        cons.append((f"wrist.{side}", c))
    look = empty(f"{who}_look", spec["look_at"])
    for name, infl in (("neck02", 0.35), ("head", 0.85)):  # eyes stay centred in the turned head
        c = pb[name].constraints.new("LOCKED_TRACK")
        c.target, c.lock_axis, c.track_axis, c.influence = look, "LOCK_Y", forward_axis(rig, name), infl
        cons.append((name, c))
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.select_all(action="SELECT")
    bpy.ops.pose.visual_transform_apply()
    for bone, c in cons:
        pb[bone].constraints.remove(c)
    for side, curls in spec["fingers"].items():
        for f in range(1, 6):
            for j in range(1, 4):
                name = f"finger{f}-{j}.{side}"
                if name in pb:
                    pb[name].rotation_mode = "XYZ"
                    pb[name].rotation_euler.x += math.radians(curls[f - 1] * (1.0 if j > 1 or f > 1 else 0.5))
    bpy.ops.object.mode_set(mode="OBJECT")
    for ob in list(bpy.data.objects):
        if ob.type == "EMPTY" and ob.name.startswith(who):
            bpy.data.objects.remove(ob)


def pose_spec(rig, who, partner_eyes):
    S = lambda n, tail=False: bone_pos(rig, n, tail)  # noqa: E731
    chest = S("spine01")
    waist = S("spine03")
    depth = 0.11 if who == "bride" else 0.13
    if who == "bride":  # both hands clasped in front of the waist (her left over her right)
        wr = np.array([-0.045, waist[1] - depth - 0.07, waist[2] + 0.01])
        wl = np.array([0.050, waist[1] - depth - 0.08, waist[2] + 0.045])
        arms = {"R": dict(wrist=wr, pole=wr + [-0.45, 0.35, 0.05], fingers_to=wr + [0.15, -0.02, -0.03]),
                "L": dict(wrist=wl, pole=wl + [0.45, 0.35, 0.05], fingers_to=wl + [-0.15, -0.03, -0.04])}
        fingers = {"R": [10, 25, 30, 35, 40], "L": [10, 20, 25, 30, 35]}
    else:  # right hand on his chest holding the shawl's edge, left arm relaxed beside the bride
        wr = np.array([-0.075, chest[1] - depth - 0.05, chest[2] - 0.06])
        sl = S("upperarm01.L")
        wl = np.array([sl[0] + 0.07, sl[1] + 0.06, waist[2] - 0.20])
        arms = {"R": dict(wrist=wr, pole=wr + [-0.45, 0.25, -0.30], fingers_to=wr + [0.10, -0.01, 0.10]),
                "L": dict(wrist=wl, pole=wl + [0.35, 0.40, 0.25], fingers_to=wl + [0.02, -0.02, -0.15])}
        fingers = {"R": [25, 45, 50, 55, 55], "L": [10, 20, 25, 28, 30]}
    return dict(arms=arms, fingers=fingers, look_at=partner_eyes)


def bake_posed(h):
    """Bake shape keys and apply every modifier (armature, masks, proxy fitting) on the human's meshes."""
    TargetService.bake_targets(h)
    for ob in [h] + [o for o in bpy.data.objects if o.parent in (h, h.parent) and o is not h]:
        if ob.type != "MESH":
            continue
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        if ob.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for m in list(ob.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=m.name)
            except RuntimeError as e:
                print("modifier", ob.name, m.name, e)
                ob.modifiers.remove(m)


PARTS = (("hand", ("wrist", "finger", "metacarpal")), ("arm", ("upperarm", "lowerarm", "shoulder")),
         ("foot", ("foot", "toe")), ("leg", ("upperleg", "lowerleg", "pelvis")),
         ("head", ("head", "jaw", "eye", "oris", "tongue", "levator", "temporalis", "special", "orbicularis",
                   "risorius", "cheek", "nose")), ("neck", ("neck",)), ("torso", ("spine", "clavicle", "breast", "root")))


def export_body(h, rig, who):
    me = h.data
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3) @ np.array(h.matrix_world)[:3, :3].T + np.array(h.matrix_world)[:3, 3]
    me.calc_loop_triangles()
    tris = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", tris)
    nrm = vertex_normals(co, me)
    gnames = {g.index: g.name for g in h.vertex_groups}
    bones = set(rig.data.bones.keys())
    part = np.full(n, len(PARTS) - 1, np.int8)
    for v in me.vertices:
        g = max((e for e in v.groups if gnames.get(e.group) in bones), key=lambda e: e.weight, default=None)
        if g is None:
            continue
        name = gnames[g.group]
        for k, (_, keys) in enumerate(PARTS):
            if name.startswith(keys):
                part[v.index] = k
                break
    hair = next((o for o in bpy.data.objects if o.parent in (h, h.parent) and o is not h and o.type == "MESH"
                 and any(k in o.name for k in ("ponytail", "long0", "short0", "bob0", "braid"))), None)
    extra = {}
    if hair is not None:
        hm = hair.data
        hco = np.empty(len(hm.vertices) * 3, np.float32)
        hm.vertices.foreach_get("co", hco)
        hco = hco.reshape(-1, 3) @ np.array(hair.matrix_world)[:3, :3].T + np.array(hair.matrix_world)[:3, 3]
        hm.calc_loop_triangles()
        ht = np.empty(len(hm.loop_triangles) * 3, np.int32)
        hm.loop_triangles.foreach_get("vertices", ht)
        extra = dict(hair_verts=hco, hair_faces=ht.reshape(-1, 3), hair_normals=vertex_normals(hco, hm))
    np.savez_compressed(os.path.join(BUILD, f"body_{who}.npz"), verts=co, faces=tris.reshape(-1, 3), normals=nrm,
                        part=part, part_names=np.array([p[0] for p in PARTS]), **extra)

    def frame(name):
        M = np.array(rig.matrix_world) @ np.array(rig.pose.bones[name].matrix)
        return dict(o=M[:3, 3].tolist(), x=M[:3, 0].tolist(), y=M[:3, 1].tolist(), z=M[:3, 2].tolist())

    def pos(name, tail=False):
        b = rig.pose.bones[name]
        return list(rig.matrix_world @ (b.tail if tail else b.head))

    joints = {k: pos(b) for k, b in (("neck", "neck01"), ("head", "head"), ("chest", "spine01"), ("waist", "spine03"),
                                    ("hips", "spine05"))}
    for s in ("L", "R"):
        joints.update({f"shoulder.{s}": pos(f"upperarm01.{s}"), f"elbow.{s}": pos(f"lowerarm01.{s}"),
                       f"wrist.{s}": pos(f"wrist.{s}"), f"hand_end.{s}": pos(f"finger3-3.{s}", True),
                       f"hip.{s}": pos(f"upperleg01.{s}"), f"knee.{s}": pos(f"lowerleg01.{s}"),
                       f"ankle.{s}": pos(f"foot.{s}"), f"toe.{s}": pos(f"foot.{s}", True)})
    frames = {k: frame(b) for k, b in (("head", "head"), ("wrist.L", "wrist.L"), ("wrist.R", "wrist.R"))}
    with open(os.path.join(BUILD, f"body_{who}.json"), "w") as f:
        json.dump(dict(joints=joints, frames=frames, placement=PLACEMENT, height=float(co[:, 2].max())), f, indent=1)


def build():
    """Both humans in their own local frames (facing -Y), faces from the photos, posed, saved for assembly."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    humans = {}
    for who in HUMANS:
        h = make_human(who, rig=True)
        for ob in list(bpy.data.objects):  # where the photo supplies the brows, the brow mesh goes
            if (ob.parent in (h, h.parent) and ob is not h and "eyebrow" in ob.name
                    and PHOTO_WEIGHT[who] > 0):
                bpy.data.objects.remove(ob)
        if HUMANS[who]["hair"]:  # the bride's hair is painted on the scalp under her veil
            hair = AssetService.find_asset_absolute_path(HUMANS[who]["hair"], asset_subdir="hair")
            HumanService.add_mhclo_asset(hair, h, asset_type="Hair", material_type="GAMEENGINE")
        fit = apply_face(h, who)
        project_photos(h, who, fit)
        set_expression(h, who, GENTLE_SMILE)
        humans[who] = (h, h.parent)
    eyes = {}
    for who, (h, rig) in humans.items():
        mid = (bone_pos(rig, "eye.L") + bone_pos(rig, "eye.R")) / 2 if "eye.L" in rig.data.bones else bone_pos(rig, "head", True)
        eyes[who] = place_xy(mid, who)
    for who, (h, rig) in humans.items():
        other = "groom" if who == "bride" else "bride"
        pose_human(rig, who, pose_spec(rig, who, unplace_xy(eyes[other], who)))
        bake_posed(h)
        export_body(h, rig, who)
        for ob in [rig, h] + [o for o in bpy.data.objects if o.parent in (h, rig)]:
            ob.name = f"{who}_{ob.name}" if not ob.name.startswith(who) else ob.name
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, "humans_posed.blend"))
    # check renders: the two figures placed side by side
    for who, (h, rig) in humans.items():
        x, y, yaw = PLACEMENT[who]
        rig.location = (x, y, 0)
        rig.rotation_euler = (0, 0, math.radians(yaw))
    cam = setup_render((900, 1100))
    sc = bpy.context.scene
    sc.cycles.samples = 32
    sc.view_settings.view_transform = "AgX"
    sun = bpy.data.objects.new("Key", bpy.data.lights.new("Key", "SUN"))
    sun.data.energy = 2.5
    sun.rotation_euler = (math.radians(55), 0, math.radians(-25))
    sc.collection.objects.link(sun)
    cam.data.type = "PERSP"
    cam.data.lens = 60
    for tag, target, dist, yaw in (("full", (0, 0, 0.92), 4.3, 0), ("upper", (0, 0, 1.35), 1.9, 0),
                                   ("side", (0, 0, 0.92), 4.3, 70)):
        a = math.radians(yaw)
        cam.location = (target[0] + dist * math.sin(a), target[1] - dist * math.cos(a), target[2] + 0.1)
        cam.rotation_euler = (math.radians(88), 0, a)
        sc.render.filepath = os.path.join(BUILD, f"posed_{tag}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    mode = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "prep"
    {"prep": prep, "test": test, "build": build}[mode]()
