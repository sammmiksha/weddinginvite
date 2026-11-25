"""Blender assembly of the wedding couple: realistic MPFB humans + fitted garments + jewellery, PBR colour.

Run (statue/):  python shapes.py && python textures.py && python figures.py && python jewels.py
                blender -b --factory-startup --python build_statue.py
Needs build/humans_posed.blend (from `blender -b --python humans.py -- build`), build/garments.pkl and h_*.png,
build/fig_*__<material>.npz, build/jewel_*__<material>.npz.
Produces:
  statue/wedding_couple.blend           everything under one root at the origin, transforms applied
  public/assets/statue.glb              textures embedded (garment atlas: colour, metal/rough, normal, AO)
  statue/build/preview_*.png
Then make the web copy light enough for phones (textures to 2K WebP, meshopt geometry; ~13 MB):
  npx @gltf-transform/cli resize public/assets/statue.glb public/assets/statue.glb --width 2048 --height 2048
  npx @gltf-transform/cli webp public/assets/statue.glb public/assets/statue.glb --quality 88
  npx @gltf-transform/cli meshopt public/assets/statue.glb public/assets/statue.glb
"""

import math
import os
import sys
import time

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shapes as S  # noqa: E402

BUILD = os.path.join(HERE, "build")
GLB = os.path.normpath(os.path.join(HERE, "..", "public", "assets", "statue.glb"))
BLEND = os.path.join(HERE, "wedding_couple.blend")
RES = 4096
RELIEF_MM = {"skirt": 5.0, "choli": 2.6, "dupatta": 3.0, "veil": 2.6, "shawl": 2.8, "sherwani": 2.4, "collar": 2.4,
             "bride_sleeve": 2.2, "groom_sleeve": 2.2}
# colours sampled from the outfit reference (sRGB): deep red silk, ivory silk, zari gold
FABRIC = {"red": (0.40, 0.018, 0.045), "ivory": (0.90, 0.85, 0.74), "gold": (0.78, 0.60, 0.30)}
ZARI = (0.86, 0.66, 0.30)
# jewellery / extras materials: (sRGB base colour, metallic, roughness, sheen)
MATERIALS = {
    "gold": ((1.00, 0.77, 0.34), 1.0, 0.26, 0.0),
    "pearl": ((0.95, 0.93, 0.88), 0.0, 0.22, 0.3),
    "emerald": ((0.02, 0.36, 0.16), 0.0, 0.08, 0.0),
    "ruby": ((0.55, 0.01, 0.04), 0.0, 0.10, 0.0),
    "ivory": ((0.90, 0.85, 0.74), 0.0, 0.70, 0.6),
    "red": ((0.40, 0.018, 0.045), 0.0, 0.62, 0.6),
    "feather": ((0.97, 0.96, 0.93), 0.0, 0.90, 0.5),
}
SCULPT_TRIS = 260000  # decimation cap per sculpted mesh
T0 = time.time()


def log(msg):
    print(f"[{time.time() - T0:6.1f}s] {msg}", flush=True)


