"""Preview renders for the visual inspection loop (Cycles, CPU or GPU, transparent film).

Each asset gets four views (front 3/4, side, back 3/4, top-down) plus a LOD comparison view.
The alpha channel is the silhouette mask used by af/imageqa.py.
"""
from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

VIEWS = {
    "front34": (-35, 18),   # azimuth (deg from -Y towards +X), elevation (deg)
    "side": (90, 10),
    "back34": (150, 22),
    "top": (-20, 72),
}


def setup_scene(res=384, samples=16, device="CPU"):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = device
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    sc.cycles.max_bounces = 4
    sc.render.resolution_x = res
    sc.render.resolution_y = res
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    # world: soft sky gradient, the game's dusk palette leans warm/teal
    w = bpy.data.worlds.new("af_world")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes.get("Background") or nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.55, 0.62, 0.72, 1)
    bg.inputs["Strength"].default_value = 0.8
    # key light (sun) + rim
    sun = bpy.data.lights.new("af_sun", "SUN")
    sun.energy = 3.2
    sun.angle = math.radians(3)
    sun.color = (1.0, 0.95, 0.86)
    so = bpy.data.objects.new("af_sun", sun)
    so.rotation_euler = (math.radians(50), 0, math.radians(-35))
    sc.collection.objects.link(so)
    rim = bpy.data.lights.new("af_rim", "SUN")
    rim.energy = 1.0
    rim.color = (0.75, 0.8, 1.0)
    ro = bpy.data.objects.new("af_rim", rim)
    ro.rotation_euler = (math.radians(60), 0, math.radians(150))
    sc.collection.objects.link(ro)
    cam = bpy.data.cameras.new("af_cam")
    cam.lens = 50
    co = bpy.data.objects.new("af_cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    return co


def ground_disc(radius):
    """A shadow-receiving ground so scale and contact read correctly in previews."""
    me = bpy.data.meshes.new("af_ground")
    n = 48
    verts = [(0, 0, -0.005)] + [(math.cos(a) * radius, math.sin(a) * radius, -0.005) for a in
                                 (i / n * math.tau for i in range(n))]
    faces = [(0, i + 1, (i + 1) % n + 1) for i in range(n)]
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new("af_ground", me)
    m = bpy.data.materials.new("af_ground_mat")
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (0.32, 0.36, 0.28, 1)
    b.inputs["Roughness"].default_value = 1
    me.materials.append(m)
    bpy.context.scene.collection.objects.link(ob)
    try:
        ob.is_shadow_catcher = True
    except Exception:
        pass
    return ob


def frame_camera(co, objs, az, el, margin=1.15):
    pts = []
    for ob in objs:
        pts += [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    centre = (mn + mx) / 2
    radius = max((p - centre).length for p in pts)
    fov = co.data.angle
    dist = radius * margin / math.sin(fov / 2)
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    co.location = centre + d * dist
    look = (centre - co.location).normalized()
    co.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    co.data.clip_end = dist * 4
    return centre, radius


def render_views(objs, out_dir: Path, prefix="view", views=None, res=384, samples=16):
    co = bpy.context.scene.camera
    files = {}
    for name, (az, el) in (views or VIEWS).items():
        frame_camera(co, objs, az, el)
        path = out_dir / f"{prefix}_{name}.png"
        bpy.context.scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
        files[name] = str(path)
    return files


def isolate(visible):
    keep = set(o.name for o in visible) | {"af_sun", "af_rim", "af_cam", "af_ground"}
    for ob in bpy.context.scene.objects:
        hide = ob.name not in keep
        ob.hide_render = hide
