"""Environment Artist: trees, bushes, grass, flowers, rocks, cliffs, mushrooms, logs, clusters.

Trees grow recursively: a bent trunk with root flare, branches placed by phyllotaxis with
species-specific angles, length ratios, gravitropism and droop, and leaf-cluster cards on the
outer twigs (alpha-tested atlas from the material library). Every vertex carries a wind-sway
weight (_sway) that rises from 0 at the trunk base to 1 at leaf tips.
"""
from __future__ import annotations

import math
import random

from mathutils import Matrix, Quaternion, Vector

from afb.mesh import MeshBuilder, V

GOLDEN = math.radians(137.5)


# ----------------------------------------------------------------------------- noise

class Noise3:
    """Small seeded value noise + fBm (pure Python, fast enough for a few thousand vertices)."""

    def __init__(self, seed):
        r = random.Random(seed)
        self.p = list(range(256))
        r.shuffle(self.p)
        self.p += self.p
        self.v = [r.random() for _ in range(256)]

    def _h(self, x, y, z):
        return self.v[self.p[self.p[self.p[x & 255] + (y & 255)] + (z & 255)]]

    def noise(self, x, y, z):
        xi, yi, zi = math.floor(x), math.floor(y), math.floor(z)
        xf, yf, zf = x - xi, y - yi, z - zi
        u, v, w = (t * t * (3 - 2 * t) for t in (xf, yf, zf))
        def L(a, b, t):
            return a + (b - a) * t
        c000 = self._h(xi, yi, zi); c100 = self._h(xi + 1, yi, zi)
        c010 = self._h(xi, yi + 1, zi); c110 = self._h(xi + 1, yi + 1, zi)
        c001 = self._h(xi, yi, zi + 1); c101 = self._h(xi + 1, yi, zi + 1)
        c011 = self._h(xi, yi + 1, zi + 1); c111 = self._h(xi + 1, yi + 1, zi + 1)
        return L(L(L(c000, c100, u), L(c010, c110, u), v), L(L(c001, c101, u), L(c011, c111, u), v), w)

    def fbm(self, p, octaves=4, gain=0.5, lac=2.0):
        a, f, s, n = 1.0, 1.0, 0.0, 0.0
        for _ in range(octaves):
            s += a * self.noise(p.x * f, p.y * f, p.z * f)
            n += a
            a *= gain
            f *= lac
        return s / n


def rot_towards(d: Vector, axis_hint: Vector, angle: float) -> Vector:
    axis = d.cross(axis_hint)
    if axis.length < 1e-5:
        axis = d.orthogonal()
    return (Matrix.Rotation(angle, 3, axis.normalized()) @ d).normalized()


# ----------------------------------------------------------------------------- trees

SPECIES = {
    #        height     trunk r   depth  kids   angle(deg)  len ratio  gravity  droop  leaf size  bark          leaves
    "oak":    dict(h=(7, 12), r=(0.28, 0.45), depth=3, kids=(4, 7), ang=(40, 65), ratio=(0.55, 0.75), grav=-0.02, droop=0.05, leaf=(0.9, 1.3), bark="bark_oak", leaves="leaves_broad", crown_start=0.35, tint=(0.95, 1.0, 0.9)),
    "birch":  dict(h=(9, 14), r=(0.14, 0.22), depth=3, kids=(5, 8), ang=(30, 50), ratio=(0.45, 0.6), grav=0.05, droop=0.15, leaf=(0.6, 0.9), bark="bark_birch", leaves="leaves_broad", crown_start=0.4, tint=(1.05, 1.1, 0.8)),
    "willow": dict(h=(7, 10), r=(0.3, 0.45), depth=2, kids=(5, 8), ang=(45, 70), ratio=(0.6, 0.75), grav=0.08, droop=0.0, leaf=(0.55, 0.75), bark="bark_dark", leaves="leaves_broad", crown_start=0.4, tint=(1.0, 1.1, 0.75), weeping=True),
    "dead":   dict(h=(6, 10), r=(0.25, 0.4), depth=3, kids=(3, 5), ang=(35, 70), ratio=(0.5, 0.7), grav=-0.05, droop=0.0, leaf=None, bark="bark_dark", leaves=None, crown_start=0.3, tint=(1, 1, 1)),
}


def _bent_path(start, direction, length, segs, noise, seed_off, wiggle, gravity, droop, rng):
    pts = [Vector(start)]
    d = Vector(direction).normalized()
    step = length / segs
    for i in range(segs):
        p = pts[-1]
        n = Vector((noise.noise(p.x * 0.7 + seed_off, p.y * 0.7, p.z * 0.7) - 0.5,
                    noise.noise(p.x * 0.7, p.y * 0.7 + seed_off, p.z * 0.7) - 0.5,
                    noise.noise(p.x * 0.7, p.y * 0.7, p.z * 0.7 + seed_off) - 0.5))
        d = (d + n * wiggle + Vector((0, 0, gravity)) - Vector((0, 0, droop * (i / segs)))).normalized()
        pts.append(p + d * step)
    return pts


