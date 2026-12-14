"""Environment Artist: landscape props, water features and terrain pieces."""
from __future__ import annotations

import math
import random

from mathutils import Matrix, Vector

from afb.mesh import MeshBuilder, V, jitter_col
from generators import nature
from generators.nature import Noise3, _bent_path


def _heightfield(mb, size, res, hfn, mat_fn, col_fn=None, uv_tile=None):
    """Grid surface z = hfn(x, y); per-face material from mat_fn(x, y, z, normal_z)."""
    n = res
    idx = {}
    for j in range(n + 1):
        for i in range(n + 1):
            x = -size / 2 + size * i / n
            y = -size / 2 + size * j / n
            idx[(i, j)] = mb.add_vert(V(x, y, hfn(x, y)))
    for j in range(n):
        for i in range(n):
            q = [idx[(i, j)], idx[(i + 1, j)], idx[(i + 1, j + 1)], idx[(i, j + 1)]]
            a, b, c = (mb.verts[k] for k in q[:3])
            nz = (b - a).cross(c - a).normalized().z
            cen = sum((mb.verts[k] for k in q), Vector()) / 4
            m = mat_fn(cen.x, cen.y, cen.z, nz)
            mb.add_face(q, m, col=col_fn(cen.x, cen.y, cen.z) if col_fn else None, smooth=True)


def fence(rng, mb, p):
    L = p.get("length", rng.uniform(4, 9))
    style = rng.choice(["split_rail", "picket", "wattle", "post_and_wire"])
    n = max(2, int(L / rng.uniform(1.6, 2.4)))
    posts = []
    for k in range(n + 1):
        x = -L / 2 + L * k / n
        tilt = Vector((rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), 1)).normalized()
        h = rng.uniform(1.0, 1.25) if style != "picket" else 1.0
        base = V(x, 0, -0.2)
        top = base + tilt * (h + 0.2)
        posts.append((base, top))
        if style == "split_rail":
            mb.tube([base, top], [0.07, 0.06], 6, "wood", sway=[0, 0])
        else:
            mb.beam(base, top, 0.09, 0.09, "wood")
    for k in range(n):
        (b0, t0), (b1, t1) = posts[k], posts[k + 1]
        if style == "split_rail":
            for f in (0.45, 0.85):
                a = b0.lerp(t0, f)
                b = b1.lerp(t1, f)
                sag = V(0, 0, -rng.uniform(0.0, 0.05))
                mb.tube([a, (a + b) / 2 + sag, b], [0.045, 0.05, 0.045], 5, "wood")
        elif style == "picket":
            for f in (0.3, 0.75):
                mb.beam(b0.lerp(t0, f), b1.lerp(t1, f), 0.03, 0.07, "wood")
            m = int((b1 - b0).length / 0.14)
            for i in range(m):
                x = b0.x + (b1.x - b0.x) * (i + 0.5) / m
                h = rng.uniform(0.85, 0.95)
                mb.box((x - 0.035, -0.04, 0), (x + 0.035, -0.02, h), "wood", col=jitter_col(rng, (0.93, 0.92, 0.88), 0.05))
                mb.prism([(-0.035, 0), (0.035, 0), (0, 0.06)], 0.02, "wood", Matrix(((1, 0, 0, x), (0, 0, -1, -0.02), (0, 1, 0, h), (0, 0, 0, 1))))
        elif style == "wattle":
            m = int((b1 - b0).length / 0.25)
            for i in range(1, m):
                x = b0.x + (b1.x - b0.x) * i / m
                mb.tube([V(x, 0, -0.1), V(x, 0, 0.95)], [0.018, 0.015], 4, "wood")
            for r in range(12):
                z = 0.08 + r * 0.075
                pts = [V(b0.x + (b1.x - b0.x) * t / 10, 0.025 * math.sin(t * math.pi * 1.0 + r), z) for t in range(11)]
                mb.tube(pts, [0.016] * 11, 4, "wood")
        else:
            for f in (0.35, 0.6, 0.85):
                a = b0.lerp(t0, f)
                b = b1.lerp(t1, f)
                mb.tube([a, (a + b) / 2 - V(0, 0, 0.04), b], [0.006] * 3, 3, "wire")
    return {"wood": rng.choice(["aged_wood", "light_wood", "bark_oak"]), "wire": "metal"}, {"style": style, "length": round(L, 2)}


