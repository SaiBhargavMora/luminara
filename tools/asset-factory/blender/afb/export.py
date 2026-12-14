"""Asset Optimisation Engineer (Blender side): LOD chain, collision data and GLB export."""
from __future__ import annotations

import json
import random
from pathlib import Path

import bmesh
from mathutils import Vector
import bpy


def _cull_small_parts(me, min_size):
    """Hard-surface LOD: drop whole parts (shutters, hinges, mullions) smaller than min_size metres,
    then merge coplanar faces. Never punches holes in the shell, unlike collapse decimation."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    seen = set()
    doomed = []
    for f in bm.faces:
        if f.index in seen:
            continue
        comp, stack = [], [f]
        seen.add(f.index)
        while stack:
            g = stack.pop()
            comp.append(g)
            for v in g.verts:
                for h in v.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        co = [v.co for g in comp for v in g.verts]
        dx = max(c.x for c in co) - min(c.x for c in co)
        dy = max(c.y for c in co) - min(c.y for c in co)
        dz = max(c.z for c in co) - min(c.z for c in co)
        if max(dx, dy, dz) < min_size:
            doomed += comp
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges,
                             delimit={'MATERIAL', 'NORMAL'})
    bm.to_mesh(me)
    bm.free()


def make_lod(ob, ratio, name, alpha_slots=(), seed=0, mode="decimate", cull_size=None):
    """Duplicate and simplify. mode 'cull' (architecture, props): remove small parts + planar merge.
    mode 'decimate' (organic): collapse decimation. Alpha cards are thinned out randomly."""
    me = ob.data.copy()
    lod = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(lod)
    lod.matrix_world = ob.matrix_world.copy()
    if mode == "cull":
        _cull_small_parts(me, cull_size if cull_size is not None else (1 - ratio) * 1.2)
        ratio = 1.0
    if alpha_slots:
        bm = bmesh.new()
        bm.from_mesh(me)
        rng = random.Random(seed)
        keep_p = max(0.15, ratio ** 0.7)
        doomed = [f for f in bm.faces if f.material_index in alpha_slots and rng.random() > keep_p]
        if doomed:
            bmesh.ops.delete(bm, geom=doomed, context='FACES')
            loose = [v for v in bm.verts if not v.link_faces]
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
            # grow the surviving cards so the foliage keeps its coverage (standard billboard-thinning trick)
            grow = min(1.45, keep_p ** -0.5)
            seen = set()
            for f in bm.faces:
                if f.material_index not in alpha_slots or f in seen:
                    continue
                island, stack = [], [f]
                seen.add(f)
                while stack:
                    g = stack.pop()
                    island.append(g)
                    for v in g.verts:
                        for h in v.link_faces:
                            if h.material_index in alpha_slots and h not in seen:
                                seen.add(h)
                                stack.append(h)
                verts = {v for g in island for v in g.verts}
                c = sum((v.co for v in verts), Vector()) / len(verts)
                for v in verts:
                    v.co = c + (v.co - c) * grow
        bm.to_mesh(me)
        bm.free()
    if ratio < 0.999:
        mod = lod.modifiers.new("decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        if alpha_slots:
            # protect cards: decimating a quad card destroys it, so only collapse solid faces
            vg = lod.vertex_groups.new(name="solid")
            solid = {v for p in me.polygons if p.material_index not in alpha_slots for v in p.vertices}
            vg.add(list(solid), 1.0, "REPLACE")
            mod.vertex_group = "solid"
        bpy.context.view_layer.objects.active = lod
        with bpy.context.temp_override(object=lod, active_object=lod):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    me.validate()
    return lod


def export_glb(root_objs, path: Path, extras: dict, animations=False, embed_textures=False):
    """Export the given objects (and their children) under one root empty carrying extras."""
    for ob in bpy.context.scene.objects:
        ob.select_set(False)
    root = bpy.data.objects.new(extras.get("id", "asset"), None)
    bpy.context.scene.collection.objects.link(root)
    for ob in root_objs:
        if ob.parent is None:
            ob.parent = root
    root["luminara"] = json.dumps(extras)
    sel = [root] + list(root.children_recursive)
    for ob in sel:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = root
    path.parent.mkdir(parents=True, exist_ok=True)
    kw = dict(filepath=str(path), export_format="GLB", use_selection=True, export_extras=True,
              export_yup=True, export_apply=True, export_vertex_color="ACTIVE", export_attributes=True,
              export_image_format="WEBP" if embed_textures else "NONE", export_image_quality=88, export_tangents=False,
              export_animations=animations, export_skins=animations, export_lights=False, export_cameras=False)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError:
        kw.pop("export_image_quality", None)
        bpy.ops.export_scene.gltf(**kw)
    for ob in root_objs:
        ob.parent = None
    bpy.data.objects.remove(root)
    return path