def tree(seed, kind="oak", params=None):
    p = params or {}
    kind = kind if kind in SPECIES or kind == "pine" else "oak"
    if kind == "pine":
        return pine(seed, p)
    sp = SPECIES[kind]
    rng = random.Random(seed)
    noise = Noise3(seed)
    mb = MeshBuilder(f"{kind}_{seed}")
    H = p.get("height", rng.uniform(*sp["h"]))
    R = p.get("trunk_radius", rng.uniform(*sp["r"])) * (H / sum(sp["h"]) * 2) ** 0.7
    detail = p.get("detail", 1.0)
    lean = Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 1)).normalized()
    trunk_len = H * rng.uniform(0.55, 0.75)
    segs = 10
    path = _bent_path((0, 0, -0.15), lean, trunk_len, segs, noise, 3.1, 0.25, 0.02, 0, rng)
    radii = []
    for i in range(len(path)):
        t = i / (len(path) - 1)
        flare = 1 + 0.6 * math.exp(-t * 14)
        radii.append(R * (1 - 0.55 * t) * flare)
    sway = [0.02 + 0.15 * (i / (len(path) - 1)) ** 2 for i in range(len(path))]
    mb.tube(path, radii, 12, "bark", uv_scale=(1.0, 1.0), sway=sway, cap_start=True, cap_end=True)
    # roots: short flaring tubes into the ground
    for k in range(rng.randint(4, 6)):
        a = k / 5 * math.tau + rng.uniform(-0.3, 0.3)
        d = Vector((math.cos(a), math.sin(a), -0.35)).normalized()
        rp = _bent_path((math.cos(a) * R * 0.5, math.sin(a) * R * 0.5, 0.35), d, R * rng.uniform(2.5, 4), 4, noise, k, 0.3, -0.05, 0, rng)
        mb.tube(rp, [R * 0.55 * (1 - i / 4) + 0.02 for i in range(5)], 6, "bark", uv_scale=(1, 1), sway=[0] * 5, cap_start=False)
    leaf_spots = []

    def grow(path, radii, depth, sway0):
        if depth >= sp["depth"]:
            leaf_spots.append((path[-1], (path[-1] - path[-2]).normalized(), sway0))
            return
        n = rng.randint(*sp["kids"])
        n = max(2, int(n * detail)) if depth > 0 else n
        L_parent = sum((path[i + 1] - path[i]).length for i in range(len(path) - 1))
        start_t = sp["crown_start"] if depth == 0 else 0.25
        phase = rng.uniform(0, math.tau)
        for k in range(n):
            t = start_t + (1 - start_t) * (k + rng.uniform(0.2, 0.8)) / n
            idx = min(len(path) - 2, int(t * (len(path) - 1)))
            f = t * (len(path) - 1) - idx
            base = path[idx].lerp(path[idx + 1], f)
            pr = radii[idx] * (1 - f) + radii[idx + 1] * f
            pdir = (path[idx + 1] - path[idx]).normalized()
            ang = math.radians(rng.uniform(*sp["ang"]))
            if depth == 0 and kind == "willow":
                ang *= 0.8
            # phyllotaxis around the parent
            az = phase + k * GOLDEN
            side = pdir.orthogonal().normalized()
            side = Matrix.Rotation(az, 3, pdir) @ side
            d = (pdir * math.cos(ang) + side * math.sin(ang)).normalized()
            L = L_parent * rng.uniform(*sp["ratio"]) * (1.15 - 0.6 * t if depth == 0 else 1.0 - 0.4 * t)
            segs = max(3, 7 - depth * 2)
            cp = _bent_path(base, d, L, segs, noise, depth * 10 + k, 0.35, sp["grav"], sp["droop"] + (0.25 if depth >= 1 else 0), rng)
            r0 = min(pr * 0.75, pr * rng.uniform(0.45, 0.7))
            cr = [r0 * (1 - 0.8 * (i / segs)) + 0.004 for i in range(segs + 1)]
            s0 = sway0
            sw = [s0 + (0.25 + 0.2 * depth) * (i / segs) for i in range(segs + 1)]
            sides = [8, 6, 4, 3][min(depth + 1, 3)]
            mb.tube(cp, cr, sides, "bark", uv_scale=(0.6, 0.8), sway=sw, cap_start=False, cap_end=True)
            grow(cp, cr, depth + 1, sw[-1])
            if depth == sp["depth"] - 1:
                # leaves along the last twigs too, not only at the tips
                for j in range(1, len(cp) - 1, 2):
                    leaf_spots.append((cp[j], (cp[j + 1] - cp[j]).normalized(), sw[j]))
            if sp.get("weeping") and depth >= 1:
                # hanging curtains of leaves from the outer branches
                for j in range(2, len(cp)):
                    if rng.random() < 0.7:
                        hang = rng.uniform(1.5, 3.5) * (H / 9)
                        top = cp[j]
                        strand = [top + Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), -hang * s / 5)) for s in range(6)]
                        mb.tube(strand, [0.012] * 6, 3, "bark", sway=[sw[j] + 0.1 * s for s in range(6)], cap_start=False, cap_end=False)
                        for s in range(1, 6):
                            leaf_spots.append((strand[s], Vector((0, 0, -1)), sw[j] + 0.15 * s))

    grow(path, radii, 0, sway[-1])
    # top leader continues the trunk
    if kind != "dead":
        top = path[-1]
        tp = _bent_path(top, (path[-1] - path[-2]).normalized(), H - trunk_len, 4, noise, 99, 0.3, 0.05, 0, rng)
        mb.tube(tp, [radii[-1] * (1 - i / 4) + 0.005 for i in range(5)], 6, "bark", uv_scale=(0.6, 0.8),
                sway=[sway[-1] + 0.1 * i for i in range(5)], cap_start=False)
        grow(tp, [radii[-1] * (1 - i / 4) + 0.005 for i in range(5)], 1, sway[-1] + 0.4)
    # leaves
    if sp["leaves"]:
        lmin, lmax = sp["leaf"]
        tint = sp["tint"]
        season = p.get("season", "summer")
        for (pos, d, s) in leaf_spots:
            for c in range(2 if kind != "willow" else 1):
                size = rng.uniform(lmin, lmax) * (1.0 if kind != "willow" else 1.0)
                q = rng.randrange(4)
                u0, v0 = (q % 2) * 0.5, (q // 2) * 0.5
                # card: up roughly along the twig, right perpendicular, random roll
                upv = (d + Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(-0.3, 0.6)))).normalized()
                if kind == "willow":
                    upv = Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), -1)).normalized()
                right = upv.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
                k = rng.uniform(0.82, 1.08)
                col = (tint[0] * k, tint[1] * k, tint[2] * k, 1)
                if season == "autumn":
                    col = rng.choice([(1.6, 0.9, 0.35, 1), (1.4, 0.55, 0.25, 1), (1.3, 1.1, 0.4, 1)])
                col = tuple(min(1.0, x) for x in col[:3]) + (1,)
                centre = pos - upv * size * 0.3
                mb.card(centre - upv * 0.0, right * size * 0.5, upv * size, "leaves", uv_rect=(u0, v0, u0 + 0.5, v0 + 0.5),
                        col=col, sway=[min(1, s + 0.2), min(1, s + 0.2), min(1, s + 0.5), min(1, s + 0.5)])
    mats = {"bark": sp["bark"]}
    if sp["leaves"]:
        mats["leaves"] = sp["leaves"]
    if kind == "dead":
        # broken stubs and lichen-grey cast
        pass
    mb.collision.append({"type": "cylinder", "center": [0, 0, trunk_len / 2], "radius": round(R, 3), "height": round(trunk_len, 2)})
    meta = {"species": kind, "height": round(H, 2), "trunk_radius": round(R, 3), "leaf_cards": len(leaf_spots) * 2,
            "season": p.get("season", "summer")}
    return mb, mats, meta