def well(rng, mb, p):
    R = rng.uniform(0.75, 1.1)
    H = rng.uniform(0.75, 0.95)
    t = 0.25
    from afb.walls import grid_wall, ring_map, lines
    circ = math.tau * R
    xs = [circ * k / 20 for k in range(21)]
    ys = [0, H * 0.33, H * 0.66, H]
    grid_wall(mb, xs, ys, lambda i, j: True, lambda i, j: "stone", ring_map(V(0, 0, -0.1), R, t, circ), wrap=True)
    mb.lathe([(R + 0.05, H - 0.1), (R + 0.05, H), (R - t - 0.05, H), (R - t - 0.05, H - 0.1), (R + 0.05, H - 0.1)], 20, "cap")
    mb.lathe([(R - t, 0.0), (0.0, 0.0)], 20, "water", V(0, 0, H * 0.2), cap_bottom=False, cap_top=False)
    roof = rng.random() < 0.75
    if roof:
        for sx in (-1, 1):
            mb.box((sx * (R - 0.05) - 0.07, -0.07, H - 0.1), (sx * (R - 0.05) + 0.07, 0.07, H + 1.6), "wood")
        mb.tube([V(-R, 0, H + 1.1), V(R + 0.25, 0, H + 1.1)], [0.06, 0.06], 8, "wood")
        mb.beam(V(R + 0.25, 0, H + 1.1), V(R + 0.25, -0.3, H + 1.1), 0.04, 0.04, "iron")
        mb.beam(V(R + 0.25, -0.3, H + 1.1), V(R + 0.25, -0.3, H + 0.85), 0.04, 0.04, "iron")
        from generators.architecture import gable_roof
        mats = {k: k for k in ("roof", "soffit", "ridge", "gable", "frame")}
        gable_roof(mb, -R - 0.15, R + 0.15, -0.8, 0.8, H + 1.55, rng.uniform(35, 45), 0.2, 0.08, mats, "x", False)
        mb.tube([V(0, 0, H + 1.1), V(0, 0, H + 0.4)], [0.005, 0.005], 3, "iron")
        mb.lathe([(0.12, 0), (0.15, 0.22), (0.14, 0.24)], 10, "bucket", V(0, 0, H + 0.2), cap_top=False)
    return {"stone": "stone", "cap": "stone_block", "water": "water", "wood": "timber", "iron": "metal", "bucket": "aged_wood",
            "roof": rng.choice(["roof_shingle", "thatch", "roof_tiles"]), "soffit": "timber", "ridge": "timber", "gable": "timber",
            "frame": "timber"}, {"radius": round(R, 2), "roof": roof}


