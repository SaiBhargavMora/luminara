"""Architectural Designer (interiors): seeded furniture and household props.

Each piece varies in construction, not only size: tables can be trestle, four-leg or pedestal;
chairs can be ladder-back, spindle or plank; shelves carry a random load of books, jars and
bowls; barrels vary stave count, bulge and hoop count.
"""
from __future__ import annotations

import math
import random

from mathutils import Matrix, Vector

from afb.mesh import MeshBuilder, V, jitter_col

WOODS = ["light_wood", "aged_wood", "timber"]


def _leg(mb, x, y, h, w, mat, taper=1.0, turned=False, col=None):
    if turned:
        mb.lathe([(w * 0.6, 0), (w * 0.5 * taper, h * 0.2), (w * 0.7, h * 0.35), (w * 0.45 * taper, h * 0.6),
                  (w * 0.6, h * 0.85), (w * 0.6, h)], 8, mat, V(x, y, 0), col=col)
    else:
        mb.box((x - w / 2, y - w / 2, 0), (x + w / 2, y + w / 2, h), mat, col=col)


def table(rng, mb, p):
    L = p.get("length", rng.uniform(1.1, 2.2))
    D = rng.uniform(0.7, 1.0)
    H = rng.uniform(0.72, 0.8)
    t = rng.uniform(0.04, 0.07)
    style = rng.choice(["four_leg", "trestle", "pedestal", "four_leg_turned"])
    w = "top"
    # top made of planks with tiny height differences (real boards are never flush)
    n = max(3, int(D / 0.2))
    for k in range(n):
        y0 = -D / 2 + D * k / n
        mb.box((-L / 2, y0 + 0.003, H - t + rng.uniform(-0.002, 0.002)), (L / 2, y0 + D / n - 0.003, H), w, col=jitter_col(rng, amount=0.06))
    if style.startswith("four_leg"):
        inset = 0.08
        for sx in (-1, 1):
            for sy in (-1, 1):
                _leg(mb, sx * (L / 2 - inset), sy * (D / 2 - inset), H - t, 0.07, "frame", turned=style.endswith("turned"))
        mb.box((-L / 2 + inset, -D / 2 + inset - 0.02, H - t - 0.1), (L / 2 - inset, -D / 2 + inset + 0.02, H - t), "frame")
        mb.box((-L / 2 + inset, D / 2 - inset - 0.02, H - t - 0.1), (L / 2 - inset, D / 2 - inset + 0.02, H - t), "frame")
        if rng.random() < 0.5:
            mb.box((-L / 2 + inset, -0.02, 0.15), (L / 2 - inset, 0.02, 0.2), "frame")
    elif style == "trestle":
        for sx in (-1, 1):
            x = sx * (L / 2 - 0.2)
            mb.box((x - 0.04, -D / 2 + 0.05, 0), (x + 0.04, D / 2 - 0.05, 0.06), "frame")
            mb.beam(V(x, -0.25, 0.03), V(x, 0, H - t), 0.07, 0.07, "frame")
            mb.beam(V(x, 0.25, 0.03), V(x, 0, H - t), 0.07, 0.07, "frame")
            mb.box((x - 0.04, -D / 2 + 0.08, H - t - 0.06), (x + 0.04, D / 2 - 0.08, H - t), "frame")
        mb.box((-L / 2 + 0.2, -0.03, 0.3), (L / 2 - 0.2, 0.03, 0.38), "frame")
    else:
        mb.lathe([(0.3, 0), (0.25, 0.06), (0.07, 0.12), (0.06, H * 0.5), (0.09, H * 0.7), (0.12, H - t)], 10, "frame", V(0, 0, 0))
    return {"top": rng.choice(WOODS[:2]), "frame": rng.choice(WOODS)}, {"style": style, "length": round(L, 2)}