def pine(seed, p):
    rng = random.Random(seed)
    noise = Noise3(seed)
    mb = MeshBuilder(f"pine_{seed}")
    H = p.get("height", rng.uniform(9, 18))
    R = rng.uniform(0.18, 0.32) * (H / 13) ** 0.8
    path = _bent_path((0, 0, -0.1), (rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), 1), H, 12, noise, 1, 0.06, 0.02, 0, rng)
    radii = [R * (1 - 0.92 * i / 12) * (1 + 0.5 * math.exp(-i * 1.5)) + 0.01 for i in range(13)]
    sway = [0.02 + 0.4 * (i / 12) ** 2 for i in range(13)]
    mb.tube(path, radii, 10, "bark", uv_scale=(1, 1), sway=sway)
    first = rng.uniform(0.18, 0.35)
    whorl_gap = rng.uniform(0.45, 0.7)
    shape = rng.choice(["cone", "cone", "narrow", "ragged"])
    z = H * first
    while z < H * 0.96:
        t = z / H
        i = min(11, int(t * 12))
        f = t * 12 - i
        base = path[i].lerp(path[i + 1], f)
        maxlen = H * (0.32 if shape != "narrow" else 0.2) * (1 - t) ** (0.9 if shape != "ragged" else 0.7) + 0.3
        n = rng.randint(4, 6)
        ph = rng.uniform(0, math.tau)
        for k in range(n):
            if shape == "ragged" and rng.random() < 0.3:
                continue
            a = ph + k / n * math.tau + rng.uniform(-0.25, 0.25)
            L = maxlen * rng.uniform(0.75, 1.05)
            d = Vector((math.cos(a), math.sin(a), rng.uniform(-0.25, 0.1) + 0.2 * t)).normalized()
            bp = _bent_path(base, d, L, 4, noise, k + z, 0.2, -0.02, 0.35, rng)
            br = [max(0.008, radii[i] * 0.35 * (1 - j / 4)) for j in range(5)]
            sw = [sway[i] + 0.15 * j for j in range(5)]
            mb.tube(bp, br, 4, "bark", uv_scale=(0.5, 0.8), sway=sw, cap_start=False)
            # needle sprays: drooping cards hanging off each branch segment
            for j in range(1, 5):
                seg_d = (bp[j] - bp[j - 1]).normalized()
                for s in (-1, 1):
                    side = seg_d.cross(Vector((0, 0, 1))).normalized() * s
                    size = rng.uniform(0.7, 1.0) * (0.6 + 0.6 * (1 - t))
                    upv = (seg_d * 0.8 + side * 0.4 + Vector((0, 0, -0.25))).normalized()
                    q = rng.randrange(4)
                    u0, v0 = (q % 2) * 0.5, (q // 2) * 0.5
                    k2 = rng.uniform(0.85, 1.05)
                    mb.card(bp[j - 1] + side * 0.05, side.cross(upv).normalized() * size * 0.5 + Vector((0, 0, 0.08)),
                            upv * size, "needles", uv_rect=(u0, v0, u0 + 0.5, v0 + 0.5),
                            col=(0.9 * k2, k2, 0.9 * k2, 1), sway=min(1.0, sw[j] + 0.3))
        z += whorl_gap * rng.uniform(0.8, 1.2)
    # crown tip spray
    top = path[-1]
    for k in range(3):
        a = k / 3 * math.tau
        mb.card(top + V(0, 0, -0.6), V(math.cos(a) * 0.35, math.sin(a) * 0.35, 0), V(0, 0, 1.0), "needles",
                uv_rect=(0, 0, 0.5, 0.5), col=(0.9, 1, 0.9, 1), sway=1.0)
    mb.collision.append({"type": "cylinder", "center": [0, 0, H * 0.25], "radius": round(R, 3), "height": round(H * 0.5, 2)})
    return mb, {"bark": "bark_pine", "needles": "leaves_needle"}, {"species": "pine", "height": round(H, 2), "shape": shape}


# ----------------------------------------------------------------------------- bush / grass / flowers

def bush(seed, kind="bush", params=None):
    p = params or {}
    rng = random.Random(seed)
    noise = Noise3(seed)
    mb = MeshBuilder(f"bush_{seed}")
    W = p.get("width", rng.uniform(0.8, 2.4))
    Hh = W * rng.uniform(0.5, 0.9)
    style = rng.choice(["round", "spreading", "upright"])
    berries = rng.random() < 0.4
    berry_col = rng.choice([(0.7, 0.08, 0.1, 1), (0.25, 0.2, 0.6, 1), (0.9, 0.75, 0.3, 1)])
    stems = rng.randint(4, 8)
    for s in range(stems):
        a = rng.uniform(0, math.tau)
        out = {"round": 0.55, "spreading": 0.9, "upright": 0.25}[style]
        d = Vector((math.cos(a) * out, math.sin(a) * out, 1)).normalized()
        sp = _bent_path((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), -0.05), d, Hh * rng.uniform(0.7, 1.1), 5, noise, s, 0.6, 0, 0.1, rng)
        mb.tube(sp, [0.03 * (1 - i / 5) + 0.006 for i in range(6)], 4, "bark", sway=[0.1 * i for i in range(6)], cap_start=False)
        for j in range(2, 6):
            for c in range(3):
                pos = sp[j] + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.6, 0.8))) * W * 0.18
                size = rng.uniform(0.45, 0.7) * (W / 1.6) ** 0.5
                upv = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.2, 1))).normalized()
                right = upv.cross(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.3))).normalized()
                q = rng.randrange(4)
                u0, v0 = (q % 2) * 0.5, (q // 2) * 0.5
                k = rng.uniform(0.75, 1.05)
                mb.card(pos - upv * size * 0.4, right * size * 0.5, upv * size, "leaves", uv_rect=(u0, v0, u0 + 0.5, v0 + 0.5),
                        col=(0.9 * k, k, 0.75 * k, 1), sway=0.4 + 0.1 * j)
                if berries and rng.random() < 0.3:
                    mb.blob(pos + upv * 0.05, 0.025, "berry", subdiv=1, col=berry_col, smooth=True)
    mats = {"bark": "bark_oak", "leaves": "leaves_broad"}
    if berries:
        mats["berry"] = "petal"
    return mb, mats, {"width": round(W, 2), "style": style, "berries": berries}


def grass(seed, kind="grass", params=None):
    rng = random.Random(seed)
    mb = MeshBuilder(f"grass_{seed}")
    kind2 = rng.choice(["meadow", "tall", "reed", "tuft"])
    n = {"meadow": 40, "tall": 30, "reed": 22, "tuft": 55}[kind2]
    Hmax = {"meadow": 0.45, "tall": 0.9, "reed": 1.4, "tuft": 0.25}[kind2]
    spread = {"meadow": 0.35, "tall": 0.3, "reed": 0.25, "tuft": 0.15}[kind2]
    base_col = rng.choice([(0.85, 1.0, 0.75), (0.95, 1.0, 0.7), (1.0, 0.95, 0.65)])
    for b in range(n):
        r = spread * math.sqrt(rng.random())
        a = rng.uniform(0, math.tau)
        root = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        h = Hmax * rng.uniform(0.5, 1.0)
        lean_dir = Vector((math.cos(a), math.sin(a), 0)) * rng.uniform(0.1, 0.6) + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0))
        w = rng.uniform(0.012, 0.025) * (1.5 if kind2 == "reed" else 1)
        side = Vector((-math.sin(a), math.cos(a), 0)).normalized()
        segs = 4
        prev = None
        k = rng.uniform(0.8, 1.05)
        for s in range(segs + 1):
            t = s / segs
            c = root + Vector((0, 0, h * t)) + lean_dir * h * t * t
            ww = w * (1 - t * 0.9)
            pair = (c - side * ww, c + side * ww)
            if prev:
                a0, a1 = prev
                b0, b1 = pair
                g = 0.55 + 0.45 * t
                col = (base_col[0] * k * g, base_col[1] * k * g, base_col[2] * k * g, 1)
                uv = [(0.45, (t - 1 / segs)), (0.55, (t - 1 / segs)), (0.55, t), (0.45, t)]
                i = [mb.add_vert(q) for q in (a0, a1, b1, b0)]
                for vi, sv in zip(i, (t - 1 / segs, t - 1 / segs, t, t)):
                    mb.vert_sway[vi] = sv
                mb.add_face(i, "blade", uv=uv, col=col, smooth=True)
                j = [mb.add_vert(q) for q in (a0, a1, b1, b0)]
                for vi, sv in zip(j, (t - 1 / segs, t - 1 / segs, t, t)):
                    mb.vert_sway[vi] = sv
                mb.add_face(list(reversed(j)), "blade", uv=list(reversed(uv)), col=col, smooth=True)
            prev = pair
        if kind2 == "reed" and rng.random() < 0.35:
            tip = root + Vector((0, 0, h)) + lean_dir * h
            mb.tube([tip - Vector((0, 0, 0.12)), tip + Vector((0, 0, 0.06))], [0.018, 0.012], 5, "seedhead", col=(0.45, 0.3, 0.18, 1), sway=[1, 1])
    mats = {"blade": "grass"}
    if kind2 == "reed":
        mats["seedhead"] = "soil"
    return mb, mats, {"style": kind2, "blades": n}