def market_stall(rng, mb, p):
    W = rng.uniform(2.0, 3.2)
    D = rng.uniform(1.2, 1.7)
    H = rng.uniform(2.1, 2.5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.box((sx * W / 2 - 0.05, sy * D / 2 - 0.05, 0), (sx * W / 2 + 0.05, sy * D / 2 + 0.05, H - (0.3 if sy > 0 else 0)), "wood")
    mb.box((-W / 2, -D / 2 - 0.05, 0.85), (W / 2, -D / 2 + 0.6, 0.92), "wood")
    mb.box((-W / 2, -D / 2 - 0.02, 0.1), (W / 2, -D / 2 + 0.02, 0.85), "wood")
    # canopy: two pitched cloth panels with sag and scalloped front
    m = Matrix.Translation(V(0, 0, H - 0.15)) @ Matrix.Rotation(-0.2, 4, 'X')
    mb.box((-W / 2 - 0.15, -D / 2 - 0.4, -0.02), (W / 2 + 0.15, D / 2 + 0.2, 0.02), "cloth", matrix=m)
    n = int(W / 0.35)
    for k in range(n):
        x = -W / 2 - 0.1 + (W + 0.2) * (k + 0.5) / n
        mb.obox(V(x, -D / 2 - 0.37, H - 0.15 - (-D / 2 - 0.4) * math.sin(-0.2) - 0.12), ((W + 0.2) / n * 0.92, 0.02, 0.25), 0, "cloth")
    goods = rng.choice(["produce", "pottery", "cloth", "bread"])
    for k in range(rng.randint(4, 9)):
        x = rng.uniform(-W / 2 + 0.2, W / 2 - 0.2)
        y = rng.uniform(-D / 2 + 0.05, -D / 2 + 0.5)
        if goods == "produce":
            mb.box((x - 0.18, y - 0.12, 0.92), (x + 0.18, y + 0.12, 1.0), "wood")
            col = rng.choice([(0.85, 0.2, 0.15, 1), (0.9, 0.65, 0.2, 1), (0.45, 0.7, 0.25, 1), (0.55, 0.3, 0.6, 1)])
            for f in range(6):
                mb.blob(V(x + rng.uniform(-0.13, 0.13), y + rng.uniform(-0.08, 0.08), 1.03), 0.04, "goods", subdiv=1, col=col)
        elif goods == "pottery":
            r = rng.uniform(0.06, 0.12)
            h = rng.uniform(0.15, 0.3)
            mb.lathe([(r * 0.6, 0), (r, h * 0.4), (r * 0.5, h * 0.85), (r * 0.6, h)], 10, "goods", V(x, y, 0.92),
                     col=rng.choice([(0.75, 0.45, 0.3, 1), (0.6, 0.55, 0.5, 1), (0.4, 0.56, 0.57, 1)]))
        elif goods == "cloth":
            mb.box((x - 0.2, y - 0.15, 0.92), (x + 0.2, y + 0.15, 0.92 + rng.uniform(0.05, 0.2)), "goods",
                   col=rng.choice([(0.6, 0.52, 0.73, 1), (0.84, 0.71, 0.78, 1), (0.4, 0.56, 0.57, 1), (0.9, 0.79, 0.57, 1)]))
        else:
            mb.blob(V(x, y, 0.97), 0.1, "goods", subdiv=2, scale=(1.4, 0.8, 0.55), col=(0.85, 0.6, 0.3, 1))
    gm = {"produce": "skin", "pottery": "skin", "cloth": "fabric_linen", "bread": "skin"}[goods]
    return {"wood": rng.choice(["aged_wood", "light_wood"]), "cloth": rng.choice(["fabric_red", "fabric_violet", "fabric_linen"]),
            "goods": gm}, {"goods": goods, "width": round(W, 2)}


def woodpile(rng, mb, p):
    L = rng.uniform(1.2, 2.5)
    rows = rng.randint(3, 6)
    r = rng.uniform(0.07, 0.11)
    depth = rng.uniform(0.4, 0.6)
    for row in range(rows):
        n = int(L / (2 * r)) - row % 2
        for k in range(n):
            x = -L / 2 + r + k * 2 * r + (row % 2) * r + rng.uniform(-0.01, 0.01)
            z = r + row * r * 1.75
            rr = r * rng.uniform(0.8, 1.1)
            y0 = -depth / 2 + rng.uniform(-0.05, 0.05)
            pts = [V(x, y0, z), V(x, y0 + depth, z)]
            mb.tube(pts, [rr, rr], 7, "bark", cap_start=False, cap_end=False, twist=rng.uniform(0, 1))
            for end, nr in ((pts[0], -1), (pts[1], 1)):
                ring = [end + V(math.cos(a / 7 * math.tau) * rr, 0, math.sin(a / 7 * math.tau) * rr) for a in range(7)]
                if nr < 0:
                    ring.reverse()
                mb.add_face([mb.add_vert(q) for q in ring], "endgrain")
    if rng.random() < 0.5:
        mb.box((-L / 2 - 0.1, -depth / 2 - 0.1, -0.02), (L / 2 + 0.1, depth / 2 + 0.1, 0.02), "endgrain")
    return {"bark": rng.choice(["bark_oak", "bark_birch", "bark_pine"]), "endgrain": "light_wood"}, {"rows": rows}


def haystack(rng, mb, p):
    if rng.random() < 0.5:
        R = rng.uniform(1.0, 1.7)
        H = rng.uniform(1.8, 2.8)
        noise = Noise3(rng.randrange(1000))
        mb.lathe([(R * 0.9, 0), (R, H * 0.2), (R * 0.95, H * 0.5), (R * 0.6, H * 0.8), (R * 0.2, H * 0.97), (0.0, H)], 20, "hay",
                 wobble=lambda t, z: 0.9 + 0.2 * noise.noise(math.cos(t) * 2, math.sin(t) * 2, z * 2))
        mb.tube([V(0, 0, H * 0.7), V(0, 0, H + 0.4)], [0.04, 0.03], 5, "pole")
        return {"hay": "thatch", "pole": "aged_wood"}, {"style": "stack"}
    n = rng.randint(2, 6)
    for k in range(n):
        a = rng.uniform(-0.2, 0.2)
        x = (k % 3) * 1.25 - 1.2
        z = (k // 3) * 0.5
        mb.obox(V(x + rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), z + 0.25), (1.2, 0.6, 0.5), a, "hay")
        for t in (-0.3, 0.3):
            mb.obox(V(x + t, 0, z + 0.25), (0.02, 0.62, 0.52), a, "pole")
    return {"hay": "thatch", "pole": "fabric_linen"}, {"style": "bales", "bales": n}


def signpost(rng, mb, p):
    H = rng.uniform(2.0, 2.6)
    mb.tube([V(0, 0, -0.2), V(rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), H)], [0.07, 0.06], 7, "wood")
    for k in range(rng.randint(1, 4)):
        z = H - 0.25 - k * 0.3
        a = rng.uniform(0, math.tau)
        d = V(math.cos(a), math.sin(a), 0)
        L = rng.uniform(0.6, 0.9)
        c = d * (L / 2 + 0.05) + V(0, 0, z)
        yaw = math.atan2(d.y, d.x)
        mb.obox(c, (L, 0.035, 0.18), yaw, "board", col=jitter_col(rng, amount=0.08))
        tip = d * (L + 0.02) + V(0, 0, z)
        mb.obox(tip, (0.13, 0.035, 0.13), yaw, "board", roll=0, pitch=math.pi / 4)
    return {"wood": "timber", "board": "light_wood"}, {}


