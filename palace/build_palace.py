"""Cute 3D palace for the invite's door-opening section (Blender 4.5, Cycles on the CPU).

Renders one still per run:
  facade     1600x2800 RGBA  The palace (after the user's Rajasthani palace reference: white-marble upper
                             palace with a golden dome and chhatris, red-sandstone gate wing, pools, palms,
                             mountains). Orthographic and tilted, so the gate opening (transparent: holdout)
                             lands exactly on PalaceDoors.tsx's DOOR box (x 130-270, y 330-560 of 400x700).
  door       540x1774        One carved door leaf, straight on (CSS mirrors it for the right leaf).

    blender -b --factory-startup --python palace/build_palace.py -- facade            -> public/assets/palace/facade.webp
    blender -b --factory-startup --python palace/build_palace.py -- facade preview    -> palace/out/facade.png (35%, quick)
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
SHOT = ARGS[0] if ARGS else "facade"
PREVIEW = "preview" in ARGS
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

# ───────────────────────────── materials ─────────────────────────────


def mat(name, color, rough=0.5, metal=0.0, sss=0.0, sheen=0.0, coat=0.0, emit=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Scale"].default_value = 0.02
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


def node_mat(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(build(nt), out.inputs["Surface"])
    return m


def gradient(name, stops, z_from, z_to, strength=1.0):
    """Emission graded over the object's local Z (sky backdrop)."""

    def build(nt):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = z_from
        mr.inputs["From Max"].default_value = z_to
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        els = ramp.color_ramp.elements
        els[0].position, els[0].color = stops[0][0], (*stops[0][1], 1)
        els[1].position, els[1].color = stops[-1][0], (*stops[-1][1], 1)
        for pos, col in stops[1:-1]:
            els.new(pos).color = (*col, 1)
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs["Strength"].default_value = strength
        nt.links.new(tc.outputs["Object"], sep.inputs[0])
        nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], e.inputs["Color"])
        return e.outputs[0]

    return node_mat(name, build)


def holdout():
    return node_mat("holdout", lambda nt: nt.nodes.new("ShaderNodeHoldout").outputs[0])


GOLD = mat("gold", (1.0, 0.74, 0.32), 0.25, metal=1.0)
MARBLE = mat("marble", (0.95, 0.9, 0.8), 0.4)
MARBLE_SHADE = mat("marble_shade", (0.8, 0.72, 0.64), 0.55)
RECESS_W = mat("recess_white", (0.42, 0.32, 0.27), 0.8)
SAND = mat("sandstone", (0.62, 0.2, 0.11), 0.75)
SAND_LIGHT = mat("sand_light", (0.86, 0.46, 0.28), 0.7)
RECESS_R = mat("recess_red", (0.32, 0.09, 0.06), 0.85)
RUBY = mat("ruby", (0.7, 0.02, 0.08), 0.08, coat=1)
LEAF = mat("leaf", (0.16, 0.42, 0.12), 0.7)
LEAF_LIGHT = mat("leaf_light", (0.3, 0.58, 0.16), 0.7)
MARIGOLD = mat("marigold", (1.0, 0.42, 0.03), 0.7, sheen=0.4)
MARIGOLD_Y = mat("marigold_yellow", (1.0, 0.72, 0.08), 0.7, sheen=0.4)

# ───────────────────────────── geometry ─────────────────────────────


def _matrix(loc=(0, 0, 0), rot=None, scale=(1, 1, 1)):
    m = Matrix.Translation(Vector(loc))
    if rot is not None:
        m = m @ rot.to_matrix().to_4x4()
    return m @ Matrix.Diagonal((*scale, 1.0))