FLOWERS = {
    "daisy":     dict(petals=(12, 18), petal_len=0.035, cup=0.1, col=(1, 1, 0.97), centre=(1.0, 0.8, 0.2), h=(0.18, 0.35)),
    "poppy":     dict(petals=(4, 4), petal_len=0.04, cup=0.6, col=(0.95, 0.15, 0.1), centre=(0.1, 0.08, 0.08), h=(0.3, 0.55)),
    "cornflower":dict(petals=(8, 10), petal_len=0.025, cup=0.3, col=(0.3, 0.4, 0.95), centre=(0.2, 0.2, 0.5), h=(0.3, 0.5)),
    "starbloom": dict(petals=(5, 6), petal_len=0.05, cup=0.25, col=(0.61, 0.52, 0.86), centre=(0.95, 0.85, 0.6), h=(0.25, 0.45), glow=True),
    "buttercup": dict(petals=(5, 5), petal_len=0.018, cup=0.5, col=(1.0, 0.85, 0.15), centre=(0.9, 0.7, 0.1), h=(0.15, 0.3)),
    "bluebell":  dict(bells=True, col=(0.45, 0.45, 0.9), h=(0.2, 0.35)),
    "lupin":     dict(spike=True, col=(0.75, 0.5, 0.9), h=(0.5, 0.9)),
}


