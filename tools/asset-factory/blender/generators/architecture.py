"""Architectural Designer: seeded, parametric buildings.

Every building type is a *recipe* over shared parts (storeys of occupancy-grid walls, timber
framing, openings with frames/shutters/doors, gable or hip roofs, chimneys, jetties, porches,
signs, lean-tos, towers, buttresses). Variation is structural: footprint, storey count, bay
rhythm, roof form and pitch, jetty, wings, chimneys, porch, shutters, materials and wear all
come from the seed, so two seeds give two different silhouettes, not a recolour.

Coordinates: metres, Z up, front door faces -Y (Three.js +Z after export). Origin at ground
centre of the footprint.
"""
from __future__ import annotations

import math
import random

from mathutils import Matrix, Vector

from afb.mesh import MeshBuilder, V, jitter_col
from afb.walls import grid_wall, straight_map, ring_map, lines, subdivide

PALETTE_PAINT = [(0.40, 0.56, 0.57, 1), (0.61, 0.52, 0.73, 1), (0.15, 0.23, 0.31, 1), (0.90, 0.79, 0.57, 1),
                 (0.66, 0.74, 0.54, 1), (0.84, 0.71, 0.78, 1), (0.45, 0.25, 0.20, 1)]

WALL_STYLES = {
    "timber_plaster": {"wall": "plaster", "frame": True},
    "timber_ochre": {"wall": "plaster_ochre", "frame": True},
    "timber_rose": {"wall": "plaster_rose", "frame": True},
    "stone": {"wall": "stone", "frame": False},
    "brick": {"wall": "brick", "frame": False},
    "plank": {"wall": "aged_wood", "frame": False},
    "ashlar": {"wall": "stone_block", "frame": False},
}


# ----------------------------------------------------------------------------- openings

