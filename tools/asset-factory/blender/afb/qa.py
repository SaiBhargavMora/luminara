"""Quality Assurance Inspector (geometry side) and automatic repairs. Runs inside Blender.

Checks return dicts: {"name", "status": pass|warn|fail, "value", "limit", "detail"}.
Image-based checks (silhouette, exposure, variation) run outside Blender in af/imageqa.py.
"""
from __future__ import annotations

import math
import re

import bmesh
import bpy
from mathutils import Vector

NAME_RE = re.compile(r"^[a-z][a-z0-9_]*$")


def _bm(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    return bm


def _components(bm):
    seen = set()
    comps = []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack = [f]
        comp = []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen:
                        seen.add(h.index)
                        stack.append(h)
        comps.append(comp)
    return comps


def _is_closed(comp):
    for f in comp:
        for e in f.edges:
            if len(e.link_faces) != 2:
                return False
    return True


def _signed_volume(comp):
    vol = 0.0
    for f in comp:
        vs = [v.co for v in f.verts]
        for i in range(1, len(vs) - 1):
            vol += vs[0].dot(vs[i].cross(vs[i + 1])) / 6.0
    return vol


def repair(ob, log, merge_dist=0.0, open_ok_materials=()):
    """Automatic, safe repairs. Returns a list of actions taken."""
    actions = []
    bm = _bm(ob)
    slots = {i for i, m in enumerate(ob.data.materials) if m and m.name in open_ok_materials}
    # 1. weld exact duplicate vertices on solid parts (never on double-sided alpha cards)
    before = len(bm.verts)
    weld = [v for v in bm.verts if not v.link_faces or not all(f.material_index in slots for f in v.link_faces)]
    if merge_dist > 0:
        bmesh.ops.remove_doubles(bm, verts=weld, dist=merge_dist)
    welded = before - len(bm.verts)
    if welded:
        actions.append(f"welded {welded} duplicate vertices")
    # 2. delete degenerate faces / loose geometry
    bm.faces.ensure_lookup_table()
    degenerate = [f for f in bm.faces if f.calc_area() < 1e-9]
    if degenerate:
        bmesh.ops.delete(bm, geom=degenerate, context='FACES')
        actions.append(f"removed {len(degenerate)} degenerate faces")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        actions.append(f"removed {len(loose)} loose vertices")
    # 3. closed parts must face outwards: flip any inside-out solid
    bm.faces.ensure_lookup_table()
    # (consistent winding first: a closed part with some faces wound inwards renders with holes in a
    #  back-face-culled engine even though a double-sided preview hides it)
    flipped = 0
    fixed = 0
    for comp in _components(bm):
        if not _is_closed(comp):
            continue
        before = [f.normal.copy() for f in comp]
        bmesh.ops.recalc_face_normals(bm, faces=comp)
        if any(f.normal.dot(n) < 0 for f, n in zip(comp, before)):
            fixed += 1
        if _signed_volume(comp) < 0:
            bmesh.ops.reverse_faces(bm, faces=comp)
            flipped += 1
    if fixed:
        actions.append(f"made face winding consistent on {fixed} closed parts")
    if flipped:
        actions.append(f"flipped {flipped} inside-out parts")
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    for a in actions:
        log(f"  repair: {a}")
    return actions


def set_pivot_bottom_centre(ob):
    """Pivot rule: origin at the footprint centre, on the ground (min Z = 0)."""
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    off = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
    if off.length > 1e-4:
        for v in me.vertices:
            v.co -= off
        me.update()
    return off


def bounds(ob):
    me = ob.data
    if not me.vertices:
        return Vector((0, 0, 0)), Vector((0, 0, 0))
    co = [ob.matrix_world @ v.co for v in me.vertices]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
    mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    return mn, mx


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def _check(name, ok, value, limit=None, detail="", warn=False):
    return {"name": name, "status": "pass" if ok else ("warn" if warn else "fail"), "value": value,
            "limit": limit, "detail": detail}


def inspect(ob, budget: dict, expected_size: tuple | None, open_ok_materials=(), allow_open=False, skip=()):
    """Geometry, topology, UV, material, scale, pivot and naming checks."""
    checks = []
    me = ob.data
    bm = _bm(ob)
    tris = tri_count(ob)
    checks.append(_check("polygon_budget", tris <= budget.get("tris", 1e9), tris, budget.get("tris"),
                         "triangles in LOD0"))
    checks.append(_check("not_empty", tris > 0, tris))
    # topology
    mat_names = [m.name if m else None for m in me.materials]
    open_slots = {i for i, n in enumerate(mat_names) if n in open_ok_materials}
    nonman = 0
    zmin = min((v.co.z for v in bm.verts), default=0.0)
    for e in bm.edges:
        if len(e.link_faces) == 1:
            if all(f.material_index in open_slots for f in e.link_faces):
                continue
            if e.verts[0].co.z < zmin + 0.01 and e.verts[1].co.z < zmin + 0.01:
                continue  # open bottom resting on the ground: never seen, standard for game props
            nonman += 1
        elif len(e.link_faces) > 2:
            nonman += 1
    total_edges = max(1, len(bm.edges))
    frac = nonman / total_edges
    if allow_open:
        checks.append(_check("manifold_edges", True, round(frac, 4), None,
                             f"{nonman} open edges (allowed: branch joints, blades, petals are open by design)"))
    else:
        checks.append(_check("manifold_edges", frac < 0.02, round(frac, 4), 0.02,
                             f"{nonman} open/non-manifold edges on solid parts", warn=frac < 0.08))
    inside_out = 0
    closed = 0
    comps = _components(bm)
    for comp in comps:
        if _is_closed(comp):
            closed += 1
            if _signed_volume(comp) < 0:
                inside_out += 1
    checks.append(_check("normals_outward", inside_out == 0, inside_out, 0, f"{closed} closed parts checked"))
    degenerate = sum(1 for f in bm.faces if f.calc_area() < 1e-9)
    checks.append(_check("no_degenerate_faces", degenerate == 0, degenerate, 0))
    # UVs and texel density
    uv = me.uv_layers.active
    checks.append(_check("has_uvs", uv is not None, bool(uv)))
    if uv is not None:
        bad = 0
        dens = []
        for p in me.polygons:
            a3 = p.area
            if a3 < 1e-6:
                continue
            uvs = [uv.data[li].uv for li in p.loop_indices]
            a2 = 0.0
            for i in range(1, len(uvs) - 1):
                a2 += abs((uvs[i] - uvs[0]).cross(uvs[i + 1] - uvs[0])) / 2
            if a2 < 1e-12:
                bad += 1
                continue
            mat = me.materials[p.material_index]
            tile = float(mat.get("af_tile_m", 1.0)) if mat else 1.0
            dens.append(math.sqrt(a2 / a3) * tile)   # 1.0 == correct real-world scale
        zero_frac = bad / max(1, len(me.polygons))
        checks.append(_check("uv_no_collapsed_faces", zero_frac < 0.01, round(zero_frac, 4), 0.01, warn=zero_frac < 0.05))
        if dens:
            dens.sort()
            med = dens[len(dens) // 2]
            spread = dens[int(len(dens) * 0.9)] / max(1e-6, dens[int(len(dens) * 0.1)])
            checks.append(_check("texel_density_scale", 0.4 < med < 2.5, round(med, 3), "0.4..2.5",
                                 "median UV scale vs material tile size (1.0 = real-world scale)", warn=True))
            checks.append(_check("texel_density_consistency", spread < 6, round(spread, 2), 6,
                                 "p90/p10 density ratio", warn=True))
    # materials
    empty = [i for i, m in enumerate(me.materials) if m is None]
    unused = set(range(len(me.materials))) - {p.material_index for p in me.polygons}
    checks.append(_check("materials_assigned", not empty and len(me.materials) > 0, len(me.materials),
                         detail=f"{len(unused)} unused slots", warn=False))
    tex_ok = True
    tex_detail = []
    for m in me.materials:
        if not m or not m.use_nodes:
            continue
        for n in m.node_tree.nodes:
            if n.type == "TEX_IMAGE":
                if n.image is None or n.image.size[0] == 0:
                    tex_ok = False
                    tex_detail.append(f"{m.name}: missing image")
                elif max(n.image.size) > budget.get("texture_px", 2048):
                    tex_ok = False
                    tex_detail.append(f"{m.name}: {tuple(n.image.size)} too large")
    checks.append(_check("textures_present_and_sized", tex_ok, len(tex_detail), detail="; ".join(tex_detail)))
    # scale and pivot
    mn, mx = bounds(ob)
    size = mx - mn
    checks.append(_check("pivot_bottom_centre", abs(mn.z) < 0.05 and abs((mn.x + mx.x) / 2) < 0.5 and abs((mn.y + mx.y) / 2) < 0.5,
                         [round(mn.z, 3), round((mn.x + mx.x) / 2, 3), round((mn.y + mx.y) / 2, 3)],
                         detail="min z, centre x, centre y", warn=True))
    if expected_size:
        lo, hi = expected_size
        biggest = max(size)
        checks.append(_check("real_world_scale", lo <= biggest <= hi, round(biggest, 2), [lo, hi],
                             "largest dimension in metres"))
    checks.append(_check("naming_convention", bool(NAME_RE.match(ob.name)), ob.name, NAME_RE.pattern))
    bm.free()
    checks = [c for c in checks if c["name"] not in skip]
    stats = {"tris": tris, "verts": len(me.vertices), "parts": len(comps), "closed_parts": closed,
             "materials": [m.name for m in me.materials if m], "size_m": [round(s, 3) for s in size]}
    return checks, stats