def lamppost(rng, mb, p):
    H = rng.uniform(2.4, 3.2)
    style = rng.choice(["iron", "wood"])
    if style == "iron":
        mb.lathe([(0.12, 0), (0.1, 0.15), (0.05, 0.3), (0.04, H), (0.06, H + 0.05)], 10, "post")
        mb.tube([V(0, 0, H - 0.2), V(0.15, 0, H + 0.05), V(0.45, 0, H)], [0.025, 0.025, 0.02], 6, "post")
        hang = V(0.45, 0, H - 0.05)
    else:
        mb.box((-0.08, -0.08, 0), (0.08, 0.08, H), "post")
        mb.beam(V(0, 0, H - 0.1), V(0.6, 0, H - 0.1), 0.08, 0.08, "post")
        mb.beam(V(0, 0, H - 0.6), V(0.4, 0, H - 0.12), 0.05, 0.05, "post")
        hang = V(0.55, 0, H - 0.15)
    mb.tube([hang, hang - V(0, 0, 0.15)], [0.006, 0.006], 3, "iron")
    c = hang - V(0, 0, 0.45)
    mb.lathe([(0.0, 0.3), (0.12, 0.28), (0.02, 0.36)], 6, "iron", c, cap_bottom=False)
    mb.lathe([(0.09, 0.02), (0.1, 0.27)], 6, "glow", c, cap_top=False)
    mb.lathe([(0.11, 0), (0.11, 0.03)], 6, "iron", c)
    return {"post": "metal" if style == "iron" else "timber", "iron": "metal",
            "glow": {"preset": "glass", "emissive": ((1.0, 0.75, 0.4), 4.0), "variant": "lantern"}}, {"style": style}


