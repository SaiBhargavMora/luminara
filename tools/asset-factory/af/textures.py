"""Texture Artist: tileable PBR material synthesis with numpy (CPU only, no GPU, no downloads).

Every preset produces a seamless set:
  albedo.png  (sRGB colour)        normal.png (OpenGL / glTF convention, +Y up)
  orm.png     (R=AO, G=roughness, B=metallic: the glTF occlusion + metallicRoughness layout)
  height.png  (16-bit grey, for displacement / parallax)
  meta.json   (tile size in metres, so geometry UVs keep real-world scale)

All noise is periodic, so textures tile without seams. Each preset is seeded, so the same
seed always rebuilds the same pixels. Downloaded CC0 sets (Poly Haven, ambientCG) can replace
any preset: see af/pbr_import.py.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree


# ----------------------------------------------------------------------------- noise primitives

def _grid(n):
    c = (np.arange(n) + 0.5) / n
    return np.meshgrid(c, c)  # u (x), v (y) in [0,1)


def value_noise(rng, n, freq, fx=None, fy=None):
    """Periodic value noise. freq lattice cells per tile (separately on x/y if fx/fy given)."""
    fx = fx or freq
    fy = fy or freq
    g = rng.random((fy, fx))
    u, v = _grid(n)
    x = u * fx
    y = v * fy
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    tx = x - x0
    ty = y - y0
    tx = tx * tx * (3 - 2 * tx)
    ty = ty * ty * (3 - 2 * ty)
    x0 %= fx
    y0 %= fy
    x1 = (x0 + 1) % fx
    y1 = (y0 + 1) % fy
    a = g[y0, x0] * (1 - tx) + g[y0, x1] * tx
    b = g[y1, x0] * (1 - tx) + g[y1, x1] * tx
    return a * (1 - ty) + b * ty


def fbm(rng, n, freq=4, octaves=5, gain=0.5, fx=None, fy=None):
    fx = fx or freq
    fy = fy or freq
    out = np.zeros((n, n))
    amp = 1.0
    tot = 0.0
    for _ in range(octaves):
        out += value_noise(rng, n, 0, fx, fy) * amp
        tot += amp
        amp *= gain
        fx *= 2
        fy *= 2
        if fx > n or fy > n:
            break
    return out / tot


def ridged(rng, n, freq=4, octaves=4):
    return 1 - np.abs(fbm(rng, n, freq, octaves) * 2 - 1)


def voronoi(rng, n, count, jitter=1.0, aspect=(1.0, 1.0), points=None):
    """Periodic Voronoi. Returns F1, F2 distances (in tile units) and the cell index per pixel."""
    if points is None:
        points = rng.random((count, 2))
    sx, sy = aspect
    pts = np.mod(points, 1.0) * [sx, sy]
    tree = cKDTree(pts, boxsize=[sx, sy])
    u, v = _grid(n)
    q = np.stack([u.ravel() * sx, v.ravel() * sy], axis=1)
    q = np.mod(q, [sx, sy])
    d, idx = tree.query(q, k=2)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), idx[:, 0].reshape(n, n)


def blur(a, r):
    """Cheap periodic box blur (two passes) for AO and soft masks."""
    if r < 1:
        return a
    out = a.copy()
    for _ in range(2):
        acc = np.zeros_like(out)
        for s in range(-r, r + 1):
            acc += np.roll(out, s, axis=1)
        out = acc / (2 * r + 1)
        acc = np.zeros_like(out)
        for s in range(-r, r + 1):
            acc += np.roll(out, s, axis=0)
        out = acc / (2 * r + 1)
    return out


def norm01(a):
    lo, hi = float(a.min()), float(a.max())
    return (a - lo) / (hi - lo + 1e-9)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def ramp(t, stops):
    """Map scalar field t (0..1) through colour stops [(pos, '#hex'), ...]."""
    t = np.clip(t, 0, 1)
    pos = np.array([s[0] for s in stops])
    cols = np.array([hexc(s[1]) for s in stops])
    out = np.zeros(t.shape + (3,))
    for c in range(3):
        out[..., c] = np.interp(t, pos, cols[:, c])
    return out


def normal_from_height(h, strength, tile_m, n):
    """Height in metres, strength multiplier. Periodic central differences."""
    px = tile_m / n
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px) * strength
    # image rows grow downwards while v grows upwards in UV space -> flip dy for OpenGL (+Y up)
    nz = np.ones_like(h)
    nrm = np.stack([-dx, dy, nz], axis=-1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return nrm


def ao_from_height(h, n, radius_px=6, power=1.0):
    cav = h - blur(h, radius_px)
    cav = cav / (np.abs(cav).max() + 1e-9)
    return np.clip(1 + cav * 0.6 * power, 0.35, 1.0)


# ----------------------------------------------------------------------------- material result

@dataclass
class PBR:
    albedo: np.ndarray        # HxWx3 0..1 (sRGB-encoded values)
    height: np.ndarray        # HxW metres (relative)
    rough: np.ndarray         # HxW 0..1
    metal: np.ndarray         # HxW 0..1
    alpha: np.ndarray | None = None
    normal_strength: float = 1.0
    ao_power: float = 1.0


# ----------------------------------------------------------------------------- patterns

def _planks(rng, n, rows, base, dark, light, gap=0.012, wet=False, stain=0.0):
    u, v = _grid(n)
    row = np.floor(v * rows).astype(int)
    lv = v * rows - row                                  # 0..1 inside plank (across)
    # each row is cut into planks of random length with random offsets
    seg = np.zeros((n, n))
    tone = np.zeros((n, n))
    ends = np.zeros((n, n))
    for r in range(rows):
        cuts = np.sort(rng.random(rng.integers(1, 3)))
        m = row == r
        uu = u[m]
        k = np.searchsorted(cuts, uu)
        seg[m] = k + r * 7
        d = np.min(np.abs(uu[:, None] - np.concatenate([cuts, cuts + 1, cuts - 1])[None, :]), axis=1)
        ends[m] = d
    ids = np.unique(seg)
    tones = {i: rng.normal(0, 1) for i in ids}
    tone = np.vectorize(tones.get)(seg)
    grain = fbm(rng, n, 0, 5, 0.55, fx=2, fy=40)
    rings = np.sin((v * rows * 3 + fbm(rng, n, 0, 3, fx=3, fy=8) * 6) * math.pi * 2) * 0.5 + 0.5
    knots_f1, _, _ = voronoi(rng, n, rows * 3, aspect=(1, 1))
    knots = 1 - smoothstep(0.0, 0.025, knots_f1)
    edge = np.minimum(lv, 1 - lv)
    groove = smoothstep(0, gap * rows, edge) * smoothstep(0, 0.004, ends)
    t = np.clip(0.5 + tone * 0.12 + (grain - 0.5) * 0.7 + (rings - 0.5) * 0.12 - knots * 0.35, 0, 1)
    alb = ramp(t, [(0, dark), (0.55, base), (1, light)])
    alb *= (0.45 + 0.55 * groove)[..., None]
    weather = fbm(rng, n, 3, 4)
    grey = alb.mean(-1, keepdims=True) * np.array([0.95, 0.95, 0.97])
    wmask = (stain * smoothstep(0.45, 0.85, weather))[..., None]
    alb = alb * (1 - wmask) + grey * 1.1 * wmask
    h = groove * 0.004 + grain * 0.0012 + (rings * 0.0004) - knots * 0.001
    rough = np.clip(0.72 + (grain - 0.5) * 0.2 - knots * 0.1, 0, 1)
    if wet:
        alb = alb ** 1.35 * 0.8
        puddle = smoothstep(0.5, 0.7, fbm(rng, n, 3, 4))
        rough = np.clip(rough * 0.45 - puddle * 0.15, 0.08, 1)
    return PBR(alb, h, rough, np.zeros((n, n)), normal_strength=1.0)


def _bricks(rng, n, rows, cols, mortar_w, colors, mortar_col, chip=0.4, rough_mortar=0.95):
    u, v = _grid(n)
    r = np.floor(v * rows)
    off = (r % 2) * 0.5
    cu = u * cols + off
    c = np.floor(cu)
    lu = cu - c
    lv = v * rows - r
    bid = ((r * 131 + (c % cols) * 17) % 100003).astype(int)
    lut = rng.random(100003)
    jitter = fbm(rng, n, 16, 3) * 0.05
    edge = np.minimum(np.minimum(lu * (1 / cols) / (1 / rows), (1 - lu) * (1 / cols) / (1 / rows)) * 1, np.minimum(lv, 1 - lv))
    edge = np.minimum(np.minimum(lu, 1 - lu) * rows / cols, np.minimum(lv, 1 - lv))
    m = smoothstep(mortar_w, mortar_w + 0.04 + jitter, edge)
    chipn = fbm(rng, n, 24, 4)
    m = m * smoothstep(0.0, 0.25, chipn - chip * (1 - smoothstep(0, 0.2, edge)) + 0.2)
    pick = lut[bid]
    base = ramp(pick, colors)
    tex = fbm(rng, n, 32, 4)
    base = base * (0.85 + 0.3 * tex)[..., None]
    mortar = hexc(mortar_col) * (0.85 + 0.25 * fbm(rng, n, 64, 3))[..., None]
    alb = base * m[..., None] + mortar * (1 - m[..., None])
    bulge = np.sqrt(np.clip(edge * 4, 0, 1))
    h = m * (0.006 + bulge * 0.004) + tex * 0.002
    rough = np.clip(m * (0.78 + tex * 0.15) + (1 - m) * rough_mortar, 0, 1)
    return PBR(alb, h, rough, np.zeros((n, n)), normal_strength=1.2)


def _stones(rng, n, count, colors, mortar_col, mortar=0.010, flat=False):
    f1, f2, idx = voronoi(rng, n, count)
    edge = f2 - f1
    lut = rng.random(count)
    pick = lut[idx]
    m = smoothstep(mortar, mortar + 0.02, edge)
    dome = np.sqrt(np.clip(edge * 12, 0, 1))
    tex = fbm(rng, n, 24, 5)
    lichen = smoothstep(0.62, 0.72, fbm(rng, n, 10, 4)) * (pick > 0.5)
    base = ramp(np.clip(pick * 0.7 + tex * 0.5 - 0.1, 0, 1), colors)
    base = base * (1 - lichen[..., None] * 0.35) + hexc("#8a9a5b") * lichen[..., None] * 0.35
    mcol = hexc(mortar_col) * (0.8 + 0.3 * fbm(rng, n, 48, 3))[..., None]
    alb = base * m[..., None] + mcol * (1 - m[..., None])
    h = m * ((0.004 if flat else 0.02) * dome + tex * 0.004)
    rough = np.clip(0.8 + tex * 0.15 - (1 - m) * 0 + lichen * 0.05, 0, 1)
    return PBR(alb, h, rough, np.zeros((n, n)), normal_strength=1.0)


def _roof_tiles(rng, n, rows, cols, colors, shingle=False, slate=False):
    u, v = _grid(n)
    r = np.floor(v * rows)
    lv = v * rows - r                       # 0 = bottom edge of the course (exposed lip), 1 = top
    off = (r % 2) * 0.5 + (rng.random() * 0.1)
    cu = u * cols + off
    c = np.floor(cu)
    lu = cu - c
    lut = rng.random(9973)
    tid = ((r * 61 + (c % cols) * 7) % 9973).astype(int)
    pick = lut[tid]
    if shingle or slate:
        lift = (1 - lv) * 0.01
        side = smoothstep(0.0, 0.04, np.minimum(lu, 1 - lu))
        lenvar = (lut[(tid + 13) % 9973] - 0.5) * 0.25
        bottom = smoothstep(0.0, 0.06, lv + lenvar * 0.2)
        shape = side * bottom
    else:
        # clay pantile: arched cross-section and rounded lower lip
        arch = np.sin(lu * math.pi) ** 0.6
        lip = smoothstep(0.0, 0.08, lv)
        shape = arch * lip
        lift = (1 - lv) * 0.012 + arch * 0.012
    tex = fbm(rng, n, 40, 4)
    if shingle:
        grain = fbm(rng, n, 0, 4, fx=60, fy=3)
        t = np.clip(pick * 0.6 + grain * 0.5 - 0.1, 0, 1)
    else:
        t = np.clip(pick * 0.6 + tex * 0.5 - 0.1, 0, 1)
    base = ramp(t, colors)
    moss = smoothstep(0.6, 0.75, fbm(rng, n, 6, 4) + (1 - lv) * 0.05)
    base = base * (1 - moss[..., None] * 0.6) + hexc("#5d6b2e") * moss[..., None] * 0.6
    shade = 0.55 + 0.45 * shape
    alb = base * shade[..., None]
    # course shadow under the lip of the course above
    alb *= (0.55 + 0.45 * smoothstep(0.0, 0.25, 1 - lv) ** 0.3 * 1)[..., None] ** 0.5
    h = lift + shape * 0.008 + tex * 0.0015
    rough = np.clip(0.7 + tex * 0.2 + moss * 0.1 - (0.25 if slate else 0), 0, 1)
    return PBR(alb, h, rough, np.zeros((n, n)), normal_strength=1.2)


def _thatch(rng, n):
    u, v = _grid(n)
    rows = 6
    r = np.floor(v * rows)
    lv = v * rows - r
    strands = fbm(rng, n, 0, 5, 0.6, fx=90, fy=2)
    strands2 = fbm(rng, n, 0, 4, 0.6, fx=200, fy=3)
    t = np.clip(strands * 0.6 + strands2 * 0.5 - 0.05 + (1 - lv) * 0.1, 0, 1)
    alb = ramp(t, [(0, "#4f3d22"), (0.45, "#8a6d3c"), (0.8, "#b8995a"), (1, "#d2b878")])
    alb *= (0.55 + 0.45 * smoothstep(0, 0.3, 1 - lv))[..., None]
    age = smoothstep(0.5, 0.8, fbm(rng, n, 4, 4))
    alb = alb * (1 - age[..., None] * 0.35) + hexc("#5c5a3a") * age[..., None] * 0.2
    h = (1 - lv) * 0.03 + strands * 0.01 + strands2 * 0.006
    return PBR(alb, h, np.full((n, n), 0.93), np.zeros((n, n)), normal_strength=1.4, ao_power=1.4)


def _plaster(rng, n, base="#e6dcc6", dirt="#8f7f62"):
    low = fbm(rng, n, 3, 5)
    mid = fbm(rng, n, 12, 4)
    hi = fbm(rng, n, 64, 3)
    f1, f2, _ = voronoi(rng, n, 18)
    crack = (1 - smoothstep(0.0, 0.006, f2 - f1)) * smoothstep(0.6, 0.75, fbm(rng, n, 5, 3))
    stain = smoothstep(0.55, 0.85, low)
    alb = ramp(mid * 0.6 + hi * 0.4, [(0, "#c9bca2"), (0.5, base), (1, "#f4ede0")])
    alb = alb * (1 - stain[..., None] * 0.25) + hexc(dirt) * stain[..., None] * 0.25
    alb *= (1 - crack * 0.5)[..., None]
    h = mid * 0.004 + hi * 0.0015 - crack * 0.002
    rough = np.clip(0.88 + hi * 0.1, 0, 1)
    return PBR(alb, h, rough, np.zeros((n, n)))


def _ground(rng, n, kind):
    low = fbm(rng, n, 3, 5)
    mid = fbm(rng, n, 16, 4)
    hi = fbm(rng, n, 96, 3)
    if kind == "soil":
        f1, f2, idx = voronoi(rng, n, 220)
        lut = rng.random(220)
        peb = (1 - smoothstep(0.0, 0.012, f1)) * (lut[idx] > 0.6)
        alb = ramp(mid * 0.6 + low * 0.4, [(0, "#2f2418"), (0.5, "#4e3b26"), (1, "#6f5638")])
        alb = alb * (1 - peb[..., None]) + ramp(lut[idx], [(0, "#6b6258"), (1, "#9a8f80")]) * peb[..., None]
        h = mid * 0.01 + peb * 0.006 + hi * 0.002
        rough = np.clip(0.9 + hi * 0.1 - peb * 0.15, 0, 1)
    elif kind == "grass":
        blades = fbm(rng, n, 0, 3, fx=180, fy=40)
        blades2 = fbm(rng, n, 0, 3, fx=40, fy=180)
        t = np.clip(blades * 0.4 + blades2 * 0.4 + low * 0.35 - 0.1, 0, 1)
        alb = ramp(t, [(0, "#2c3d1b"), (0.4, "#4f6a2c"), (0.75, "#7c9447"), (1, "#a7bd8a")])
        dry = smoothstep(0.62, 0.8, low)
        alb = alb * (1 - dry[..., None] * 0.4) + hexc("#a99a5c") * dry[..., None] * 0.4
        h = (blades + blades2) * 0.006
        rough = np.full((n, n), 0.86)
    elif kind == "sand":
        u, v = _grid(n)
        warp = fbm(rng, n, 4, 3)
        rip = np.sin((v * 22 + warp * 3) * math.pi * 2) * 0.5 + 0.5
        alb = ramp(mid * 0.5 + hi * 0.5, [(0, "#b49c72"), (0.6, "#d6c094"), (1, "#eadbb8")])
        alb *= (0.9 + 0.1 * rip)[..., None]
        h = rip * 0.006 + hi * 0.0015
        rough = np.full((n, n), 0.9)
    elif kind == "snow":
        alb = ramp(mid * 0.5 + low * 0.5, [(0, "#cdd6e2"), (0.6, "#eef2f7"), (1, "#ffffff")])
        h = low * 0.03 + mid * 0.006
        sparkle = (hi > 0.86).astype(float)
        rough = np.clip(0.55 + mid * 0.2 - sparkle * 0.4, 0, 1)
    elif kind == "moss":
        clump = fbm(rng, n, 10, 5)
        fibre = fbm(rng, n, 120, 2)
        t = np.clip(clump * 0.8 + fibre * 0.3 - 0.1, 0, 1)
        alb = ramp(t, [(0, "#1f2b12"), (0.4, "#3f5a1f"), (0.75, "#6f8a35"), (1, "#a7bd8a")])
        h = clump * 0.012 + fibre * 0.003
        rough = np.full((n, n), 0.95)
    else:
        raise ValueError(kind)
    return PBR(alb, h, rough, np.zeros((n, n)))


def _rock(rng, n, colors=None, strata=True):
    colors = colors or [(0, "#3d3d3f"), (0.45, "#6b6866"), (0.8, "#8f8a83"), (1, "#b2aca2")]
    u, v = _grid(n)
    warp = fbm(rng, n, 3, 4)
    layer = np.sin((v * 7 + warp * 1.6) * math.pi * 2) * 0.5 + 0.5 if strata else np.zeros((n, n))
    big = fbm(rng, n, 4, 6)
    cr = ridged(rng, n, 6, 4)
    t = np.clip(big * 0.7 + layer * 0.2 + cr * 0.15 - 0.05, 0, 1)
    alb = ramp(t, colors)
    lichen = smoothstep(0.66, 0.74, fbm(rng, n, 14, 4))
    alb = alb * (1 - lichen[..., None] * 0.5) + hexc("#a5a46a") * lichen[..., None] * 0.5
    h = big * 0.05 + cr * 0.02 + layer * 0.01
    rough = np.clip(0.78 + big * 0.15, 0, 1)
    return PBR(alb, h, rough, np.zeros((n, n)), normal_strength=1.0, ao_power=1.3)


def _bark(rng, n, kind="oak"):
    if kind == "birch":
        base = fbm(rng, n, 0, 4, fx=3, fy=12)
        lent = smoothstep(0.72, 0.8, fbm(rng, n, 0, 4, fx=6, fy=60))
        t = np.clip(base * 0.4 + 0.6, 0, 1)
        alb = ramp(t, [(0, "#bdb7aa"), (1, "#efebe2")])
        alb = alb * (1 - lent[..., None] * 0.85)
        h = base * 0.002 - lent * 0.002
        return PBR(alb, h, np.full((n, n), 0.7), np.zeros((n, n)))
    f1, f2, _ = voronoi(rng, n, 70, aspect=(5, 1))
    furrow = smoothstep(0.0, 0.12, f2 - f1)
    fib = fbm(rng, n, 0, 4, fx=8, fy=64)
    t = np.clip(furrow * 0.7 + fib * 0.4 - 0.15, 0, 1)
    cols = {
        "oak": [(0, "#1d1610"), (0.5, "#4a3a2a"), (1, "#7a6a55")],
        "pine": [(0, "#24140d"), (0.5, "#5a3524"), (1, "#8a5a3c")],
        "dark": [(0, "#141210"), (0.5, "#34302b"), (1, "#5a544c")],
    }[kind]
    alb = ramp(t, cols)
    moss = smoothstep(0.62, 0.75, fbm(rng, n, 4, 4)) * (1 - furrow * 0.5)
    alb = alb * (1 - moss[..., None] * 0.5) + hexc("#4d5f25") * moss[..., None] * 0.5
    h = furrow * 0.025 + fib * 0.004
    return PBR(alb, h, np.clip(0.85 + fib * 0.1, 0, 1), np.zeros((n, n)), normal_strength=1.3, ao_power=1.5)


def _metal(rng, n, base="#3b3a3a", rust=0.35):
    mid = fbm(rng, n, 16, 5)
    hi = fbm(rng, n, 96, 3)
    r = smoothstep(1 - rust, 1 - rust + 0.15, fbm(rng, n, 5, 5))
    alb = ramp(mid * 0.6 + hi * 0.4, [(0, "#232323"), (0.5, base), (1, "#6a6866")])
    rustc = ramp(hi, [(0, "#4a2310"), (0.6, "#7a3c18"), (1, "#a35a2a")])
    alb = alb * (1 - r[..., None]) + rustc * r[..., None]
    metal = 1 - r
    rough = np.clip(0.42 + mid * 0.2 + r * 0.45, 0, 1)
    h = r * 0.002 + hi * 0.0008 + mid * 0.001
    return PBR(alb, h, rough, metal, normal_strength=0.8)


def _water(rng, n):
    w1 = fbm(rng, n, 6, 4)
    w2 = fbm(rng, n, 0, 3, fx=14, fy=4)
    alb = ramp(w1, [(0, "#0f2a33"), (0.5, "#1f4a52"), (1, "#3b6f73")])
    h = w1 * 0.02 + w2 * 0.01
    return PBR(alb, h, np.full((n, n), 0.06), np.zeros((n, n)), normal_strength=0.8, ao_power=0.0)


def _fabric(rng, n, a="#7a3f3a", b="#a4554b"):
    u, v = _grid(n)
    weave = (np.sin(u * n / 3 * math.pi) * np.sin(v * n / 3 * math.pi))
    stripes = (np.floor(u * 8) % 2)
    alb = np.where(stripes[..., None] > 0, hexc(a), hexc(b)) * (0.88 + 0.12 * weave[..., None])
    dirt = smoothstep(0.55, 0.85, fbm(rng, n, 4, 4))
    alb = alb * (1 - dirt[..., None] * 0.3)
    h = weave * 0.0006
    return PBR(alb, h, np.full((n, n), 0.92), np.zeros((n, n)), normal_strength=0.6)


def _creature(rng, n, kind):
    if kind == "fur":
        s1 = fbm(rng, n, 0, 4, fx=12, fy=120)
        s2 = fbm(rng, n, 0, 3, fx=180, fy=30)
        t = np.clip(s1 * 0.6 + s2 * 0.5 - 0.05, 0, 1)
        alb = ramp(t, [(0, "#9a9389"), (0.5, "#cfc8bc"), (1, "#f0ebe2")])  # neutral: tinted by vertex colour
        h = s1 * 0.004 + s2 * 0.003
        return PBR(alb, h, np.full((n, n), 0.9), np.zeros((n, n)), normal_strength=1.2)
    if kind == "scales":
        u, v = _grid(n)
        pts = []
        rows, cols = 22, 16
        for r in range(rows):
            for c in range(cols):
                pts.append(((c + 0.5 * (r % 2)) / cols, r / rows))
        f1, f2, idx = voronoi(rng, n, 0, points=np.array(pts) + rng.normal(0, 0.004, (len(pts), 2)))
        edge = f2 - f1
        plate = smoothstep(0, 0.02, edge)
        lut = rng.random(len(pts))
        t = np.clip(0.55 + (lut[idx] - 0.5) * 0.3 + plate * 0.25, 0, 1)
        alb = ramp(t, [(0, "#6f6a62"), (0.6, "#c4beb2"), (1, "#ece6da")])
        h = plate * 0.004 + np.sqrt(np.clip(edge * 25, 0, 1)) * 0.002
        return PBR(alb, h, np.clip(0.45 + (1 - plate) * 0.4, 0, 1), np.zeros((n, n)), normal_strength=1.3)
    if kind == "feathers":
        u, v = _grid(n)
        rows = 10
        r = np.floor(v * rows)
        lv = v * rows - r
        cu = u * 8 + (r % 2) * 0.5
        lu = cu - np.floor(cu)
        shape = smoothstep(0, 0.15, lv - np.abs(lu - 0.5) * 0.6)
        barb = fbm(rng, n, 0, 3, fx=160, fy=8)
        t = np.clip(0.5 + shape * 0.3 + barb * 0.3 - 0.15, 0, 1)
        alb = ramp(t, [(0, "#7a746c"), (0.6, "#cdc6ba"), (1, "#f2ede4")])
        h = shape * 0.003 + barb * 0.001
        return PBR(alb, h, np.full((n, n), 0.8), np.zeros((n, n)), normal_strength=1.0)
    if kind == "skin":
        mid = fbm(rng, n, 24, 4)
        pores = 1 - smoothstep(0, 0.01, voronoi(rng, n, 900)[0])
        alb = ramp(mid, [(0, "#b9aa98"), (1, "#e6dccd")])
        h = mid * 0.002 - pores * 0.0006
        return PBR(alb, h, np.clip(0.6 + mid * 0.2, 0, 1), np.zeros((n, n)), normal_strength=0.8)
    raise ValueError(kind)


def _leaves(rng, n, kind="broad"):
    """2x2 atlas of leaf clusters with alpha, for foliage cards."""
    img = np.zeros((n, n, 3))
    alpha = np.zeros((n, n))
    h = np.zeros((n, n))
    half = n // 2
    yy, xx = np.mgrid[0:half, 0:half] / half
    for q in range(4):
        oy, ox = (q // 2) * half, (q % 2) * half
        cell_rgb = np.zeros((half, half, 3))
        cell_a = np.zeros((half, half))
        cell_h = np.zeros((half, half))
        count = 70 if kind == "broad" else 140
        for i in range(count):
            # leaves spread from the twig at the bottom centre, denser in the middle
            cx = 0.5 + rng.normal(0, 0.2)
            cy = 0.45 + rng.normal(0, 0.2)
            if not (0.08 < cx < 0.92 and 0.08 < cy < 0.92):
                continue
            ang = rng.uniform(0, math.pi)
            if kind == "broad":
                L, W = rng.uniform(0.09, 0.15), rng.uniform(0.04, 0.065)
            else:  # needles
                L, W = rng.uniform(0.12, 0.2), 0.008
            dx, dy = xx - cx, yy - cy
            a = dx * math.cos(ang) + dy * math.sin(ang)
            b = -dx * math.sin(ang) + dy * math.cos(ang)
            inside = (a / L) ** 2 + (b / (W * np.sqrt(np.clip(1 - (a / L) ** 2, 0, 1)) + 1e-6)) ** 2 < 1
            inside &= np.abs(a) < L
            if kind == "broad":
                col = ramp(np.array(rng.uniform(0.15, 1.0)), [(0, "#2b4219"), (0.5, "#4d6e2a"), (1, "#7d9a45")])
                vein = np.abs(b) < 0.004
                shade = 0.8 + 0.2 * (a / L)
            else:
                col = ramp(np.array(rng.uniform(0.1, 0.9)), [(0, "#1d3320"), (1, "#3f6b3a")])
                vein = np.zeros_like(inside)
                shade = 1.0
            depth = rng.random()
            write = inside & (depth >= cell_h)
            cell_rgb[write] = (col * (0.7 + 0.3 * depth))[None, :] * (np.ones_like(a)[write][:, None]) * np.where(vein[write], 0.8, 1)[:, None]
            cell_a[write] = 1
            cell_h[write] = depth
        # twig
        twig = (np.abs(xx - 0.5 - (yy - 0.9) * 0.1) < 0.006) & (yy > 0.45)
        cell_rgb[twig & (cell_a < 1)] = hexc("#3a2a1c")
        cell_a[twig] = 1
        img[oy:oy + half, ox:ox + half] = cell_rgb
        alpha[oy:oy + half, ox:ox + half] = cell_a
        h[oy:oy + half, ox:ox + half] = cell_h * 0.003
    return PBR(img, h, np.full((n, n), 0.65), np.zeros((n, n)), alpha=alpha, normal_strength=0.7, ao_power=0.5)


def _petals(rng, n):
    """Neutral petal texture (tinted per flower with vertex colour)."""
    u, v = _grid(n)
    vein = np.abs(np.sin((u - 0.5) * 30 + fbm(rng, n, 0, 3, fx=6, fy=4) * 2))
    alb = ramp(0.8 + vein * 0.2 - v * 0.15, [(0, "#d8d0c8"), (1, "#ffffff")])
    return PBR(alb, vein * 0.0004, np.full((n, n), 0.55), np.zeros((n, n)), normal_strength=0.4)


def _glass(rng, n):
    w = fbm(rng, n, 4, 3)
    alb = ramp(w, [(0, "#2a3540"), (1, "#40505c")])
    return PBR(alb, w * 0.0005, np.full((n, n), 0.08), np.zeros((n, n)), normal_strength=0.5, ao_power=0)


def _cobbles(rng, n):
    return _stones(rng, n, 90, [(0, "#4a4744"), (0.5, "#6f6a63"), (1, "#958e84")], "#3d3326", mortar=0.012)


# ----------------------------------------------------------------------------- preset table

def W(*a, **k):
    return lambda rng, n: _planks(rng, n, *a, **k)


PRESETS = {
    # name:            (builder, tile size in metres, description)
    "aged_wood":       (W(6, "#6e5338", "#3a2a1c", "#9a7a55", stain=0.5), 1.2, "Weathered planks, knots, grey ageing"),
    "wet_wood":        (W(6, "#5a4128", "#2a1c10", "#7a5a3a", wet=True), 1.2, "Rain-soaked planks, darker, glossy puddles"),
    "timber":          (W(2, "#4a3524", "#22180f", "#6b4e33", gap=0.004), 1.0, "Dark oak beams for timber framing"),
    "light_wood":      (W(8, "#a07a4e", "#6a4a2c", "#c9a273", stain=0.2), 1.0, "Fresh-cut pine for furniture and new builds"),
    "stone":           (lambda r, n: _stones(r, n, 26, [(0, "#4d4a46"), (0.5, "#7a746b"), (1, "#a49c8f")], "#5a5246"), 2.0, "Rubble stone masonry with lichen"),
    "stone_block":     (lambda r, n: _bricks(r, n, 6, 3, 0.03, [(0, "#6d675e"), (0.5, "#8c857a"), (1, "#aaa294")], "#5e564b", chip=0.6), 2.0, "Dressed ashlar blocks"),
    "cobbles":         (_cobbles, 2.0, "Cobbled paving"),
    "brick":           (lambda r, n: _bricks(r, n, 16, 4, 0.06, [(0, "#6e2f22"), (0.5, "#93462f"), (1, "#b2674a")], "#b5a990"), 1.2, "Old red brick, running bond"),
    "roof_tiles":      (lambda r, n: _roof_tiles(r, n, 8, 6, [(0, "#6a2d1d"), (0.5, "#94442a"), (1, "#b8653d")]), 2.0, "Clay pantiles with moss"),
    "roof_slate":      (lambda r, n: _roof_tiles(r, n, 10, 7, [(0, "#2c3036"), (0.5, "#3e444c"), (1, "#5a6069")], slate=True), 2.0, "Grey-blue slate courses"),
    "roof_shingle":    (lambda r, n: _roof_tiles(r, n, 9, 8, [(0, "#3b2c20"), (0.5, "#5e4733"), (1, "#86694c")], shingle=True), 2.0, "Split wooden shingles"),
    "thatch":          (_thatch, 2.0, "Reed thatch"),
    "plaster":         (_plaster, 2.0, "Lime plaster with stains and cracks"),
    "plaster_ochre":   (lambda r, n: _plaster(r, n, base="#d9bb84"), 2.0, "Ochre limewash"),
    "plaster_rose":    (lambda r, n: _plaster(r, n, base="#d9b6b8"), 2.0, "Rose limewash (Luminara palette)"),
    "moss":            (lambda r, n: _ground(r, n, "moss"), 1.5, "Cushion moss"),
    "soil":            (lambda r, n: _ground(r, n, "soil"), 2.0, "Loamy soil with pebbles"),
    "grass":           (lambda r, n: _ground(r, n, "grass"), 2.0, "Short turf"),
    "sand":            (lambda r, n: _ground(r, n, "sand"), 2.0, "Rippled sand"),
    "snow":            (lambda r, n: _ground(r, n, "snow"), 3.0, "Packed snow"),
    "rock":            (_rock, 3.0, "Stratified cliff rock"),
    "rock_dark":       (lambda r, n: _rock(r, n, [(0, "#232628"), (0.5, "#3e4245"), (1, "#626567")], strata=False), 3.0, "Dark basalt"),
    "metal":           (_metal, 1.0, "Wrought iron with rust"),
    "metal_clean":     (lambda r, n: _metal(r, n, base="#5a5856", rust=0.08), 1.0, "Forged steel"),
    "brass":           (lambda r, n: _metal(r, n, base="#a8843f", rust=0.05), 1.0, "Brass / gold trim"),
    "water":           (_water, 4.0, "Water surface"),
    "glass":           (_glass, 1.0, "Old window glass"),
    "bark_oak":        (lambda r, n: _bark(r, n, "oak"), 1.0, "Furrowed oak bark"),
    "bark_pine":       (lambda r, n: _bark(r, n, "pine"), 1.0, "Red pine bark"),
    "bark_birch":      (lambda r, n: _bark(r, n, "birch"), 1.0, "White birch bark"),
    "bark_dark":       (lambda r, n: _bark(r, n, "dark"), 1.0, "Old dark bark"),
    "leaves_broad":    (lambda r, n: _leaves(r, n, "broad"), 1.0, "Broadleaf cluster atlas (alpha)"),
    "leaves_needle":   (lambda r, n: _leaves(r, n, "needle"), 1.0, "Conifer needle atlas (alpha)"),
    "petal":           (_petals, 0.1, "Neutral petal, tinted per flower"),
    "fabric_red":      (lambda r, n: _fabric(r, n), 1.0, "Striped canvas"),
    "fabric_violet":   (lambda r, n: _fabric(r, n, "#5c4a7a", "#9b85bb"), 1.0, "Violet canvas (Luminara palette)"),
    "fabric_linen":    (lambda r, n: _fabric(r, n, "#cfc4ad", "#ddd3bd"), 1.0, "Undyed linen"),
    "fur":             (lambda r, n: _creature(r, n, "fur"), 0.5, "Neutral fur (tinted by vertex colour)"),
    "scales":          (lambda r, n: _creature(r, n, "scales"), 0.6, "Neutral scales (tinted by vertex colour)"),
    "feathers":        (lambda r, n: _creature(r, n, "feathers"), 0.3, "Neutral feathers (tinted by vertex colour)"),
    "skin":            (lambda r, n: _creature(r, n, "skin"), 0.5, "Neutral skin (tinted by vertex colour)"),
}


def _save_png(path, arr, mode="RGB"):
    a = np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(a, mode).save(path)


def build_preset(name: str, out_root: Path, size: int = 512, seed: int = 1) -> Path:
    builder, tile_m, desc = PRESETS[name]
    rng = np.random.default_rng(abs(hash(name)) % (2**31) + seed * 7919 if False else _stable_seed(name, seed))
    pbr: PBR = builder(rng, size)
    out = out_root / name
    out.mkdir(parents=True, exist_ok=True)
    nrm = normal_from_height(pbr.height, pbr.normal_strength, tile_m, size)
    ao = ao_from_height(pbr.height, size, max(2, size // 96), pbr.ao_power) if pbr.ao_power > 0 else np.ones_like(pbr.height)
    alb = np.clip(pbr.albedo, 0, 1)
    if pbr.alpha is not None:
        rgba = np.concatenate([alb, pbr.alpha[..., None]], axis=-1)
        _save_png(out / "albedo.png", rgba, "RGBA")
    else:
        _save_png(out / "albedo.png", alb)
    _save_png(out / "normal.png", nrm * 0.5 + 0.5)
    _save_png(out / "orm.png", np.stack([ao, np.clip(pbr.rough, 0.02, 1), np.clip(pbr.metal, 0, 1)], -1))
    hh = norm01(pbr.height)
    Image.fromarray((hh * 65535).astype(np.uint16)).save(out / "height.png")
    meta = {
        "name": name, "description": desc, "tile_size_m": tile_m, "resolution": size, "seed": seed,
        "alpha": pbr.alpha is not None, "source": "procedural (af/textures.py)", "licence": "CC0 (generated)",
        "height_range_m": float(pbr.height.max() - pbr.height.min()),
        "mean_albedo": [round(float(x), 3) for x in alb.reshape(-1, 3).mean(0)],
        "mean_roughness": round(float(pbr.rough.mean()), 3),
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    return out


def _stable_seed(name, seed):
    h = 2166136261
    for ch in name.encode():
        h = ((h ^ ch) * 16777619) & 0xFFFFFFFF
    return (h + seed * 7919) % (2**31)


def tile_check(path: Path) -> float:
    """Seam score: mean abs difference across the wrap edge vs. across an interior line (≈1 means seamless)."""
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32)
    seam = np.abs(a[:, 0] - a[:, -1]).mean() + np.abs(a[0] - a[-1]).mean()
    mid = a.shape[0] // 2
    inner = np.abs(a[:, mid] - a[:, mid - 1]).mean() + np.abs(a[mid] - a[mid - 1]).mean()
    return float(seam / (inner + 1e-6))


def contact_sheet(root: Path, names, out: Path, cell=160):
    cols = 8
    rows = math.ceil(len(names) / cols)
    sheet = Image.new("RGB", (cols * cell, rows * (cell + 16)), (20, 22, 26))
    from PIL import ImageDraw
    d = ImageDraw.Draw(sheet)
    for i, nme in enumerate(names):
        im = Image.open(root / nme / "albedo.png").convert("RGBA")
        bg = Image.new("RGBA", im.size, (60, 64, 70, 255))
        im = Image.alpha_composite(bg, im).convert("RGB").resize((cell, cell))
        x, y = (i % cols) * cell, (i // cols) * (cell + 16)
        sheet.paste(im, (x, y))
        d.text((x + 3, y + cell + 2), nme, fill=(220, 220, 220))
    sheet.save(out)