def flower(seed, kind="flower", params=None):
    p = params or {}
    rng = random.Random(seed)
    noise = Noise3(seed)
    species = p.get("species") or rng.choice(list(FLOWERS))
    sp = FLOWERS[species]
    mb = MeshBuilder(f"flower_{seed}")
    count = rng.randint(3, 9)
    tint = sp["col"]
    for f in range(count):
        r = 0.15 * math.sqrt(rng.random())
        a = rng.uniform(0, math.tau)
        root = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        h = rng.uniform(*sp["h"])
        stem = _bent_path(root, (rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 1), h, 5, noise, f, 0.3, 0, 0, rng)
        mb.tube(stem, [0.004 + 0.002 * (1 - i / 5) for i in range(6)], 4, "stem", col=(0.35, 0.55, 0.22, 1),
                sway=[i / 5 for i in range(6)], cap_start=False)
        # two leaves at the base
        for l in range(2):
            la = rng.uniform(0, math.tau)
            d = Vector((math.cos(la), math.sin(la), 0.6)).normalized()
            mb.card(root + Vector((0, 0, 0.02)), d.cross(Vector((0, 0, 1))).normalized() * 0.03, d * 0.12, "leaf",
                    uv_rect=(0.1, 0.1, 0.4, 0.4), col=(0.8, 0.95, 0.7, 1), sway=0.3)
        top = stem[-1]
        k = rng.uniform(0.85, 1.1)
        col = (min(1, tint[0] * k), min(1, tint[1] * k), min(1, tint[2] * k), 1)
        if sp.get("bells"):
            arch = [top + Vector((0.03 * s, 0, -0.012 * s * s)) for s in range(5)]
            mb.tube(arch, [0.003] * 5, 3, "stem", col=(0.35, 0.55, 0.22, 1), sway=[1] * 5)
            for b in range(1, 5):
                c = arch[b] - Vector((0, 0, 0.02))
                mb.lathe([(0.0, 0.02), (0.008, 0.016), (0.012, 0.0), (0.014, -0.004)], 6, "petal", c, col=col, cap_bottom=False, cap_top=False)
        elif sp.get("spike"):
            for s in range(14):
                t = s / 14
                c = top - Vector((0, 0, 0.25 * (1 - t)))
                ang = s * GOLDEN
                mb.blob(c + Vector((math.cos(ang), math.sin(ang), 0)) * 0.018 * (1 - t * 0.6), 0.012 * (1 - t * 0.5), "petal",
                        subdiv=1, col=(min(1, col[0] * (0.8 + 0.4 * t)), col[1], col[2], 1))
        else:
            n = rng.randint(*sp["petals"])
            L = sp["petal_len"] * rng.uniform(0.85, 1.2)
            face = Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), 1)).normalized()
            q = face.to_track_quat('Z', 'Y')
            for i in range(n):
                ang = i / n * math.tau
                d = q @ Vector((math.cos(ang), math.sin(ang), sp["cup"])).normalized()
                side = d.cross(face).normalized() * L * (0.35 if n > 8 else 0.55)
                mb.card(top + d * 0.004, side, d * L, "petal", uv_rect=(0, 0, 1, 1), col=col, sway=1.0)
            mb.blob(top + face * 0.004, L * 0.28, "petal", subdiv=1, scale=(1, 1, 0.6), col=(*sp["centre"], 1))
    mats = {"stem": "grass", "leaf": "leaves_broad", "petal": "petal"}
    if sp.get("glow"):
        mats["petal"] = {"preset": "petal", "emissive": ((0.55, 0.45, 0.9), 0.6), "variant": "glow"}
    return mb, mats, {"species": species, "stems": count}