def cart(rng, mb, p):
    L = rng.uniform(1.6, 2.4)
    W = rng.uniform(1.0, 1.3)
    wr = rng.uniform(0.4, 0.55)
    z = wr + 0.05
    mb.box((-L / 2, -W / 2, z), (L / 2, W / 2, z + 0.06), "boards")
    for sy in (-1, 1):
        mb.box((-L / 2, sy * W / 2 - 0.03, z + 0.06), (L / 2, sy * W / 2 + 0.03, z + rng.uniform(0.3, 0.45)), "boards")
    mb.box((L / 2 - 0.03, -W / 2, z + 0.06), (L / 2 + 0.03, W / 2, z + 0.35), "boards")
    for sy in (-1, 1):
        y = sy * (W / 2 + 0.08)
        c = V(-L * 0.1, y, wr)
        spokes = MeshBuilder()
        spokes.lathe([(wr * 0.86, -0.045), (wr * 1.0, -0.045), (wr * 1.0, 0.045), (wr * 0.86, 0.045), (wr * 0.86, -0.045)], 20, "wheel", cap_bottom=False, cap_top=False)
        spokes.cylinder(V(0, 0, -0.07), 0.08, 0.14, 10, "wheel")
        n_spokes = rng.choice([8, 10, 12])
        for k in range(n_spokes):
            a = k / n_spokes * math.tau
            spokes.beam(V(0, 0, 0), V(math.cos(a) * wr * 0.88, math.sin(a) * wr * 0.88, 0), 0.035, 0.035, "wheel")
        mb.merge(spokes, Matrix.Translation(c) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    mb.tube([V(-L * 0.1, -W / 2 - 0.1, wr), V(-L * 0.1, W / 2 + 0.1, wr)], [0.04, 0.04], 6, "iron")
    for sy in (-1, 1):
        mb.beam(V(L / 2, sy * 0.35, z), V(L / 2 + 1.6, sy * 0.3, 0.6), 0.06, 0.06, "boards")
    if rng.random() < 0.6:
        for k in range(rng.randint(2, 6)):
            mb.blob(V(rng.uniform(-L / 2 + 0.3, L / 2 - 0.3), rng.uniform(-W / 2 + 0.3, W / 2 - 0.3), z + 0.2), 0.2, "load", subdiv=2,
                    scale=(1, 0.8, 0.8), col=rng.choice([(0.85, 0.75, 0.5, 1), (0.7, 0.6, 0.4, 1)]))
    return {"boards": rng.choice(["aged_wood", "light_wood"]), "wheel": "timber", "iron": "metal", "load": "fabric_linen"}, {"length": round(L, 2)}


def farm_plot(rng, mb, p):
    W = rng.uniform(4, 9)
    D = rng.uniform(3, 7)
    rows = int(D / 0.6)
    crop = rng.choice(["wheat", "cabbage", "carrot", "pumpkin", "lavender"])
    noise = Noise3(rng.randrange(1000))
    for r in range(rows):
        y = -D / 2 + (r + 0.5) * D / rows
        # furrow ridge as an extruded profile along x
        prof = [(-0.3, 0.0), (-0.15, 0.12), (0.15, 0.12), (0.3, 0.0)]
        m = Matrix(((0, 0, 1, -W / 2), (1, 0, 0, y), (0, 1, 0, -0.02), (0, 0, 0, 1)))
        mb.prism(prof, W, "soil", m)
        n = int(W / (0.35 if crop != "pumpkin" else 0.9))
        for k in range(n):
            x = -W / 2 + (k + 0.5) * W / n + rng.uniform(-0.05, 0.05)
            pos = V(x, y + rng.uniform(-0.04, 0.04), 0.12)
            if rng.random() < 0.08:
                continue
            if crop == "wheat":
                for s in range(5):
                    o = V(rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), 0)
                    h = rng.uniform(0.6, 0.9)
                    mb.tube([pos + o, pos + o + V(rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), h)], [0.006, 0.004], 3, "crop",
                            col=(0.95, 0.8, 0.45, 1), sway=[0, 1])
                    mb.blob(pos + o + V(0, 0, h + 0.05), 0.025, "crop", subdiv=1, scale=(1, 1, 2.5), col=(0.95, 0.8, 0.4, 1))
            elif crop in ("cabbage",):
                mb.blob(pos + V(0, 0, 0.08), 0.13, "leafy", subdiv=2, scale=(1, 1, 0.75), col=(0.65, 0.85, 0.55, 1),
                        noise=lambda d: 0.85 + 0.3 * noise.noise(d.x * 3, d.y * 3, d.z * 3))
            elif crop == "carrot":
                for s in range(4):
                    a = s / 4 * math.tau
                    mb.card(pos, V(math.cos(a), math.sin(a), 0) * 0.05, V(math.cos(a) * 0.05, math.sin(a) * 0.05, 0.22), "leaves",
                            uv_rect=(0, 0, 0.5, 0.5), col=(0.8, 1, 0.7, 1), sway=0.6)
            elif crop == "pumpkin":
                mb.blob(pos + V(0, 0, 0.12), 0.22, "leafy", subdiv=2, scale=(1, 1, 0.75), col=(0.95, 0.5, 0.15, 1),
                        noise=lambda d: 1 + 0.08 * math.cos(math.atan2(d.y, d.x) * 8))
                for s in range(3):
                    a = rng.uniform(0, math.tau)
                    mb.card(pos + V(0, 0, 0.02), V(math.cos(a), math.sin(a), 0) * 0.15, V(-math.sin(a), math.cos(a), 0.3) * 0.3, "leaves",
                            uv_rect=(0.5, 0, 1, 0.5), col=(0.8, 0.95, 0.6, 1), sway=0.3)
            else:
                for s in range(6):
                    o = V(rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0)
                    tip = pos + o + V(0, 0, rng.uniform(0.35, 0.55))
                    mb.tube([pos + o * 0.3, tip], [0.006, 0.004], 3, "crop", col=(0.5, 0.65, 0.45, 1), sway=[0, 1])
                    mb.blob(tip, 0.025, "crop", subdiv=1, scale=(1, 1, 3), col=(0.6, 0.5, 0.86, 1))
    return {"soil": "soil", "crop": "petal", "leafy": "skin", "leaves": "leaves_broad"}, {"crop": crop, "rows": rows}


