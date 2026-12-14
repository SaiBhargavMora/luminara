// Deterministic, biome-driven placement. Same chunk -> same plants, every visit.
// Jittered grids + density masks + clustering noise avoid obvious repetition.
import * as THREE from 'three'
import { CONFIG } from '../../core/GameConfig.js'
import { rngFor } from '../../core/random.js'
import { getHeight, getNormal, sampleBiome } from '../Terrain/heightfield.js'
import { RIVER, PATH_WIDTH } from '../Regions/regions.js'
import { isExcluded } from '../Structures/layout.js'

const CS = CONFIG.world.chunkSize
const HALF = CONFIG.world.half
const smooth = THREE.MathUtils.smoothstep

// spacing = jitter grid cell; density(b, n) -> probability 0..1
const RULES = {
  oak: { spacing: 6.5, salt: 11, scale: [0.85, 1.45], density: (b) => 0.03 + b.woods * 0.72 * (b.z > -30 ? 1 : 0.55) + b.hills * 0.05 * (b.patch > 0.2 ? 3 : 0.3) + b.village * 0.04, slope: 0.84, water: 1.2, path: 2.2 },
  pine: { spacing: 6, salt: 12, scale: [0.8, 1.5], density: (b) => b.woods * 0.4 * (b.z < -10 ? 1 : 0.2) + b.ruins * 0.28 + smooth(b.edge, 150, 185) * 0.55 + b.lakeShore * 0.12, slope: 0.72, water: 1.2, path: 2 },
  blossom: { spacing: 9, salt: 13, scale: [0.85, 1.25], density: (b) => 0.035 + b.heart * 0.9 + b.lakeShore * 0.18 + b.village * 0.06 + (b.river < RIVER.width + 12 ? 0.08 : 0), slope: 0.86, water: 1.5, path: 2 },
  bush: { spacing: 4.2, salt: 14, scale: [0.7, 1.4], density: (b) => 0.07 + b.woods * 0.3 + b.village * 0.1 + b.hills * 0.05 + (b.patch > 0.3 ? 0.15 : 0), slope: 0.8, water: 0.8, path: 1.4 },
  rock: { spacing: 8, salt: 15, scale: [0.4, 1.9], density: (b) => 0.05 + b.ruins * 0.35 + b.woods * 0.1 + (b.river < RIVER.width + 6 ? 0.35 : 0) + smooth(b.edge, 160, 190) * 0.3, slope: 0.4, water: -1, path: 1.2 },
  fern: { spacing: 2.6, salt: 16, scale: [0.7, 1.4], density: (b) => b.woods * 0.55 * (0.4 + 0.6 * smooth(b.patch, -0.3, 0.4)) + b.ruins * 0.15 + (b.river < RIVER.width + 5 ? 0.25 : 0), slope: 0.78, water: 0.4, path: 1 },
  mushroom: { spacing: 4.5, salt: 17, scale: [0.6, 1.5], density: (b) => b.woods * 0.28 + b.heart * 0.4 + b.ruins * 0.12, slope: 0.8, water: 0.6, path: 1 },
  flower: { spacing: 2.1, salt: 18, scale: [0.7, 1.3], density: (b) => (0.04 + b.hills * 0.4 + b.village * 0.3 + b.heart * 0.5 + (1 - b.woods) * 0.08) * smooth(b.patch, -0.15, 0.45), slope: 0.8, water: 0.6, path: 0.9 },
}
const FLOWER_COLORS = ['#E5C991', '#D5B6C8', '#9B85BB', '#f4efe6', '#8fc6d0', '#f0a7a0']
const MUSHROOM_COLORS = ['#7fe3d2', '#b79cff', '#9fd8ff', '#ffd59a']
const _n = [0, 0, 0]
const _b = {}
const _c = new THREE.Color()

export const SPECIES_ORDER = Object.keys(RULES)
export const TREES = ['oak', 'pine', 'blossom']

/** Returns { species: Float32Array-ready arrays [x,y,z,rotY,scale,r,g,b], colliders: [] } */
export function generateChunkPlacements(cx, cz, densityScale = 1, treesOnly = false) {
  const minX = cx * CS - HALF, minZ = cz * CS - HALF
  const out = { species: {}, colliders: [] }
  const inPlayable = cx >= 0 && cz >= 0 && cx < 10 && cz < 10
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
        const h = getHeight(x, z)
        if (h > 58) continue
        const b = sampleBiome(x, z, h, _b)
        b.z = z
        let p = rule.density(b) * densityScale
        if (r1 > p) continue
        if (rule.water >= 0 && (h < 0.35 + rule.water * 0.3 || b.river < RIVER.width + rule.water)) continue
        if (b.path < PATH_WIDTH + rule.path) continue
        if (isExcluded(x, z, name === 'flower' || name === 'fern' ? -1 : TREES.includes(name) ? 3.5 : 0.5)) continue
        getNormal(x, z, _n)
        if (_n[1] < rule.slope) continue
        const s = rule.scale[0] + (rule.scale[1] - rule.scale[0]) * r2 * r2
        let color
        if (name === 'flower') color = _c.set(FLOWER_COLORS[Math.floor(r3 * FLOWER_COLORS.length)])
        else if (name === 'mushroom') color = _c.set(MUSHROOM_COLORS[Math.floor(r3 * MUSHROOM_COLORS.length)])
        else if (name === 'blossom') color = _c.setHSL(0.83 + (r3 - 0.5) * 0.12, 0.5, 0.82 + r4 * 0.1)
        else if (name === 'rock') color = _c.setRGB(0.95 + r3 * 0.1, 0.95 + r3 * 0.08, 0.95 + r4 * 0.1)
        else {
          // Foliage hue variation: woods deeper and cooler, meadows warmer.
          const warm = (b.hills + b.village) * 0.5 - b.woods * 0.4
          _c.setRGB(0.85 + r3 * 0.25 + warm * 0.15, 0.9 + r4 * 0.18, 0.85 + (1 - r3) * 0.2 - warm * 0.12)
          color = _c
        }
        const sink = name === 'rock' ? 0.25 * s : 0.05
        list.push(x, h - sink, z, r4 * Math.PI * 2, s, color.r, color.g, color.b)
        if (inPlayable && (name === 'oak' || name === 'pine' || name === 'blossom')) {
          out.colliders.push({ type: 'cylinder', x, y: h, z, radius: name === 'oak' ? 0.38 * s : name === 'pine' ? 0.26 * s : 0.2 * s, halfHeight: 1.6 * s })
        } else if (inPlayable && name === 'rock' && s > 0.9) {
          out.colliders.push({ type: 'ball', x, y: h - sink + 0.2 * s, z, radius: 0.85 * s })
        }
      }
    }
    out.species[name] = list
  }
  return out
}

export const STRIDE = 8