# ----------------------------------------------------------------------------- rocks

def rock(seed, kind="boulder", params=None):
    p = params or {}
    rng = random.Random(seed)
    noise = Noise3(seed)
    mb = MeshBuilder(f"rock_{seed}")
    if kind == "boulder":
        kind = rng.choice(["boulder", "boulder", "slab", "spire", "cluster"])
    shapes = []
    if kind == "cluster":
        for k in range(rng.randint(3, 5)):
            s = rng.uniform(0.4, 1.0) * (1.3 if k == 0 else 0.7)
            shapes.append((Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 0)) * (0.0 if k == 0 else 1.1), s, "boulder"))
    elif kind == "cliff":
        W = rng.uniform(6, 12)
        n = rng.randint(4, 7)
        Hc = rng.uniform(4, 9)
        for k in range(n):
            x = -W / 2 + W * (k + 0.5) / n + rng.uniform(-0.3, 0.3)
            hk = Hc * rng.uniform(0.55, 1.0) * (1 - 0.35 * abs(x) / W)
            shapes.append((Vector((x, rng.uniform(-0.5, 0.5), 0)), hk, "chunk"))
        for k in range(rng.randint(3, 6)):
            shapes.append((Vector((rng.uniform(-W / 2, W / 2), rng.uniform(-2.5, -1.2), 0)), rng.uniform(0.5, 1.4), "boulder"))
    else:
        shapes.append((Vector((0, 0, 0)), p.get("size", rng.uniform(0.6, 2.4)), kind))
    strata_axis = Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), 1)).normalized()
    strata_step = rng.uniform(0.12, 0.3)
    moss_level = rng.uniform(0.35, 0.75)
    for (c, s, sk) in shapes:
        sc = {"boulder": (1.0, rng.uniform(0.7, 1.0), rng.uniform(0.55, 0.85)), "slab": (1.3, 1.0, 0.35),
              "spire": (0.55, 0.5, 1.6), "chunk": (1.0, 0.8, 1.0)}[sk]
        off = rng.uniform(0, 100)
        # superquadric exponent: 2 = round, higher = blockier (fractured, chiselled rock)
        sq = {"boulder": rng.uniform(2.4, 3.4), "slab": 3.5, "spire": 2.6, "chunk": rng.uniform(3.5, 5.0)}[sk]
        sharp = {"boulder": 0.3, "slab": 0.4, "spire": 0.35, "chunk": 0.45}[sk]

        def nf(d, off=off, sharp=sharp, sk=sk, sq=sq):
            box = 1.0 / (abs(d.x) ** sq + abs(d.y) ** sq + abs(d.z) ** sq) ** (1 / sq)
            q = d * 1.6 + Vector((off, off, off))
            n = noise.fbm(q, 4)
            r = box * (0.8 + 0.4 * n)
            r = r * (1 - sharp) + sharp * (round(r * 5) / 5 + 0.1)
            h = d.dot(strata_axis)
            r *= 1 + 0.04 * math.sin(h / strata_step * math.tau)
            return max(0.4, r)

        def fm(nrm, centre):
            m = noise.noise(centre.x * 1.5 + 9, centre.y * 1.5, centre.z * 1.5)
            if nrm.z > 0.7 and m > 1 - moss_level * 0.6 and centre.z > 0.05:
                return "moss"
            return "rock"
        mb.blob(c + Vector((0, 0, s * sc[2] * 0.45)), s * 0.5, "rock", subdiv=4, noise=nf, scale=sc, smooth=True, face_mat=fm)
    # sink the bottom: flatten everything below ground so rocks sit, not float
    for v in mb.verts:
        if v.z < 0:
            v.z = v.z * 0.15
    # colour: darker crevices low down, slight warm/cool variation per rock
    tint = rng.choice([(1, 1, 1), (1.0, 0.97, 0.92), (0.93, 0.96, 1.0)])
    mb.face_col = [(tint[0], tint[1], tint[2], 1)] * len(mb.face_col)
    rk = "rock" if kind != "cliff" else rng.choice(["rock", "rock_dark"])
    xs = [v.x for v in mb.verts]
    ys = [v.y for v in mb.verts]
    zs = [v.z for v in mb.verts]
    mb.collision.append({"type": "box", "center": [0, 0, max(zs) / 2], "size": [max(xs) - min(xs), max(ys) - min(ys), max(zs)]})
    return mb, {"rock": rk, "moss": "moss"}, {"shape": kind, "moss": round(moss_level, 2)}


