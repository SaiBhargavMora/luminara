"""Procedural Modeller core: a small mesh-building kit that runs inside Blender.

Parts are accumulated in pure Python (fast, deterministic) and turned into one Blender object at
the end, with one material slot per material key and an optional per-face colour (vertex colour)
for weathering, tinting and the game's vertex-colour shader. Z is up (Blender); the glTF exporter
converts to Y-up for Three.js.
"""
from __future__ import annotations

import math
from mathutils import Vector, Matrix

import bpy
import bmesh


def V(*a):
    if len(a) == 1:
        return Vector(a[0])
    return Vector(a)


class MeshBuilder:
    def __init__(self, name="asset"):
        self.name = name
        self.verts: list[Vector] = []
        self.faces: list[tuple] = []
        self.face_mat: list[str] = []
        self.face_col: list[tuple] = []
        self.face_smooth: list[bool] = []
        self.face_uv: list = []          # explicit per-loop UVs or None (box projected later)
        self.face_sway: list[float] = []  # per-face wind weight (vegetation)
        self.vert_sway: dict[int, float] = {}
        self.colour = (1.0, 1.0, 1.0, 1.0)
        self.smooth = False
        self.sway = 0.0
        self.collision: list[dict] = []   # simple collision primitives in asset space

    # -- low level
    def add_vert(self, p) -> int:
        self.verts.append(Vector(p))
        return len(self.verts) - 1

    def add_face(self, idx, mat, uv=None, col=None, smooth=None, sway=None):
        self.faces.append(tuple(idx))
        self.face_mat.append(mat)
        self.face_col.append(col or self.colour)
        self.face_smooth.append(self.smooth if smooth is None else smooth)
        self.face_uv.append(uv)
        self.face_sway.append(self.sway if sway is None else sway)

    def mark(self):
        return len(self.verts), len(self.faces)

    def weld_since(self, mark, eps=1e-4):
        """Share coincident vertices among the faces added since mark (so loose quads/tris form one closed part)."""
        v0, f0 = mark
        canon = {}
        remap = {}
        for i in range(v0, len(self.verts)):
            p = self.verts[i]
            key = (round(p.x / eps), round(p.y / eps), round(p.z / eps))
            remap[i] = canon.setdefault(key, i)
        drop = []
        for k in range(f0, len(self.faces)):
            f = []
            for i in self.faces[k]:
                j = remap.get(i, i)
                if j not in f:
                    f.append(j)
            self.faces[k] = tuple(f)
            if len(f) < 3:
                drop.append(k)
            elif self.face_uv[k] is not None and len(self.face_uv[k]) != len(f):
                self.face_uv[k] = None  # explicit UVs no longer line up: fall back to box projection
        for k in reversed(drop):  # collapsed faces (e.g. the ridge of a square pyramid roof)
            for lst in (self.faces, self.face_mat, self.face_col, self.face_smooth, self.face_uv, self.face_sway):
                del lst[k]

    def quad(self, a, b, c, d, mat, uv=None, col=None):
        i = [self.add_vert(p) for p in (a, b, c, d)]
        self.add_face(i, mat, uv, col)

    def tri(self, a, b, c, mat, uv=None, col=None):
        i = [self.add_vert(p) for p in (a, b, c)]
        self.add_face(i, mat, uv, col)

    # -- solids (all closed, outward normals)
    def box(self, mn, mx, mat, col=None, matrix: Matrix | None = None, bevel_hint=False):
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        p = [V(x0, y0, z0), V(x1, y0, z0), V(x1, y1, z0), V(x0, y1, z0),
             V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)]
        if matrix is not None:
            p = [matrix @ q for q in p]
        base = len(self.verts)
        self.verts.extend(p)
        for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.add_face([base + i for i in f], mat, col=col)
        return base

    def obox(self, center, size, yaw, mat, col=None, pitch=0.0, roll=0.0):
        """Box centred at `center`, rotated by yaw (Z), pitch (Y) and roll (X)."""
        m = Matrix.Translation(V(center)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'Y') @ Matrix.Rotation(roll, 4, 'X')
        sx, sy, sz = size
        return self.box((-sx / 2, -sy / 2, -sz / 2), (sx / 2, sy / 2, sz / 2), mat, col, m)

    def beam(self, a, b, w, h, mat, col=None, up=V(0, 0, 1)):
        """Rectangular beam from point a to b (w across, h in the 'up' plane)."""
        a, b = V(a), V(b)
        d = b - a
        L = d.length
        if L < 1e-6:
            return
        fwd = d / L
        side = V(up).cross(fwd)
        if side.length < 1e-4:
            side = V(1, 0, 0).cross(fwd)
        side.normalize()
        upv = fwd.cross(side).normalized()
        m = Matrix((
            (fwd.x, side.x, upv.x, a.x),
            (fwd.y, side.y, upv.y, a.y),
            (fwd.z, side.z, upv.z, a.z),
            (0, 0, 0, 1)))
        self.box((0, -w / 2, -h / 2), (L, w / 2, h / 2), mat, col, m)

    def prism(self, poly2d, depth, mat, matrix: Matrix, col=None):
        """Extrude a convex-or-simple CCW polygon (x,y) along +z by depth, then transform."""
        n = len(poly2d)
        bot = [matrix @ V(x, y, 0) for x, y in poly2d]
        top = [matrix @ V(x, y, depth) for x, y in poly2d]
        base = len(self.verts)
        self.verts.extend(bot + top)
        self.add_face([base + i for i in reversed(range(n))], mat, col=col)
        self.add_face([base + n + i for i in range(n)], mat, col=col)
        for i in range(n):
            j = (i + 1) % n
            self.add_face([base + i, base + j, base + n + j, base + n + i], mat, col=col)

    def lathe(self, profile, segments, mat, center=V(0, 0, 0), col=None, cap_bottom=True, cap_top=True,
              smooth=True, wobble=None, angle0=0.0):
        """Revolve [(radius, z), ...] around Z. wobble(theta, z) -> radius multiplier."""
        c = V(center)
        rings = []
        closed = len(profile) > 2 and abs(profile[0][0] - profile[-1][0]) < 1e-6 and abs(profile[0][1] - profile[-1][1]) < 1e-6
        if closed:  # a closed cross-section (rims, rings): reuse the first ring instead of duplicating it
            profile = profile[:-1]
            cap_bottom = cap_top = False
        for r, z in profile:
            ring = []
            for s in range(segments):
                t = angle0 + s / segments * math.tau
                rr = r * (wobble(t, z) if wobble else 1.0)
                ring.append(self.add_vert(c + V(math.cos(t) * rr, math.sin(t) * rr, z)))
            rings.append(ring)
        pairs = list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])
        for a, b in pairs:
            for s in range(segments):
                s2 = (s + 1) % segments
                self.add_face([a[s], a[s2], b[s2], b[s]], mat, col=col, smooth=smooth)
        if cap_bottom and profile[0][0] > 1e-5:
            self.add_face(list(reversed(rings[0])), mat, col=col, smooth=False)
        if cap_top and profile[-1][0] > 1e-5:
            self.add_face(rings[-1], mat, col=col, smooth=False)
        return rings

    def cylinder(self, base, radius, height, segments, mat, col=None, smooth=True, cap=True, r_top=None):
        return self.lathe([(radius, 0), (radius if r_top is None else r_top, height)], segments, mat, V(base),
                          col, cap, cap, smooth)

    def tube(self, path, radii, sides, mat, col=None, cap_start=True, cap_end=True, twist=0.0,
             cols=None, sway=None, uv_scale=None):
        """Sweep a circle along a polyline (parallel-transport frames). Returns ring index lists.
        uv_scale=(u_m, v_m): explicit cylindrical UVs, u around the circumference, v along length."""
        pts = [V(p) for p in path]
        n = len(pts)
        tangents = []
        for i in range(n):
            if i == 0:
                t = pts[1] - pts[0]
            elif i == n - 1:
                t = pts[-1] - pts[-2]
            else:
                t = (pts[i + 1] - pts[i - 1])
            tangents.append(t.normalized())
        ref = V(0, 0, 1) if abs(tangents[0].z) < 0.9 else V(1, 0, 0)
        normal = tangents[0].cross(ref).normalized()
        rings = []
        length = 0.0
        lengths = [0.0]
        for i in range(1, n):
            length += (pts[i] - pts[i - 1]).length
            lengths.append(length)
        for i in range(n):
            if i > 0:
                axis = tangents[i - 1].cross(tangents[i])
                if axis.length > 1e-6:
                    ang = tangents[i - 1].angle(tangents[i])
                    normal = Matrix.Rotation(ang, 3, axis.normalized()) @ normal
            binormal = tangents[i].cross(normal).normalized()
            ring = []
            for s in range(sides):
                a = s / sides * math.tau + twist * i
                off = normal * math.cos(a) + binormal * math.sin(a)
                vi = self.add_vert(pts[i] + off * radii[i])
                if sway is not None:
                    self.vert_sway[vi] = sway[i]
                ring.append(vi)
            rings.append(ring)
        circ = [math.tau * r for r in radii]
        for i in range(n - 1):
            a, b = rings[i], rings[i + 1]
            c = cols[i] if cols else col
            for s in range(sides):
                s2 = (s + 1) % sides
                uv = None
                if uv_scale:
                    um, vm = uv_scale
                    cu = max(circ[i], 1e-3) / um
                    u0, u1 = s / sides * cu, (s + 1) / sides * cu
                    v0, v1 = lengths[i] / vm, lengths[i + 1] / vm
                    uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
                self.add_face([a[s], a[s2], b[s2], b[s]], mat, uv=uv, col=c, smooth=True)
        if cap_start and radii[0] > 1e-4:
            self.add_face(list(reversed(rings[0])), mat, col=col, smooth=False)
        if cap_end and radii[-1] > 1e-4:
            self.add_face(rings[-1], mat, col=col, smooth=False)
        return rings

    def card(self, center, right, up, mat, uv_rect=(0, 0, 1, 1), col=None, sway=None, double=True):
        """Alpha card (leaf cluster, grass). Double-sided by duplicated reversed face."""
        c, r, u = V(center), V(right), V(up)
        p = [c - r - u * 0.0, c + r - u * 0.0, c + r + u * 2, c - r + u * 2]
        p = [c - r, c + r, c + r + u, c - r + u]
        u0, v0, u1, v1 = uv_rect
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        i = [self.add_vert(q) for q in p]
        if sway is not None:
            for k, vi in enumerate(i):
                self.vert_sway[vi] = sway[k] if isinstance(sway, (list, tuple)) else sway
        self.add_face(i, mat, uv=uvs, col=col, smooth=True)
        if double:
            j = [self.add_vert(q) for q in p]
            if sway is not None:
                for k, vi in enumerate(j):
                    self.vert_sway[vi] = sway[k] if isinstance(sway, (list, tuple)) else sway
            self.add_face(list(reversed(j)), mat, uv=list(reversed(uvs)), col=col, smooth=True)

    def blob(self, center, radius, mat, subdiv=2, noise=None, scale=(1, 1, 1), col=None, smooth=True,
             face_mat=None):
        """Displaced icosphere. noise(dir: Vector) -> radius multiplier. face_mat(normal) -> material."""
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        base = len(self.verts)
        sx, sy, sz = scale
        for v in bm.verts:
            d = v.co.normalized()
            r = radius * (noise(d) if noise else 1.0)
            self.verts.append(V(center) + V(d.x * r * sx, d.y * r * sy, d.z * r * sz))
        for f in bm.faces:
            idx = [base + v.index for v in f.verts]
            m = mat
            if face_mat:
                a, b, c = (self.verts[i] for i in idx[:3])
                nrm = (b - a).cross(c - a).normalized()
                m = face_mat(nrm, (a + b + c) / 3)
            self.add_face(idx, m, col=col, smooth=smooth)
        bm.free()
        return base

    def merge(self, other: "MeshBuilder", matrix: Matrix | None = None):
        off = len(self.verts)
        for p in other.verts:
            self.verts.append(matrix @ p if matrix is not None else p.copy())
        for k, f in enumerate(other.faces):
            self.faces.append(tuple(i + off for i in f))
            self.face_mat.append(other.face_mat[k])
            self.face_col.append(other.face_col[k])
            self.face_smooth.append(other.face_smooth[k])
            self.face_uv.append(other.face_uv[k])
            self.face_sway.append(other.face_sway[k])
        for vi, s in other.vert_sway.items():
            self.vert_sway[vi + off] = s
        for c in other.collision:
            c = dict(c)
            if matrix is not None and "center" in c:
                c["center"] = list(matrix @ V(c["center"]))
            self.collision.append(c)

    # -- output
    def build(self, materials: dict, name=None, uv_tile=None, uv_seed=0.0):
        """Create the Blender object. materials: key -> bpy.types.Material.
        uv_tile: key -> metres per texture tile (box projection keeps real-world scale)."""
        name = name or self.name
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        keys = sorted(set(self.face_mat))
        for k in keys:
            me.materials.append(materials[k])
        slot = {k: i for i, k in enumerate(keys)}
        # faces may have been removed by validate() only if degenerate; guard length
        nf = min(len(me.polygons), len(self.faces))
        for i in range(nf):
            p = me.polygons[i]
            p.material_index = slot[self.face_mat[i]]
            p.use_smooth = self.face_smooth[i]
        # UVs: explicit where given, otherwise world-scale box projection with a per-asset offset
        uvl = me.uv_layers.new(name="UVMap")
        import random
        rnd = random.Random(uv_seed)
        offs = {k: (rnd.random(), rnd.random()) for k in keys}
        for i in range(nf):
            p = me.polygons[i]
            explicit = self.face_uv[i]
            tile = (uv_tile or {}).get(self.face_mat[i], 1.0)
            ou, ov = offs[self.face_mat[i]]
            if explicit is not None and len(explicit) == p.loop_total:
                for k, li in enumerate(p.loop_indices):
                    uvl.data[li].uv = explicit[k]
                continue
            n = p.normal
            ax = max(range(3), key=lambda a: abs(n[a]))
            for li in p.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                if ax == 2:
                    u, v = co.x, co.y * (1 if n.z > 0 else -1)
                elif ax == 0:
                    u, v = co.y * (1 if n.x > 0 else -1), co.z
                else:
                    u, v = -co.x * (1 if n.y > 0 else -1), co.z
                uvl.data[li].uv = (u / tile + ou, v / tile + ov)
        # vertex colour (face corner, sRGB byte colour so glTF exports COLOR_0)
        ca = me.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
        for i in range(nf):
            c = self.face_col[i]
            for li in me.polygons[i].loop_indices:
                ca.data[li].color_srgb = c  # tints are authored as sRGB
        me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = 0
        # wind sway weight as a custom point attribute (exported as _SWAY)
        if self.vert_sway or any(self.face_sway):
            sw = me.attributes.new(name="_sway", type='FLOAT', domain='POINT')
            vals = [0.0] * len(me.vertices)
            for i in range(nf):
                if self.face_sway[i]:
                    for vi in me.polygons[i].vertices:
                        vals[vi] = max(vals[vi], self.face_sway[i])
            for vi, s in self.vert_sway.items():
                if vi < len(vals):
                    vals[vi] = s
            sw.data.foreach_set("value", vals)
        me.validate(clean_customdata=False)
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob["collision"] = self.collision
        return ob


def jitter_col(rng, base=(1, 1, 1), amount=0.08):
    """Slight per-part colour variation (multiplies texture in the game)."""
    k = 1 + (rng.random() - 0.5) * 2 * amount
    return (min(1, base[0] * k), min(1, base[1] * k), min(1, base[2] * k), 1.0)


def lerp(a, b, t):
    return a + (b - a) * t