def chair(rng, mb, p):
    W = rng.uniform(0.42, 0.5)
    D = rng.uniform(0.4, 0.48)
    S = rng.uniform(0.43, 0.48)
    B = rng.uniform(0.45, 0.6)
    style = rng.choice(["ladder", "spindle", "plank", "stool"])
    lw = 0.045
    if style == "stool":
        mb.lathe([(0.17, S - 0.04), (0.18, S - 0.02), (0.17, S)], 12, "seat", V(0, 0, 0))
        for k in range(3):
            a = k / 3 * math.tau
            mb.beam(V(math.cos(a) * 0.2, math.sin(a) * 0.2, 0), V(math.cos(a) * 0.12, math.sin(a) * 0.12, S - 0.04), lw, lw, "frame")
        return {"seat": rng.choice(WOODS), "frame": rng.choice(WOODS)}, {"style": style}
    mb.box((-W / 2, -D / 2, S - 0.04), (W / 2, D / 2, S), "seat", col=jitter_col(rng))
    for sx in (-1, 1):
        for sy in (-1, 1):  # sy -1 = front legs (seat height), +1 = back legs (carry the back)
            x, y = sx * (W / 2 - lw / 2), sy * (D / 2 - lw / 2)
            top = S + B if sy > 0 else S - 0.04
            mb.box((x - lw / 2, y - lw / 2, 0), (x + lw / 2, y + lw / 2, top), "frame")
    for z in (0.12, 0.25):
        mb.box((-W / 2 + lw, -D / 2 + 0.01, z), (W / 2 - lw, -D / 2 + 0.035, z + 0.025), "frame")
    by = D / 2 - lw / 2
    if style == "ladder":
        for k in range(rng.randint(2, 4)):
            z = S + B * (0.3 + 0.65 * k / 3)
            mb.box((-W / 2 + lw, by - 0.015, z), (W / 2 - lw, by + 0.015, z + 0.06), "frame")
    elif style == "spindle":
        mb.box((-W / 2, by - 0.03, S + B - 0.06), (W / 2, by + 0.03, S + B), "frame")
        for k in range(rng.randint(4, 6)):
            x = -W / 2 + lw + (W - 2 * lw) * (k + 0.5) / 5
            mb.cylinder(V(x, by, S), 0.011, B - 0.06, 6, "frame")
    else:
        m = Matrix.Translation(V(0, by, S + B / 2)) @ Matrix.Rotation(rng.uniform(-0.15, -0.05), 4, 'X')
        mb.box((-W / 2, -0.015, -B / 2), (W / 2, 0.015, B / 2), "seat", matrix=m)
    return {"seat": rng.choice(WOODS), "frame": rng.choice(WOODS)}, {"style": style}


def bench(rng, mb, p):
    L = rng.uniform(1.2, 2.2)
    S = rng.uniform(0.42, 0.48)
    D = rng.uniform(0.28, 0.4)
    back = rng.random() < 0.4
    mb.box((-L / 2, -D / 2, S - 0.05), (L / 2, D / 2, S), "seat")
    for sx in (-1, 1):
        x = sx * (L / 2 - 0.15)
        if rng.random() < 0.5:
            mb.box((x - 0.03, -D / 2 + 0.02, 0), (x + 0.03, D / 2 - 0.02, S - 0.05), "frame")
        else:
            for sy in (-1, 1):
                mb.beam(V(x, sy * D / 2 * 0.9, 0), V(x, sy * D / 4, S - 0.05), 0.05, 0.05, "frame")
    if back:
        for sx in (-1, 1):
            mb.box((sx * (L / 2 - 0.15) - 0.03, D / 2 - 0.05, S), (sx * (L / 2 - 0.15) + 0.03, D / 2, S + 0.45), "frame")
        mb.box((-L / 2, D / 2 - 0.04, S + 0.3), (L / 2, D / 2, S + 0.45), "seat")
    return {"seat": rng.choice(WOODS), "frame": rng.choice(WOODS)}, {"length": round(L, 2), "back": back}


def bed(rng, mb, p):
    W = rng.choice([0.95, 1.2, 1.45])
    L = rng.uniform(1.95, 2.1)
    H = 0.4
    for sx in (-1, 1):
        for sy in (-1, 1):
            post = 0.95 if sy > 0 else rng.uniform(0.5, 0.7)
            mb.box((sx * W / 2 - 0.05, sy * L / 2 - 0.05, 0), (sx * W / 2 + 0.05, sy * L / 2 + 0.05, post), "frame")
    for sy, hb in ((1, 0.9), (-1, rng.uniform(0.45, 0.65))):
        mb.box((-W / 2, sy * L / 2 - 0.025, H), (W / 2, sy * L / 2 + 0.025, hb), "frame")
    for sx in (-1, 1):
        mb.box((sx * W / 2 - 0.03, -L / 2, H - 0.15), (sx * W / 2 + 0.03, L / 2, H), "frame")
    # mattress, blanket with a folded edge, pillow
    mb.smooth = True
    mb.box((-W / 2 + 0.04, -L / 2 + 0.05, H - 0.05), (W / 2 - 0.04, L / 2 - 0.05, H + 0.12), "linen")
    blanket_col = (*[c for c in rng.choice([(0.6, 0.52, 0.73), (0.4, 0.56, 0.57), (0.65, 0.3, 0.25), (0.85, 0.75, 0.55)])], 1)
    fold = rng.uniform(0.1, 0.5)
    mb.box((-W / 2 + 0.02, -L / 2 + 0.03, H + 0.12), (W / 2 - 0.02, L / 2 - 0.55 - fold * 0.2, H + 0.16), "blanket", col=blanket_col)
    mb.box((-W / 2 + 0.02, -L / 2 + 0.03, H - 0.1), (-W / 2 + 0.05, L / 2 - 0.55, H + 0.16), "blanket", col=blanket_col)
    mb.box((W / 2 - 0.05, -L / 2 + 0.03, H - 0.1), (W / 2 - 0.02, L / 2 - 0.55, H + 0.16), "blanket", col=blanket_col)
    mb.blob(V(0, L / 2 - 0.3, H + 0.2), 0.3, "linen", subdiv=2, scale=(min(1.2, W - 0.2) / 0.6, 0.6, 0.25))
    mb.smooth = False
    return {"frame": rng.choice(WOODS), "linen": "fabric_linen", "blanket": "fabric_linen"}, {"width": W}