def mushroom(seed, kind="mushroom", params=None):
    rng = random.Random(seed)
    mb = MeshBuilder(f"mushroom_{seed}")
    species = rng.choice(["fly_agaric", "bolete", "glowcap", "chanterelle", "giant"])
    n = rng.randint(3, 7) if species != "giant" else rng.randint(1, 3)
    scale = 1.0 if species != "giant" else rng.uniform(6, 10)
    for i in range(n):
        r = 0.08 * math.sqrt(rng.random()) * scale
        a = rng.uniform(0, math.tau)
        root = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        h = rng.uniform(0.05, 0.14) * scale
        cr = h * rng.uniform(0.45, 0.8)
        stem_r = cr * 0.22
        lean = Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 1)).normalized()
        q = lean.to_track_quat('Z', 'Y')
        M = Matrix.Translation(root) @ q.to_matrix().to_4x4()
        stem = MeshBuilder()
        stem.lathe([(stem_r * 1.3, 0), (stem_r, h * 0.3), (stem_r * 0.85, h)], 8, "stem", col=(0.95, 0.92, 0.85, 1))
        cap_col = {"fly_agaric": (0.85, 0.12, 0.08, 1), "bolete": (0.55, 0.33, 0.18, 1), "glowcap": (0.45, 0.75, 0.95, 1),
                   "chanterelle": (0.95, 0.65, 0.2, 1), "giant": (0.6, 0.45, 0.8, 1)}[species]
        flat = {"fly_agaric": 0.55, "bolete": 0.6, "glowcap": 0.8, "chanterelle": -0.2, "giant": 0.5}[species]
        prof = [(stem_r * 0.9, h * 0.95), (cr, h * 0.98), (cr * 1.02, h + cr * 0.08), (cr * 0.85, h + cr * 0.35 * max(0.2, flat)),
                (cr * 0.5, h + cr * 0.6 * max(0.25, flat)), (0.0, h + cr * 0.7 * max(0.25, flat))]
        stem.lathe(prof, 14, "cap", col=cap_col, cap_bottom=True, cap_top=False)
        if species == "fly_agaric":
            for s in range(rng.randint(5, 10)):
                th, ph = rng.uniform(0, math.tau), rng.uniform(0.2, 1.1)
                pdir = Vector((math.cos(th) * math.sin(ph), math.sin(th) * math.sin(ph), math.cos(ph)))
                stem.blob(Vector((0, 0, h + cr * 0.1)) + Vector((pdir.x * cr * 0.85, pdir.y * cr * 0.85, pdir.z * cr * 0.55)),
                          cr * 0.08, "stem", subdiv=1, scale=(1, 1, 0.4), col=(1, 1, 0.95, 1))
        mb.merge(stem, M)
    mats = {"stem": "skin", "cap": "skin"}
    if species == "glowcap":
        mats["cap"] = {"preset": "skin", "emissive": ((0.3, 0.6, 0.9), 0.8), "variant": "glow"}
    return mb, mats, {"species": species, "count": n}