def road(rng, mb, p):
    L = rng.uniform(4, 8)
    W = rng.uniform(2.5, 3.5)
    style = rng.choice(["cobble", "flagstone", "dirt"])
    noise = Noise3(rng.randrange(1000))
    if style == "dirt":
        _heightfield(mb, max(L, W), 24, lambda x, y: 0.04 * noise.noise(x * 2, y * 2, 0) - (0.05 if abs(y) < W / 2 * 0.3 + 0.1 * math.sin(x) else 0) * 0.5,
                     lambda x, y, z, nz: "soil" if abs(y) < W / 2 else "grass")
        return {"soil": "soil", "grass": "grass"}, {"style": style}
    mb.box((-L / 2, -W / 2, -0.06), (L / 2, W / 2, 0.0), "bed")
    stone_w = 0.18 if style == "cobble" else 0.6
    y = -W / 2
    while y < W / 2 - stone_w * 0.5:
        x = -L / 2 + rng.uniform(0, stone_w)
        rowh = stone_w * rng.uniform(0.8, 1.2)
        while x < L / 2 - stone_w * 0.5:
            sw = stone_w * rng.uniform(0.7, 1.4)
            if style == "cobble":
                mb.blob(V(x + sw / 2, y + rowh / 2, 0.0), stone_w * 0.5, "stone", subdiv=1, scale=(sw / stone_w * 0.95, rowh / stone_w * 0.95, 0.5),
                        col=jitter_col(rng, amount=0.12), smooth=True)
            else:
                mb.obox(V(x + sw / 2, y + rowh / 2, 0.02 + rng.uniform(-0.01, 0.01)), (sw * 0.96, rowh * 0.96, 0.08), rng.uniform(-0.03, 0.03), "stone",
                        col=jitter_col(rng, amount=0.1))
            x += sw
        y += rowh
    for sy in (-1, 1):
        x = -L / 2
        while x < L / 2:
            l = rng.uniform(0.3, 0.6)
            mb.obox(V(x + l / 2, sy * (W / 2 + 0.1), 0.04), (l * 0.95, 0.22, 0.16), rng.uniform(-0.05, 0.05), "kerb")
            x += l
    return {"bed": "soil", "stone": "stone_block" if style == "flagstone" else "rock", "kerb": "stone_block"}, {"style": style, "length": round(L, 2)}


def pond(rng, mb, p):
    R = rng.uniform(2.0, 5.0)
    noise = Noise3(rng.randrange(1000))
    ecc = rng.uniform(0.7, 1.0)

    def shore(a):
        return R * (0.85 + 0.3 * noise.noise(math.cos(a) * 1.5 + 3, math.sin(a) * 1.5, 0))

    def h(x, y):
        a = math.atan2(y / ecc, x)
        d = math.hypot(x, y / ecc) / shore(a)
        if d < 1:
            return -0.6 * (1 - d * d) - 0.02
        return 0.12 * min(1, (d - 1) * 3) * (1 - min(1, (d - 1) * 0.8)) + 0.03 * noise.noise(x, y, 5)
    S = R * 2.8
    _heightfield(mb, S, 36, h, lambda x, y, z, nz: "mud" if z < 0.0 else ("grass" if z > 0.04 else "sand_edge"))
    pts = 40
    ring = [V(math.cos(a / pts * math.tau) * shore(a / pts * math.tau) * 1.02, math.sin(a / pts * math.tau) * shore(a / pts * math.tau) * ecc * 1.02, -0.05) for a in range(pts)]
    cen = mb.add_vert(V(0, 0, -0.05))
    for k in range(pts):
        mb.add_face([cen, mb.add_vert(ring[k]), mb.add_vert(ring[(k + 1) % pts])], "water")
    # shoreline stones and reeds
    for k in range(rng.randint(5, 12)):
        a = rng.uniform(0, math.tau)
        r = shore(a) * rng.uniform(0.95, 1.15)
        mb.blob(V(math.cos(a) * r, math.sin(a) * r * ecc, 0.0), rng.uniform(0.12, 0.35), "stone", subdiv=2, scale=(1.2, 1, 0.6),
                noise=lambda d: 0.8 + 0.4 * noise.noise(d.x * 3, d.y * 3, d.z * 3))
    for k in range(rng.randint(3, 7)):
        a = rng.uniform(0, math.tau)
        r = shore(a) * rng.uniform(0.85, 1.0)
        g, gm, _ = nature.grass(rng.randrange(10 ** 5))
        g.face_mat = ["reed_" + m for m in g.face_mat]
        mb.merge(g, Matrix.Translation(V(math.cos(a) * r, math.sin(a) * r * ecc, -0.05)))
    return {"mud": "soil", "grass": "grass", "sand_edge": "sand", "water": "water", "stone": "rock",
            "reed_blade": "grass", "reed_seedhead": "soil"}, {"radius": round(R, 2)}