def shelf(rng, mb, p):
    W = rng.uniform(0.8, 1.4)
    D = rng.uniform(0.3, 0.4)
    H = rng.uniform(1.4, 2.1)
    n = rng.randint(3, 5)
    t = 0.03
    for sx in (-1, 1):
        mb.box((sx * W / 2 - t / 2, -D / 2, 0), (sx * W / 2 + t / 2, D / 2, H), "frame")
    mb.box((-W / 2, D / 2 - 0.01, 0), (W / 2, D / 2, H), "frame")
    load = rng.choice(["books", "pantry", "mixed"])
    for k in range(n + 1):
        z = 0.08 + (H - 0.1) * k / n
        mb.box((-W / 2, -D / 2, z - t), (W / 2, D / 2, z), "frame")
        if k == n:
            break
        x = -W / 2 + 0.03
        gap = (H - 0.1) / n - 0.05
        while x < W / 2 - 0.06:
            kind = load if load != "mixed" else rng.choice(["books", "pantry"])
            if kind == "books" and rng.random() < 0.9:
                bw = rng.uniform(0.025, 0.06)
                bh = gap * rng.uniform(0.6, 0.95)
                lean = rng.random() < 0.08
                col = rng.choice([(0.45, 0.15, 0.12, 1), (0.15, 0.25, 0.4, 1), (0.25, 0.35, 0.2, 1), (0.55, 0.45, 0.25, 1), (0.35, 0.28, 0.45, 1)])
                if lean:
                    mb.obox(V(x + bh * 0.3, 0, z + bw * 0.5 + 0.0), (bh, D * 0.8, bw), rng.uniform(-0.1, 0.1), "book", col=col)
                    x += bh * 0.65
                else:
                    mb.box((x, -D / 2 + 0.03, z), (x + bw, D / 2 - 0.04, z + bh), "book", col=col)
                    x += bw + 0.003
            elif kind == "pantry" and rng.random() < 0.8:
                r = rng.uniform(0.04, 0.07)
                h = rng.uniform(0.08, min(0.22, gap))
                mb.lathe([(r * 0.8, 0), (r, h * 0.2), (r, h * 0.75), (r * 0.5, h * 0.9), (r * 0.55, h)], 10, "jar", V(x + r, 0, z),
                         col=rng.choice([(0.75, 0.55, 0.4, 1), (0.6, 0.62, 0.55, 1), (0.8, 0.75, 0.6, 1)]))
                x += 2 * r + 0.02
            else:
                x += rng.uniform(0.05, 0.15)
    return {"frame": rng.choice(WOODS), "book": "fabric_linen", "jar": "skin"}, {"load": load, "shelves": n}


def barrel(rng, mb, p):
    H = rng.uniform(0.8, 1.1)
    R = H * rng.uniform(0.32, 0.4)
    bulge = rng.uniform(1.12, 1.22)
    staves = rng.randint(14, 20)
    prof = [(R, 0), (R * (1 + (bulge - 1) * 0.6), H * 0.2), (R * bulge, H * 0.5), (R * (1 + (bulge - 1) * 0.6), H * 0.8), (R, H)]

    def wob(t, z):
        k = int(t / math.tau * staves)
        return 1 + 0.012 * math.sin(k * 12.9898 + 0.3)
    # staves turn over the rim and down to a recessed lid: one closed shell
    prof = prof + [(R * 0.92, H), (R * 0.92, H - 0.04)]
    mb.lathe(prof, staves, "staves", cap_bottom=True, cap_top=True, smooth=True, wobble=wob)
    mb.face_mat[-1] = "lid"
    hoops = rng.choice([2, 3, 4])
    for k in range(hoops):
        t = [0.08, 0.3, 0.7, 0.92][k] if hoops == 4 else [0.1, 0.9, 0.5][k] if hoops == 3 else [0.12, 0.88][k]
        z = H * t
        rr = R * (1 + (bulge - 1) * math.sin(t * math.pi)) + 0.006
        mb.lathe([(rr, z - 0.025), (rr + 0.008, z - 0.025), (rr + 0.008, z + 0.025), (rr, z + 0.025), (rr, z - 0.025)],
                 staves, "hoop", smooth=True)
    return {"staves": rng.choice(["aged_wood", "light_wood"]), "lid": "aged_wood", "hoop": "metal"}, {"height": round(H, 2), "hoops": hoops}


