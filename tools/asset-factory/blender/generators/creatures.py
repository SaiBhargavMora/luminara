"""Creature Designer + Character Designer: body plans -> skinned meshes -> rig -> clips.

A body plan is a skeleton of joints with radii. The skin is grown over it with Blender's Skin
modifier (+ subdivision), so limbs blend into the torso in one continuous surface. Wings are
membranes or feather panels stretched between finger bones. Each plan is seeded: proportions
(leg length, neck, girth, tail, head shape), appendages (antlers, horns, tusks, spines, ears,
crests) and colouring vary structurally between seeds.

Facing: the head points to -Y (Three.js +Z after export). Feet on the ground at Z = 0.
"""
from __future__ import annotations

import math
import random

import bpy
import bmesh
from mathutils import Vector

from afb.mesh import MeshBuilder, V


class Plan:
    def __init__(self):
        self.joints = {}      # name -> (pos, radius)
        self.edges = []       # (a, b)
        self.bones = []       # (name, head joint, tail joint, parent bone, region)
        self.region = {}      # joint -> region

    def j(self, name, pos, r, region="body"):
        self.joints[name] = (Vector(pos), r)
        self.region[name] = region
        return name

    def chain(self, names, parent_bone=None, region="body", bone=True):
        used = {bn[0] for bn in self.bones}
        for a, b in zip(names, names[1:]):
            self.edges.append((a, b))
            if bone:
                name = a if a not in used else f"{a}_{b}"
                used.add(name)
                self.bones.append((name, a, b, parent_bone, region))
                parent_bone = name
        return parent_bone