def waterfall(rng, mb, p):
    """Rock step with a falling water sheet, pool and spray rocks (water mesh named for the game's shader)."""
    H = rng.uniform(3, 8)
    W = rng.uniform(1.5, 3.5)
    sub, sm, _ = nature.rock(rng.randrange(10 ** 5), "cliff", {})
    # scale cliff to fit the drop and carve a notch by pushing vertices back near the centre
    for v in sub.verts:
        v.z *= H / 7.0
        if abs(v.x) < W * 0.6 and v.y < 0.4:
            v.y += 0.6 * (1 - abs(v.x) / (W * 0.6))
    sub.face_mat = ["rock_" + m for m in sub.face_mat]
    mb.merge(sub, Matrix.Translation(V(0, 0.8, 0)))
    noise = Noise3(rng.randrange(1000))
    # find the cliff face in front of the notch so the water sheet sits on it, not inside it
    front = [v.y for v in mb.verts if abs(v.x) < W * 0.5 and v.z > H * 0.3]
    face_y = (min(front) if front else 0.0) - 0.15
    H = max([v.z for v in mb.verts if abs(v.x) < W * 0.6] or [H]) * 0.92
    segs = 12
    for k in range(segs):
        t0, t1 = k / segs, (k + 1) / segs
        z0, z1 = H * (1 - t0), H * (1 - t1)
        y0, y1 = face_y - 0.15 - 0.9 * t0 ** 2, face_y - 0.15 - 0.9 * t1 ** 2
        w0, w1 = W * (0.5 + 0.1 * t0), W * (0.5 + 0.1 * t1)
        cols = 6
        for c in range(cols):
            xa, xb = -w0 + 2 * w0 * c / cols, -w0 + 2 * w0 * (c + 1) / cols
            xc, xd = -w1 + 2 * w1 * c / cols, -w1 + 2 * w1 * (c + 1) / cols
            mb.quad(V(xa, y0, z0), V(xb, y0, z0), V(xd, y1, z1), V(xc, y1, z1), "falls",
                    uv=[(c / cols, t0 * 3), ((c + 1) / cols, t0 * 3), ((c + 1) / cols, t1 * 3), (c / cols, t1 * 3)])
            mb.quad(V(xc, y1, z1), V(xd, y1, z1), V(xb, y0, z0), V(xa, y0, z0), "falls")
    pool_r = W * 1.3
    pool_y = face_y - 1.0 - pool_r * 0.5
    mb.lathe([(pool_r, 0.0), (0.0, 0.0)], 24, "pool", V(0, pool_y, 0.05), cap_bottom=False, cap_top=False)
    for k in range(rng.randint(5, 9)):
        a = rng.uniform(math.pi, math.tau)
        mb.blob(V(math.cos(a) * pool_r, pool_y + math.sin(a) * pool_r, 0), rng.uniform(0.3, 0.7), "rock_rock", subdiv=2, scale=(1.2, 1, 0.6),
                noise=lambda d: 0.8 + 0.4 * noise.noise(d.x * 3, d.y * 3, d.z * 3))
    mats = {"rock_rock": sm["rock"], "rock_moss": "moss", "falls": {"preset": "water", "emissive": ((0.55, 0.7, 0.75), 0.15), "variant": "falls"},
            "pool": "water"}
    return mats, {"height": round(H, 2), "width": round(W, 2)}


def stream(rng, mb, p):
    L = rng.uniform(10, 20)
    noise = Noise3(rng.randrange(1000))
    amp = rng.uniform(0.8, 2.5)
    bw = rng.uniform(1.0, 2.2)

    def cx(y):
        return amp * math.sin(y / L * math.tau * rng.uniform(0.6, 1.0) if False else y / L * math.tau * 0.8) + 0.4 * noise.noise(0, y * 0.3, 1)

    def h(x, y):
        d = abs(x - cx(y)) / bw
        if d < 1:
            return -0.45 * (1 - d * d)
        return 0.25 * min(1, d - 1) + 0.06 * noise.noise(x * 0.8, y * 0.8, 2)
    S = L
    _heightfield(mb, S, 40, h, lambda x, y, z, nz: "bed" if z < -0.05 else ("bank" if z < 0.08 else "grass"))
    n = 40
    for k in range(n):
        y0 = -S / 2 + S * k / n
        y1 = -S / 2 + S * (k + 1) / n
        a, b = cx(y0), cx(y1)
        mb.quad(V(a - bw * 0.85, y0, -0.12), V(a + bw * 0.85, y0, -0.12), V(b + bw * 0.85, y1, -0.12), V(b - bw * 0.85, y1, -0.12), "water",
                uv=[(0, y0 / 4), (1, y0 / 4), (1, y1 / 4), (0, y1 / 4)])
    for k in range(rng.randint(6, 14)):
        y = rng.uniform(-S / 2, S / 2)
        x = cx(y) + rng.uniform(-bw, bw)
        mb.blob(V(x, y, -0.15), rng.uniform(0.15, 0.4), "stone", subdiv=2, scale=(1.2, 1, 0.6),
                noise=lambda d: 0.8 + 0.4 * noise.noise(d.x * 3, d.y * 3, d.z * 3))
    return {"bed": "soil", "bank": "sand", "grass": "grass", "water": "water", "stone": "rock"}, {"length": round(L, 1), "meander": round(amp, 2)}