class Batch:
    """Many primitives of one material merged into a single mesh object."""

    def __init__(self, name, material, smooth=True, bevel=0.0):
        self.name, self.material, self.smooth, self.bevel = name, material, smooth, bevel
        self.bm = bmesh.new()

    def cube(self, lo, hi):
        c = [(a + b) / 2 for a, b in zip(lo, hi)]
        s = [abs(b - a) for a, b in zip(lo, hi)]
        bmesh.ops.create_cube(self.bm, size=1.0, matrix=_matrix(c, None, s))

    def cyl(self, center, r, h, r2=None, seg=24, rot=None, scale=(1, 1, 1)):
        bmesh.ops.create_cone(
            self.bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h,
            matrix=_matrix(center, rot, scale),
        )

    def sphere(self, center, r, scale=(1, 1, 1), rot=None, seg=24):
        bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=max(8, seg // 2), radius=r, matrix=_matrix(center, rot, scale))

    def lathe(self, profile, center=(0, 0, 0), seg=48, a0=0.0, a1=2 * math.pi, scale=(1, 1, 1)):
        closed = abs(a1 - a0 - 2 * math.pi) < 1e-6
        n = seg if closed else seg + 1
        M = _matrix(center, None, scale)
        rings = []
        for r, z in profile:
            if r < 1e-6:
                rings.append([self.bm.verts.new(M @ Vector((0, 0, z)))])
            else:
                rings.append(
                    [self.bm.verts.new(M @ Vector((r * math.cos(a0 + (a1 - a0) * k / seg), r * math.sin(a0 + (a1 - a0) * k / seg), z))) for k in range(n)]
                )
        for A, B in zip(rings, rings[1:]):
            if len(A) == 1 and len(B) == 1:
                continue
            for k in range(seg):
                k2 = (k + 1) % n
                if len(A) == 1:
                    self.bm.faces.new((A[0], B[k2], B[k]))
                elif len(B) == 1:
                    self.bm.faces.new((A[k], A[k2], B[0]))
                else:
                    self.bm.faces.new((A[k], A[k2], B[k2], B[k]))

    def torus(self, center, R, r, axis=(0, 0, 1), seg=48, mseg=12, a0=0.0, a1=2 * math.pi, scale=(1, 1, 1)):
        M = _matrix(center, Vector(axis).normalized().to_track_quat("Z", "Y"), scale)
        closed = abs(a1 - a0 - 2 * math.pi) < 1e-6
        n = seg if closed else seg + 1
        rings = []
        for i in range(n):
            a = a0 + (a1 - a0) * i / seg
            ring = []
            for j in range(mseg):
                b = 2 * math.pi * j / mseg
                rr = R + r * math.cos(b)
                ring.append(self.bm.verts.new(M @ Vector((rr * math.cos(a), rr * math.sin(a), r * math.sin(b)))))
            rings.append(ring)
        for i in range(seg):
            A, B = rings[i], rings[(i + 1) % n]
            for j in range(mseg):
                j2 = (j + 1) % mseg
                self.bm.faces.new((A[j], B[j], B[j2], A[j2]))

    def prism(self, pts, y0, y1):
        """Polygon in the x-z plane, extruded from y0 to y1."""
        f = [self.bm.verts.new((x, y0, z)) for x, z in pts]
        b = [self.bm.verts.new((x, y1, z)) for x, z in pts]
        self.bm.faces.new(f)
        self.bm.faces.new(list(reversed(b)))
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            self.bm.faces.new((f[i], b[i], b[j], f[j]))

    def done(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        me.polygons.foreach_set("use_smooth", [self.smooth] * len(me.polygons))
        me.materials.append(self.material)
        ob = bpy.data.objects.new(self.name, me)
        SC.collection.objects.link(ob)
        if self.bevel:
            mod = ob.modifiers.new("bevel", "BEVEL")
            mod.width, mod.segments = self.bevel, 2
        return ob


class Kit:
    """Batches keyed by material; each becomes one mesh object when finished."""

    def __init__(self, prefix):
        self.prefix, self.batches = prefix, {}

    def __call__(self, material, smooth=True, bevel=0.0):
        key = (material.name, smooth, bevel)
        if key not in self.batches:
            self.batches[key] = Batch(f"{self.prefix}_{material.name}", material, smooth, bevel)
        return self.batches[key]

    def finish(self):
        for b in self.batches.values():
            b.done()


def tube(name, material, pts, r):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", r, 4, True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = Vector(p)
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    cu.materials.append(material)
    SC.collection.objects.link(bpy.data.objects.new(name, cu))


def onion(R, H):
    return [(0, 0), (R, 0), (1.1 * R, 0.12 * H), (1.12 * R, 0.25 * H), (1.02 * R, 0.42 * H), (0.78 * R, 0.6 * H),
            (0.45 * R, 0.76 * H), (0.18 * R, 0.88 * H), (0.05 * R, 0.96 * H), (0, H)]


# Same pointed arch as ARCH_BOX in PalaceDoors.tsx (box units, y down), as two cubic Béziers.
ARCH_BEZIER = [((0, 0.265), (0, 0.147), (0.278, 0.103), (0.5, 0)), ((0.5, 0), (0.722, 0.103), (1, 0.147), (1, 0.265))]


def arch(cx, z0, w, h, n=14):
    """Outline of a pointed arch standing on z0: bottom-left, up over the apex, bottom-right."""
    pts = [(cx - w / 2, z0)]
    for s, (p0, p1, p2, p3) in enumerate(ARCH_BEZIER):
        for k in range(n + 1):
            if s and not k:
                continue
            t = k / n
            c = ((1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t**3)
            bx = sum(ci * p[0] for ci, p in zip(c, (p0, p1, p2, p3)))
            by = sum(ci * p[1] for ci, p in zip(c, (p0, p1, p2, p3)))
            pts.append((cx - w / 2 + bx * w, z0 + (1 - by) * h))
    pts.append((cx + w / 2, z0))
    return pts


def band(outer, inner):
    """The strip between two arches sharing a base line (an arch frame)."""
    return outer + list(reversed(inner))


# ───────────────────────────── lighting, camera, render ─────────────────────────────


def world(color, strength):
    w = bpy.data.worlds.new("world")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (*color, 1), strength
    SC.world = w


def sun(direction, energy, color, angle=3.0):
    d = bpy.data.lights.new("sun", "SUN")
    d.energy, d.color, d.angle = energy, color, math.radians(angle)
    o = bpy.data.objects.new("sun", d)
    SC.collection.objects.link(o)
    o.rotation_euler = Vector(direction).normalized().to_track_quat("-Z", "Y").to_euler()


def area(loc, target, energy, size, color=(1, 1, 1)):
    d = bpy.data.lights.new("area", "AREA")
    d.energy, d.size, d.color = energy, size, color
    o = bpy.data.objects.new("area", d)
    SC.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def camera(loc, rot, ortho_scale=None, lens=50, shift_y=0.0):
    c = bpy.data.cameras.new("cam")
    c.sensor_fit, c.clip_start, c.clip_end, c.shift_y = "HORIZONTAL", 0.05, 200, shift_y
    if ortho_scale:
        c.type, c.ortho_scale = "ORTHO", ortho_scale
    else:
        c.lens = lens
    o = bpy.data.objects.new("cam", c)
    SC.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    SC.camera = o
    return c


def render(w, h, samples, alpha):
    SC.render.engine = "CYCLES"
    SC.cycles.device = "CPU"
    SC.cycles.samples = 12 if PREVIEW else samples
    SC.cycles.use_denoising = True
    SC.cycles.max_bounces = 6
    SC.render.resolution_x, SC.render.resolution_y = w, h
    SC.render.resolution_percentage = 35 if PREVIEW else 100
    SC.render.film_transparent = alpha
    # Standard keeps the toy colours as authored (AgX washes saturated reds out to pink)
    SC.view_settings.view_transform = "Standard"
    img = SC.render.image_settings
    if PREVIEW:
        img.file_format, img.color_mode = "PNG", "RGBA" if alpha else "RGB"
        SC.render.filepath = os.path.join(HERE, "out", f"{SHOT}.png")
    else:
        img.file_format, img.color_mode, img.quality = "WEBP", "RGBA" if alpha else "RGB", 86
        SC.render.filepath = os.path.join(HERE, "..", "public", "assets", "palace", f"{SHOT}.webp")
    bpy.ops.render.render(write_still=True)


# ───────────────────────────── the palace ─────────────────────────────

TILT = math.radians(18)
S, C = math.sin(TILT), math.cos(TILT)
GATE_W, GATE_H = 1.4, 2.3 / C  # 140x230 stage units once projected


def zf(stage_y, depth):
    """World height whose projection, at depth `depth`, lands on row `stage_y` of the 400x700 stage."""
    return ((560 - stage_y) / 100 - depth * S) / C


def chhatri(k, x, y, z, s, dome=MARBLE):
    """Domed pavilion on four pillars, `s` wide, standing on z."""
    k(MARBLE, False, 0.004).cube((x - s / 2, y - s / 2, z), (x + s / 2, y + s / 2, z + 0.08 * s))
    for dx in (-0.36, 0.36):
        for dy in (-0.36, 0.36):
            k(MARBLE).cyl((x + dx * s, y + dy * s, z + 0.305 * s), 0.05 * s, 0.45 * s, seg=12)
    k(MARBLE, False, 0.004).cube((x - 0.58 * s, y - 0.58 * s, z + 0.53 * s), (x + 0.58 * s, y + 0.58 * s, z + 0.6 * s))
    k(MARBLE).cyl((x, y, z + 0.64 * s), 0.38 * s, 0.08 * s, seg=32)
    k(dome).lathe(onion(0.4 * s, 0.75 * s), (x, y, z + 0.68 * s), seg=32)
    k(GOLD).sphere((x, y, z + 1.45 * s), 0.05 * s, seg=12)
    k(GOLD).cyl((x, y, z + 1.55 * s), 0.025 * s, 0.18 * s, r2=0.002, seg=8)


def window(k, frame, dark, cx, yf, z0, w, h):
    """Framed arched window on a facade whose front is at y = yf."""
    k(frame, False).prism(arch(cx, z0 - 0.02, w + 0.07, h + 0.05), yf - 0.012, yf)
    k(dark, False).prism(arch(cx, z0, w, h), yf - 0.022, yf - 0.012)
    k(frame, False, 0.004).cube((cx - w / 2 - 0.05, yf - 0.05, z0 - 0.05), (cx + w / 2 + 0.05, yf, z0 - 0.01))


def parapet(k, material, x0, x1, y, z, step=0.13):
    k(material, False, 0.004).cube((x0, y - 0.03, z), (x1, y + 0.03, z + 0.03))
    x = x0 + step / 2
    while x < x1:
        k(material).cyl((x, y, z + 0.075), 0.022, 0.09, seg=10)
        k(material).sphere((x, y, z + 0.13), 0.03, seg=12)
        x += step


def jharokha(k, x, yf, z0, w, h):
    """Bay window: a box jutting from the wall, arched opening, curved canopy, brackets."""
    d = 0.2
    k(SAND, False, 0.008).cube((x - w / 2, yf - d, z0), (x + w / 2, yf, z0 + h))
    window(k, SAND_LIGHT, RECESS_R, x, yf - d, z0 + 0.08, w * 0.62, h * 0.72)
    k(SAND_LIGHT).cyl((x, yf - d / 2, z0 + h), 0.13, w + 0.12, rot=Euler((0, math.pi / 2, 0)), scale=(1.0, 1.55, 1.0), seg=24)
    k(GOLD).sphere((x, yf - d / 2, z0 + h + 0.14), 0.03, seg=12)
    for dx in (-w / 3, w / 3):
        k(SAND_LIGHT).cyl((x + dx, yf - d / 2, z0 - 0.06), 0.05, 0.12, r2=0.0, seg=12)


def palm(k, x, y, z, height, lean):
    top = Vector((x + lean, y, z + height))
    tube("trunk", mat("bark", (0.45, 0.32, 0.2), 0.9), [(x, y, z), (x + lean * 0.3, y, z + height * 0.5), top], 0.045)
    for i in range(9):
        a = 2 * math.pi * i / 9 + 0.3
        d = Vector((math.cos(a), math.sin(a), 0))
        k(LEAF if i % 2 else LEAF_LIGHT).sphere(top + d * 0.3 + Vector((0, 0, -0.07)), 1, scale=(0.36, 0.08, 0.025), rot=Euler((0, 0.42, a)), seg=16)
    for i in range(3):
        a = 2 * math.pi * i / 3
        k(mat("coconut", (0.35, 0.22, 0.1), 0.8)).sphere(top + Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, -0.06)), 0.035, seg=12)


def build_facade():
    k = Kit("palace")
    water = mat("water", (0.04, 0.2, 0.28), 0.03, coat=1.0)
    jet = mat("jet", (0.85, 0.95, 1.0), 0.1, emit=0.6)
    lawn = mat("lawn", (0.3, 0.55, 0.16), 0.9)
    path = mat("path", (0.9, 0.82, 0.7), 0.7)

    # sky, clouds, mountains
    sky = Batch("sky", gradient("sky", [(0, (1.0, 0.82, 0.6)), (0.35, (0.55, 0.78, 0.98)), (1, (0.18, 0.45, 0.92))], -2.0, 1.6))
    sky.cube((-6, 14, -3), (6, 14.05, 3))
    ob = sky.done()
    ob.visible_diffuse = ob.visible_shadow = False
    cloud = mat("cloud", (1, 1, 1), 1.0, emit=0.5)
    for cx, cz in ((-1.5, 0.75), (1.05, 1.0), (1.7, 0.35)):
        for dx, dz, r in ((-0.22, 0, 0.17), (0, 0.07, 0.24), (0.22, 0.01, 0.18), (0.1, -0.05, 0.15)):
            k(cloud).sphere((cx + dx, 13, cz + dz), r, scale=(1.3, 0.5, 0.7))
    rock = bpy.data.textures.new("rock", "CLOUDS")
    rock.noise_scale = 0.55
    for y, color, hills in (
        (8.0, (0.62, 0.62, 0.7), ((-1.9, 1.8, 2.6), (0.2, 2.0, 2.8), (2.1, 1.7, 2.5))),
        (6.0, (0.66, 0.48, 0.38), ((-2.4, 1.2, 2.3), (-1.3, 1.0, 2.0), (-0.2, 1.3, 2.4), (1.0, 1.1, 2.1), (2.3, 1.3, 2.4))),
    ):
        b = Batch("mountains", mat(f"mountain{y}", color, 0.95))
        for x, wdt, hgt in hills:
            b.sphere((x, y, -0.3), 1, scale=(wdt, 0.9, hgt), seg=48)
        ob = b.done()
        disp = ob.modifiers.new("rock", "DISPLACE")
        disp.texture, disp.strength = rock, 0.18

    # ground, terrace and steps
    k(lawn, False).cube((-6, -8, -0.32), (6, 10, -0.3))
    k(SAND, False, 0.01).cube((-2.6, -0.95, -0.3), (2.6, 0.9, 0.0))
    k(SAND_LIGHT, False, 0.006).cube((-2.6, -0.98, -0.05), (2.6, -0.93, 0.006))
    for i in range(2):
        k(SAND_LIGHT, False, 0.008).cube((-0.92 - 0.06 * i, -1.07 - 0.12 * i, -0.3), (0.92 + 0.06 * i, -0.95 - 0.12 * i, -0.1 - 0.1 * i))
    for sx in (-1, 1):  # kalash urns either side of the gate
        x = sx * 0.82
        k(GOLD).lathe([(0, 0), (0.06, 0), (0.1, 0.08), (0.09, 0.14), (0.05, 0.18), (0.06, 0.2), (0, 0.2)], (x, -0.55, 0), seg=24)
        for i in range(5):
            a = 2 * math.pi * i / 5
            k(LEAF).sphere((x + 0.06 * math.cos(a), -0.55 + 0.06 * math.sin(a), 0.24), 1, scale=(0.09, 0.03, 0.015), rot=Euler((0, -0.6, a)), seg=12)
        k(mat("coconut", (0.35, 0.22, 0.1), 0.8)).sphere((x, -0.55, 0.27), 0.05, seg=16)

    # red-sandstone gate wing
    wy0, wy1 = 0.15, 0.95
    wtop = zf(300, wy0)
    k(SAND, False, 0.01).cube((-2.6, wy0, 0), (2.6, wy1, wtop))
    # cornices stand a little proud of the roofs: coplanar faces make Cycles shadow rays hit themselves (black)
    k(SAND_LIGHT, False, 0.008).cube((-2.6, wy0 - 0.05, wtop - 0.09), (2.6, wy1, wtop + 0.012))
    k(SAND_LIGHT, False, 0.006).cube((-2.6, wy0 - 0.04, 1.3), (2.6, wy0, 1.36))
    k(SAND_LIGHT, False, 0.006).cube((-2.6, wy0 - 0.04, 0), (2.6, wy0, 0.1))
    parapet(k, SAND_LIGHT, -2.6, 2.6, wy0 - 0.02, wtop)
    for sx in (-1, 1):
        for x in (1.32, 1.76, 2.2):
            window(k, SAND_LIGHT, RECESS_R, sx * x, wy0, 0.3, 0.3, 0.6)
        for x in (1.32, 2.2):
            window(k, SAND_LIGHT, RECESS_R, sx * x, wy0, 1.55, 0.26, 0.5)
        jharokha(k, sx * 1.76, wy0, 1.48, 0.34, 0.58)

    # the gate (pishtaq): jambs, spandrel over the arch, frames, rosettes, chhatris
    py0, py1 = -0.15, wy0
    top = zf(262, py0)
    opening = arch(0, 0, GATE_W, GATE_H)
    k(SAND, False, 0.01).cube((-1.0, py0, 0), (-GATE_W / 2, py1, top))
    k(SAND, False, 0.01).cube((GATE_W / 2, py0, 0), (1.0, py1, top))
    k(SAND, False).prism([(-GATE_W / 2, top), (GATE_W / 2, top)] + list(reversed(opening[1:-1])), py0, py1)
    k(SAND_LIGHT, False).prism(band(arch(0, 0, GATE_W + 0.18, GATE_H + 0.11), opening), py0 - 0.03, py0)
    k(GOLD, False).prism(band(arch(0, 0, GATE_W + 0.05, GATE_H + 0.03), opening), py0 - 0.035, py0)
    for sx in (-1, 1):
        k(SAND_LIGHT, False, 0.004).cube((sx * 0.92 - 0.02, py0 - 0.02, 0.05), (sx * 0.92 + 0.02, py0, top - 0.08))
        k(GOLD).cyl((sx * 0.48, py0 - 0.02, top - 0.32), 0.09, 0.025, rot=Euler((math.pi / 2, 0, 0)), seg=32)
        k(RUBY).sphere((sx * 0.48, py0 - 0.035, top - 0.32), 0.04, scale=(1, 0.5, 1))
        k(SAND_LIGHT).cyl((sx * 1.06, py0 + 0.02, (top + 0.25) / 2), 0.065, top + 0.25, seg=8)
        k(SAND_LIGHT).lathe(onion(0.09, 0.2), (sx * 1.06, py0 + 0.02, top + 0.25), seg=16)
        k(GOLD).sphere((sx * 1.06, py0 + 0.02, top + 0.47), 0.025, seg=10)
        chhatri(k, sx * 0.78, py0 + 0.13, top + 0.08, 0.3, SAND_LIGHT)
    k(SAND_LIGHT, False, 0.006).cube((-1.06, py0 - 0.06, top - 0.04), (1.06, py1, top + 0.08))
    k(SAND_LIGHT, False, 0.004).cube((-0.92, py0 - 0.02, top - 0.12), (0.92, py0, top - 0.08))
    parapet(k, SAND_LIGHT, -0.55, 0.55, py0, top + 0.08)
    k(holdout(), False).prism(opening, 0.0, 0.01)

    # white-marble palace behind
    my0, my1 = 0.95, 2.4
    mtop = zf(190, my0)
    k(MARBLE, False, 0.01).cube((-1.95, my0, 0), (1.95, my1, mtop))
    k(MARBLE_SHADE, False, 0.006).cube((-1.95, my0 - 0.05, mtop - 0.08), (1.95, my1, mtop + 0.012))
    k(MARBLE_SHADE, False, 0.004).cube((-1.95, my0 - 0.03, zf(285, my0) - 0.04), (1.95, my0, zf(285, my0)))
    parapet(k, MARBLE, -1.95, 1.95, my0 - 0.02, mtop)
    for sx in (-1, 1):
        for x in (0.9, 1.2):
            window(k, MARBLE_SHADE, RECESS_W, sx * x, my0, zf(285, my0) + 0.08, 0.2, 0.46)
        chhatri(k, sx * 1.02, my0 + 0.12, mtop, 0.22)
        # side domes on drums
        k(MARBLE).cyl((sx * 1.2, 1.75, mtop + 0.06), 0.25, 0.12, seg=32)
        k(MARBLE).lathe(onion(0.26, 0.44), (sx * 1.2, 1.75, mtop + 0.12), seg=32)
        k(GOLD).sphere((sx * 1.2, 1.75, mtop + 0.6), 0.035, seg=12)
        k(GOLD).cyl((sx * 1.2, 1.75, mtop + 0.68), 0.015, 0.14, r2=0.002, seg=8)
        # octagonal corner towers
        cx, cy = sx * 1.75, 1.2
        ctop = zf(178, cy)
        k(MARBLE, False, 0.006).cyl((cx, cy, ctop / 2), 0.3, ctop, rot=Euler((0, 0, math.pi / 8)), seg=8)
        for z in (2.9, 3.3):
            k(MARBLE_SHADE, False).cyl((cx, cy, z), 0.315, 0.04, rot=Euler((0, 0, math.pi / 8)), seg=8)
        window(k, MARBLE_SHADE, RECESS_W, cx, cy - 0.3 * math.cos(math.pi / 8), 2.96, 0.12, 0.28)
        k(MARBLE_SHADE, False).cyl((cx, cy, ctop + 0.03), 0.34, 0.06, rot=Euler((0, 0, math.pi / 8)), seg=8)
        chhatri(k, cx, cy, ctop + 0.06, 0.5)

    # central tower with the golden dome
    tx, ty0, ty1 = 0.62, 0.85, 2.05
    ttop = zf(140, ty0)
    k(MARBLE, False, 0.01).cube((-tx, ty0, 0), (tx, ty1, ttop))
    for i in range(5):
        window(k, MARBLE_SHADE, RECESS_W, -0.48 + 0.24 * i, ty0, zf(285, ty0) + 0.07, 0.14, 0.3)
    k(MARBLE_SHADE, False, 0.004).cube((-tx - 0.02, ty0 - 0.12, 3.12), (tx + 0.02, ty0, 3.18))
    parapet(k, MARBLE, -tx, tx, ty0 - 0.1, 3.18, step=0.11)
    for x in (-0.36, 0, 0.36):
        window(k, MARBLE_SHADE, RECESS_W, x, ty0, 3.24, 0.28, 0.6)
    for x in (-0.53, -0.18, 0.18, 0.53):
        k(MARBLE_SHADE).cyl((x, ty0 - 0.03, 3.5), 0.025, 0.56, seg=10)
    k(MARBLE_SHADE, False, 0.006).cube((-tx - 0.04, ty0 - 0.06, ttop - 0.1), (tx + 0.04, ty1, ttop + 0.012))
    parapet(k, MARBLE, -tx, tx, ty0 - 0.02, ttop, step=0.12)
    for sx in (-1, 1):
        for y in (ty0 + 0.12, ty1 - 0.12):
            chhatri(k, sx * 0.5, y, ttop, 0.2)
    dy = (ty0 + ty1) / 2
    k(MARBLE).cyl((0, dy, ttop + 0.08), 0.44, 0.16, seg=48)
    k(GOLD).torus((0, dy, ttop + 0.16), 0.44, 0.022, seg=64)
    k(GOLD).lathe(onion(0.42, 0.68), (0, dy, ttop + 0.16), seg=64)
    k(GOLD).sphere((0, dy, ttop + 0.88), 0.045, seg=16)
    k(GOLD).sphere((0, dy, ttop + 0.96), 0.03, seg=16)
    k(GOLD).cyl((0, dy, ttop + 1.04), 0.015, 0.14, r2=0.002, seg=8)

    # garden: path, pools with fountains, flower beds, cypresses, palms, bougainvillea, lamps
    k(path, False).cube((-0.75, -6, -0.3), (0.75, -1.19, -0.29))
    for sx in (-1, 1):
        k(SAND_LIGHT, False).cube((sx * 0.75 - 0.025, -6, -0.3), (sx * 0.75 + 0.025, -1.19, -0.28))
        x0, x1 = sorted((sx * 1.05, sx * 1.95))
        y0, y1 = -3.6, -1.45
        for lo, hi in (((x0, y0, -0.3), (x1, y0 + 0.06, -0.24)), ((x0, y1 - 0.06, -0.3), (x1, y1, -0.24)),
                       ((x0, y0, -0.3), (x0 + 0.06, y1, -0.24)), ((x1 - 0.06, y0, -0.3), (x1, y1, -0.24))):
            k(MARBLE, False, 0.006).cube(lo, hi)
        k(water, False).cube((x0 + 0.06, y0 + 0.06, -0.3), (x1 - 0.06, y1 - 0.06, -0.265))
        for fy in (-2.0, -3.0):
            c = Vector(((x0 + x1) / 2, fy, -0.265))
            k(MARBLE).cyl(c + Vector((0, 0, 0.03)), 0.11, 0.06, seg=24)
            k(jet).cyl(c + Vector((0, 0, 0.22)), 0.012, 0.38, seg=8)
            k(jet).sphere(c + Vector((0, 0, 0.42)), 0.035, seg=12)
            for i in range(6):
                a = 2 * math.pi * i / 6
                d = Vector((math.cos(a), math.sin(a), 0))
                tube("spray", jet, [c + Vector((0, 0, 0.06)), c + d * 0.12 + Vector((0, 0, 0.2)), c + d * 0.24 + Vector((0, 0, 0.0))], 0.007)
        y = -1.3
        i = 0
        while y > -4.6:
            k(MARIGOLD if i % 2 else MARIGOLD_Y).sphere((sx * 0.86, y, -0.26), 0.045, seg=10)
            k(LEAF).sphere((sx * 0.95, y, -0.27), 0.05, seg=10)
            y -= 0.09
            i += 1
        k(LEAF).cyl((sx * 0.95, -1.35, -0.02), 0.1, 0.55, r2=0.01, seg=16)
        for cy in (-1.4, -3.7):
            k(LEAF_LIGHT).sphere((sx * 2.05, cy, -0.18), 0.14, seg=16)
        palm(k, sx * 1.98, -3.0, -0.3, 2.0, -sx * 0.12)
        palm(k, sx * 2.35, -0.8, -0.3, 2.5, -sx * 0.1)
        bougain = mat("bougainvillea", (0.86, 0.1, 0.45), 0.7)
        for _ in range(26):
            p = Vector((sx * random.uniform(2.05, 2.6), random.uniform(-1.3, -0.6), random.uniform(-0.2, 0.9)))
            k(bougain if random.random() < 0.6 else LEAF).sphere(p, random.uniform(0.06, 0.1), seg=12)
        for ly in (-1.7, -2.6, -3.5):
            k(mat("iron", (0.08, 0.07, 0.07), 0.5)).cyl((sx * 0.84, ly, -0.06), 0.012, 0.48, seg=8)
            k(mat("lamp", (1.0, 0.8, 0.45), 0.5, emit=4)).sphere((sx * 0.84, ly, 0.21), 0.04, seg=12)
    k.finish()

    world((0.5, 0.66, 0.95), 0.4)
    sun((0.4, 0.75, -0.55), 2.3, (1.0, 0.88, 0.72))
    u, d = Vector((0, S, C)), Vector((0, C, -S))
    camera(2.1 * u - 30 * d, Euler((math.pi / 2 - TILT, 0, 0)), ortho_scale=4.0)
    render(1600, 2800, 48, alpha=True)


# ───────────────────────────── the door leaf ─────────────────────────────


def build_door():
    k = Kit("door")
    W, H, D = 0.7, 2.3, 0.06
    wood = mat("wood", (0.16, 0.035, 0.025), 0.5, coat=0.1)
    wood_dark = mat("wood_dark", (0.09, 0.018, 0.012), 0.55, coat=0.1)
    k(wood, False, 0.006).cube((0, -D, 0), (W, 0, H))
    for z0, z1 in ((0.14, 0.78), (0.9, 1.5), (1.62, 2.22)):
        k(wood_dark, False, 0.014).cube((0.08, -D - 0.025, z0), (W - 0.08, -D, z1))
        for lo, hi in (((0.07, z0 - 0.01), (W - 0.07, z0 + 0.005)), ((0.07, z1 - 0.005), (W - 0.07, z1 + 0.01)),
                       ((0.07, z0), (0.085, z1)), ((W - 0.085, z0), (W - 0.07, z1))):
            k(GOLD, False).cube((lo[0], -D - 0.03, lo[1]), (hi[0], -D - 0.02, hi[1]))
        c = Vector((W / 2, -D - 0.03, (z0 + z1) / 2))
        k(GOLD).cyl(c, 0.075, 0.02, rot=Euler((math.pi / 2, 0, 0)), seg=32)
        for i in range(8):
            a = 2 * math.pi * i / 8
            k(GOLD).sphere(c + Vector((0.075 * math.cos(a), -0.012, 0.075 * math.sin(a))), 0.018, seg=12)
        k(RUBY).sphere(c + Vector((0, -0.015, 0)), 0.03, scale=(1, 0.5, 1), seg=16)
        for x in (0.11, W - 0.11):
            for z in (z0 + 0.04, z1 - 0.04):
                k(GOLD).sphere((x, -D - 0.03, z), 0.012, seg=10)
    for z in (0.07, 0.84, 1.56, 2.27):  # rails between panels: brass studs
        x = 0.06
        while x < W - 0.04:
            k(GOLD).sphere((x, -D - 0.005, z), 0.016, seg=12)
            x += 0.08
    for x in (0.035, W - 0.045):  # stiles
        z = 0.1
        while z < H - 0.05:
            k(GOLD).sphere((x, -D - 0.005, z), 0.014, seg=12)
            z += 0.12
    k(GOLD, False).cube((W - 0.02, -D - 0.012, 0), (W, 0, H))
    k(GOLD).torus((W - 0.11, -D - 0.035, 1.12), 0.05, 0.009, axis=(0, 1, 0), seg=40)
    k(GOLD).sphere((W - 0.11, -D - 0.02, 1.17), 0.02, seg=12)
    k.finish()

    world((0.3, 0.24, 0.2), 0.45)
    area((-0.5, -1.6, 2.4), (0.35, 0, 1.15), 110, 1.5, (1.0, 0.92, 0.8))
    area((1.3, -1.2, 0.8), (0.35, 0, 1.15), 35, 1.5)
    camera((W / 2, -5, H / 2), Euler((math.pi / 2, 0, 0)), ortho_scale=W)
    render(540, 1774, 48, alpha=False)

{"facade": build_facade, "door": build_door}[SHOT]()