def skin_mesh(plan: Plan, subdiv=1):
    """Build a mesh with Blender's Skin modifier over the plan's joints; return verts, faces, region per vert."""
    names = list(plan.joints)
    idx = {n: i for i, n in enumerate(names)}
    me = bpy.data.meshes.new("skin_tmp")
    me.from_pydata([tuple(plan.joints[n][0]) for n in names], [(idx[a], idx[b]) for a, b in plan.edges], [])
    ob = bpy.data.objects.new("skin_tmp", me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("skin", "SKIN")
    mod.use_smooth_shade = True
    sk = me.skin_vertices[0].data
    for n in names:
        r = plan.joints[n][1]
        sk[idx[n]].radius = (r, r)
    root = names[0]
    sk[idx[root]].use_root = True
    sub = ob.modifiers.new("sub", "SUBSURF")
    sub.levels = subdiv
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    em = ev.to_mesh()
    verts = [v.co.copy() for v in em.vertices]
    faces = [tuple(p.vertices) for p in em.polygons]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    # region of each vertex: region of the nearest skeleton segment
    segs = [(plan.joints[a][0], plan.joints[b][0], plan.region[b] if plan.region[b] != "body" else plan.region[a]) for a, b in plan.edges]
    vreg = []
    for p in verts:
        best, reg = 1e9, "body"
        for a, b, r in segs:
            ab = b - a
            t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
            d = (p - (a + ab * t)).length
            if d < best:
                best, reg = d, r
        vreg.append(reg)
    return verts, faces, vreg


def add_skin(mb: MeshBuilder, plan: Plan, mat, colour_fn, subdiv=1):
    verts, faces, vreg = skin_mesh(plan, subdiv)
    base = len(mb.verts)
    mb.verts.extend(verts)
    region_of = {}
    for i, r in enumerate(vreg):
        region_of[base + i] = r
    for f in faces:
        idx = [base + i for i in f]
        a, b, c = (mb.verts[i] for i in idx[:3])
        nrm = (b - a).cross(c - a)
        nrm = nrm.normalized() if nrm.length > 0 else Vector((0, 0, 1))
        cen = sum((mb.verts[i] for i in idx), Vector()) / len(idx)
        mb.add_face(idx, mat, col=colour_fn(cen, nrm, vreg[f[0]]), smooth=True)
    return region_of


def membrane(mb, pts_a, pts_b, mat, col, region, region_of, thickness=0.02):
    """Two-sided skin between two point rows (wing panels)."""
    for i in range(len(pts_a) - 1):
        q = [pts_a[i], pts_a[i + 1], pts_b[i + 1], pts_b[i]]
        up = Vector((0, 0, thickness / 2))
        i1 = [mb.add_vert(p + up) for p in q]
        mb.add_face(i1, mat, col=col, smooth=True)
        i2 = [mb.add_vert(p - up) for p in reversed(q)]
        mb.add_face(i2, mat, col=col, smooth=True)
        for vi in i1 + i2:
            region_of[vi] = region


# ----------------------------------------------------------------------------- body plans

def quadruped(rng, kind):
    P = Plan()
    preset = {
        "deer": dict(h=(1.0, 1.3), bl=(1.1, 1.4), girth=0.2, neck=(0.55, 0.7), neck_up=0.75, head=0.28, snout=0.18, tail=0.15, leg_r=0.045),
        "wolf": dict(h=(0.65, 0.85), bl=(0.9, 1.15), girth=0.2, neck=(0.3, 0.4), neck_up=0.35, head=0.2, snout=0.2, tail=0.5, leg_r=0.05),
        "boar": dict(h=(0.6, 0.8), bl=(0.9, 1.2), girth=0.32, neck=(0.2, 0.28), neck_up=0.05, head=0.26, snout=0.25, tail=0.15, leg_r=0.06),
        "dragon": dict(h=(1.4, 2.2), bl=(2.4, 3.4), girth=0.55, neck=(1.4, 2.2), neck_up=0.55, head=0.42, snout=0.5, tail=3.2, leg_r=0.17),
    }[kind]
    H = rng.uniform(*preset["h"])
    BL = rng.uniform(*preset["bl"])
    g = preset["girth"] * rng.uniform(0.85, 1.15) * (H / sum(preset["h"]) * 2)
    leg = H * rng.uniform(0.55, 0.65)
    hip = P.j("pelvis", (0, BL / 2, H), g * 0.95)
    mid = P.j("spine", (0, 0, H + g * 0.1), g * 1.05)
    chest = P.j("chest", (0, -BL / 2, H + g * 0.05), g * (1.1 if kind != "boar" else 1.2))
    P.chain(["pelvis", "spine", "chest"], None, "body")
    nl = rng.uniform(*preset["neck"])
    up = preset["neck_up"] + rng.uniform(-0.1, 0.1)
    n1 = P.j("neck1", (0, -BL / 2 - nl * 0.45 * (1 - up), H + nl * 0.5 * up + g * 0.2), g * 0.6, "neck")
    n2 = P.j("neck2", (0, -BL / 2 - nl * (1 - up * 0.6), H + nl * up + g * 0.2), g * 0.45, "neck")
    hr = preset["head"] * rng.uniform(0.9, 1.1) * (H / sum(preset["h"]) * 2)
    hd = P.j("head", (0, n2 and P.joints["neck2"][0].y - hr * 0.6, P.joints["neck2"][0].z + hr * 0.3), hr * 0.75, "head")
    sn = preset["snout"] * rng.uniform(0.85, 1.2) * (H / sum(preset["h"]) * 2)
    tip = P.j("snout", (0, P.joints["head"][0].y - sn - hr * 0.3, P.joints["head"][0].z - sn * 0.35), hr * 0.32, "head")
    P.chain(["chest", "neck1", "neck2", "head", "snout"], "spine", None)
    for b in P.bones[-4:]:
        pass
    # tail
    tl = preset["tail"] * rng.uniform(0.8, 1.3) * (H / sum(preset["h"]) * 2)
    tn = 4 if tl > 1 else 2
    tail = ["pelvis"]
    for k in range(1, tn + 1):
        t = k / tn
        droop = 0.6 if kind in ("deer", "boar") else (0.25 if kind == "wolf" else 0.1)
        P.j(f"tail{k}", (0, BL / 2 + tl * t, H - tl * droop * t + (0.05 if k == 1 else 0)), max(0.02, g * 0.45 * (1 - t * 0.85)), "tail")
        tail.append(f"tail{k}")
    P.chain(tail, "pelvis", "tail")
    # legs
    for side, sx in (("l", -1), ("r", 1)):
        for end, y, root, z0 in (("f", -BL / 2 + g * 0.2, "chest", H - g * 0.2), ("h", BL / 2 - g * 0.1, "pelvis", H - g * 0.15)):
            x = sx * g * 0.55
            lr = preset["leg_r"] * (H / sum(preset["h"]) * 2) * rng.uniform(0.9, 1.15)
            back = 1 if end == "h" else -1
            names = [f"{end}{side}_top", f"{end}{side}_knee", f"{end}{side}_ankle", f"{end}{side}_foot"]
            P.j(names[0], (x, y, z0), lr * 1.8, "leg")
            P.j(names[1], (x * 1.05, y + back * 0.08 * H, z0 - leg * 0.45), lr * 1.15, "leg")
            P.j(names[2], (x * 1.05, y - back * 0.05 * H, leg * 0.18), lr * 0.8, "leg")
            P.j(names[3], (x * 1.05, y - 0.06 * H, 0.0 + lr * 0.6), lr * 0.9, "leg")
            P.edges.append((root, names[0]))
            P.chain(names, root, f"leg_{end}{side}")
    # fix bone parents/regions for neck/head chain
    P.bones = [(n, a, b, (par if par else ("spine" if n == "chest" else None)), (reg if reg else ("head" if n in ("head", "neck2") else "neck")))
               for (n, a, b, par, reg) in P.bones]
    return P, dict(height=H, body=BL, girth=g, leg=leg, neck=nl, tail=tl)


def biped(rng, kind):
    P = Plan()
    if kind == "humanoid":
        Ht = rng.uniform(1.55, 1.9)
        bulk = rng.uniform(0.85, 1.15)
        hunch = 0.0
        arm_len = 0.44
    elif kind == "troll":
        Ht = rng.uniform(2.4, 3.4)
        bulk = rng.uniform(1.6, 2.0)
        hunch = rng.uniform(0.15, 0.3)
        arm_len = 0.55
    else:  # wyvern legs (body handled separately)
        Ht = rng.uniform(1.6, 2.4)
        bulk = 1.6
        hunch = 0.5
        arm_len = 0.0
    hipz = Ht * (0.5 if kind != "troll" else 0.42)
    g = 0.11 * bulk * Ht / 1.75
    P.j("pelvis", (0, 0, hipz), g * 1.25)
    P.j("spine", (0, -hunch * 0.3 * Ht * 0.25, hipz + Ht * 0.14), g * (1.15 if kind != "troll" else 1.5))
    P.j("chest", (0, -hunch * Ht * 0.25, hipz + Ht * 0.28), g * (1.3 if kind != "troll" else 1.7))
    P.j("neck", (0, -hunch * Ht * 0.35, hipz + Ht * 0.36), g * 0.5)
    P.j("head", (0, -hunch * Ht * 0.42 - 0.02, Ht * 0.92 - hunch * Ht * 0.12), Ht * (0.075 if kind == "humanoid" else 0.065))
    P.chain(["pelvis", "spine", "chest", "neck", "head"], None, "body")
    P.region["head"] = "head"
    for side, sx in (("l", -1), ("r", 1)):
        x = sx * g * 0.8
        P.j(f"hip_{side}", (x, 0, hipz - g * 0.2), g * 0.8, "leg")
        P.j(f"knee_{side}", (x * 1.05, -0.02, hipz * 0.5), g * 0.55, "leg")
        P.j(f"ankle_{side}", (x * 1.05, 0.03, Ht * 0.05), g * 0.38, "leg")
        P.j(f"toe_{side}", (x * 1.05, -Ht * 0.08, Ht * 0.025), g * 0.35, "leg")
        P.edges.append(("pelvis", f"hip_{side}"))
        P.chain([f"hip_{side}", f"knee_{side}", f"ankle_{side}", f"toe_{side}"], "pelvis", f"leg_{side}")
        if arm_len:
            sz = P.joints["chest"][0].z + g * 0.5
            sy = P.joints["chest"][0].y
            sw = g * (2.0 if kind != "troll" else 2.3)
            L = Ht * arm_len
            P.j(f"shoulder_{side}", (sx * sw, sy, sz), g * 0.55, "arm")
            P.j(f"elbow_{side}", (sx * (sw + L * 0.12), sy + 0.02, sz - L * 0.45), g * 0.42, "arm")
            P.j(f"wrist_{side}", (sx * (sw + L * 0.18), sy - 0.06, sz - L * 0.9), g * 0.32, "arm")
            P.j(f"hand_{side}", (sx * (sw + L * 0.2), sy - 0.08, sz - L * 1.05), g * (0.38 if kind == "troll" else 0.3), "arm")
            P.edges.append(("chest", f"shoulder_{side}"))
            P.chain([f"shoulder_{side}", f"elbow_{side}", f"wrist_{side}", f"hand_{side}"], "chest", f"arm_{side}")
    return P, dict(height=Ht, bulk=round(bulk, 2), hunch=round(hunch, 2))


def spider(rng):
    P = Plan()
    S = rng.uniform(0.8, 2.5)
    z = S * 0.45
    P.j("ceph", (0, -S * 0.2, z), S * 0.22)
    P.j("abd", (0, S * 0.35, z + S * 0.05), S * rng.uniform(0.3, 0.42))
    P.chain(["ceph", "abd"], None, "body")
    P.j("fang", (0, -S * 0.45, z - S * 0.05), S * 0.06, "head")
    P.edges.append(("ceph", "fang"))
    for side, sx in (("l", -1), ("r", 1)):
        for k in range(4):
            a = (-0.9 + k * 0.6)
            dx, dy = math.cos(a) * sx, math.sin(a)
            r = S * 0.04
            base = Vector((sx * S * 0.12, -S * 0.2 + dy * S * 0.1, z))
            n = [f"leg{k}{side}_{i}" for i in range(4)]
            P.j(n[0], base, r * 1.2, "leg")
            P.j(n[1], base + Vector((dx * S * 0.45, dy * S * 0.45, S * 0.35)), r, "leg")
            P.j(n[2], base + Vector((dx * S * 0.85, dy * S * 0.85, S * 0.15)), r * 0.8, "leg")
            P.j(n[3], base + Vector((dx * S * 1.1, dy * S * 1.1, 0.02)), r * 0.4, "leg")
            P.edges.append(("ceph", n[0]))
            P.chain(n, "ceph", f"leg{k}{side}")
    return P, dict(size=round(S, 2))


def bird(rng):
    P = Plan()
    S = rng.uniform(0.25, 0.7)
    z = S * 0.5
    P.j("tailbase", (0, S * 0.3, z + S * 0.05), S * 0.12)
    P.j("body", (0, 0, z), S * 0.2)
    P.j("chest", (0, -S * 0.15, z + S * 0.03), S * 0.19)
    P.j("neck", (0, -S * 0.28, z + S * 0.22), S * 0.1, "head")
    P.j("head", (0, -S * 0.33, z + S * 0.32), S * 0.11, "head")
    P.chain(["tailbase", "body", "chest", "neck", "head"], None, "body")
    for side, sx in (("l", -1), ("r", 1)):
        P.j(f"thigh_{side}", (sx * S * 0.07, 0, z - S * 0.1), S * 0.06, "leg")
        P.j(f"foot_{side}", (sx * S * 0.07, -S * 0.02, 0.01), S * 0.02, "leg")
        P.edges.append(("body", f"thigh_{side}"))
        P.chain([f"thigh_{side}", f"foot_{side}"], "body", f"leg_{side}")
    return P, dict(size=round(S, 2))


# ----------------------------------------------------------------------------- appendages

def horn(mb, base, direction, length, r, mat, col, region, region_of, curl=0.4, segs=6):
    pts = []
    d = Vector(direction).normalized()
    p = Vector(base)
    for k in range(segs + 1):
        pts.append(p.copy())
        d = (d + Vector((0, 0.15 * curl, -0.2 * curl))).normalized()
        p = p + d * length / segs
    radii = [r * (1 - k / segs) + 0.002 for k in range(segs + 1)]
    rings = mb.tube(pts, radii, 6, mat, col=col)
    for ring in rings:
        for vi in ring:
            region_of[vi] = region


def wing(mb, root, side, span, chord, mat, col, region_of, bones, parent, feathered=False, fingers=3):
    """Arm (shoulder-elbow-wrist) + fingers; membrane or feather panels between them."""
    sx = 1 if side == "r" else -1
    sh = Vector(root)
    el = sh + Vector((sx * span * 0.32, chord * 0.1, span * 0.08))
    wr = el + Vector((sx * span * 0.28, -chord * 0.05, -span * 0.02))
    reg = f"wing_{side}"
    names = [f"wing_{side}_arm", f"wing_{side}_fore"]
    bones += [(names[0], tuple(sh), tuple(el), parent, reg), (names[1], tuple(el), tuple(wr), names[0], reg)]
    rings = mb.tube([sh, el, wr], [chord * 0.08, chord * 0.06, chord * 0.04], 6, mat, col=col)
    for ring in rings:
        for vi in ring:
            region_of[vi] = reg
    tips = []
    for f in range(fingers):
        t = f / max(1, fingers - 1)
        tip = wr + Vector((sx * span * (0.4 - 0.25 * t), chord * (0.2 + 0.9 * t), -span * 0.05 * t))
        tips.append(tip)
        bn = f"wing_{side}_f{f}"
        bones.append((bn, tuple(wr), tuple(tip), names[1], reg))
        rr = mb.tube([wr, tip], [chord * 0.03, chord * 0.008], 4, mat, col=col)
        for ring in rr:
            for vi in ring:
                region_of[vi] = reg
    body_edge = [sh + Vector((0, chord * 0.9, -0.02)), sh + Vector((0, chord * 0.2, 0))]
    edges = [wr] + tips
    # panels between consecutive fingers, and from the last finger back to the body
    panel_mat = mat if not feathered else "feather"
    for a, b in zip(edges[:-1], edges[1:]):
        rows_a = [wr.lerp(a, s / 4) for s in range(5)]
        rows_b = [wr.lerp(b, s / 4) for s in range(5)]
        # trailing edge scallop
        rows_b[-1] = rows_b[-1] + Vector((0, chord * 0.05, 0))
        membrane(mb, rows_a, rows_b, panel_mat, col, reg, region_of)
    last = edges[-1]
    inner_a = [wr.lerp(last, s / 4) for s in range(5)]
    inner_b = [el.lerp(body_edge[0], s / 4) for s in range(5)]
    membrane(mb, inner_a, inner_b, panel_mat, col, reg, region_of)
    membrane(mb, [sh, el], [sh + Vector((0, chord * 0.7, 0)), el + Vector((0, chord * 0.8, 0))], panel_mat, col, reg, region_of)


# ----------------------------------------------------------------------------- clips

def clips_for(kind, plan: Plan, winged):
    ch_walk, ch_idle, ch_fly, ch_attack = [], [], [], []
    bones = [b[0] for b in plan.bones]
    legs = [b for b in bones if b.endswith("_top") or b.startswith("hip_") or b.startswith("thigh_") or (b.startswith("leg") and b.endswith("_0"))]
    for b in legs:
        side = 0 if ("l" in b.split("_")[0][-1:] or b.endswith("_l") or "l_" in b) else math.pi
        front = 0 if (b.startswith("f") or b.startswith("hip_") or b.startswith("thigh_")) else math.pi
        off = side + (front if kind in ("deer", "wolf", "boar", "dragon") else 0)
        if b.startswith("leg"):
            k = int(b[3])
            off = (k % 2) * math.pi + (0 if b[4] == "l" else math.pi)
            ch_walk.append((b, "z", 0.35, 1, off, "rot"))
            ch_walk.append((b, "x", 0.25, 1, off + 1.2, "rot"))
            ch_idle.append((b, "x", 0.03, 1, off, "rot"))
            continue
        ch_walk.append((b, "x", 0.45, 1, off, "rot"))
        knee = next((c[0] for c in plan.bones if c[3] == b), None)
        if knee:
            ch_walk.append((knee, "x", 0.35, 1, off + 1.4, "rot"))
    for b in bones:
        if b.startswith("tail"):
            ch_walk.append((b, "z", 0.15, 1, 0, "rot"))
            digits = "".join(ch for ch in b if ch.isdigit())
            ch_idle.append((b, "z", 0.2, 1, int(digits or 1) * 0.5, "rot"))
            ch_fly.append((b, "z", 0.1, 1, 0, "rot"))
        if b.startswith("shoulder_"):
            off = 0 if b.endswith("_l") else math.pi
            ch_walk.append((b, "x", 0.4, 1, off + math.pi, "rot"))
            ch_attack.append((b, "x", 1.2, 1, 0, "rot"))
    for b in ("neck1", "neck2", "neck", "head"):
        if b in bones:
            ch_idle.append((b, "z", 0.25, 1, 0.3, "rot"))
            ch_idle.append((b, "x", 0.08, 2, 0, "rot"))
            ch_walk.append((b, "x", 0.05, 2, 0, "rot"))
            ch_attack.append((b, "x", -0.35, 1, 0, "rot"))
    root = plan.bones[0][0]
    ch_walk.append((root, "z", 0.03, 2, 0, "loc"))
    ch_idle.append((plan.bones[1][0] if len(plan.bones) > 1 else root, "x", 0.02, 1, 0, "rot"))
    out = [{"name": "idle", "seconds": 3.0, "channels": ch_idle}, {"name": "walk", "seconds": 1.0 if kind != "dragon" else 1.6, "channels": ch_walk}]
    if winged:
        for b in bones:
            if b.startswith("wing_") and (b.endswith("_arm") or b.endswith("_fore")):
                sgn = -1 if "_l_" in b else 1
                amp = 0.7 if b.endswith("_arm") else 0.35
                ch_fly.append((b, "x", amp * sgn, 1, 0 if b.endswith("_arm") else -0.6, "rot"))
                ch_idle.append((b, "x", 0.05 * sgn, 1, 0, "rot"))
        ch_fly.append((root, "z", 0.15, 1, math.pi, "loc"))
        out.append({"name": "fly", "seconds": 1.0, "channels": ch_fly})
    if ch_attack:
        out.append({"name": "attack", "seconds": 1.2, "channels": ch_attack, "loop": False})
    return out


# ----------------------------------------------------------------------------- entry

PALETTES = {
    "deer": [((0.55, 0.36, 0.22), (0.85, 0.75, 0.6)), ((0.45, 0.32, 0.24), (0.8, 0.72, 0.62)), ((0.6, 0.45, 0.3), (0.95, 0.9, 0.8))],
    "wolf": [((0.45, 0.45, 0.47), (0.85, 0.85, 0.85)), ((0.35, 0.3, 0.27), (0.75, 0.7, 0.65)), ((0.8, 0.8, 0.82), (0.95, 0.95, 0.95)), ((0.7, 0.4, 0.2), (0.95, 0.9, 0.85))],
    "boar": [((0.3, 0.24, 0.2), (0.45, 0.38, 0.32)), ((0.4, 0.32, 0.26), (0.55, 0.45, 0.38))],
    "dragon": [((0.25, 0.4, 0.32), (0.7, 0.62, 0.4)), ((0.38, 0.2, 0.45), (0.84, 0.71, 0.78)), ((0.55, 0.15, 0.1), (0.9, 0.7, 0.35)), ((0.15, 0.23, 0.31), (0.4, 0.56, 0.57))],
    "wyvern": [((0.3, 0.33, 0.25), (0.65, 0.6, 0.45)), ((0.2, 0.25, 0.35), (0.6, 0.65, 0.7))],
    "troll": [((0.42, 0.5, 0.38), (0.55, 0.6, 0.48)), ((0.45, 0.42, 0.4), (0.6, 0.57, 0.52))],
    "spider": [((0.12, 0.1, 0.1), (0.5, 0.1, 0.1)), ((0.25, 0.2, 0.15), (0.6, 0.5, 0.3)), ((0.15, 0.15, 0.25), (0.61, 0.52, 0.73))],
    "bird": [((0.1, 0.1, 0.12), (0.3, 0.3, 0.35)), ((0.55, 0.35, 0.2), (0.9, 0.75, 0.55)), ((0.25, 0.35, 0.6), (0.9, 0.85, 0.75)), ((0.8, 0.8, 0.78), (0.95, 0.95, 0.9))],
    "humanoid": [((0.85, 0.68, 0.55), None), ((0.6, 0.45, 0.33), None), ((0.42, 0.3, 0.22), None), ((0.93, 0.8, 0.7), None)],
}


def creature(seed, kind="deer", params=None):
    rng = random.Random(seed)
    mb = MeshBuilder(f"{kind}_{seed}")
    winged = kind in ("dragon", "wyvern", "bird")
    if kind in ("deer", "wolf", "boar", "dragon"):
        plan, meta = quadruped(rng, kind)
    elif kind in ("humanoid", "troll"):
        plan, meta = biped(rng, kind)
    elif kind == "wyvern":
        plan, meta = biped(rng, "wyvern")
        # long neck, head and tail on the hunched biped
        c = plan.joints["chest"][0]
        plan.edges = [e for e in plan.edges if e != ("neck", "head")]
        plan.bones = [bn for bn in plan.bones if bn[0] != "neck"]
        plan.j("neck2", c + Vector((0, -0.9, 0.7)), 0.16, "neck")
        plan.j("head", c + Vector((0, -1.25, 0.85)), 0.22, "head")
        plan.j("snout", c + Vector((0, -1.65, 0.75)), 0.1, "head")
        plan.chain(["neck", "neck2", "head", "snout"], "chest", "neck")
        p = plan.joints["pelvis"][0]
        for k in range(1, 5):
            plan.j(f"tail{k}", p + Vector((0, 0.6 * k, 0.1 - 0.12 * k)), 0.22 * (1 - k / 5) + 0.03, "tail")
        plan.chain(["pelvis"] + [f"tail{k}" for k in range(1, 5)], "pelvis", "tail")
    elif kind == "spider":
        plan, meta = spider(rng)
    elif kind == "bird":
        plan, meta = bird(rng)
    else:
        raise ValueError(kind)

    pal = rng.choice(PALETTES[kind])
    top, belly = pal
    stripes = rng.random() < 0.3 and kind in ("wolf", "dragon", "spider", "wyvern")
    noise_ph = rng.uniform(0, 10)
    H = max(j[0].z for j in plan.joints.values())

    def colour(c, n, reg):
        if kind == "humanoid":
            z = c.z / H
            skin = top
            shirt = rng_shirt
            if reg == "head":
                if z > 0.95 or (n.y > 0.3 and z > 0.9):
                    return (*hair, 1)
                return (*skin, 1)
            if reg.startswith("arm"):
                return (*(skin if c.z < H * 0.48 else shirt), 1)
            if z < 0.07:
                return (*boots, 1)
            if z < 0.48:
                return (*trousers, 1)
            if z < 0.53:
                return (*belt, 1)
            return (*shirt, 1)
        k = max(0.0, min(1.0, (-n.z + 0.2) * 1.4)) if belly else 0.0
        col = [top[i] * (1 - k) + (belly[i] if belly else top[i]) * k for i in range(3)]
        if stripes and reg in ("body", "tail"):
            if math.sin(c.y * 9 + noise_ph) > 0.6 and n.z > -0.2:
                col = [x * 0.55 for x in col]
        if reg in ("leg", "head") and kind == "deer" and c.z < H * 0.15:
            col = [x * 0.6 for x in col]
        return (*col, 1)

    if kind == "humanoid":
        rng_shirt = rng.choice([(0.61, 0.52, 0.73), (0.4, 0.56, 0.57), (0.66, 0.74, 0.54), (0.65, 0.3, 0.25), (0.85, 0.75, 0.55), (0.15, 0.23, 0.31)])
        trousers = rng.choice([(0.35, 0.28, 0.2), (0.25, 0.25, 0.3), (0.45, 0.4, 0.3)])
        boots = (0.22, 0.15, 0.1)
        belt = (0.3, 0.2, 0.12)
        hair = rng.choice([(0.15, 0.1, 0.07), (0.45, 0.3, 0.15), (0.8, 0.65, 0.4), (0.6, 0.6, 0.6), (0.5, 0.2, 0.1)])

    body_mat = {"deer": "fur", "wolf": "fur", "boar": "fur", "dragon": "scales", "wyvern": "scales", "troll": "skin",
                "spider": "skin", "bird": "feathers", "humanoid": "fabric"}[kind]
    region_of = add_skin(mb, plan, "body", colour, subdiv=2 if (params or {}).get("detail", 1.0) >= 0.85 else 1)
    if kind in ("humanoid", "troll"):
        # skin caps are small at chain ends: give bipeds a proper skull and hands
        hp, hrr = plan.joints["head"]
        b0 = len(mb.verts)
        mb.blob(hp + Vector((0, -hrr * 0.1, 0)), hrr * 1.35, "body", subdiv=3, scale=(0.9, 1.0, 1.12), col=(*top, 1))
        hair_col = (*hair, 1) if kind == "humanoid" else (*[x * 0.8 for x in top], 1)
        mb.blob(hp + Vector((0, hrr * 0.15, hrr * 0.35)), hrr * 1.3, "body", subdiv=3, scale=(0.95, 0.95, 0.8), col=hair_col)
        for vi in range(b0, len(mb.verts)):
            region_of[vi] = "head"
        for side in ("l", "r"):
            if f"hand_{side}" in plan.joints:
                b0 = len(mb.verts)
                hp2, r2 = plan.joints[f"hand_{side}"]
                mb.blob(hp2, r2 * 1.3, "body", subdiv=2, scale=(0.8, 1.0, 1.3), col=(*top, 1))
                for vi in range(b0, len(mb.verts)):
                    region_of[vi] = "arm"

    # appendages
    bones = [(n, tuple(plan.joints[a][0]), tuple(plan.joints[b][0]), par, reg) for (n, a, b, par, reg) in plan.bones]
    head, hr = plan.joints.get("head") or plan.joints["ceph"]
    eye_col = (0.05, 0.04, 0.03, 1) if kind not in ("dragon", "wyvern", "spider") else rng.choice([(0.9, 0.7, 0.1, 1), (0.6, 0.9, 1.0, 1)])
    for sx in (-1, 1):
        snout = plan.joints.get("snout", (head, 0))[0]
        if kind in ("humanoid", "troll"):
            ep = head + Vector((sx * hr * 0.45, -hr * 1.3, hr * 0.15))
        else:
            ep = head.lerp(snout, 0.25) + Vector((sx * hr * 0.75, -hr * 0.2, hr * 0.35))
        if kind == "spider":
            ep = plan.joints["ceph"][0] + Vector((sx * 0.06, -plan.joints["ceph"][1] * 0.9, plan.joints["ceph"][1] * 0.5))
        b0 = len(mb.verts)
        mb.blob(ep, max(0.008, hr * 0.14), "eye", subdiv=1, col=eye_col)
        for vi in range(b0, len(mb.verts)):
            region_of[vi] = "head"
        if kind == "deer" and rng.random() < 0.7:
            # antlers: branching tines
            base = head + Vector((sx * hr * 0.4, hr * 0.2, hr * 0.7))
            d = Vector((sx * 0.5, 0.3, 1))
            L = rng.uniform(0.35, 0.6)
            horn(mb, base, d, L, 0.02, "horn", (0.85, 0.78, 0.65, 1), "head", region_of, curl=0.2)
            for t in range(rng.randint(2, 4)):
                bp = base + d.normalized() * L * (0.3 + 0.2 * t)
                horn(mb, bp, Vector((sx * 0.2, -0.6, 0.8)), L * 0.35, 0.012, "horn", (0.85, 0.78, 0.65, 1), "head", region_of, curl=0.1, segs=3)
        if kind in ("deer", "wolf", "boar"):
            ear = head + Vector((sx * hr * 0.6, hr * 0.3, hr * 0.55))
            b0 = len(mb.verts)
            mb.lathe([(hr * 0.18, 0), (hr * 0.12, hr * 0.35), (0.0, hr * (0.6 if kind != "boar" else 0.4))], 5, "body", ear,
                     col=(*top, 1))
            for vi in range(b0, len(mb.verts)):
                region_of[vi] = "head"
        if kind == "boar":
            sn = plan.joints["snout"][0]
            horn(mb, sn + Vector((sx * hr * 0.25, hr * 0.1, -hr * 0.1)), Vector((sx * 0.4, -0.3, 0.8)), hr * 0.5, hr * 0.06, "horn",
                 (0.92, 0.88, 0.78, 1), "head", region_of, curl=0.6, segs=4)
        if kind in ("dragon", "wyvern", "troll") and (kind != "troll" or rng.random() < 0.5):
            L = hr * rng.uniform(1.2, 2.5)
            horn(mb, head + Vector((sx * hr * 0.5, hr * 0.3, hr * 0.6)), Vector((sx * 0.3, 1, 0.5)), L, hr * 0.18, "horn",
                 (0.85, 0.8, 0.7, 1), "head", region_of, curl=rng.uniform(0.2, 0.8))
    if kind in ("dragon", "wyvern"):
        # dorsal spines along the back and tail
        spine_pts = [plan.joints[n][0] + Vector((0, 0, plan.joints[n][1] * 0.9)) for n in ("neck2", "neck1", "chest", "spine", "pelvis") if n in plan.joints]
        spine_pts += [plan.joints[n][0] + Vector((0, 0, plan.joints[n][1] * 0.9)) for n in sorted(plan.joints) if n.startswith("tail")]
        for a, b in zip(spine_pts, spine_pts[1:]):
            for s in range(3):
                p = a.lerp(b, s / 3)
                b0 = len(mb.verts)
                mb.lathe([(0.05 * H / 2, 0), (0.0, 0.18 * H / 2)], 4, "horn", p, col=(0.8, 0.75, 0.6, 1), smooth=False)
                for vi in range(b0, len(mb.verts)):
                    region_of[vi] = "body"
    if winged and kind != "bird":
        root_j = plan.joints["chest"][0]
        span = H * (1.6 if kind == "dragon" else 1.4) * rng.uniform(0.9, 1.2)
        chord = span * 0.55
        wcol = (*[x * 0.85 for x in top], 1)
        for side in ("l", "r"):
            sx = 1 if side == "r" else -1
            wing(mb, root_j + Vector((sx * plan.joints["chest"][1] * 0.6, 0.1, plan.joints["chest"][1] * 0.6)), side, span, chord,
                 "membrane", wcol, region_of, bones, "chest", fingers=rng.randint(3, 4))
    if kind == "bird":
        c = plan.joints["chest"][0]
        S = meta["size"]
        for side in ("l", "r"):
            sx = 1 if side == "r" else -1
            wing(mb, c + Vector((sx * S * 0.12, 0, S * 0.08)), side, S * 1.6, S * 0.45, "feather", (*top, 1), region_of, bones, "chest",
                 feathered=True, fingers=4)
        sn = plan.joints["head"][0]
        b0 = len(mb.verts)
        mb.tube([sn + Vector((0, -S * 0.05, 0)), sn + Vector((0, -S * 0.18, -S * 0.02))], [S * 0.035, S * 0.004], 6, "horn", col=(0.85, 0.65, 0.2, 1))
        for vi in range(b0, len(mb.verts)):
            region_of[vi] = "head"
        tb = plan.joints["tailbase"][0]
        membrane(mb, [tb, tb + Vector((0, S * 0.4, 0.02))], [tb + Vector((0.05, 0, 0)), tb + Vector((S * 0.12, S * 0.45, 0.02))], "feather", (*top, 1), "body", region_of)
        membrane(mb, [tb + Vector((-S * 0.12, S * 0.45, 0.02)), tb + Vector((-0.05, 0, 0))][::-1], [tb + Vector((0, S * 0.4, 0.02)), tb][::-1], "feather", (*top, 1), "body", region_of)

    mats = {"body": body_mat if body_mat != "fabric" else "fabric_linen", "eye": "glass", "horn": "skin", "membrane": "skin",
            "feather": "feathers"}
    if kind == "humanoid":
        mats["body"] = "fabric_linen"
    # region per vertex for weight restriction: bones of the same region family
    vert_region = {}
    for vi, reg in region_of.items():
        vert_region[vi] = reg
    rig = {"bones": [{"name": n, "head": list(h), "tail": list(t), "parent": par, "region": reg} for (n, h, t, par, reg) in bones],
           "clips": clips_for(kind, plan, winged), "vert_region": _region_map(vert_region, bones)}
    xs = [v.x for v in mb.verts]
    ys = [v.y for v in mb.verts]
    zs = [v.z for v in mb.verts]
    mb.collision.append({"type": "capsule", "center": [0, (max(ys) + min(ys)) / 2, (max(zs) + min(zs)) / 2],
                         "size": [max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)]})
    meta = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in meta.items()}
    meta.update({"kind": kind, "palette": [list(top), list(belly) if belly else None], "winged": winged})
    return {"mesh": mb, "materials": mats, "meta": meta, "rig": rig}


def _region_map(vreg, bones):
    """Map generator regions to the bone regions they may be weighted to."""
    bone_regions = {b[4] for b in bones}
    out = {}
    for vi, reg in vreg.items():
        if reg in ("leg", "arm"):
            # a hand hanging beside the thigh must never follow the leg: same limb type only
            out[vi] = [r for r in bone_regions if r and r.startswith(reg)] + ["body"]
        elif reg and reg.startswith("wing"):
            out[vi] = [reg, "body", None]
        elif reg in ("head", "neck"):
            out[vi] = ["head", "neck", "body", None]
        elif reg == "tail":
            out[vi] = ["tail", "body", None]
        else:
            out[vi] = None
    return out