def crate(rng, mb, p):
    S = rng.uniform(0.45, 0.9)
    h = S * rng.uniform(0.7, 1.0)
    n = max(3, int(h / 0.12))
    for face in range(4):
        m = Matrix.Rotation(face * math.pi / 2, 4, 'Z')
        for k in range(n):
            z0 = k * h / n
            mb.box((-S / 2, -S / 2, z0 + 0.004), (S / 2, -S / 2 + 0.02, z0 + h / n - 0.004), "boards", matrix=m, col=jitter_col(rng, amount=0.1))
        mb.box((-S / 2, -S / 2 - 0.015, 0), (-S / 2 + 0.06, -S / 2 + 0.01, h), "frame", matrix=m)
        mb.beam(m @ V(-S / 2 + 0.06, -S / 2 - 0.01, 0.04), m @ V(S / 2 - 0.06, -S / 2 - 0.01, h - 0.04), 0.06, 0.02, "frame", up=m.to_3x3() @ V(0, -1, 0))
    mb.box((-S / 2, -S / 2, 0), (S / 2, S / 2, 0.02), "boards")
    if rng.random() < 0.6:
        mb.box((-S / 2, -S / 2, h), (S / 2, S / 2, h + 0.02), "boards")
    return {"boards": rng.choice(["light_wood", "aged_wood"]), "frame": "aged_wood"}, {"size": round(S, 2)}


def chest(rng, mb, p):
    W = rng.uniform(0.7, 1.1)
    D = W * rng.uniform(0.5, 0.65)
    H = D * rng.uniform(0.8, 1.0)
    mb.box((-W / 2, -D / 2, 0), (W / 2, D / 2, H), "boards")
    domed = rng.random() < 0.6
    if domed:
        prof = [(D / 2 * math.cos(a), D / 2 * math.sin(a) * 0.6) for a in (math.pi * k / 8 for k in range(9))]
        poly = [(y, z) for (y, z) in prof]
        m = Matrix(((0, 0, 1, -W / 2), (1, 0, 0, 0), (0, 1, 0, H), (0, 0, 0, 1)))
        mb.prism(poly, W, "boards", m)
    else:
        mb.box((-W / 2 - 0.01, -D / 2 - 0.01, H), (W / 2 + 0.01, D / 2 + 0.01, H + 0.08), "boards")
    for x in (-W / 2 + 0.08, W / 2 - 0.08) + ((0,) if W > 0.9 else ()):
        mb.box((x - 0.025, -D / 2 - 0.008, 0), (x + 0.025, D / 2 + 0.008, H), "iron")
    mb.box((-0.06, -D / 2 - 0.02, H - 0.12), (0.06, -D / 2, H + 0.02), "iron")
    return {"boards": rng.choice(["aged_wood", "timber"]), "iron": rng.choice(["metal", "brass"])}, {"domed": domed}


