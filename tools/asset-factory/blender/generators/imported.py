"""Repair pipeline for external meshes (image-to-3D reconstructions, scans, kitbash).

Steps: import -> orient/scale to target size -> merge by distance -> drop small floating islands
-> voxel remesh (watertight, even topology) -> decimate to budget -> smooth shading -> transfer the
reconstruction's vertex colours onto the remeshed surface -> hand back as a MeshBuilder so the
normal factory steps (UVs, materials, LODs, previews, export) apply.
"""
from __future__ import annotations

import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from afb.mesh import MeshBuilder


def _import(path: Path):
    before = set(bpy.data.objects)
    ext = path.suffix.lower()
    if ext == ".obj":
        bpy.ops.wm.obj_import(filepath=str(path))
    elif ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=str(path))
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=str(path))
    else:
        raise ValueError(f"unsupported mesh format {ext}")
    objs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if not objs:
        raise RuntimeError("no mesh imported")
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


def repair(seed, kind="img2mesh", params=None):
    p = params or {}
    src = _import(Path(p["path"]))
    me = src.data
    # scale to target size, base on the ground, centred
    co = [v.co for v in me.vertices]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
    mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    s = p.get("target_size", 1.5) / max(mx - mn)
    for v in me.vertices:
        v.co = (v.co - Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))) * s
    # bvh of the cleaned source for colour lookup
    bm = bmesh.new()
    bm.from_mesh(me)  # colour attributes come along as bmesh layers and survive the clean-up below
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    # remove floating islands smaller than 2 % of faces
    bm.faces.ensure_lookup_table()
    seen, islands = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, comp = [f], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        islands.append(comp)
    total = len(bm.faces)
    small = [f for comp in islands if len(comp) < total * 0.02 for f in comp]
    if small and len(islands) > 1:
        bmesh.ops.delete(bm, geom=small, context="FACES")
    bm.to_mesh(me)
    bvh = BVHTree.FromBMesh(bm)
    bm_src = bm
    # watertight remesh + decimate to budget
    vox = src.modifiers.new("vox", "REMESH")
    vox.mode = "VOXEL"
    vox.voxel_size = p.get("voxel", 0.02) * p.get("target_size", 1.5)
    vox.use_smooth_shade = True
    with bpy.context.temp_override(object=src, active_object=src):
        bpy.ops.object.modifier_apply(modifier=vox.name)
    tris = sum(len(f.vertices) - 2 for f in src.data.polygons)
    target = p.get("tris", 8000)
    if tris > target:
        dec = src.modifiers.new("dec", "DECIMATE")
        dec.ratio = target / tris
        with bpy.context.temp_override(object=src, active_object=src):
            bpy.ops.object.modifier_apply(modifier=dec.name)
    mb = MeshBuilder("img2mesh")
    me2 = src.data
    mb.verts = [v.co.copy() for v in me2.vertices]
    # colour per face from the nearest face of the cleaned reconstruction
    vlay = bm_src.verts.layers.float_color.active or bm_src.verts.layers.color.active
    llay = bm_src.loops.layers.float_color.active or bm_src.loops.layers.color.active
    bm_src.faces.ensure_lookup_table()
    for poly in me2.polygons:
        c = (0.8, 0.8, 0.8, 1)
        loc, nrm, idx, dist = bvh.find_nearest(poly.center)
        if idx is not None and (vlay or llay):
            f = bm_src.faces[idx]
            cs = [tuple(l[llay]) for l in f.loops] if llay else [tuple(v[vlay]) for v in f.verts]
            c = tuple(sum(x[i] for x in cs) / len(cs) for i in range(3)) + (1,)
        mb.add_face(list(poly.vertices), "surface", col=c, smooth=True)
    bpy.data.objects.remove(src)
    mats = {"surface": p.get("material", "skin")}
    meta = {"source": str(p["path"]), "method": "triposr+voxel_remesh+decimate", "production_ready": False}
    return mb, mats, meta
