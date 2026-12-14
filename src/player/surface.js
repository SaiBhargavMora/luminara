// Footstep surface detection: what the player is standing on. Exposed as
// runtime.player.surface for footstep sounds, splash effects and dust.
import { getHeight, pathDistance, streamInfo, WATER_LEVEL } from '../world/Terrain/heightfield.js'
import { PATH_WIDTH } from '../world/Regions/regions.js'
import { SQUARE } from '../world/Regions/settlements.js'
import { runtime } from '../core/runtime.js'
import { surfaceUniforms } from '../environment/materials.js'

const INTERIOR_FLOORS = { cottage: 'wood', inn: 'wood', store: 'wood', bakery: 'stone', flowers: 'stone', potion: 'stone', library: 'stone', barn: 'earth' }

export function surfaceUnder(p) {
  const inside = runtime.interior
  if (inside) return INTERIOR_FLOORS[inside.building.kind] ?? 'wood'
  const g = getHeight(p.x, p.z)
  if (p.y > g + 0.35) return 'wood' // bridges, docks, porches
  if (g < WATER_LEVEL - 0.05) return 'water'
  const s = streamInfo(p.x, p.z)
  if (s.d < s.width && g < s.surface) return 'water'
  if (surfaceUniforms.uSnow.value > 0.5) return 'snow'
  if (Math.hypot(p.x - SQUARE.x, p.z - SQUARE.z) < SQUARE.radius) return 'stone'
  if (pathDistance(p.x, p.z) < PATH_WIDTH) return 'path'
  return 'grass'
}
