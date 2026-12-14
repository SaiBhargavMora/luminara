// What is underfoot? Decides which footstep set plays.
import { getHeight, streamInfo, pathDistance, regionWeight, FOREST_POND_LEVEL } from '../world/Terrain/heightfield.js'
import { FOREST_POND, RUINS_CIRCLE, PATH_WIDTH } from '../world/Regions/regions.js'
import { SQUARE, SITES } from '../world/Regions/settlements.js'
import { BRIDGES } from '../world/Structures/layout.js'
import { CONFIG } from '../core/GameConfig.js'

const DOCKS = SITES.filter((s) => s.kind === 'dock')

export function surfaceAt(p) {
  const x = p.x, z = p.z, y = p.y
  const g = getHeight(x, z)
  const WL = CONFIG.world.waterLevel
  // Wading in shallows (river/lake edges, streams, the woodland pond)
  if (g < WL - 0.04 && y < WL + 0.1) return 'water'
  const st = streamInfo(x, z)
  if (st.d < st.width * 0.9 && y < st.surface + 0.1) return 'water'
  if (Math.hypot(x - FOREST_POND.x, z - FOREST_POND.z) < FOREST_POND.radius && y < FOREST_POND_LEVEL + 0.1) return 'water'
  // Standing on something built above the terrain
  if (y > g + 0.22) {
    for (const b of BRIDGES) if (Math.hypot(x - b.x, z - b.z) < b.length * 0.6) return 'wood'
    for (const d of DOCKS) if (Math.hypot(x - d.x, z - d.z) < (d.length ?? 6) + 2) return 'wood'
    return 'stone'
  }
  if (Math.hypot(x - SQUARE.x, z - SQUARE.z) < SQUARE.radius) return 'stone'
  if (Math.hypot(x - RUINS_CIRCLE.x, z - RUINS_CIRCLE.z) < 14) return 'stone'
  const onPath = pathDistance(x, z) < PATH_WIDTH * 0.8
  if (onPath) return regionWeight('village', x, z) > 0.5 ? 'stone' : 'dirt'
  if (regionWeight('woods', x, z) > 0.45) return 'leaves'
  return 'grass'
}
