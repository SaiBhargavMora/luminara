// The single source of truth for terrain shape and biome masks.
// Used by: visual terrain meshes, physics heightfields, vegetation placement,
// the camera (ground clearance) and the water shader (baked heightmap).
import { CONFIG } from '../../core/GameConfig.js'
import { createNoise2D, fbm, ridged, smoothstep, lerp } from '../../core/noise.js'
import { REGIONS, RIVER, PATHS, PATH_WIDTH, LAKE, POND, ISLANDS, HEART_TREE, VILLAGE } from '../Regions/regions.js'

const seed = CONFIG.world.seed
const nBase = createNoise2D(seed)
const nDetail = createNoise2D(seed + 1)
const nHills = createNoise2D(seed + 2)
const nWarp = createNoise2D(seed + 3)
const nMount = createNoise2D(seed + 4)

const regionById = Object.fromEntries(REGIONS.map((r) => [r.id, r]))

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
  const ex = ax + dx * t - px, ez = az + dz * t - pz
  return Math.sqrt(ex * ex + ez * ez)
}

export function distToPolyline(x, z, pts) {
  let d = Infinity
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    const s = segDist(x, z, a[0], a[1], b[0], b[1])
    if (s < d) d = s
  }
  return d
}

// Smooth Catmull-Rom resampling so rivers and paths curve instead of zig-zagging.
function smoothPolyline(pts, steps = 6) {
  const out = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

export const RIVER_CURVE = smoothPolyline(RIVER.points, 8)
export const PATH_CURVES = PATHS.map((p) => smoothPolyline(p, 6))

export function riverDistance(x, z) {
  const w = nWarp(x * 0.05, z * 0.05) * 2.2
  return distToPolyline(x, z, RIVER_CURVE) + w
}

export function pathDistance(x, z) {
  let d = Infinity
  for (const c of PATH_CURVES) {
    const s = distToPolyline(x, z, c)
    if (s < d) d = s
  }
  return d + nWarp(x * 0.2 + 40, z * 0.2) * 0.35
}

export function regionWeight(id, x, z) {
  const r = regionById[id]
  const dx = x - r.x, dz = z - r.z
  const warp = nWarp(x * 0.018 + r.radius, z * 0.018) * r.radius * 0.22
  const d = Math.sqrt(dx * dx + dz * dz) + warp
  return smoothstep(r.radius, r.radius * 0.5, d)
}

const gauss = (x, z, cx, cz, r) => {
  const dx = x - cx, dz = z - cz
  return Math.exp(-(dx * dx + dz * dz) / (r * r))
}

function basinMask(x, z, b, wobble) {
  const dx = x - b.x, dz = z - b.z
  const ang = Math.atan2(dz, dx)
  const r = b.radius + Math.sin(ang * 3 + 1.3) * wobble + nWarp(Math.cos(ang) * 2 + b.x, Math.sin(ang) * 2) * wobble
  const d = Math.sqrt(dx * dx + dz * dz)
  return { mask: smoothstep(r + 16, r - 4, d), d, r }
}

export function edgeDistance(x, z) {
  // Superellipse distance: square-ish world with softened corners.
  const ax = Math.abs(x), az = Math.abs(z)
  return Math.pow(Math.pow(ax, 6) + Math.pow(az, 6), 1 / 6)
}

export function getHeight(x, z) {
  const n = fbm(nBase, x * 0.0065, z * 0.0065, 4)
  const d = fbm(nDetail, x * 0.04, z * 0.04, 3)
  let h = 3.4 + n * 3.0 + d * 0.55

  // Fernwood Hills: big soft rolling swells.
  const wh = regionWeight('hills', x, z)
  if (wh > 0) {
    const roll = 0.5 + 0.5 * fbm(nHills, x * 0.013, z * 0.013, 3)
    h += wh * (2.5 + roll * roll * 14)
  }
  // Whispering Woods: undulating forest floor with hollows.
  const ww = regionWeight('woods', x, z)
  if (ww > 0) h += ww * (1.2 + 2.6 * fbm(nHills, x * 0.03 + 9, z * 0.03, 3))

  // Old Ruins: a raised terraced plateau.
  const wr = regionWeight('ruins', x, z)
  if (wr > 0) {
    const plateau = 8.5 + d * 0.7 + Math.round(fbm(nHills, x * 0.02, z * 0.02, 2) * 2) * 0.6
    h = lerp(h, plateau, smoothstep(0, 0.6, wr))
  }

  // Heart Glade: a gentle rise for the great tree.
  h += gauss(x, z, HEART_TREE.x, HEART_TREE.z, 20) * 2.6

  // Mossmere Village: flattened, slightly raised shelf.
  const wv = regionWeight('village', x, z)
  if (wv > 0) h = lerp(h, 3.7 + d * 0.22, smoothstep(0, 0.7, wv))
  // Square is perfectly level for the fountain.
  const sq = gauss(x, z, VILLAGE.square.x, VILLAGE.square.z, 11)
  h = lerp(h, 3.7, sq)

  // Starfall Lake + Mirror Pond basins.
  const lake = basinMask(x, z, LAKE, 5)
  if (lake.mask > 0) h = lerp(h, LAKE.depth + d * 0.4, lake.mask)
  const pond = basinMask(x, z, POND, 2.5)
  if (pond.mask > 0) h = lerp(h, POND.depth, pond.mask)
  for (const is of ISLANDS) h += gauss(x, z, is.x, is.z, is.radius) * (is.height + d * 0.8) * lake.mask

  // Silverstream carves a channel with soft banks.
  const rd = riverDistance(x, z)
  const rw = RIVER.width
  if (rd < rw + 10) {
    const m = smoothstep(rw + 9, rw * 0.45, rd)
    h = lerp(h, -2.1 + d * 0.25, m)
  }

  // Paths sit very slightly into the ground.
  const pd = pathDistance(x, z)
  if (pd < PATH_WIDTH * 2) h -= smoothstep(PATH_WIDTH * 2, PATH_WIDTH * 0.5, pd) * 0.12

  // Boundary mountains frame the diorama.
  const e = edgeDistance(x, z)
  if (e > 165) {
    const m = smoothstep(170, 262, e)
    const r = ridged(nMount, x * 0.012, z * 0.012, 5)
    h += smoothstep(165, 192, e) * 5 + m * m * (28 + r * 46)
  }
  return h
}

export function getNormal(x, z, out, eps = 0.5) {
  const hl = getHeight(x - eps, z), hr = getHeight(x + eps, z)
  const hd = getHeight(x, z - eps), hu = getHeight(x, z + eps)
  const nx = hl - hr, ny = 2 * eps, nz = hd - hu
  const len = Math.hypot(nx, ny, nz)
  out[0] = nx / len; out[1] = ny / len; out[2] = nz / len
  return out
}

// Biome sample used for colouring and vegetation density.
export function sampleBiome(x, z, h, out = {}) {
  out.village = regionWeight('village', x, z)
  out.woods = regionWeight('woods', x, z)
  out.hills = regionWeight('hills', x, z)
  out.ruins = regionWeight('ruins', x, z)
  out.heart = gauss(x, z, HEART_TREE.x, HEART_TREE.z, 16)
  out.river = riverDistance(x, z)
  out.path = pathDistance(x, z)
  out.edge = edgeDistance(x, z)
  out.lakeShore = basinMask(x, z, LAKE, 5).mask
  out.height = h
  out.variation = nDetail(x * 0.11, z * 0.11)
  out.patch = fbm(nHills, x * 0.025 + 50, z * 0.025, 2)
  return out
}

export const WATER_LEVEL = CONFIG.world.waterLevel