def cupboard(rng, mb, p):
    W = rng.uniform(0.8, 1.3)
    D = rng.uniform(0.4, 0.55)
    H = rng.uniform(1.4, 2.0)
    mb.box((-W / 2, -D / 2, 0.06), (W / 2, D / 2, H), "body")
    mb.box((-W / 2 - 0.03, -D / 2 - 0.03, H), (W / 2 + 0.03, D / 2 + 0.03, H + 0.05), "body")
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.box((sx * (W / 2 - 0.05) - 0.03, sy * (D / 2 - 0.05) - 0.03, 0), (sx * (W / 2 - 0.05) + 0.03, sy * (D / 2 - 0.05) + 0.03, 0.08), "body")
    doors = 2 if W > 0.9 else 1
    drawers = rng.randint(0, 3)
    dz = 0.12 + drawers * 0.2
    for k in range(drawers):
        z = 0.12 + k * 0.2
        mb.box((-W / 2 + 0.04, -D / 2 - 0.02, z), (W / 2 - 0.04, -D / 2, z + 0.17), "panel")
        mb.box((-0.05, -D / 2 - 0.045, z + 0.07), (0.05, -D / 2 - 0.02, z + 0.1), "iron")
    for d in range(doors):
        x0 = -W / 2 + 0.04 + d * (W - 0.08) / doors
        x1 = x0 + (W - 0.08) / doors - 0.01
        mb.box((x0, -D / 2 - 0.02, dz), (x1, -D / 2, H - 0.05), "panel")
        mb.box((x0 + 0.05, -D / 2 - 0.03, dz + 0.05), (x1 - 0.05, -D / 2 - 0.02, H - 0.1), "panel")
        hx = x1 - 0.05 if d == 0 else x0 + 0.05
        mb.cylinder(V(hx, -D / 2 - 0.03, (dz + H) / 2), 0.012, 0.08, 6, "iron")
    paint = rng.random() < 0.35
    col = rng.choice([(0.4, 0.56, 0.57, 1), (0.6, 0.52, 0.73, 1), (0.66, 0.74, 0.54, 1)]) if paint else None
    if col:
        mb.face_col = [col if mb.face_mat[i] == "panel" else c for i, c in enumerate(mb.face_col)]
    return {"body": rng.choice(WOODS), "panel": rng.choice(["light_wood", "aged_wood"]), "iron": "metal"}, {"doors": doors, "drawers": drawers, "painted": bool(col)}


def anvil(rng, mb, p):
    mb.box((-0.22, -0.22, 0), (0.22, 0.22, 0.45), "stump")
    L = rng.uniform(0.55, 0.75)
    mb.box((-0.12, -0.08, 0.45), (0.12, 0.08, 0.5), "iron")
    mb.prism([(-0.08, 0), (0.08, 0), (0.05, 0.12), (-0.05, 0.12)], 0.22, "iron", Matrix(((0, 0, 1, -0.11), (1, 0, 0, 0), (0, 1, 0, 0.5), (0, 0, 0, 1))))
    mb.box((-L / 2 + 0.12, -0.075, 0.62), (L / 2 - 0.05, 0.075, 0.74), "iron")
    mb.tube([V(-L / 2 + 0.12, 0, 0.69), V(-L / 2 - 0.02, 0, 0.7), V(-L / 2 - 0.14, 0, 0.71)], [0.07, 0.04, 0.006], 8, "iron")
    return {"stump": "bark_oak", "iron": "metal_clean"}, {"length": round(L, 2)}


def cauldron(rng, mb, p):
    R = rng.uniform(0.25, 0.45)
    prof = [(R * 0.5, 0.08), (R * 0.9, 0.15), (R, R * 0.6), (R * 0.95, R * 1.1), (R * 1.05, R * 1.15), (R * 0.9, R * 1.12)]
    mb.lathe(prof, 16, "iron", cap_bottom=True, cap_top=False)
    for k in range(3):
        a = k / 3 * math.tau
        mb.beam(V(math.cos(a) * R * 0.5, math.sin(a) * R * 0.5, 0.12), V(math.cos(a) * R * 0.6, math.sin(a) * R * 0.6, 0), 0.04, 0.04, "iron")
    mb.lathe([(R * 0.88, R * 0.9), (0.0, R * 0.92)], 16, "brew", cap_bottom=False, cap_top=False,
             col=rng.choice([(0.4, 0.75, 0.5, 1), (0.6, 0.45, 0.85, 1), (0.3, 0.2, 0.15, 1)]))
    return {"iron": "metal", "brew": {"preset": "water", "emissive": ((0.3, 0.5, 0.35), 0.3), "variant": "brew"}}, {"radius": round(R, 2)}


KINDS = {"table": table, "chair": chair, "bench": bench, "bed": bed, "shelf": shelf, "barrel": barrel, "crate": crate,
         "chest": chest, "cupboard": cupboard, "anvil": anvil, "cauldron": cauldron}


def furniture(seed, kind="table", params=None):
    rng = random.Random(seed)
    mb = MeshBuilder(f"{kind}_{seed}")
    mats, meta = KINDS[kind](rng, mb, params or {})
    xs = [v.x for v in mb.verts]
    ys = [v.y for v in mb.verts]
    zs = [v.z for v in mb.verts]
    mb.collision.append({"type": "box", "center": [(max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, max(zs) / 2],
                         "size": [max(xs) - min(xs), max(ys) - min(ys), max(zs)]})
    meta["kind"] = kind
    return mb, mats, meta