def plan_openings(rng, length, storey, n_storeys, side, style, door_side="S", formal=False, kind="house",
                  win_w=None, win_h=None):
    """Return list of (u0, u1, v0, v1, kind) along a wall of given length for one storey."""
    ops = []
    bay = rng.uniform(2.0, 2.8) if kind != "church" else rng.uniform(2.6, 3.2)
    nb = max(1, int(length // bay))
    bay = length / nb
    ww = win_w or rng.choice([0.7, 0.8, 0.9, 1.0])
    wh = win_h or rng.choice([1.0, 1.1, 1.25])
    sill = 0.9
    door_bay = None
    if storey == 0 and side == door_side:
        door_bay = nb // 2 if (formal or nb <= 2) else rng.randrange(nb)
    for b in range(nb):
        c = (b + 0.5) * bay
        if b == door_bay:
            dw = 1.1 if kind not in ("warehouse", "church") else (2.6 if kind == "warehouse" else 1.6)
            dh = 2.15 if kind != "warehouse" else 2.8
            ops.append((c - dw / 2, c + dw / 2, 0.0, dh, "door"))
            continue
        if kind in ("warehouse",) and rng.random() < 0.5:
            continue
        if not formal and rng.random() < 0.18:
            continue
        if side in ("E", "W") and length < 4.5 and rng.random() < 0.5:
            continue
        ops.append((c - ww / 2, c + ww / 2, sill, sill + wh, "window"))
    # keep openings clear of the wall ends
    ops = [o for o in ops if o[0] > 0.35 and o[1] < length - 0.35]
    return ops


def add_window(mb, rng, f, out_n, u0, u1, v0, v1, t, mats, shutters, paint, flowerbox=False, mullion=True):
    """Frame, mullions, glass and optional shutters at the outer face of a wall mapped by f."""
    fw = 0.08
    d = (f(1, 0, 0) - f(0, 0, 0)).normalized()
    up = V(0, 0, 1)
    proud = out_n * 0.03
    # frame
    for (a, b) in (((u0, v0), (u1, v0)), ((u0, v1), (u1, v1))):
        pa = f(a[0] - fw, a[1], 0.0) + proud
        pb = f(b[0] + fw, b[1], 0.0) + proud
        mb.beam(pa, pb, 0.1, fw * 1.4, mats["trim"], col=paint)
    for u in (u0, u1):
        mb.beam(f(u, v0, 0) + proud, f(u, v1, 0) + proud, 0.1, fw * 1.4, mats["trim"], col=paint)
    # sill
    c = f((u0 + u1) / 2, v0 - 0.05, 0) + out_n * 0.08
    mb.obox(c, (u1 - u0 + 0.3, 0.2, 0.07), math.atan2(d.y, d.x), mats["sill"])
    # glass in the middle of the wall
    g0 = f(u0, v0, 0.5)
    g1 = f(u1, v0, 0.5)
    g2 = f(u1, v1, 0.5)
    g3 = f(u0, v1, 0.5)
    mb.quad(g0, g1, g2, g3, mats["glass"])
    mb.quad(g3, g2, g1, g0, mats["glass"])
    if mullion:
        mid_u = (u0 + u1) / 2
        mid_v = v0 + (v1 - v0) * 0.55
        mb.beam(f(mid_u, v0, 0.45), f(mid_u, v1, 0.45), 0.05, 0.05, mats["trim"], col=paint)
        mb.beam(f(u0, mid_v, 0.45), f(u1, mid_v, 0.45), 0.05, 0.05, mats["trim"], col=paint)
    if shutters:
        w = (u1 - u0) / 2
        h = v1 - v0
        for side, hinge_u in ((-1, u0), (1, u1)):
            ang = rng.choice([0.0, rng.uniform(1.2, 1.7), math.pi * 0.5 + rng.uniform(0.3, 0.9)])
            hinge = f(hinge_u, (v0 + v1) / 2, 0) + out_n * 0.06
            # leaf direction from hinge: across the opening when closed, swings out
            across = d * (-side)
            dirv = (across * math.cos(ang) + out_n * math.sin(ang)).normalized()
            centre = hinge + dirv * (w / 2)
            yaw = math.atan2(dirv.y, dirv.x)
            mb.obox(centre, (w, 0.04, h), yaw, mats["shutter"], col=paint)
            # z-brace
            mb.obox(centre + out_n.cross(up) * 0 + V(0, 0, h * 0.3) + (out_n if ang < 0.1 else V(0, 0, 0)) * 0.03,
                    (w * 0.9, 0.05, 0.08), yaw, mats["shutter"], col=paint)
    if flowerbox:
        c = f((u0 + u1) / 2, v0 - 0.18, 0) + out_n * 0.2
        yaw = math.atan2(d.y, d.x)
        mb.obox(c, (u1 - u0 + 0.1, 0.25, 0.2), yaw, mats["trim"], col=paint)
        for k in range(5):
            p = c + d * ((k - 2) * (u1 - u0) / 5) + V(0, 0, 0.14)
            mb.blob(p, 0.1, mats["foliage"], subdiv=1, noise=lambda n: 0.8 + 0.4 * rng.random(),
                    col=rng.choice([(0.9, 0.6, 0.8, 1), (0.95, 0.85, 0.4, 1), (0.7, 0.6, 0.95, 1), (0.6, 0.85, 0.5, 1)]))


def add_door(mb, rng, f, out_n, u0, u1, v1, t, mats, paint, arched=False):
    d = (f(1, 0, 0) - f(0, 0, 0)).normalized()
    yaw = math.atan2(d.y, d.x)
    proud = out_n * 0.03
    for u in (u0, u1):
        mb.beam(f(u, 0, 0) + proud, f(u, v1 + 0.1, 0) + proud, 0.16, 0.14, mats["trim"])
    mb.beam(f(u0 - 0.15, v1 + 0.08, 0) + proud, f(u1 + 0.15, v1 + 0.08, 0) + proud, 0.2, 0.18, mats["trim"])
    # leaf: vertical planks, slightly recessed, optionally ajar
    w = u1 - u0
    ajar = rng.choice([0, 0, 0, rng.uniform(0.3, 1.1)])
    hinge = f(u0, 0, 0.3)
    across = d
    dirv = (across * math.cos(ajar) - out_n * math.sin(ajar)).normalized()
    planks = max(3, int(w / 0.18))
    for k in range(planks):
        cu = (k + 0.5) / planks * w
        c = hinge + dirv * cu + V(0, 0, v1 / 2)
        mb.obox(c, (w / planks * 0.97, 0.06, v1 - 0.02), math.atan2(dirv.y, dirv.x), mats["door"], col=jitter_col(rng, paint[:3], 0.05))
    for hz in (0.4, v1 - 0.4):
        c = hinge + dirv * (w * 0.45) + V(0, 0, hz) - out_n * 0.0 + (out_n * 0.04 if ajar == 0 else V(0, 0, 0))
        mb.obox(c, (w * 0.85, 0.02, 0.06), math.atan2(dirv.y, dirv.x), mats["iron"])
    # step
    c = f((u0 + u1) / 2, -0.08, 0) + out_n * 0.35
    mb.obox(c, (w + 0.6, 0.7, 0.18), yaw, mats["stone_trim"])


# ----------------------------------------------------------------------------- storeys

def storey_ring(mb, rng, x0, x1, y0, y1, z0, h, t, style, mats, storey, n_storeys, kind, door_side, formal,
                ruin=None, paint=None, frame_mat="timber", plinth_h=0.0, shutters=True, flowerboxes=False,
                win_w=None, win_h=None, skip_sides=()):
    """Four walls (CCW) of one storey. Returns wall descriptors for later decoration."""
    W, D = x1 - x0, y1 - y0
    walls = [
        ("S", V(x0, y0, z0), V(1, 0, 0), W),
        ("E", V(x1, y0 + t, z0), V(0, 1, 0), D - 2 * t),
        ("N", V(x1, y1, z0), V(-1, 0, 0), W),
        ("W", V(x0, y1 - t, z0), V(0, -1, 0), D - 2 * t),
    ]
    st = WALL_STYLES[style]
    out = []
    for side, o, d, L in walls:
        if side in skip_sides:
            continue
        f, out_n = straight_map(o, d, t)
        ops = plan_openings(rng, L, storey, n_storeys, side, style, door_side, formal, kind, win_w, win_h)
        xs_extra = [0, L]
        ys_extra = [0, h]
        if plinth_h > 0 and storey == 0:
            ys_extra.append(plinth_h)
        for (u0, u1, v0, v1, k) in ops:
            xs_extra += [u0, u1]
            ys_extra += [v0, v1]
        if ruin is not None:
            xs_extra += subdivide(0, L, 0.45)
            ys_extra += subdivide(0, h, 0.4)
        xs = lines(xs_extra, lo=0, hi=L)
        ys = lines(ys_extra, lo=0, hi=h)
        prof = None
        if ruin is not None:
            # jagged broken height per column, lower near random breaches
            base_cut = ruin["level"] - storey
            breach_u = rng.uniform(0, L)
            prof = []
            for i in range(len(xs) - 1):
                cu = (xs[i] + xs[i + 1]) / 2
                noise = rng.uniform(-0.25, 0.25) + 0.25 * math.sin(cu * 1.7 + ruin["phase"])
                dip = math.exp(-((cu - breach_u) / 1.2) ** 2) * ruin["breach"]
                prof.append((base_cut + noise - dip) * h)

        def keep(i, j, ops=ops, xs=xs, ys=ys, prof=prof):
            cu = (xs[i] + xs[i + 1]) / 2
            cv = (ys[j] + ys[j + 1]) / 2
            for (u0, u1, v0, v1, k) in ops:
                if u0 < cu < u1 and v0 < cv < v1:
                    return False
            if prof is not None and cv > prof[i]:
                return False
            return True

        def mat(i, j, ys=ys):
            cv = (ys[j] + ys[j + 1]) / 2
            if storey == 0 and cv < plinth_h:
                return "stone_trim"
            return "wall"

        def col(i, j):
            cv = (ys[j] + ys[j + 1]) / 2 + z0
            # grime near the ground, lighter towards the eaves
            g = 0.86 + 0.14 * min(1.0, cv / 2.5)
            return (g, g, g * 0.98, 1)

        grid_wall(mb, xs, ys, keep, mat, f, col=col, top_mat="moss" if ruin is not None else None)
        out.append({"side": side, "f": f, "out_n": out_n, "L": L, "ops": ops, "keep": keep, "xs": xs, "ys": ys,
                    "prof": prof})
        # openings
        for (u0, u1, v0, v1, k) in ops:
            if prof is not None:
                ci = max(0, min(len(prof) - 1, [i for i in range(len(xs) - 1) if xs[i] <= (u0 + u1) / 2][-1]))
                if prof[ci] < v1 + 0.2:
                    continue  # broken above the opening: leave the hole raw
            if k == "window":
                add_window(mb, rng, f, out_n, u0, u1, v0, v1, t, mats, shutters and st["frame"] or (shutters and rng.random() < 0.4),
                           paint, flowerbox=flowerboxes and rng.random() < 0.5, mullion=ruin is None)
            else:
                add_door(mb, rng, f, out_n, u0, u1, v1, t, mats, paint)
        # timber framing
        if st["frame"] and ruin is None and not (storey == 0 and plinth_h > 1.0):
            add_framing(mb, rng, f, out_n, L, h, ops, mats, plinth_h if storey == 0 else 0.0)
    return out


def add_framing(mb, rng, f, out_n, L, h, ops, mats, base):
    proud = out_n * 0.035
    bw = 0.16
    mb.beam(f(0, base + 0.05, 0) + proud, f(L, base + 0.05, 0) + proud, 0.1, 0.16, mats["frame"])
    mb.beam(f(0, h - 0.08, 0) + proud, f(L, h - 0.08, 0) + proud, 0.1, 0.16, mats["frame"])
    posts = [0.08, L - 0.08]
    for (u0, u1, v0, v1, k) in ops:
        posts += [u0 - 0.1, u1 + 0.1]
    # fill long blank stretches with studs and braces
    posts = sorted(posts)
    extra = []
    for a, b in zip(posts, posts[1:]):
        if b - a > 1.6:
            n = int((b - a) // 1.1)
            for k in range(1, n + 1):
                extra.append(a + (b - a) * k / (n + 1))
    posts = sorted(posts + extra)
    for u in posts:
        mb.beam(f(u, base, 0) + proud, f(u, h, 0) + proud, 0.1, bw, mats["frame"])
    # mid rail between openings
    mid = base + (h - base) * 0.48
    for a, b in zip(posts, posts[1:]):
        blocked = any(u0 - 0.15 < (a + b) / 2 < u1 + 0.15 for (u0, u1, v0, v1, k) in ops)
        if blocked:
            continue
        mb.beam(f(a, mid, 0) + proud, f(b, mid, 0) + proud, 0.1, 0.12, mats["frame"])
        if rng.random() < 0.55 and b - a > 0.5:
            if rng.random() < 0.5:
                mb.beam(f(a, base, 0) + proud, f(b, mid, 0) + proud, 0.09, 0.12, mats["frame"])
            else:
                mb.beam(f(b, mid, 0) + proud, f(a, h, 0) + proud, 0.09, 0.12, mats["frame"])


# ----------------------------------------------------------------------------- roofs

def gable_roof(mb, x0, x1, y0, y1, z, pitch_deg, overhang, thick, mats, ridge_axis="x", gable_wall=True,
               wall_t=0.25, frame=False, rng=None):
    """Thick chevron roof. ridge_axis 'x' => slopes face -Y/+Y; gables at the X ends."""
    if ridge_axis == "y":
        m = Matrix.Rotation(math.pi / 2, 4, 'Z')
        # build in a rotated frame: swap extents
        sub = MeshBuilder()
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        hw, hd = (x1 - x0) / 2, (y1 - y0) / 2
        top = gable_roof(sub, -hd, hd, -hw, hw, z, pitch_deg, overhang, thick, mats, "x", gable_wall, wall_t, frame, rng)
        mb.merge(sub, Matrix.Translation(V(cx, cy, 0)) @ m)
        return top
    span = (y1 - y0) / 2
    rise = span * math.tan(math.radians(pitch_deg))
    cy = (y0 + y1) / 2
    ox = overhang
    X0, X1 = x0 - ox * 0.8, x1 + ox * 0.8
    oy = overhang
    k = oy * math.tan(math.radians(pitch_deg))
    # outer (top) and inner (soffit) profiles in (y, z)
    e = z - k  # eave bottom drops by the overhang slope
    prof_top = [(y0 - oy, e + thick), (cy, z + rise + thick / math.cos(math.radians(pitch_deg))), (y1 + oy, e + thick)]
    prof_bot = [(y0 - oy, e), (cy, z + rise), (y1 + oy, e)]
    def P(x, yz):
        return V(x, yz[0], yz[1])
    a0, a1, a2 = (P(X0, p) for p in prof_top)
    b0, b1, b2 = (P(X1, p) for p in prof_top)
    c0, c1, c2 = (P(X0, p) for p in prof_bot)
    d0, d1, d2 = (P(X1, p) for p in prof_bot)
    R, S = mats["roof"], mats["soffit"]
    # top slopes (explicit UVs so courses run along the eaves, v up the slope)
    slope = math.hypot(span + oy, rise + k)
    tile = 2.0
    def uvq(len_u, len_v):
        return [(0, 0), (len_u / tile, 0), (len_u / tile, len_v / tile), (0, len_v / tile)]
    Lx = X1 - X0
    shell = mb.mark()
    # wound counter-clockwise seen from above, so the slopes face up and out (they faced down before)
    q = uvq(Lx, slope)
    mb.add_face([mb.add_vert(a0), mb.add_vert(b0), mb.add_vert(b1), mb.add_vert(a1)], R, uv=[q[1], q[0], q[3], q[2]])
    mb.add_face([mb.add_vert(b2), mb.add_vert(a2), mb.add_vert(a1), mb.add_vert(b1)], R, uv=[q[1], q[0], q[3], q[2]])
    # soffits
    mb.quad(c0, d0, d1, c1, S)
    mb.quad(d2, c2, c1, d1, S)
    # fascia along eaves
    mb.quad(a0, b0, d0, c0, S)
    mb.quad(b2, a2, c2, d2, S)
    # verge (gable end) faces
    mb.add_face([mb.add_vert(p) for p in (a0, c0, c1, a1)], S)
    mb.add_face([mb.add_vert(p) for p in (a1, c1, c2, a2)], S)
    mb.add_face([mb.add_vert(p) for p in (b1, d1, d0, b0)], S)
    mb.add_face([mb.add_vert(p) for p in (b2, d2, d1, b1)], S)
    mb.weld_since(shell)  # slopes, soffits, fascias and verges form one closed shell
    # ridge cap
    mb.beam(V(X0 - 0.02, cy, z + rise + thick * 1.1), V(X1 + 0.02, cy, z + rise + thick * 1.1), 0.22, 0.14,
            mats["ridge"])
    if gable_wall:
        for x, sgn in ((x0, 1), (x1 - wall_t, 1)):
            tri = [(y0, 0), (y1, 0), (cy, rise)]
            m = Matrix.Translation(V(x, 0, z)) @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
            mb.prism(tri, wall_t, mats["gable"], m)
            if frame:
                # king post and two braces on the gable face
                xo = x - 0.035 if x == x0 else x + wall_t + 0.035
                mb.beam(V(xo, cy, z), V(xo, cy, z + rise - 0.1), 0.12, 0.14, mats["frame"], up=V(1, 0, 0))
                mb.beam(V(xo, y0 + 0.4, z), V(xo, cy, z + rise * 0.7), 0.1, 0.12, mats["frame"], up=V(1, 0, 0))
                mb.beam(V(xo, y1 - 0.4, z), V(xo, cy, z + rise * 0.7), 0.1, 0.12, mats["frame"], up=V(1, 0, 0))
    return z + rise + thick


def hip_roof(mb, x0, x1, y0, y1, z, pitch_deg, overhang, thick, mats):
    """Closed hip roof (pyramid when square)."""
    W, D = x1 - x0, y1 - y0
    o = overhang
    k = o * math.tan(math.radians(pitch_deg))
    e = z - k
    X0, X1, Y0, Y1 = x0 - o, x1 + o, y0 - o, y1 + o
    span = min(W, D) / 2 + o
    rise = span * math.tan(math.radians(pitch_deg))
    if W >= D:
        r0, r1 = V(X0 + span, (Y0 + Y1) / 2, e + rise), V(X1 - span, (Y0 + Y1) / 2, e + rise)
    else:
        r0, r1 = V((X0 + X1) / 2, Y0 + span, e + rise), V((X0 + X1) / 2, Y1 - span, e + rise)
    up = V(0, 0, thick)
    lo = [V(X0, Y0, e), V(X1, Y0, e), V(X1, Y1, e), V(X0, Y1, e)]
    hi = [p + up for p in lo]
    R, S = mats["roof"], mats["soffit"]
    ra, rb = r0 + up * 1.2, r1 + up * 1.2
    mark = mb.mark()
    if W >= D:
        mb.quad(hi[0], hi[1], rb, ra, R)
        mb.tri(hi[1], hi[2], rb, R)
        mb.quad(hi[2], hi[3], ra, rb, R)
        mb.tri(hi[3], hi[0], ra, R)
        mb.quad(r0, r1, lo[1], lo[0], S)
        mb.tri(r1, lo[2], lo[1], S)
        mb.quad(r1, r0, lo[3], lo[2], S)
        mb.tri(r0, lo[0], lo[3], S)
    else:
        mb.tri(hi[0], hi[1], ra, R)
        mb.quad(hi[1], hi[2], rb, ra, R)
        mb.tri(hi[2], hi[3], rb, R)
        mb.quad(hi[3], hi[0], ra, rb, R)
        mb.tri(r0, lo[1], lo[0], S)
        mb.quad(r0, r1, lo[2], lo[1], S)
        mb.tri(r1, lo[3], lo[2], S)
        mb.quad(r1, r0, lo[0], lo[3], S)
    for i in range(4):
        j = (i + 1) % 4
        mb.quad(lo[i], lo[j], hi[j], hi[i], S)
    mb.weld_since(mark)  # one closed roof shell instead of loose panels
    return ra.z


def cone_roof(mb, cx, cy, z, radius, height, overhang, mats, segments=16):
    r = radius + overhang
    mb.lathe([(r, -0.05), (r, 0.12), (0.02, height), (0.0, height + 0.01)], segments, mats["roof"], V(cx, cy, z),
             cap_top=False, smooth=True)
    mb.cylinder(V(cx, cy, z + height - 0.05), 0.04, 0.9, 6, mats["iron"])
    mb.blob(V(cx, cy, z + height + 0.9), 0.1, mats["iron"], subdiv=1)


def chimney(mb, rng, x, y, z_base, z_top, mats, w=0.7):
    mb.box((x - w / 2, y - w / 2, z_base), (x + w / 2, y + w / 2, z_top), mats["chimney"])
    mb.box((x - w / 2 - 0.08, y - w / 2 - 0.08, z_top), (x + w / 2 + 0.08, y + w / 2 + 0.08, z_top + 0.12), mats["stone_trim"])
    for k in range(rng.choice([1, 1, 2])):
        off = (k - 0.5) * 0.25 if k else 0
        mb.cylinder(V(x + off, y, z_top + 0.12), 0.11, rng.uniform(0.25, 0.45), 8, mats["chimney_pot"])


# ----------------------------------------------------------------------------- decoration

def hanging_sign(mb, rng, at, out_n, mats, paint):
    side = out_n
    p0 = at
    p1 = at + side * 1.0
    mb.beam(p0, p1, 0.08, 0.08, mats["iron"])
    mb.beam(at + V(0, 0, -0.5), at + side * 0.6, 0.05, 0.05, mats["iron"])
    yaw = math.atan2(side.y, side.x)
    c = p1 - side * 0.4 + V(0, 0, -0.45)
    mb.obox(c, (0.75, 0.06, 0.55), yaw, mats["door"], col=paint)
    mb.obox(c + V(0, 0, 0.0), (0.6, 0.08, 0.4), yaw, mats["sign_face"], col=rng.choice(PALETTE_PAINT))


def porch(mb, rng, x0, x1, y_front, z_roof, depth, mats, posts=True):
    y1 = y_front - depth
    if posts:
        for x in (x0 + 0.15, x1 - 0.15) + tuple(x0 + (x1 - x0) * k / 3 for k in (1, 2)) * (x1 - x0 > 4):
            mb.box((x - 0.09, y1 + 0.02, 0), (x + 0.09, y1 + 0.2, z_roof), mats["frame"])
    # mono-pitch roof
    pitch = 0.35
    a = V(x0 - 0.2, y_front, z_roof + 0.45)
    b = V(x1 + 0.2, y_front, z_roof + 0.45)
    mb.beam(V(x0 - 0.2, y1, z_roof), V(x1 + 0.2, y1, z_roof), 0.16, 0.18, mats["frame"])
    sub_m = Matrix.Translation(V((x0 + x1) / 2, y_front - depth / 2 - 0.1, z_roof + 0.28)) @ Matrix.Rotation(-pitch, 4, 'X')
    mb.box((-(x1 - x0) / 2 - 0.25, -depth / 2 - 0.35, -0.06), ((x1 - x0) / 2 + 0.25, depth / 2 + 0.2, 0.06), mats["roof"], matrix=sub_m)
    # deck
    mb.box((x0, y1 - 0.1, 0), (x1, y_front, 0.15), mats["deck"])


def awning(mb, rng, x0, x1, y_front, z, depth, mats):
    m = Matrix.Translation(V((x0 + x1) / 2, y_front - depth / 2, z)) @ Matrix.Rotation(-0.45, 4, 'X')
    mb.box((-(x1 - x0) / 2, -depth / 2, -0.02), ((x1 - x0) / 2, depth / 2, 0.02), mats["cloth"], matrix=m)
    # scalloped valance
    n = int((x1 - x0) / 0.4)
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        yv = y_front - depth * math.cos(0.45) - 0.02
        zv = z - depth / 2 * math.sin(0.45) - 0.12
        mb.obox(V(x, yv, zv), ((x1 - x0) / n * 0.95, 0.02, 0.22), 0, mats["cloth"])
    for x in (x0 + 0.05, x1 - 0.05):
        mb.beam(V(x, y_front, z + 0.15), V(x, y_front - depth * 0.95, z - 0.35), 0.04, 0.04, mats["iron"])


def rubble(mb, rng, x0, x1, y0, y1, count, mats):
    for _ in range(count):
        x = rng.uniform(x0, x1)
        y = rng.uniform(y0, y1)
        r = rng.uniform(0.12, 0.35)
        mb.blob(V(x, y, r * 0.3), r, mats["stone_trim"], subdiv=1,
                noise=lambda d, s=rng.random(): 0.75 + 0.35 * abs(math.sin(d.x * 5 + s * 9) * math.cos(d.y * 4 + d.z * 3)),
                scale=(1.2, 1, 0.6))


# ----------------------------------------------------------------------------- recipes

BASE_MATS = {
    "trim": "light_wood", "sill": "stone_block", "glass": "glass", "shutter": "light_wood",
    "door": "aged_wood", "iron": "metal", "frame": "timber", "stone_trim": "stone_block",
    "roof": "roof_tiles", "soffit": "timber", "ridge": "roof_tiles", "gable": "plaster",
    "chimney": "stone", "chimney_pot": "brick", "wall": "plaster", "moss": "moss", "foliage": "leaves_broad",
    "deck": "aged_wood", "cloth": "fabric_red", "sign_face": "light_wood",
}


def _mat_spec(style, roof):
    m = dict(BASE_MATS)
    m["wall"] = WALL_STYLES[style]["wall"]
    m["gable"] = m["wall"] if style not in ("stone", "ashlar") else m["wall"]
    m["roof"] = roof
    m["ridge"] = roof if roof != "thatch" else "thatch"
    return m


def building(seed, kind="house", params=None):
    """Main entry. Returns (MeshBuilder, material spec dict, metadata)."""
    rng = random.Random(seed)
    p = dict(params or {})
    K = kind

    defaults = {
        "house":      dict(W=(6.0, 9.0), D=(5.0, 6.5), storeys=(1, 2), styles=["timber_plaster", "timber_ochre", "timber_rose", "stone", "plank"],
                           roofs=["thatch", "roof_tiles", "roof_slate", "roof_shingle"], pitch=(38, 52), roof_kind=["gable", "gable", "hip"]),
        "cabin":      dict(W=(4.5, 6.5), D=(4.0, 5.0), storeys=(1, 1), styles=["plank"], roofs=["roof_shingle", "thatch"], pitch=(32, 45), roof_kind=["gable"]),
        "tavern":     dict(W=(10.0, 13.0), D=(7.0, 9.0), storeys=(2, 3), styles=["timber_plaster", "timber_ochre"], roofs=["roof_tiles", "roof_slate"], pitch=(42, 52), roof_kind=["gable"]),
        "shop":       dict(W=(5.0, 7.0), D=(6.0, 8.0), storeys=(2, 2), styles=["timber_plaster", "timber_rose", "brick"], roofs=["roof_tiles", "roof_slate"], pitch=(45, 55), roof_kind=["gable"]),
        "blacksmith": dict(W=(6.0, 8.0), D=(5.0, 6.0), storeys=(1, 1), styles=["stone"], roofs=["roof_slate", "roof_shingle"], pitch=(30, 40), roof_kind=["gable"]),
        "warehouse":  dict(W=(12.0, 18.0), D=(7.0, 9.0), storeys=(1, 2), styles=["plank", "brick", "stone"], roofs=["roof_shingle", "roof_slate"], pitch=(25, 35), roof_kind=["gable"]),
        "church":     dict(W=(13.0, 17.0), D=(7.0, 8.5), storeys=(1, 1), styles=["ashlar", "stone"], roofs=["roof_slate"], pitch=(50, 58), roof_kind=["gable"]),
    }
    if K in ("tower", "ruined_tower"):
        return tower(rng, seed, p, ruin=(K == "ruined_tower"))
    if K == "castle":
        return castle(rng, seed, p)
    if K == "bridge":
        return bridge(rng, seed, p)
    ruin = None
    if K.startswith("ruined_"):
        K = K[len("ruined_"):]
        ruin = {"level": rng.uniform(0.45, 0.95), "phase": rng.uniform(0, 6), "breach": rng.uniform(0.4, 0.9)}
    d = defaults[K]
    W = p.get("width", rng.uniform(*d["W"]))
    D = p.get("depth", rng.uniform(*d["D"]))
    n_st = p.get("storeys", rng.randint(*d["storeys"]))
    style = p.get("style", rng.choice(d["styles"]))
    roof = p.get("roof", rng.choice(d["roofs"]))
    if style == "plank" and roof == "roof_tiles":
        roof = "roof_shingle"
    pitch = p.get("pitch", rng.uniform(*d["pitch"]))
    roof_kind = p.get("roof_kind", rng.choice(d["roof_kind"]))
    if roof == "thatch":
        pitch = max(pitch, 45)
    storey_h = p.get("storey_height", rng.uniform(2.6, 3.0) if K != "church" else rng.uniform(6.0, 7.5))
    if K == "warehouse":
        storey_h = rng.uniform(3.2, 4.0)
    t = 0.3 if style in ("stone", "ashlar", "brick") else 0.22
    plinth = 0.0 if style in ("stone", "ashlar") else rng.uniform(0.35, 0.7)
    if style == "plank":
        plinth = rng.uniform(0.3, 0.5)
    jetty = p.get("jetty", rng.uniform(0.25, 0.45) if (n_st > 1 and WALL_STYLES[style]["frame"] and rng.random() < 0.6) else 0.0)
    paint = rng.choice(PALETTE_PAINT)
    mats = _mat_spec(style, roof)
    mats = {k: k for k in mats}  # keys; resolved to presets by the job runner
    spec = _mat_spec(style, roof)
    if K == "blacksmith":
        spec["cloth"] = "fabric_linen"
    if K == "shop":
        spec["cloth"] = rng.choice(["fabric_red", "fabric_violet"])
    mb = MeshBuilder(f"{kind}_{seed}")

    x0, x1, y0, y1 = -W / 2, W / 2, -D / 2, D / 2
    z = 0.0
    formal = K in ("church", "tavern") or rng.random() < 0.3
    flower = K in ("house", "shop", "tavern") and rng.random() < 0.6
    if ruin:
        flower = False
    for s in range(n_st):
        jx = jetty * s
        storey_ring(mb, rng, x0, x1, y0 - jx, y1 + jx, z, storey_h, t, style, mats, s, n_st, K, "S", formal,
                    ruin=ruin, paint=paint, plinth_h=plinth, shutters=K not in ("warehouse", "church"),
                    flowerboxes=flower, win_w=(0.9 if K != "church" else 1.0), win_h=(None if K != "church" else 3.6))
        if s > 0 and jetty > 0 and ruin is None:
            # joist ends under the overhang + floor band
            for yy, sgn in ((y0 - jx, -1), (y1 + jx, 1)):
                n = int(W / 0.6)
                for k in range(n):
                    x = x0 + (k + 0.5) * W / n
                    mb.box((x - 0.07, yy - 0.02 * sgn - (0.12 if sgn < 0 else 0), z - 0.18), (x + 0.07, yy + (0.12 if sgn > 0 else 0), z - 0.02), "frame")
        z += storey_h
        if s < n_st - 1 and ruin is None:
            mb.box((x0 - 0.05, y0 - jetty * (s + 1) - 0.05, z - 0.12), (x1 + 0.05, y1 + jetty * (s + 1) + 0.05, z), "frame")
    top_jx = jetty * (n_st - 1)
    ry0, ry1 = y0 - top_jx, y1 + top_jx
    eave = z
    ridge_top = eave
    if ruin is None:
        frame = WALL_STYLES[style]["frame"]
        thick = 0.35 if roof == "thatch" else 0.18
        oh = 0.55 if roof == "thatch" else rng.uniform(0.3, 0.5)
        if roof_kind == "hip" or K == "church" and False:
            ridge_top = hip_roof(mb, x0, x1, ry0, ry1, eave, pitch, oh, thick, mats)
        else:
            axis = "x" if W >= (ry1 - ry0) else "y"
            ridge_top = gable_roof(mb, x0, x1, ry0, ry1, eave, pitch, oh, thick, mats, axis, True, t, frame, rng)
        # chimneys
        nch = {"house": rng.choice([1, 1, 2]), "cabin": 1, "tavern": 2, "shop": 1, "blacksmith": 1,
               "warehouse": rng.choice([0, 1]), "church": 0}[K]
        for c in range(nch):
            cx = rng.uniform(x0 + 0.8, x1 - 0.8) if c == 0 else -rng.uniform(x0 + 0.8, x1 - 0.8) * 0.8
            cy = rng.uniform(-0.4, 0.4)
            chimney(mb, rng, cx, cy, eave - 0.5, ridge_top + rng.uniform(0.5, 1.1), mats, 0.6 if K != "blacksmith" else 0.9)
    else:
        rubble(mb, rng, x0 - 1.2, x1 + 1.2, y0 - 1.2, y1 + 1.2, int(W * D / 3), mats)
        # a few charred rafters leaning on the remains
        for k in range(rng.randint(1, 3)):
            xa = rng.uniform(x0 + 0.5, x1 - 0.5)
            mb.beam(V(xa, y0 + 0.3, rng.uniform(0.2, 1.0)), V(xa + rng.uniform(-1, 1), y1 - 0.3, eave * ruin["level"] * 0.8),
                    0.14, 0.16, "frame")

    # type-specific features
    if K == "tavern" and ruin is None:
        hanging_sign(mb, rng, V(x0 + W * 0.25, y0 - 0.12, storey_h * 0.85), V(0, -1, 0), mats, paint)
        if rng.random() < 0.7:
            porch(mb, rng, -1.8, 1.8, y0, storey_h * 0.82, 1.6, mats)
        if rng.random() < 0.5:
            # rear wing (L-shape) with its own cross-gable
            wx0, wx1 = x1 - rng.uniform(4, 5.5), x1
            wy0, wy1 = y1, y1 + rng.uniform(3.5, 5)
            storey_ring(mb, rng, wx0, wx1, wy0 - t, wy1, 0, storey_h, t, style, mats, 0, 1, "house", "E", False,
                        paint=paint, plinth_h=plinth, skip_sides=("S",))
            gable_roof(mb, wx0, wx1, wy0 - 0.5, wy1, storey_h, pitch, 0.35, 0.18, mats, "y", True, t, True, rng)
    if K == "shop" and ruin is None:
        awning(mb, rng, x0 + 0.4, x1 - 0.4, y0, storey_h * 0.9, 1.3, mats)
        hanging_sign(mb, rng, V(x1 - 0.2, y0 - 0.12, storey_h * 1.15), V(0, -1, 0), mats, paint)
    if K == "cabin":
        porch(mb, rng, x0 + 0.3, x1 - 0.3, y0, 2.3, 1.5, mats)
        # stacked log ends at corners
        for (cx, cy) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
            for k in range(int(storey_h / 0.28)):
                mb.cylinder(V(cx, cy, k * 0.28 + 0.14 + plinth) + V(0, 0, 0), 0.14, 0.01, 8, "frame", smooth=True)
                mb.beam(V(cx - 0.25, cy, k * 0.28 + 0.14 + plinth), V(cx + 0.25, cy, k * 0.28 + 0.14 + plinth), 0.24, 0.24, "frame")
    if K == "blacksmith" and ruin is None:
        # open forge lean-to on the east side
        lx0, lx1 = x1, x1 + rng.uniform(3.0, 4.0)
        ly0, ly1 = y0, y1 - 0.5
        for (px, py) in ((lx1 - 0.15, ly0 + 0.15), (lx1 - 0.15, ly1 - 0.15), (lx1 - 0.15, (ly0 + ly1) / 2)):
            mb.box((px - 0.12, py - 0.12, 0), (px + 0.12, py + 0.12, 2.5), "frame")
        m = Matrix.Translation(V((lx0 + lx1) / 2, (ly0 + ly1) / 2, 2.75)) @ Matrix.Rotation(-0.25, 4, 'Y')
        mb.box((-(lx1 - lx0) / 2 - 0.3, -(ly1 - ly0) / 2 - 0.3, -0.06), ((lx1 - lx0) / 2 + 0.3, (ly1 - ly0) / 2 + 0.3, 0.06), "roof", matrix=m)
        # forge hearth + hood + anvil + trough
        fx, fy = lx0 + 0.9, (ly0 + ly1) / 2 + 0.6
        mb.box((fx - 0.7, fy - 0.6, 0), (fx + 0.7, fy + 0.6, 0.85), "chimney")
        mb.box((fx - 0.55, fy - 0.45, 0.85), (fx + 0.55, fy + 0.45, 0.92), "moss" if False else "iron")
        mb.lathe([(0.9, 0), (0.3, 0.9)], 4, "chimney", V(fx, fy, 1.6), angle0=math.pi / 4, smooth=False)
        mb.box((fx - 0.3, fy - 0.3, 2.5), (fx + 0.3, fy + 0.3, eave + 2.2), "chimney")
        ax, ay = fx + 1.4, fy - 1.3
        mb.box((ax - 0.2, ay - 0.2, 0), (ax + 0.2, ay + 0.2, 0.55), "frame")
        mb.box((ax - 0.35, ay - 0.13, 0.55), (ax + 0.3, ay + 0.13, 0.78), "iron")
        mb.lathe([(0.13, 0), (0.0, 0.01)], 4, "iron", V(ax - 0.35, ay, 0.66), smooth=False)
        mb.box((lx0 + 0.2, ly0 + 0.2, 0), (lx0 + 1.4, ly0 + 0.7, 0.55), "deck")
    if K == "warehouse" and ruin is None:
        mb.beam(V(0, y0 + 0.3, eave + 0.2), V(0, y0 - 1.2, eave + 0.2), 0.2, 0.2, "frame")
        mb.cylinder(V(0, y0 - 1.1, eave - 0.3), 0.12, 0.25, 10, "iron")
        mb.beam(V(0, y0 - 1.1, eave - 0.1), V(0, y0 - 1.1, 1.2), 0.02, 0.02, "iron")
        for k in range(rng.randint(2, 5)):
            cx = rng.uniform(x0 + 1, x1 - 1)
            s = rng.uniform(0.5, 0.8)
            mb.obox(V(cx, y0 - 1.0 - rng.random(), s / 2), (s, s, s), rng.uniform(0, 1), "deck")
    if K == "church":
        # buttresses along the long sides
        n = int(W / 3)
        for k in range(1, n):
            x = x0 + W * k / n
            for yy, sgn in ((y0, -1), (y1, 1)):
                # stepped buttress: deep base, shallower upper stage
                y_in, y_out = yy, yy + sgn * 0.8
                mb.box((x - 0.3, min(y_in, y_out), 0), (x + 0.3, max(y_in, y_out), storey_h * 0.45), "stone_trim")
                y_out2 = yy + sgn * 0.45
                mb.box((x - 0.25, min(y_in, y_out2), storey_h * 0.45), (x + 0.25, max(y_in, y_out2), storey_h * 0.8), "stone_trim")
        # bell tower at the west end, entrance at its foot
        tw = rng.uniform(3.2, 4.0)
        th = storey_h + rng.uniform(5.5, 8.0)
        tx0, tx1 = x0 - tw + 0.3, x0 + 0.3
        ty0, ty1 = -tw / 2, tw / 2
        sub_rng = random.Random(seed + 77)
        tower_square(mb, sub_rng, tx0, tx1, ty0, ty1, th, t, mats, ruin)
        if ruin is None:
            hip_roof(mb, tx0, tx1, ty0, ty1, th, rng.uniform(68, 75), 0.25, 0.15, mats)

    meta = {"kind": kind, "width": round(W, 2), "depth": round(D, 2), "storeys": n_st, "style": style,
            "roof": roof, "roof_kind": roof_kind, "pitch": round(pitch, 1), "jetty": round(jetty, 2),
            "ruin": bool(ruin), "height": round(ridge_top, 2)}
    mb.collision.append({"type": "box", "center": [0, 0, eave / 2], "size": [W, D + 2 * top_jx, eave]})
    return mb, spec, meta


def tower_square(mb, rng, x0, x1, y0, y1, h, t, mats, ruin):
    """Square bell tower with belfry openings on all four sides."""
    W, D = x1 - x0, y1 - y0
    walls = [("S", V(x0, y0, 0), V(1, 0, 0), W), ("E", V(x1, y0 + t, 0), V(0, 1, 0), D - 2 * t),
             ("N", V(x1, y1, 0), V(-1, 0, 0), W), ("W", V(x0, y1 - t, 0), V(0, -1, 0), D - 2 * t)]
    for side, o, d, L in walls:
        f, out_n = straight_map(o, d, t)
        ops = [(L / 2 - 0.45, L / 2 + 0.45, h - 2.6, h - 0.6, "belfry")]
        if side == "W":
            ops.append((L / 2 - 0.7, L / 2 + 0.7, 0, 2.6, "door"))
        else:
            ops.append((L / 2 - 0.15, L / 2 + 0.15, h * 0.4, h * 0.4 + 1.2, "slit"))
        xs = lines([0, L] + [o_[0] for o_ in ops] + [o_[1] for o_ in ops], lo=0, hi=L)
        ys = lines([0, h] + [o_[2] for o_ in ops] + [o_[3] for o_ in ops], lo=0, hi=h)

        def keep(i, j, ops=ops, xs=xs, ys=ys):
            cu, cv = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            return not any(a < cu < b and c < cv < e for (a, b, c, e, k) in ops)
        grid_wall(mb, xs, ys, keep, lambda i, j: "wall", f)
        for (u0, u1, v0, v1, k) in ops:
            if k == "door":
                add_door(mb, rng, f, out_n, u0, u1, v1, t, mats, (0.45, 0.25, 0.2, 1))
    # string course and belfry floor
    mb.box((x0 - 0.1, y0 - 0.1, h - 2.75), (x1 + 0.1, y1 + 0.1, h - 2.6), "stone_trim")
    mb.box((x0 - 0.12, y0 - 0.12, h - 0.1), (x1 + 0.12, y1 + 0.12, h + 0.05), "stone_trim")


def tower(rng, seed, p, ruin=False):
    """Round stone tower: storeys of ring walls with slit windows, crenellated or conical top."""
    mb = MeshBuilder(f"tower_{seed}")
    R = p.get("radius", rng.uniform(2.4, 3.6))
    n = p.get("storeys", rng.randint(3, 5))
    sh = rng.uniform(3.0, 3.6)
    H = n * sh
    t = 0.45
    top = p.get("top", rng.choice(["cone", "cone", "crenel"]))
    if ruin:
        top = "broken"
    circ = math.tau * R
    segs = 28
    xs = [circ * k / segs for k in range(segs + 1)]
    ys_set = [0, H]
    ops = []
    door_u = circ * 0.75  # facing -Y
    ops.append((door_u - 0.6, door_u + 0.6, 0, 2.3, "door"))
    for s in range(n):
        for k in range(rng.randint(1, 3)):
            u = rng.uniform(0, circ)
            if abs(u - door_u) < 1.5 and s == 0:
                continue
            v0 = s * sh + rng.uniform(1.0, 1.5)
            ops.append((u - 0.26, u + 0.26, v0, v0 + rng.uniform(1.0, 1.4), "slit"))
    for (a, b, c, e, k) in ops:
        xs += [a, b]
        ys_set += [c, e]
    crenel_h = 0.9
    if top == "crenel":
        ys_set.append(H + crenel_h)
    ys_set += [s * sh for s in range(n)]
    xs = lines(xs, lo=0, hi=circ)
    ys = lines(ys_set, lo=0, hi=H + (crenel_h if top == "crenel" else 0))
    phase = rng.uniform(0, 6)
    breach = rng.uniform(0, circ)

    def keep(i, j):
        cu, cv = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
        if any(a < cu < b and c < cv < e for (a, b, c, e, k) in ops):
            return False
        if cv > H:
            return int(cu / (circ / 14)) % 2 == 0
        if ruin:
            lim = H * (0.55 + 0.25 * math.sin(cu / R * 2 + phase)) - 3.5 * math.exp(-((cu - breach) / 1.6) ** 2)
            return cv < lim
        return True

    f = ring_map(V(0, 0, 0), R, t, circ)
    grid_wall(mb, xs, ys, keep, lambda i, j: "wall", f, wrap=True, top_mat="moss" if ruin else None,
              col=lambda i, j: (0.85 + 0.15 * min(1, ys[j] / 3),) * 3 + (1,))
    mats = {k: k for k in BASE_MATS}
    # door at the foot
    a = door_u / R
    out_n = V(math.cos(a), math.sin(a), 0)
    tangent = V(-math.sin(a), math.cos(a), 0)
    centre = out_n * (R - t * 0.6)
    yaw = math.atan2(tangent.y, tangent.x)
    for k in range(6):
        mb.obox(centre + tangent * ((k - 2.5) * 0.2) + V(0, 0, 1.1), (0.19, 0.08, 2.2), yaw, "door")
    mb.obox(out_n * (R + 0.4) + V(0, 0, 0.08), (1.6, 0.9, 0.16), yaw, "stone_trim")
    # string courses
    for s in range(1, n):
        if not ruin or s * sh < H * 0.5:
            mb.lathe([(R + 0.1, s * sh - 0.15), (R + 0.1, s * sh)], segs, "stone_trim", cap_bottom=True, cap_top=True,
                     smooth=False)
    if top == "cone":
        mb.lathe([(R + 0.25, H - 0.3), (R + 0.25, H)], segs, "stone_trim", smooth=False)
        cone_roof(mb, 0, 0, H, R, R * rng.uniform(1.4, 2.2), 0.45, mats, segs)
    elif top == "crenel":
        mb.lathe([(R + 0.3, H - 0.35), (R + 0.3, H)], segs, "stone_trim", smooth=False)
        mb.cylinder(V(0, 0, H - 0.3), R - t + 0.02, 0.2, segs, "stone_trim", smooth=False)
    else:
        rubble(mb, rng, -R - 2, R + 2, -R - 2, R + 2, 22, mats)
    spec = {k: v for k, v in BASE_MATS.items()}
    spec["wall"] = rng.choice(["stone", "stone_block"])
    spec["roof"] = rng.choice(["roof_slate", "roof_shingle", "roof_tiles"])
    mb.collision.append({"type": "cylinder", "center": [0, 0, H / 2], "radius": R, "height": H})
    meta = {"kind": "ruined_tower" if ruin else "tower", "radius": round(R, 2), "storeys": n, "top": top, "height": round(H, 2)}
    return mb, spec, meta


def castle(rng, seed, p):
    """Compact castle: four crenellated curtain walls, round corner towers, gatehouse, keep."""
    mb = MeshBuilder(f"castle_{seed}")
    S = p.get("size", rng.uniform(22, 30))
    wh = rng.uniform(6, 8)
    t = 1.2
    h = S / 2
    walls = [("S", V(-h, -h, 0), V(1, 0, 0), S), ("E", V(h, -h + t, 0), V(0, 1, 0), S - 2 * t),
             ("N", V(h, h, 0), V(-1, 0, 0), S), ("W", V(-h, h - t, 0), V(0, -1, 0), S - 2 * t)]
    mats = {k: k for k in BASE_MATS}
    for side, o, d, L in walls:
        f, out_n = straight_map(o, d, t)
        ops = []
        if side == "S":
            ops.append((L / 2 - 1.5, L / 2 + 1.5, 0, 4.0, "gate"))
        mer = 0.9
        xs = lines([0, L] + [a for o_ in ops for a in o_[:2]] + subdivide(0, L, mer), lo=0, hi=L)
        ys = lines([0, wh, wh + 1.0] + [a for o_ in ops for a in o_[2:4]], lo=0, hi=wh + 1.0)

        def keep(i, j, ops=ops, xs=xs, ys=ys):
            cu, cv = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(a < cu < b and c < cv < e for (a, b, c, e, k) in ops):
                return False
            if cv > wh:
                return i % 2 == 0
            return True
        grid_wall(mb, xs, ys, keep, lambda i, j: "wall", f)
        if side == "S":
            # portcullis bars and gatehouse towers
            for k in range(7):
                u = L / 2 - 1.4 + k * 2.8 / 6
                mb.beam(f(u, 1.6, 0.5), f(u, 4.0, 0.5), 0.07, 0.07, "iron")
            for k in range(3):
                mb.beam(f(L / 2 - 1.5, 2.0 + k * 0.7, 0.5), f(L / 2 + 1.5, 2.0 + k * 0.7, 0.5), 0.07, 0.07, "iron")
    # corner towers
    for (cx, cy) in ((-h, -h), (h, -h), (h, h), (-h, h)):
        R = rng.uniform(2.6, 3.2)
        th = wh + rng.uniform(3, 5)
        sub = random.Random(rng.random())
        sub_mb, _, _ = tower(sub, seed, {"radius": R, "storeys": max(2, int(th / 3.3)), "top": rng.choice(["cone", "crenel"])})
        mb.merge(sub_mb, Matrix.Translation(V(cx, cy, 0)))
    # keep
    kw = rng.uniform(7, 9)
    kx0, ky0 = -kw / 2 + rng.uniform(-2, 2), h - kw - 2.5
    st = random.Random(seed + 5)
    for s in range(3):
        storey_ring(mb, st, kx0, kx0 + kw, ky0, ky0 + kw, s * 3.4, 3.4, 0.6, "ashlar", mats, s, 3, "church", "S", True,
                    shutters=False, win_w=0.5, win_h=1.4)
    hip_roof(mb, kx0, kx0 + kw, ky0, ky0 + kw, 10.2, 55, 0.3, 0.2, mats)
    spec = dict(BASE_MATS)
    spec["wall"] = "stone_block"
    spec["roof"] = "roof_slate"
    mb.collision.append({"type": "box", "center": [0, 0, wh / 2], "size": [S, S, wh]})
    return mb, spec, {"kind": "castle", "size": round(S, 1), "wall_height": round(wh, 1), "keep_width": round(kw, 1)}


def bridge(rng, seed, p):
    """Stone arch bridge (1-3 arches) or timber trestle bridge."""
    mb = MeshBuilder(f"bridge_{seed}")
    kind = p.get("material", rng.choice(["stone", "stone", "timber"]))
    L = p.get("span", rng.uniform(10, 18))
    Wd = rng.uniform(3.0, 4.2)
    mats = {k: k for k in BASE_MATS}
    spec = dict(BASE_MATS)
    if kind == "stone":
        n_arch = 1 if L < 12 else rng.choice([2, 3])
        hump = rng.uniform(0.6, 1.4)
        top_base = rng.uniform(2.8, 3.6)
        segs = 48
        pier = 1.0

        def deck(x):  # top surface height, humped
            return top_base + hump * math.cos((x / L) * math.pi) ** 2 if abs(x) < L / 2 else top_base

        def deck2(x):
            u = x / (L / 2 + 1.5)
            return top_base + hump * max(0, 1 - u * u)
        arch_w = (L - pier * (n_arch - 1)) / n_arch

        def arch(x):  # underside height (0 = water line) at x
            xx = x + L / 2
            for a in range(n_arch):
                a0 = a * (arch_w + pier)
                if a0 <= xx <= a0 + arch_w:
                    t_ = (xx - a0) / arch_w
                    rise = arch_w * 0.45
                    return max(0.0, math.sin(t_ * math.pi) ** 0.8 * rise)
            return 0.0
        xs = [-L / 2 - 2.0] + [-L / 2 + L * k / segs for k in range(segs + 1)] + [L / 2 + 2.0]
        y0, y1 = -Wd / 2, Wd / 2
        front, back, top, bot = [], [], [], []
        for x in xs:
            zt = deck2(x)
            zb = arch(x) if -L / 2 <= x <= L / 2 else 0.0
            zb = min(zb, zt - 0.6)
            front.append((mb.add_vert(V(x, y0, zb)), mb.add_vert(V(x, y0, zt))))
            back.append((mb.add_vert(V(x, y1, zb)), mb.add_vert(V(x, y1, zt))))
        for i in range(len(xs) - 1):
            fb0, ft0 = front[i]
            fb1, ft1 = front[i + 1]
            bb0, bt0 = back[i]
            bb1, bt1 = back[i + 1]
            mb.add_face([fb0, fb1, ft1, ft0], "wall")
            mb.add_face([bb1, bb0, bt0, bt1], "wall")
            mb.add_face([ft0, ft1, bt1, bt0], "deck_stone")
            mb.add_face([fb1, fb0, bb0, bb1], "wall")
        mb.add_face([front[0][0], front[0][1], back[0][1], back[0][0]], "wall")
        mb.add_face([back[-1][0], back[-1][1], front[-1][1], front[-1][0]], "wall")
        # parapets with coping
        for yy, sgn in ((y0, -1), (y1, 1)):
            pts = [V(x, yy - sgn * 0.0 + (0.18 if sgn < 0 else -0.18), deck2(x) + 0.45) for x in xs]
            for a, b in zip(pts, pts[1:]):
                mb.beam(a, b, 0.36, 0.9, "wall")
                mb.beam(a + V(0, 0, 0.5), b + V(0, 0, 0.5), 0.46, 0.12, "stone_trim")
        # cutwaters at piers
        for a in range(1, n_arch):
            x = -L / 2 + a * (arch_w + pier) - pier / 2
            m = Matrix.Translation(V(x, y0, 0))
            mb.prism([(-pier / 2, 0), (pier / 2, 0), (0, -1.0)], 2.2, "stone_trim",
                     Matrix(((1, 0, 0, x), (0, 1, 0, y0), (0, 0, 1, -0.3), (0, 0, 0, 1))))
            mb.prism([(pier / 2, 0), (-pier / 2, 0), (0, 1.0)], 2.2, "stone_trim",
                     Matrix(((1, 0, 0, x), (0, 1, 0, y1), (0, 0, 1, -0.3), (0, 0, 0, 1))))
        spec["wall"] = rng.choice(["stone", "stone_block"])
        spec["deck_stone"] = "cobbles"
        meta = {"kind": "bridge", "material": "stone", "span": round(L, 1), "arches": n_arch, "width": round(Wd, 1)}
        mb.collision.append({"type": "deck", "center": [0, 0, top_base], "size": [L + 4, Wd, 0.5]})
    else:
        H = rng.uniform(1.8, 2.6)
        n = int(L / 2.2)
        for k in range(n + 1):
            x = -L / 2 + L * k / n
            for yy in (-Wd / 2 + 0.15, Wd / 2 - 0.15):
                mb.box((x - 0.13, yy - 0.13, -0.8), (x + 0.13, yy + 0.13, H + 1.0), "frame")
            mb.beam(V(x, -Wd / 2, H - 0.25), V(x, Wd / 2, H - 0.25), 0.2, 0.22, "frame")
            mb.beam(V(x, -Wd / 2 + 0.15, -0.5), V(x, Wd / 2 - 0.15, H - 0.4), 0.1, 0.12, "frame")
        for yy in (-Wd / 2 + 0.6, Wd / 2 - 0.6):
            mb.beam(V(-L / 2 - 0.5, yy, H - 0.1), V(L / 2 + 0.5, yy, H - 0.1), 0.24, 0.22, "frame")
        np_ = int(L / 0.32)
        for k in range(np_):
            x = -L / 2 - 0.4 + (L + 0.8) * (k + 0.5) / np_
            mb.obox(V(x, 0, H + 0.05 + rng.uniform(-0.01, 0.02)), ((L + 0.8) / np_ * 0.93, Wd + rng.uniform(-0.1, 0.15), 0.08),
                    rng.uniform(-0.03, 0.03), "deck")
        for yy in (-Wd / 2 + 0.15, Wd / 2 - 0.15):
            mb.beam(V(-L / 2, yy, H + 1.0), V(L / 2, yy, H + 1.0), 0.12, 0.12, "frame")
            for k in range(n):
                x = -L / 2 + L * k / n
                mb.beam(V(x, yy, H + 0.1), V(x + L / n, yy, H + 0.95), 0.08, 0.08, "frame")
        meta = {"kind": "bridge", "material": "timber", "span": round(L, 1), "width": round(Wd, 1)}
        mb.collision.append({"type": "deck", "center": [0, 0, H], "size": [L + 1, Wd, 0.3]})
    return mb, spec, meta