def srgb_to_lin(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def rgba(c):
    return (*srgb_to_lin(c).tolist(), 1.0)


# --------------------------------------------------------------------------------------------
# garment meshes


def atlas_islands(P, loop_vert, bands, usplit, weight):
    """Per-loop atlas coordinates in metres plus an island id per loop (near-isometric trapezoids)."""
    nv1, nu1 = P.shape[:2]
    du = np.linalg.norm(np.diff(P, axis=1), axis=-1)
    X = np.concatenate([np.zeros((nv1, 1)), np.cumsum(du, axis=1)], axis=1)
    dv = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(axis=1)
    Y = np.concatenate([[0], np.cumsum(dv)])
    band_of_row = np.zeros(nv1 - 1, int)
    if bands:
        edges = np.round(np.asarray(bands) * (nv1 - 1)).astype(int)
        for i in range(len(edges) - 1):
            band_of_row[edges[i]:edges[i + 1]] = i
    col_edges = np.round(np.linspace(0, nu1 - 1, usplit + 1)).astype(int)
    seg_of_col = np.searchsorted(col_edges, np.arange(nu1 - 1), side="right") - 1
    n_faces = (nv1 - 1) * (nu1 - 1)
    loop_face = np.repeat(np.arange(n_faces), 4)
    f_row, f_col = np.divmod(loop_face, nu1 - 1)
    seg = seg_of_col[f_col]
    vr, vc = np.divmod(loop_vert, nu1)
    start, end = col_edges[seg], col_edges[seg + 1]
    x = X[vr, vc] - X[vr, start] - 0.5 * (X[vr, end] - X[vr, start])
    coords = np.stack([x, Y[vr]], -1) * weight
    island = band_of_row[f_row] * usplit + seg
    return coords, island


def make_piece(name, info, materials):
    P = info["points"]
    nv1, nu1 = P.shape[:2]
    idx = np.arange(nv1 * nu1).reshape(nv1, nu1)
    quads = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(P.reshape(-1, 3).tolist(), [], quads.tolist())
    centres = (P[:-1, :-1] + P[:-1, 1:] + P[1:, 1:] + P[1:, :-1]).reshape(-1, 3) / 4
    a = P[:-1, 1:] - P[:-1, :-1]
    b = P[1:, :-1] - P[:-1, :-1]
    n = np.cross(a, b).reshape(-1, 3)
    if info["inside"] is not None and info["facing"] != "any":
        s = np.sum(n * (centres - info["inside"]), axis=1).mean()
        if (s < 0) == (info["facing"] == "out"):
            for poly in mesh.polygons:
                poly.flip()
    loop_vert = np.empty(len(mesh.loops), int)
    mesh.loops.foreach_get("vertex_index", loop_vert)
    U, V = np.meshgrid(np.linspace(0, 1, nu1), np.linspace(0, 1, nv1))
    param = np.stack([U, V], -1).reshape(-1, 2)
    uv = mesh.uv_layers.new(name="param")
    uv.data.foreach_set("uv", param[loop_vert].ravel())
    coords, island = atlas_islands(P, loop_vert, info["bands"], info.get("usplit", 1), info["weight"])
    mesh.uv_layers.new(name="atlas")
    islands = [dict(mesh=mesh, loops=np.nonzero(island == i)[0], coords=coords[island == i])
               for i in np.unique(island)]
    mesh.materials.append(materials[(info["tex"], info["fabric"])])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj, islands


def pack_atlas(islands, margin_px=6):
    """Shelf-pack island bounding boxes into the unit square at the largest common scale."""
    m = margin_px / RES
    boxes = []
    for isl in islands:
        lo, hi = isl["coords"].min(0), isl["coords"].max(0)
        w, h = hi - lo
        rot = h > w
        boxes.append((max(w, h), min(w, h), lo, hi, rot))
    order = sorted(range(len(boxes)), key=lambda i: -boxes[i][1])

    def place(s):
        x, y, shelf, pos = m, m, 0.0, {}
        for i in order:
            w, h = boxes[i][0] * s, boxes[i][1] * s
            if w + 2 * m > 1:
                return None
            if x + w + m > 1:
                x, y, shelf = m, y + shelf + m, 0.0
            pos[i] = (x, y)
            x += w + m
            shelf = max(shelf, h)
        return pos if y + shelf + m <= 1 else None

    lo_s, hi_s = 0.0, 10.0
    for _ in range(50):
        mid = (lo_s + hi_s) / 2
        lo_s, hi_s = (mid, hi_s) if place(mid) else (lo_s, mid)
    s = lo_s
    pos = place(s)
    log(f"atlas: {len(islands)} islands, {s * RES / 1000:.2f} px/mm")
    per_mesh = {}
    for i, isl in enumerate(islands):
        _, _, lo, hi, rot = boxes[i]
        local = isl["coords"] - lo
        if rot:
            local = np.stack([local[:, 1], (hi - lo)[0] - local[:, 0]], -1)
        uv = np.asarray(pos[i]) + local * s
        arr = per_mesh.setdefault(isl["mesh"].name, (isl["mesh"], np.zeros((len(isl["mesh"].loops), 2))))[1]
        arr[isl["loops"]] = uv
    for mesh, arr in per_mesh.values():
        mesh.uv_layers["atlas"].data.foreach_set("uv", arr.ravel())


def garment_bake_material(tex, fabric):
    """Bake-time material: fabric colour with zari gold where the embroidery height map rises.
    Node names: 'height' (relief), 'zari' (0..1 gold mask), 'basecol', 'metal', 'rough'."""
    mat = bpy.data.materials.new(f"G_{tex or 'plain'}_{fabric}")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(FABRIC[fabric])
    bsdf.inputs["Roughness"].default_value = 0.75
    mix = nt.nodes.new("ShaderNodeMix")
    mix.name = "basecol"
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = rgba(FABRIC[fabric])
    mix.inputs["B"].default_value = rgba(ZARI)
    mix.inputs["Factor"].default_value = 1.0 if fabric == "gold" else 0.0
    zari = nt.nodes.new("ShaderNodeValue")
    zari.name = "zari"
    zari.outputs[0].default_value = 1.0 if fabric == "gold" else 0.0
    if tex:
        uvn = nt.nodes.new("ShaderNodeUVMap")
        uvn.uv_map = "param"
        img = bpy.data.images.load(os.path.join(BUILD, f"h_{tex}.png"))
        img.colorspace_settings.name = "Non-Color"
        it = nt.nodes.new("ShaderNodeTexImage")
        it.name = "height"
        it.image = img
        it.interpolation = "Cubic"
        nt.links.new(uvn.outputs["UV"], it.inputs["Vector"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = RELIEF_MM[tex] / 1000
        nt.links.new(it.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        ramp = nt.nodes.new("ShaderNodeMapRange")
        ramp.name = "zari_mask"
        ramp.inputs["From Min"].default_value = 0.12
        ramp.inputs["From Max"].default_value = 0.35
        nt.links.new(it.outputs["Color"], ramp.inputs["Value"])
        nt.links.new(ramp.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


# --------------------------------------------------------------------------------------------
# sculpted extras and jewellery


def mesh_from_npz(path, name):
    d = np.load(path)
    V, F = d["verts"], d["faces"]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", V.astype(np.float32).ravel())
    me.loops.add(F.size)
    me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", (np.arange(len(F)) * 3).astype(np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(F), 3, np.int32))
    me.update()
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if len(me.polygons) > SCULPT_TRIS:
        mod = ob.modifiers.new("dec", "DECIMATE")
        mod.ratio = SCULPT_TRIS / len(me.polygons)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)
    me.shade_smooth()
    return ob


def pbr_material(name):
    col, metal, rough, sheen = MATERIALS[name]
    mat = bpy.data.materials.new(name.capitalize())
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    if sheen:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Roughness"].default_value = 0.5
    ca = nt.nodes.new("ShaderNodeVertexColor")  # baked AO (glTF COLOR_0 multiplies the base colour)
    ca.layer_name = "AO"
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["A"].default_value = rgba(col)
    nt.links.new(ca.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


def load_extras():
    """fig_<name>__<material>.npz and jewel_<name>__<material>.npz -> one object per material."""
    groups = {}
    for f in sorted(os.listdir(BUILD)):
        if f.endswith(".npz") and f.startswith(("fig_", "jewel_")) and "__" in f:
            matname = f[:-4].split("__")[-1]
            groups.setdefault(matname, []).append(mesh_from_npz(os.path.join(BUILD, f), f[:-4]))
    out = []
    for matname, objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = ob.data.name = f"Jewellery_{matname}" if matname in ("gold", "pearl", "emerald", "ruby") else f"Extras_{matname}"
        ob.data.materials.clear()
        ob.data.materials.append(pbr_material(matname))
        log(f"extras {matname}: {len(ob.data.polygons)} tris")
        out.append(ob)
    return out


# --------------------------------------------------------------------------------------------
# baking helpers


def bake_target(name, materials, float_buffer=True, colorspace="Non-Color"):
    img = bpy.data.images.new(name, RES, RES, alpha=False, float_buffer=float_buffer)
    img.colorspace_settings.name = colorspace
    for mat in materials:
        nt = mat.node_tree
        node = nt.nodes.get("bake_target") or nt.nodes.new("ShaderNodeTexImage")
        node.name = "bake_target"
        node.image = img
        nt.nodes.active = node
    return img


def pixels(img):
    a = np.empty(RES * RES * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(RES, RES, 4)


def gauss_blur(img, sigma):
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    out = img
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r, r)
        p = np.pad(out, pad, mode="edge")
        acc = np.zeros_like(out)
        for i, w in enumerate(k):
            sl = [slice(None), slice(None)]
            sl[axis] = slice(i, i + out.shape[axis])
            acc += w * p[tuple(sl)]
        out = acc
    return out


def save_png(name, arr_rgb, colorspace="Non-Color"):
    out = bpy.data.images.new(name, RES, RES, alpha=False)
    out.colorspace_settings.name = colorspace
    rgba_px = np.ones((RES, RES, 4), np.float32)
    rgba_px[..., :3] = arr_rgb
    out.pixels.foreach_set(rgba_px.ravel())
    out.filepath_raw = os.path.join(BUILD, f"{name}.png")
    out.file_format = "PNG"
    out.save()
    return out


def emit_bake(materials, link_fn, name, colorspace="Non-Color"):
    """Bake an emission pass where link_fn(node_tree) returns the socket to emit, per material."""
    saved = []
    for mat in materials:
        nt = mat.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        out = nt.nodes["Material Output"]
        em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(link_fn(nt), em.inputs["Color"])
        old = out.inputs["Surface"].links[0].from_socket if out.inputs["Surface"].links else bsdf.outputs[0]
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
        saved.append((nt, em, old, out))
    img = bake_target(name, materials, float_buffer=True, colorspace="Non-Color")
    bpy.context.scene.cycles.samples = 2
    bpy.ops.object.bake(type="EMIT")
    for nt, em, old, out in saved:
        nt.links.new(old, out.inputs["Surface"])
        nt.nodes.remove(em)
    return pixels(img)[..., :3]


# --------------------------------------------------------------------------------------------


def place_humans():
    """Open the posed humans, put each figure where the composition wants it, apply transforms."""
    bpy.ops.wm.open_mainfile(filepath=os.path.join(BUILD, "humans_posed.blend"))
    for ob in list(bpy.data.objects):
        if ob.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(ob)
    humans = []
    for who in ("bride", "groom"):
        x, y, yaw = S.PLACEMENT[who]
        rig = next(o for o in bpy.data.objects if o.type == "ARMATURE" and o.name.startswith(who))
        rig.location = (x, y, 0)
        rig.rotation_euler = (0, 0, math.radians(yaw))
        bpy.context.view_layer.update()
        for ob in [o for o in bpy.data.objects if o.type == "MESH" and (o.parent == rig or (o.parent and o.parent.parent == rig))]:
            mw = ob.matrix_world.copy()
            ob.parent = None
            ob.matrix_world = mw
            bpy.ops.object.select_all(action="DESELECT")
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            for m in list(ob.modifiers):
                ob.modifiers.remove(m)
            ob.data.shade_smooth()
            ob.name = f"{who.capitalize()}_{ob.name.split('.', 1)[-1] if '.' in ob.name else 'Body'}"
            humans.append(ob)
        bpy.data.objects.remove(rig)
    fix_human_materials(humans)
    return humans


def fix_human_materials(humans):
    """MPFB's game-engine materials wire texture alpha everywhere, which exports as BLEND; in three.js blended
    surfaces don't write depth, so teeth would show through the face. Skin, teeth and tongue become opaque;
    brows, lashes and hair become alpha-tested (glTF MASK, cutoff 0.5). Eyes stay blended: their texture has a
    transparent cornea shell over the iris."""
    done = set()
    for ob in humans:
        if "high-poly" in ob.name:
            continue
        masked = any(k in ob.name for k in ("eyebrow", "eyelash", "short0", "long0", "ponytail", "bob0", "braid"))
        for slot in ob.material_slots:
            mat = slot.material
            if mat is None or mat.name in done or not mat.use_nodes:
                continue
            done.add(mat.name)
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf is None:
                continue
            sock = bsdf.inputs["Alpha"]
            src = sock.links[0].from_socket if sock.links else None
            for link in list(sock.links):
                nt.links.remove(link)
            sock.default_value = 1.0
            if masked and src is not None:
                gt = nt.nodes.new("ShaderNodeMath")
                gt.operation = "GREATER_THAN"
                gt.inputs[1].default_value = 0.5
                nt.links.new(src, gt.inputs[0])
                nt.links.new(gt.outputs[0], sock)
            if hasattr(mat, "surface_render_method"):
                mat.surface_render_method = "DITHERED"


def main():
    humans = place_humans()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    log(f"humans placed: {[o.name for o in humans]}")

    pieces = S.build_all()
    log(f"{len(pieces)} garment pieces, {S.quad_count(pieces)} quads")
    keys = sorted({(p["tex"], p["fabric"]) for p in pieces.values()}, key=str)
    materials = {k: garment_bake_material(*k) for k in keys}
    built = [make_piece(n, p, materials) for n, p in pieces.items()]
    objs = [o for o, _ in built]
    pack_atlas([isl for _, isls in built for isl in isls])
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    garments = bpy.context.view_layer.objects.active
    garments.name = garments.data.name = "Outfits"
    me = garments.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.uv_layers.active = me.uv_layers["atlas"]
    me.uv_layers["atlas"].active_render = True
    extras = load_extras()

    world = bpy.data.worlds.new("World")
    scene.world = world
    world.light_settings.distance = 0.12
    bake = scene.render.bake
    bake.margin = 12
    bake.margin_type = "EXTEND"
    bake.use_clear = True
    bake.target = "IMAGE_TEXTURES"
    bpy.ops.object.select_all(action="DESELECT")
    garments.select_set(True)
    bpy.context.view_layer.objects.active = garments
    gmats = list(materials.values())

    scene.cycles.samples = 8
    n_img = bake_target("normal_bake", gmats)
    bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")
    nrm = pixels(n_img)[..., :3]
    log("normal baked")
    scene.cycles.samples = 64
    a_img = bake_target("ao_bake", gmats)
    bpy.ops.object.bake(type="AO")
    ao = 1 - 0.6 * (1 - pixels(a_img)[..., 0])
    log("AO baked")
    base = emit_bake(gmats, lambda nt: nt.nodes["basecol"].outputs["Result"], "base_bake")
    zari = emit_bake(gmats, lambda nt: (nt.nodes["zari_mask"].outputs["Result"] if "zari_mask" in nt.nodes
                                        else nt.nodes["zari"].outputs[0]), "zari_bake")[..., 0]
    hgt = emit_bake(gmats, lambda nt: (nt.nodes["height"].outputs["Color"] if "height" in nt.nodes
                                       else nt.nodes["zari"].outputs[0]), "height_bake")[..., 0]
    log("colour / zari / height baked")
    cav = np.clip(gauss_blur(hgt, 3.0) - hgt, 0, None)
    cav = np.clip(cav / max(np.percentile(cav, 99.5), 1e-4), 0, 1)
    ao = np.clip(ao * (1 - 0.35 * cav), 0, 1)
    base_srgb = np.where(base <= 0.0031308, base * 12.92, 1.055 * np.power(np.clip(base, 0, None), 1 / 2.4) - 0.055)
    mr = np.stack([ao, 0.78 - 0.48 * zari, 0.95 * zari], -1)  # glTF: R occlusion, G roughness, B metallic
    base_png = save_png("garment_basecolor", np.clip(base_srgb, 0, 1), "sRGB")
    mr_png = save_png("garment_orm", mr)
    n_png = save_png("garment_normal", nrm)
    log("maps saved")

    final = bpy.data.materials.new("Silk")
    final.use_nodes = True
    final.use_backface_culling = False
    nt = final.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Sheen Weight"].default_value = 0.45
    bsdf.inputs["Sheen Roughness"].default_value = 0.45
    tb = nt.nodes.new("ShaderNodeTexImage")
    tb.image = base_png
    nt.links.new(tb.outputs["Color"], bsdf.inputs["Base Color"])
    to = nt.nodes.new("ShaderNodeTexImage")
    to.image = mr_png
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(to.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = n_png
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.uv_map = "UVMap"
    nt.links.new(tn.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gnode = nt.nodes.new("ShaderNodeGroup")
    gnode.node_tree = group
    nt.links.new(sep.outputs["Red"], gnode.inputs["Occlusion"])
    me.materials.clear()
    me.materials.append(final)
    for p in me.polygons:
        p.material_index = 0
    me.uv_layers.remove(me.uv_layers["param"])
    me.uv_layers["atlas"].name = "UVMap"

    # AO into vertex colours for the jewellery / extras
    for ob in extras:
        attr = ob.data.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
        ob.data.color_attributes.active_color = attr
    bpy.ops.object.select_all(action="DESELECT")
    for ob in extras:
        ob.select_set(True)
    if extras:
        bpy.context.view_layer.objects.active = extras[0]
        bake.target = "VERTEX_COLORS"
        scene.cycles.samples = 48
        bpy.ops.object.bake(type="AO")
        for ob in extras:
            attr = ob.data.color_attributes["AO"]
            col = np.empty(len(attr.data) * 4, np.float32)
            attr.data.foreach_get("color", col)
            col = col.reshape(-1, 4)
            soft = 1 - 0.55 * (1 - col[:, 0])
            col[:, :3] = soft[:, None]
            col[:, 3] = 1.0
            attr.data.foreach_set("color", col.ravel())
        log("extras AO baked")

    # one root at the origin
    root = bpy.data.objects.new("WeddingCouple", None)
    scene.collection.objects.link(root)
    for ob in humans + [garments] + extras:
        ob.parent = root
    for img in bpy.data.images:  # pack every texture so the .blend and the glb are self-contained
        if img.source == "FILE" and not img.packed_file:
            try:
                img.pack()
            except RuntimeError:
                pass
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    log(f"saved {BLEND}")
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [root] + humans + [garments] + extras:
        ob.select_set(True)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_texcoords=True,
                              export_normals=True, export_tangents=False, export_materials="EXPORT",
                              export_image_format="JPEG", export_jpeg_quality=90, export_yup=True,
                              export_apply=True)
    log(f"exported {GLB} ({os.path.getsize(GLB) / 1e6:.1f} MB)")
    render_previews(scene, world)


def render_previews(scene, world):
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.62, 0.62, 0.64, 1)
    bg.inputs["Strength"].default_value = 0.45
    key = bpy.data.objects.new("Key", bpy.data.lights.new("Key", "AREA"))
    key.data.energy = 320
    key.data.size = 2.5
    scene.collection.objects.link(key)
    fill = bpy.data.objects.new("Fill", bpy.data.lights.new("Fill", "AREA"))
    fill.data.energy = 110
    fill.data.size = 3.0
    scene.collection.objects.link(fill)
    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"
    scene.render.film_transparent = False

    def shoot(tag, target, yaw, elev, dist, lens, res):
        a, e = math.radians(yaw), math.radians(elev)
        cam.data.lens = lens
        cam.location = (target[0] + dist * math.sin(a) * math.cos(e), target[1] - dist * math.cos(a) * math.cos(e),
                        target[2] + dist * math.sin(e))
        cam.rotation_euler = (math.radians(90) - e, 0, a)
        for light, off, h, d in ((key, -40, 2.2, 3.0), (fill, 55, 1.4, 3.5)):
            b = a + math.radians(off)
            light.location = (target[0] + d * math.sin(b), target[1] - d * math.cos(b), h)
            light.rotation_euler = (math.radians(70), 0, b)
        scene.render.resolution_x, scene.render.resolution_y = res
        scene.render.filepath = os.path.join(BUILD, f"preview_{tag}.png")
        bpy.ops.render.render(write_still=True)
        log(f"preview {tag}")

    mid = (0.0, 0.0, 0.92)
    shoot("front", mid, 0, 3, 5.2, 70, (900, 1200))
    shoot("side", mid, 75, 3, 5.2, 70, (900, 1200))
    shoot("back", mid, 180, 3, 5.2, 70, (900, 1200))
    shoot("faces", (0.0, -0.05, 1.58), -8, 2, 1.5, 85, (1200, 800))
    shoot("hands", (0.18, -0.15, 1.02), -10, 6, 1.3, 85, (1000, 800))
    shoot("hem", (0.25, -0.2, 0.25), 8, 6, 2.2, 85, (1100, 800))


main()
