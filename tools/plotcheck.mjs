// Building-plot sanity check for src/sim/buildings.js PLOTS.
import { BUILDINGS, SITES, FIELDS, MARKET, SQUARE } from '../src/world/Regions/settlements.js'
import { PATH_WIDTH, RIVER, WINDMILLS } from '../src/world/Regions/regions.js'
import { getHeight, pathDistance, riverDistance, streamDistance } from '../src/world/Terrain/heightfield.js'
import { EXCLUSIONS } from '../src/world/Structures/layout.js'
import { PLOTS } from '../src/sim/buildings.js'
const R = 7.5; const SELF = new Set(PLOTS.map((p) => p.x + ',' + p.z)) // house + garden radius
export function check(p) {
  const msg = []
  const P = []; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) P.push([p.x + i * 2.5, p.z + k * 2.5])
  const path = Math.min(...P.map(([x, z]) => pathDistance(x, z)))
  const river = Math.min(...P.map(([x, z]) => riverDistance(x, z)))
  const stream = Math.min(...P.map(([x, z]) => streamDistance(x, z).d))
  const hs = P.map(([x, z]) => getHeight(x, z))
  if (path < PATH_WIDTH + 0.5) msg.push('path ' + path.toFixed(1))
  if (river < RIVER.width + 2) msg.push('river')
  if (stream < 3) msg.push('stream')
  if (Math.min(...hs) < 0.4) msg.push('low')
  if (Math.max(...hs) - Math.min(...hs) > 1.4) msg.push('uneven ' + (Math.max(...hs) - Math.min(...hs)).toFixed(2))
  for (const e of EXCLUSIONS) { if (SELF.has(e.x + ',' + e.z)) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < e.r + R - 2) { msg.push('near excl ' + d.toFixed(1)); break } }
  return { msg, path }
}
// Checks the simulation's building plots: node tools/plotcheck.mjs
for (const p of PLOTS) { const r = check(p); console.log(p.id, p.x, p.z, r.msg.join(', ') || 'OK', 'path', r.path.toFixed(1)) }
