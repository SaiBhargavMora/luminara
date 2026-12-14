// Deterministic, biome-driven placement. Same chunk -> same plants, every visit.
// Jittered grids + density masks + clustering noise avoid obvious repetition.
import * as THREE from 'three'
import { CONFIG } from '../../core/GameConfig.js'
import { rngFor } from '../../core/random.js'
import { getHeight, getNormal, sampleBiome } from '../Terrain/heightfield.js'
import { RIVER, PATH_WIDTH } from '../Regions/regions.js'
import { isExcluded } from '../Structures/layout.js'
import { terrainColor } from '../Terrain/terrainColors.js'
import { SQUARE } from '../Regions/settlements.js'
import { WATER_LEVEL } from '../Terrain/heightfield.js'

const CS = CONFIG.world.chunkSize
const HALF = CONFIG.world.half
const smooth = THREE.MathUtils.smoothstep

// spacing = jitter grid cell; density(b) -> probability 0..1.
// b.patch is low-frequency noise: it makes groves, clearings and flower meadows.
const nearWater = (b, d) => (b.river < RIVER.width + d || b.lakeShore > 0.55 || (b.stream ?? 99) < d * 0.6 ? 1 : 0)
const grove = (b, lo = -0.1, hi = 0.35) => smooth(b.patch, lo, hi)
const RULES = {
  // --- canopy ---
  oak: { spacing: 4.6, salt: 11, scale: [0.85, 1.5], density: (b) => 0.015 + b.woods * (b.z > -30 ? 1 : 0.6) * (0.6 + 0.4 * grove(b)) + b.hills * 0.12 * grove(b, 0.2, 0.45) + b.village * 0.03, slope: 0.84, water: 1.2, path: 2.4 },
  pine: { spacing: 5, salt: 12, scale: [0.8, 1.55], density: (b) => b.woods * 0.55 * (b.z < -10 ? 1 : 0.2) + b.ruins * 0.3 + smooth(b.edge, 150, 185) * 0.6 + b.lakeShore * 0.1, slope: 0.72, water: 1.2, path: 2 },
  maple: { spacing: 6.5, salt: 21, scale: [0.85, 1.35], density: (b) => 0.015 + b.hills * 0.16 * grove(b, 0.1, 0.4) + b.woods * 0.06 * (b.z > -40 ? 1 : 0.3) + b.village * 0.05, slope: 0.84, water: 1.2, path: 2.4 },
  birch: { spacing: 6, salt: 22, scale: [0.85, 1.3], density: (b) => b.woods * 0.16 * (1 - grove(b)) + b.lakeShore * 0.18 + b.hills * 0.03 + b.ruins * 0.08, slope: 0.82, water: 0.8, path: 2 },
  willow: { spacing: 10, salt: 23, scale: [0.9, 1.3], density: (b) => nearWater(b, 9) * (b.river < RIVER.width + 3 ? 0 : 0.32) + b.heart * 0.05, slope: 0.86, water: 0.5, path: 2.6 },
  blossom: { spacing: 9, salt: 13, scale: [0.85, 1.25], density: (b) => 0.03 + b.heart * 0.9 + b.lakeShore * 0.16 + b.village * 0.08 + (b.river < RIVER.width + 12 ? 0.08 : 0), slope: 0.86, water: 1.5, path: 2 },
  // --- understory ---
  sapling: { spacing: 5, salt: 24, scale: [0.7, 1.4], density: (b) => b.woods * 0.28 + b.hills * 0.03 * grove(b, 0.2, 0.45) + b.heart * 0.1, slope: 0.8, water: 0.6, path: 1.2 },
  bush: { spacing: 3.4, salt: 14, scale: [0.6, 1.6], density: (b) => 0.06 + b.woods * 0.5 + b.village * 0.12 + b.hills * 0.07 * (0.3 + grove(b)) + (b.patch > 0.3 ? 0.15 : 0), slope: 0.8, water: 0.8, path: 1.3 },
  rock: { spacing: 8, salt: 15, scale: [0.4, 1.9], density: (b) => 0.05 + b.ruins * 0.35 + b.woods * 0.12 + (b.river < RIVER.width + 6 ? 0.35 : 0) + ((b.stream ?? 99) < 4 ? 0.5 : 0) + smooth(b.edge, 160, 190) * 0.3, slope: 0.4, water: -1, path: 1.2 },
  log: { spacing: 13, salt: 25, scale: [0.8, 1.2], density: (b) => b.woods * 0.4 + b.ruins * 0.12 + b.hills * 0.03, slope: 0.86, water: 0.6, path: 2.4 },
  stump: { spacing: 11, salt: 26, scale: [0.7, 1.3], density: (b) => b.woods * 0.3 + b.hills * 0.04 + b.village * 0.03, slope: 0.84, water: 0.6, path: 1.6 },
  bigshroom: { spacing: 15, salt: 27, scale: [0.7, 1.5], density: (b) => b.woods * 0.2 * grove(b, -0.2, 0.2) + b.heart * 0.35 + b.ruins * 0.06, slope: 0.84, water: 0.8, path: 2 },
  fern: { spacing: 1.9, salt: 16, scale: [0.7, 1.5], density: (b) => b.woods * 0.62 * (0.4 + 0.6 * smooth(b.patch, -0.3, 0.4)) + b.ruins * 0.18 + b.heart * 0.12 + (b.river < RIVER.width + 5 ? 0.25 : 0) + ((b.stream ?? 99) < 5 ? 0.45 : 0), slope: 0.78, water: 0.4, path: 1 },
  mushroom: { spacing: 3.8, salt: 17, scale: [0.6, 1.5], density: (b) => b.woods * 0.32 + b.heart * 0.45 + b.ruins * 0.14, slope: 0.8, water: 0.6, path: 1 },
  // --- ground cover ---
  grass: { spacing: 1.1, salt: 28, scale: [0.7, 1.45], density: (b) => (0.92 - b.woods * 0.55 - b.ruins * 0.3 - b.pad * 0.55) * (0.65 + 0.35 * smooth(b.variation, -0.6, 0.3)), slope: 0.72, water: 0.15, path: 0.25 },
  clover: { spacing: 2.6, salt: 29, scale: [0.7, 1.3], density: (b) => (0.12 + b.hills * 0.18 + b.village * 0.12 + b.heart * 0.2) * (1 - b.woods * 0.7), slope: 0.8, water: 0.3, path: 0.4 },
  litter: { spacing: 2.1, salt: 30, scale: [0.8, 1.6], density: (b) => b.woods * 0.5 + b.ruins * 0.25 + b.heart * 0.1, slope: 0.7, water: 0.3, path: 0.6 },
  flower: { spacing: 1.9, salt: 18, scale: [0.7, 1.35], density: (b) => (0.05 + b.hills * 0.5 + b.village * 0.32 + b.heart * 0.55 + (1 - b.woods) * 0.08) * smooth(b.patch, -0.15, 0.4), slope: 0.8, water: 0.6, path: 0.7 },
  // --- water's edge ---
  reed: { spacing: 2.2, salt: 31, scale: [0.7, 1.3], density: (b) => (b.height > -0.45 && b.height < 0.45 ? 0.7 : 0) * (b.river < RIVER.width - 1 ? 0.2 : 1) + ((b.stream ?? 99) < 2.6 && (b.stream ?? 99) > 1.2 ? 0.4 : 0), slope: 0.6, water: -1, path: 1 },
  lily: { spacing: 3.2, salt: 32, scale: [0.6, 1.4], density: (b) => (b.height < -0.4 && b.height > -1.7 && b.river > RIVER.width * 0.7 ? 0.4 : 0), slope: 0, water: -1, path: 0, onWater: true },
}
const FLOWER_COLORS = ['#E5C991', '#D5B6C8', '#9B85BB', '#f4efe6', '#8fc6d0', '#f0a7a0', '#ffd36e', '#c9a8ff', '#ff9eb8']
const MUSHROOM_COLORS = ['#7fe3d2', '#b79cff', '#9fd8ff', '#ffd59a']
const _n = [0, 0, 0]
const _b = {}
const _c = new THREE.Color()

