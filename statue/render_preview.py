"""Preview renders of public/assets/statue.glb (Blender, --factory-startup):
original/preview_front.png, preview_side.png, preview_back.png, preview_detail.png."""

import math
import os

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, "..", "public", "assets", "statue.glb"))
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 96
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1000, 1300
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
w = bpy.data.worlds.new("w")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.32, 0.3, 0.29, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
sc.world = w


def light(name, loc, energy, size):
    d = bpy.data.lights.new(name, "AREA")
    d.energy, d.size = energy, size
    o = bpy.data.objects.new(name, d)
    sc.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


light("key", (-2.0, -3.0, 3.0), 320, 2.5)
light("fill", (2.5, -2.0, 1.6), 120, 3.0)
light("rim", (0.5, 3.0, 2.5), 160, 2.0)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam


def shot(name, target, dist, yaw, lens=50, pitch=4):
    t = Vector(target)
    a, p = math.radians(yaw), math.radians(pitch)
    cam.location = t + Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.render.filepath = os.path.join(HERE, "original", f"preview_{name}.png")
    bpy.ops.render.render(write_still=True)


shot("front", (-0.15, 0, 0.83), 3.7, 0)
shot("side", (-0.15, 0, 0.83), 3.7, 55)
shot("back", (-0.15, 0, 0.83), 3.7, 180)
shot("detail", (0.0, 0, 1.30), 1.5, -10, lens=50)
