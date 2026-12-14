// Region detection + discovery memory. Runs a few times per second (not per frame).
import { REGIONS, RIVER } from '../world/Regions/regions.js'
import { regionWeight, riverDistance } from '../world/Terrain/heightfield.js'
import { useWorldStore } from '../store/worldStore.js'
import { celestialEvents } from './EventSystem.js'
import { POIS } from '../world/Regions/settlements.js'
import { CLIFFS } from '../world/Regions/regions.js'

// Named places smaller than a region: shops, camps, falls, hidden spots.
const PLACES = [...POIS, ...CLIFFS.map((c) => ({ id: c.id, name: c.name, subtitle: c.subtitle, x: c.pool.x, z: c.pool.z, radius: 12 }))]

export function regionAt(x, z) {
  let best = null, bestScore = 0
  for (const r of REGIONS) {
    const w = regionWeight(r.id, x, z)
    if (w > 0.45) { const s = w + r.priority; if (s > bestScore) { bestScore = s; best = r } }
  }
  if (!best && riverDistance(x, z) < RIVER.width + 8) best = RIVER
  return best
}

let acc = 0
export function updateDiscovery(dt, pos) {
  acc += dt
  if (acc < 0.4) return
  acc = 0
  const st = useWorldStore.getState()
  // Places first: a toast the first time each one is reached.
  for (const p of PLACES) {
    const dx = pos.x - p.x, dz = pos.z - p.z
    if (dx * dx + dz * dz < p.radius * p.radius && st.discover('poi:' + p.id)) {
      st.pushToast({ kind: 'place', title: p.name, body: p.subtitle, isNew: true })
      celestialEvents.emit('placeFound', { id: p.id })
    }
  }
  const r = regionAt(pos.x, pos.z)
  const id = r?.id ?? null
  if (id === st.currentRegion) return
  st.setRegion(id)
  if (!r) return
  const isNew = st.discover(r.id)
  st.pushToast({ kind: 'region', title: r.name, body: r.subtitle, isNew })
  celestialEvents.emit('regionEntered', { id: r.id, isNew })
}