def cave(rng, mb, p):
    """Rock arch / cave mouth: a ring of chiselled rock chunks around a dark opening."""
    R = rng.uniform(2.0, 3.5)
    depth = rng.uniform(2, 4)
    noise = Noise3(rng.randrange(1000))
    n = rng.randint(9, 14)
    for k in range(n):
        a = math.pi * k / (n - 1)
        x, z = math.cos(a) * R * 1.15, math.sin(a) * R * 1.05
        s = rng.uniform(1.2, 2.0)
        sq = rng.uniform(3, 4.5)
        off = rng.uniform(0, 50)

        def nf(d, off=off, sq=sq):
            box = 1.0 / (abs(d.x) ** sq + abs(d.y) ** sq + abs(d.z) ** sq) ** (1 / sq)
            return box * (0.8 + 0.4 * noise.fbm(d * 1.6 + Vector((off, off, off)), 3))
        mb.blob(V(x, rng.uniform(0, depth * 0.3), z), s * 0.5, "rock", subdiv=3, noise=nf, scale=(1, depth / s, 1),
                face_mat=lambda nrm, c: "moss" if nrm.z > 0.75 and c.z > R * 0.7 else "rock")
    # back wall in darkness and a rubble floor
    mb.blob(V(0, depth * 1.2, R * 0.4), R * 1.1, "dark", subdiv=3, scale=(1.3, 0.4, 1.0),
            noise=lambda d: 0.85 + 0.3 * noise.noise(d.x * 2, d.y * 2, d.z * 2))
    for k in range(rng.randint(4, 8)):
        mb.blob(V(rng.uniform(-R, R), rng.uniform(-1, depth), 0), rng.uniform(0.2, 0.5), "rock", subdiv=2, scale=(1.2, 1, 0.6),
                noise=lambda d: 0.8 + 0.4 * noise.noise(d.x * 3, d.y * 3, d.z * 3))
    return {"rock": rng.choice(["rock", "rock_dark"]), "moss": "moss", "dark": "rock_dark"}, {"radius": round(R, 2)}


def terrain_patch(rng, mb, p):
    S = rng.uniform(12, 30)
    noise = Noise3(rng.randrange(1000))
    form = rng.choice(["hill", "mesa", "ridge", "terraced"])
    Hh = rng.uniform(2, 6)

    def h(x, y):
        r = math.hypot(x, y) / (S / 2)
        n = noise.fbm(Vector((x / S * 4, y / S * 4, 0.5)), 4)
        if form == "hill":
            base = max(0, 1 - r * r)
        elif form == "mesa":
            base = 1 / (1 + math.exp((r - 0.55) * 18))
        elif form == "ridge":
            base = max(0, 1 - (abs(y) / (S / 2)) ** 1.5 * 2.2) * max(0, 1 - (abs(x) / (S / 2)) ** 4)
        else:
            base = max(0, 1 - r * r)
            base = round(base * 4) / 4 * 0.7 + base * 0.3
        edge = max(0, 1 - max(0, r - 0.85) / 0.15)
        return (base * Hh + (n - 0.5) * Hh * 0.35) * edge

    _heightfield(mb, S, 48, h, lambda x, y, z, nz: "rock" if nz < 0.72 else ("grass" if z < Hh * 0.8 else "moss"),
                 col_fn=lambda x, y, z: (0.9 + 0.1 * min(1, z / Hh),) * 3 + (1,))
    return {"rock": "rock", "grass": "grass", "moss": "moss"}, {"form": form, "size": round(S, 1), "height": round(Hh, 1)}


KINDS = {"fence": fence, "well": well, "market_stall": market_stall, "woodpile": woodpile, "haystack": haystack,
         "signpost": signpost, "lamppost": lamppost, "cart": cart, "farm_plot": farm_plot, "road": road, "pond": pond,
         "waterfall": waterfall, "stream": stream, "cave": cave, "terrain_patch": terrain_patch}


def prop(seed, kind="fence", params=None):
    rng = random.Random(seed)
    mb = MeshBuilder(f"{kind}_{seed}")
    mats, meta = KINDS[kind](rng, mb, params or {})
    if not mb.collision:
        xs = [v.x for v in mb.verts]
        ys = [v.y for v in mb.verts]
        zs = [v.z for v in mb.verts]
        mb.collision.append({"type": "box", "center": [(max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, (max(zs) + min(zs)) / 2],
                             "size": [max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)]})
    meta["kind"] = kind
    return mb, mats, meta
