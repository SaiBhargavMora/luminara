// Derived layout: bridges where paths cross the river, and exclusion zones that keep
// vegetation out of buildings and landmarks. Computed once from regions.js.
import { RIVER_CURVE, PATH_CURVES, getHeight } from '../Terrain/heightfield.js'
import { WINDMILLS, HEART_TREE, OBSERVATORY, RUINS_CIRCLE, CLIFFS } from '../Regions/regions.js'
import { SQUARE, BUILDINGS, SITES, FIELDS, MARKET } from '../Regions/settlements.js'
import { PLOTS } from '../../sim/buildings.js'

function segIntersect(a, b, c, d) {
  const r0 = b[0] - a[0], r1 = b[1] - a[1]
  const s0 = d[0] - c[0], s1 = d[1] - c[1]
  const den = r0 * s1 - r1 * s0
  if (Math.abs(den) < 1e-9) return null
  const t = ((c[0] - a[0]) * s1 - (c[1] - a[1]) * s0) / den
  const u = ((c[0] - a[0]) * r1 - (c[1] - a[1]) * r0) / den
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: a[0] + r0 * t, z: a[1] + r1 * t, dir: Math.atan2(r0, r1) }
}

export const BRIDGES = []
for (const path of PATH_CURVES) {
  for (let i = 0; i < path.length - 1; i++) {
    for (let j = 0; j < RIVER_CURVE.length - 1; j++) {
      const hit = segIntersect(path[i], path[i + 1], RIVER_CURVE[j], RIVER_CURVE[j + 1])
      if (hit && !BRIDGES.some((b) => Math.hypot(b.x - hit.x, b.z - hit.z) < 8)) {
        // Deck height: the bank height a little way along the path on either side.
        const len = 17
        const ax = hit.x - Math.sin(hit.dir) * len * 0.5, az = hit.z - Math.cos(hit.dir) * len * 0.5
        const bx = hit.x + Math.sin(hit.dir) * len * 0.5, bz = hit.z + Math.cos(hit.dir) * len * 0.5
        const ha = getHeight(ax, az), hb = getHeight(bx, bz)
        BRIDGES.push({ ...hit, length: len, width: 2.6, y: Math.max(ha, hb, 1.2) + 0.15, ends: [[ax, az, ha], [bx, bz, hb]] })
      }
    }
  }
}

export const EXCLUSIONS = [
  { x: SQUARE.x, z: SQUARE.z, r: SQUARE.radius + 1 },
  // buildings plus their gardens / yards
  ...BUILDINGS.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) * 0.5 + (b.kind === 'cottage' ? 4.5 : 3) })),
  ...SITES.map((s) => ({ x: s.x, z: s.z, r: s.kind === 'camp' ? 7 : s.kind === 'dock' ? 3 : s.kind === 'garden' ? 6.5 : 4.5 })),
  ...FIELDS.map((f) => ({ x: f.x, z: f.z, r: Math.hypot(f.w, f.d) * 0.5 + 0.8 })),
  ...MARKET.map((m) => ({ x: m.x, z: m.z, r: 2.6 })),
  ...CLIFFS.map((c) => ({ x: c.pool.x, z: c.pool.z, r: c.pool.radius + 0.5 })),
  ...WINDMILLS.map((w) => ({ x: w.x, z: w.z, r: 6 })),
  { x: HEART_TREE.x, z: HEART_TREE.z, r: 10 },
  { x: OBSERVATORY.x, z: OBSERVATORY.z, r: 10 },
  { x: RUINS_CIRCLE.x, z: RUINS_CIRCLE.z, r: 15 },
  ...BRIDGES.map((b) => ({ x: b.x, z: b.z, r: b.length * 0.6 })),
  // building plots the living-world simulation may build on (src/sim/buildings.js)
  ...PLOTS.map((p) => ({ x: p.x, z: p.z, r: 8 })),
]

export function isExcluded(x, z, pad = 0) {
  for (const e of EXCLUSIONS) {
    const dx = x - e.x, dz = z - e.z
    const r = e.r + pad
    if (dx * dx + dz * dz < r * r) return true
  }
  return false
}