def log(seed, kind="log", params=None):
    rng = random.Random(seed)
    noise = Noise3(seed)
    mb = MeshBuilder(f"log_{seed}")
    stump = rng.random() < 0.3
    if stump:
        R = rng.uniform(0.25, 0.5)
        H = rng.uniform(0.3, 0.8)
        path = [Vector((0, 0, -0.05)), Vector((0, 0, H * 0.5)), Vector((0, 0, H))]
        radii = [R * 1.4, R * 1.05, R]
    else:
        L = rng.uniform(2.0, 6.0)
        R = rng.uniform(0.18, 0.45)
        path = _bent_path((-L / 2, 0, R * 0.85), (1, rng.uniform(-0.1, 0.1), 0), L, 8, noise, 2, 0.12, 0, 0, rng)
        radii = [R * (1 - 0.25 * i / 8) for i in range(9)]
    mb.tube(path, radii, 12, "bark", uv_scale=(1, 1), cap_start=False, cap_end=False, sway=[0] * len(path))
    for end, rr, nrm in ((path[0], radii[0], (path[0] - path[1]).normalized()), (path[-1], radii[-1], (path[-1] - path[-2]).normalized())):
        q = nrm.to_track_quat('Z', 'Y')
        ring = [end + q @ Vector((math.cos(a / 12 * math.tau) * rr, math.sin(a / 12 * math.tau) * rr,
                                  rng.uniform(-0.03, 0.03) if not stump else 0)) for a in range(12)]
        cen = end + nrm * rng.uniform(-0.02, 0.05)
        for a in range(12):
            i = [mb.add_vert(cen), mb.add_vert(ring[a]), mb.add_vert(ring[(a + 1) % 12])]
            mb.add_face(i, "endgrain", uv=[(0.5, 0.5), (0.5 + 0.5 * math.cos(a / 12 * math.tau), 0.5 + 0.5 * math.sin(a / 12 * math.tau)),
                                           (0.5 + 0.5 * math.cos((a + 1) / 12 * math.tau), 0.5 + 0.5 * math.sin((a + 1) / 12 * math.tau))])
    # branch stubs
    for k in range(rng.randint(1, 4)):
        i = rng.randint(1, len(path) - 2)
        d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0, 1))).normalized()
        base = path[i]
        mb.tube([base, base + d * (radii[i] + rng.uniform(0.1, 0.35))], [radii[i] * 0.3, radii[i] * 0.2], 5, "bark", sway=[0, 0])
    # moss on upward faces
    for fi, f in enumerate(mb.faces):
        if mb.face_mat[fi] != "bark" or len(f) < 3:
            continue
        a, b, c = (mb.verts[j] for j in f[:3])
        nrm = (b - a).cross(c - a)
        if nrm.length > 0 and nrm.normalized().z > 0.6 and noise.noise(a.x * 2, a.y * 2, 3) > 0.45:
            mb.face_mat[fi] = "moss"
    return mb, {"bark": rng.choice(["bark_oak", "bark_dark", "bark_pine"]), "endgrain": "light_wood", "moss": "moss"}, \
        {"stump": stump, "radius": round(R, 2)}


def cluster(seed, kind="cluster", params=None):
    """Vegetation cluster: a bush or two, grass tufts, flowers and small stones around a centre."""
    rng = random.Random(seed)
    mb = MeshBuilder(f"cluster_{seed}")
    mats = {}
    R = rng.uniform(1.2, 2.5)
    parts = [(bush, 1 if rng.random() < 0.7 else 2), (grass, rng.randint(4, 8)), (flower, rng.randint(2, 5)),
             (rock, rng.randint(1, 3))]
    for fn, n in parts:
        for k in range(n):
            s = rng.randrange(100000)
            kw = {"size": rng.uniform(0.25, 0.6)} if fn is rock else {}
            if fn is bush:
                kw = {"width": rng.uniform(0.7, 1.4)}
            sub, sm, _ = fn(s, "boulder" if fn is rock else None, kw)
            a = rng.uniform(0, math.tau)
            r = R * math.sqrt(rng.random()) * (0.3 if fn is bush else 1)
            M = Matrix.Translation((math.cos(a) * r, math.sin(a) * r, 0)) @ Matrix.Rotation(rng.uniform(0, math.tau), 4, 'Z')
            # keep material keys unique per part type
            prefix = fn.__name__ + "_"
            sub.face_mat = [prefix + m for m in sub.face_mat]
            for key, v in sm.items():
                mats[prefix + key] = v
            mb.merge(sub, M)
    mb.collision = []
    return mb, mats, {"radius": round(R, 2)}
