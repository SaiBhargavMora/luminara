// The single source of truth for terrain shape and biome masks.
// Used by: visual terrain meshes, physics heightfields, vegetation placement,
// the camera (ground clearance) and the water shader (baked heightmap).
import { CONFIG } from '../../core/GameConfig.js'
import { createNoise2D, fbm, ridged, smoothstep, lerp } from '../../core/noise.js'
import { REGIONS, RIVER, PATHS, PATH_WIDTH, LAKE, POND, ISLANDS, HEART_TREE, STREAMS, FOREST_POND, CLIFFS } from '../Regions/regions.js'
import { SQUARE, PADS } from '../Regions/settlements.js'

const seed = CONFIG.world.seed
const nBase = createNoise2D(seed)
const nDetail = createNoise2D(seed + 1)
const nHills = createNoise2D(seed + 2)
const nWarp = createNoise2D(seed + 3)
const nMount = createNoise2D(seed + 4)

const VILLAGE = { square: SQUARE }
const WATER_LEVEL_C = CONFIG.world.waterLevel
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
export const STREAM_CURVES = STREAMS.map((s) => ({ ...s, curve: smoothPolyline(s.points, 6) }))

export function streamDistance(x, z) {
  return streamInfo(x, z)
}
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

function landHeight(x, z) {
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

  // Rock shelves that make waterfalls, with a pool on top.
  for (const c of CLIFFS) {
    const dx = x - c.x, dz = z - c.z
    const dd = Math.sqrt(dx * dx + dz * dz)
    if (dd < c.radius * 1.8) {
      const shelf = smoothstep(c.radius * 1.6, c.radius * 0.7, dd + nDetail(x * 0.3, z * 0.3) * 1.5)
      h = Math.max(h, lerp(h, c.pool.level + 1.2 + d * 0.6, shelf))
      const pd = Math.hypot(x - c.pool.x, z - c.pool.z)
      if (pd < c.pool.radius + 2) h = lerp(h, c.pool.level - 1, smoothstep(c.pool.radius + 1.5, c.pool.radius - 1, pd))
    }
    // a notch in the rim where the pool spills over into the fall
    const nd = segDist(x, z, c.pool.x, c.pool.z, c.fall.from[0], c.fall.from[1])
    if (nd < 2.4) h = Math.min(h, lerp(h, c.pool.level - 0.85, smoothstep(2.4, 0.9, nd)))
  }

  return h
}

// Streams follow the land downhill: each curve gets a bed profile sampled from
// the land and forced to never climb, so water always runs from source to mouth.
for (const sc of STREAM_CURVES) {
  const prof = []
  let prev = Infinity
  for (const [x, z] of sc.curve) {
    let lowest = Infinity
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; lowest = Math.min(lowest, landHeight(x + Math.cos(a) * 1.5, z + Math.sin(a) * 1.5)) }
    prev = Math.min(prev, (lowest + landHeight(x, z)) / 2 - 0.15)
    prof.push(prev)
  }
  sc.surface = prof.map((v) => Math.max(v, WATER_LEVEL_C - 0.05)) // water surface height per curve point
}

// The woodland pond sits where the stream ends, at the stream's own level.
export const FOREST_POND_LEVEL = STREAM_CURVES[0].surface[STREAM_CURVES[0].surface.length - 1]

/** Nearest point on a stream: distance, stream width and the water surface height there. */
export function streamInfo(x, z) {
  let best = Infinity, width = 1, surface = 0
  for (const sc of STREAM_CURVES) {
    const c = sc.curve
    for (let i = 0; i < c.length - 1; i++) {
      const ax = c[i][0], az = c[i][1], bx = c[i + 1][0], bz = c[i + 1][1]
      const dx = bx - ax, dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      const ex = ax + dx * t - x, ez = az + dz * t - z
      const d = Math.sqrt(ex * ex + ez * ez)
      if (d < best) { best = d; width = sc.width; surface = sc.surface[i] + (sc.surface[i + 1] - sc.surface[i]) * t }
    }
  }
  return { d: best + nWarp(x * 0.15, z * 0.15) * 0.4, width, surface }
}

function baseHeight(x, z) {
  let h = landHeight(x, z)
  // Forest streams: a shallow channel just below the local water surface.
  const st = streamInfo(x, z)
  if (st.d < st.width + 4) {
    const bed = st.surface - 0.45 - smoothstep(st.width, 0, st.d) * 0.25
    h = Math.min(h, lerp(h, bed, smoothstep(st.width + 3.5, st.width * 0.5, st.d)))
  }
  const fp = Math.hypot(x - FOREST_POND.x, z - FOREST_POND.z)
  if (fp < FOREST_POND.radius + 8) h = Math.min(h, lerp(h, FOREST_POND_LEVEL + FOREST_POND.depth, smoothstep(FOREST_POND.radius + 6, FOREST_POND.radius - 3, fp)))
  return h
}

// Level platforms for buildings, camps and fields.
const padHeights = new Map()
function padHeight(p) {
  if (!padHeights.has(p)) padHeights.set(p, Math.max(baseHeight(p.x, p.z), 0.8))
  return padHeights.get(p)
}

export function getHeight(x, z) {
  let h = baseHeight(x, z)
  for (const p of PADS) {
    const dx = x - p.x, dz = z - p.z
    const lim = Math.max(p.hw, p.hd) + p.margin + 2
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue
    const c = Math.cos(p.rot), s = Math.sin(p.rot)
    const lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c)
    const ox = Math.max(0, lx - p.hw), oz = Math.max(0, lz - p.hd)
    const out = Math.sqrt(ox * ox + oz * oz)
    if (out < p.margin) h = lerp(h, padHeight(p), smoothstep(p.margin, 0, out))
  }
  return h
}

/** 1 on a building pad, fading to 0 over 2 units outside it (for ground colour). */
export function padWeight(x, z) {
  let w = 0
  for (const p of PADS) {
    const dx = x - p.x, dz = z - p.z
    const lim = Math.max(p.hw, p.hd) + 3
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue
    const c = Math.cos(p.rot), s = Math.sin(p.rot)
    const lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c)
    const out = Math.hypot(Math.max(0, lx - p.hw + 1), Math.max(0, lz - p.hd + 1))
    w = Math.max(w, smoothstep(2.5, 0, out))
  }
  return w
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
  out.stream = streamDistance(x, z).d
  out.pad = padWeight(x, z)
  out.height = h
  out.variation = nDetail(x * 0.11, z * 0.11)
  out.patch = fbm(nHills, x * 0.025 + 50, z * 0.025, 2)
  return out
}

export const WATER_LEVEL = CONFIG.world.waterLevel