export const SPECIES_ORDER = Object.keys(RULES)
const TRUNK = { oak: 0.4, pine: 0.26, blossom: 0.2, maple: 0.3, birch: 0.14, willow: 0.5 }
export const TREES = ['oak', 'pine', 'blossom', 'maple', 'birch', 'willow']
const _tc = new THREE.Color()

// Biome fields are sampled once per chunk on a 4 m lattice and interpolated:
// ~10x cheaper than a full sample per candidate, and smooth enough for density.
const FIELDS = ['village', 'woods', 'hills', 'ruins', 'heart', 'river', 'path', 'edge', 'lakeShore', 'stream', 'pad', 'variation', 'patch', 'height', 'ny']
const _ln = [0, 0, 0]
const G = 4, GN = CS / G + 1
function biomeLattice(minX, minZ) {
  const data = new Float32Array(GN * GN * FIELDS.length)
  const tmp = {}
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = minX + i * G, z = minZ + j * G
    const b = sampleBiome(x, z, getHeight(x, z), tmp)
    b.ny = getNormal(x, z, _ln, 1)[1]
    const o = (j * GN + i) * FIELDS.length
    for (let f = 0; f < FIELDS.length; f++) data[o + f] = b[FIELDS[f]]
  }
  return data
}
function lookup(lat, minX, minZ, x, z, out) {
  const fx = Math.min(GN - 1.001, Math.max(0, (x - minX) / G)), fz = Math.min(GN - 1.001, Math.max(0, (z - minZ) / G))
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j
  const F = FIELDS.length
  const o00 = (j * GN + i) * F, o10 = o00 + F, o01 = o00 + GN * F, o11 = o01 + F
  for (let f = 0; f < F; f++) {
    const a = lat[o00 + f] + (lat[o10 + f] - lat[o00 + f]) * tx
    const c = lat[o01 + f] + (lat[o11 + f] - lat[o01 + f]) * tx
    out[FIELDS[f]] = a + (c - a) * tz
  }
  return out
}

