"""Occupancy-grid walls: the Architectural Designer's main building block.

A wall is a 2D grid of cells (u along the wall, v up). Each cell is kept or empty. Kept cells are
extruded through the wall thickness; every boundary between a kept cell and an empty one (or the
edge of the grid) gets a side face. Windows and doors are empty cells, crenellations are alternate
empty cells on the top row, ruins are cells above a jagged height profile. The result is always a
closed, outward-facing manifold with shared vertices, whatever the openings.

A mapping function places (u, v, s) in space, where s=0 is the outer face and s=1 the inner face,
so the same code makes straight walls and round tower walls.
"""
from __future__ import annotations

import math
from mathutils import Vector


def straight_map(origin, direction, thickness, up=Vector((0, 0, 1))):
    o = Vector(origin)
    d = Vector(direction).normalized()
    outward = d.cross(up).normalized()
    inward = -outward

    def f(u, v, s):
        return o + d * u + up * v + inward * (thickness * s)
    return f, outward


def ring_map(center, radius, thickness, u_total):
    """u in [0, u_total) wraps once around a circle of the given outer radius."""
    c = Vector(center)

    def f(u, v, s):
        a = u / u_total * math.tau
        r = radius - thickness * s
        return c + Vector((math.cos(a) * r, math.sin(a) * r, v))
    return f


def grid_wall(mb, xs, ys, keep, mat, mapfn, wrap=False, col=None, top_mat=None):
    """xs, ys: sorted grid lines. keep(i, j) -> bool for cell [xs[i],xs[i+1]] x [ys[j],ys[j+1]].
    mat(i, j) -> material key. col(i, j) -> RGBA or None. top_mat: material for exposed top faces."""
    nx, ny = len(xs) - 1, len(ys) - 1
    cache = {}

    def vid(i, j, s):
        if wrap:
            i %= nx
        k = (i, j, s)
        if k not in cache:
            u = xs[i] if not (wrap and i == nx) else xs[0]
            cache[k] = mb.add_vert(mapfn(xs[i] if i < len(xs) else xs[0], ys[j], s))
        return cache[k]

    def K(i, j):
        if j < 0 or j >= ny:
            return False
        if wrap:
            i %= nx
        elif i < 0 or i >= nx:
            return False
        return keep(i, j)

    for i in range(nx):
        for j in range(ny):
            if not keep(i, j):
                continue
            m = mat(i, j)
            c = col(i, j) if col else None
            i1 = i + 1
            # outer and inner faces
            mb.add_face([vid(i, j, 0), vid(i1, j, 0), vid(i1, j + 1, 0), vid(i, j + 1, 0)], m, col=c)
            mb.add_face([vid(i, j, 1), vid(i, j + 1, 1), vid(i1, j + 1, 1), vid(i1, j, 1)], m, col=c)
            # sides along u
            if not K(i + 1, j):
                mb.add_face([vid(i1, j, 0), vid(i1, j, 1), vid(i1, j + 1, 1), vid(i1, j + 1, 0)], m, col=c)
            if not K(i - 1, j):
                mb.add_face([vid(i, j, 0), vid(i, j + 1, 0), vid(i, j + 1, 1), vid(i, j, 1)], m, col=c)
            # top / bottom
            if not K(i, j + 1):
                mb.add_face([vid(i, j + 1, 0), vid(i1, j + 1, 0), vid(i1, j + 1, 1), vid(i, j + 1, 1)],
                            top_mat or m, col=c)
            if not K(i, j - 1):
                mb.add_face([vid(i, j, 0), vid(i, j, 1), vid(i1, j, 1), vid(i1, j, 0)], m, col=c)


def lines(*groups, lo=None, hi=None, eps=1e-4):
    vals = sorted(v for g in groups for v in g)
    out = []
    for v in vals:
        if lo is not None and v < lo - eps:
            continue
        if hi is not None and v > hi + eps:
            continue
        if not out or v - out[-1] > eps:
            out.append(v)
    return out


def subdivide(a, b, step):
    n = max(1, int(round((b - a) / step)))
    return [a + (b - a) * k / n for k in range(n + 1)]