/** Returns { species: Float32Array-ready arrays [x,y,z,rotY,scale,r,g,b], colliders: [] } */
export function generateChunkPlacements(cx, cz, densityScale = 1, treesOnly = false) {
  const minX = cx * CS - HALF, minZ = cz * CS - HALF
  const out = { species: {}, colliders: [] }
  const inPlayable = cx >= 0 && cz >= 0 && cx < 10 && cz < 10
  const lat = biomeLattice(minX, minZ)
  for (const name of SPECIES_ORDER) {
    const rule = RULES[name]
    const list = []
    // Outside the playable area only trees are placed (distant mountain forests).
    if ((!inPlayable || treesOnly) && !TREES.includes(name) && !(name === 'rock' && !treesOnly)) { out.species[name] = list; continue }
    const rng = rngFor(cx, cz, rule.salt)
    const cells = Math.floor(CS / rule.spacing)
    const step = CS / cells
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        const x = minX + (i + 0.15 + rng() * 0.7) * step
        const z = minZ + (j + 0.15 + rng() * 0.7) * step
        const r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng()
        const b = lookup(lat, minX, minZ, x, z, _b)
        b.x = x; b.z = z
        if (b.height > 58) continue
        let p = rule.density(b) * densityScale
        if (r1 > p) continue
        const h = getHeight(x, z)
        b.height = h
        if (rule.water >= 0 && (h < 0.35 + rule.water * 0.3 || b.river < RIVER.width + rule.water)) continue
        if (b.path < PATH_WIDTH + rule.path) continue
        if (rule.water >= 0 && b.stream < 1.8 + rule.water) continue
        const small = name === 'flower' || name === 'fern' || name === 'grass' || name === 'clover' || name === 'litter'
        if (isExcluded(x, z, name === 'grass' || name === 'clover' ? -3.5 : small ? -1 : TREES.includes(name) ? 3.5 : 0.5)) continue
        if ((name === 'grass' || name === 'clover') && Math.hypot(x - SQUARE.x, z - SQUARE.z) < SQUARE.radius + 1) continue
        if (small) _n[1] = b.ny // lattice slope is plenty for ground cover
        else getNormal(x, z, _n)
        if (_n[1] < rule.slope) continue
        const s = rule.scale[0] + (rule.scale[1] - rule.scale[0]) * r2 * r2
        let color
        if (name === 'flower') color = _c.set(FLOWER_COLORS[Math.floor(r3 * FLOWER_COLORS.length)])
        else if (name === 'mushroom') color = _c.set(MUSHROOM_COLORS[Math.floor(r3 * MUSHROOM_COLORS.length)])
        else if (name === 'blossom') color = _c.setHSL(0.83 + (r3 - 0.5) * 0.12, 0.5, 0.82 + r4 * 0.1)
        else if (name === 'rock') color = _c.setRGB(0.95 + r3 * 0.1, 0.95 + r3 * 0.08, 0.95 + r4 * 0.1)
        else if (name === 'grass' || name === 'clover') {
          // take the colour of the ground underneath, a touch brighter and greener
          terrainColor(b, _n[1], _tc)
          color = _c.setRGB(_tc.r * (1.05 + r3 * 0.2), _tc.g * (1.12 + r4 * 0.15), _tc.b * (0.95 + r3 * 0.1))
        } else if (name === 'maple') {
          const k = r3 < 0.4 ? 0 : r3 < 0.8 ? 1 : 2 // green, amber, crimson
          color = k === 0 ? _c.setRGB(0.45, 0.95, 0.5) : k === 1 ? _c.setRGB(1, 0.95 + r4 * 0.1, 0.9) : _c.setRGB(1.05, 0.7, 0.72)
        } else if (name === 'bigshroom') color = _c.set(['#c95a6a', '#9B85BB', '#e0884e', '#7fc8c0'][Math.floor(r3 * 4)])
        else if (name === 'litter') color = _c.setRGB(0.9 + r3 * 0.2, 0.9 + r4 * 0.15, 0.9)
        else {
          // Foliage hue variation: woods deeper and cooler, meadows warmer.
          const warm = (b.hills + b.village) * 0.5 - b.woods * 0.4
          _c.setRGB(0.85 + r3 * 0.25 + warm * 0.15, 0.9 + r4 * 0.18, 0.85 + (1 - r3) * 0.2 - warm * 0.12)
          color = _c
        }
        const sink = name === 'rock' ? 0.25 * s : name === 'log' ? 0.12 : 0.05
        const y = rule.onWater ? WATER_LEVEL + 0.02 : h - sink
        const ry = r4 * Math.PI * 2
        list.push(x, y, z, ry, s, color.r, color.g, color.b)
        if (!inPlayable) continue
        if (TREES.includes(name)) {
          out.colliders.push({ type: 'cylinder', x, y: h, z, radius: TRUNK[name] * s, halfHeight: 1.6 * s })
        } else if (name === 'rock' && s > 0.9) {
          out.colliders.push({ type: 'ball', x, y: h - sink + 0.2 * s, z, radius: 0.85 * s })
        } else if (name === 'log') {
          out.colliders.push({ type: 'box', x, y: h + 0.2, z, hx: 1.8 * s, hy: 0.34 * s, hz: 0.38 * s, ry })
        } else if (name === 'stump') {
          out.colliders.push({ type: 'cylinder', x, y: h, z, radius: 0.45 * s, halfHeight: 0.35 * s })
        } else if (name === 'bigshroom') {
          out.colliders.push({ type: 'cylinder', x, y: h, z, radius: 0.3 * s, halfHeight: 1.1 * s })
        }
      }
    }
    out.species[name] = list
  }
  return out
}

export const STRIDE = 8
