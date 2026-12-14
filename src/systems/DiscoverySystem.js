// Region detection + discovery memory. Runs a few times per second (not per frame).
import { REGIONS, RIVER } from '../world/Regions/regions.js'
import { regionWeight, riverDistance } from '../world/Terrain/heightfield.js'
import { useWorldStore } from '../store/worldStore.js'
import { celestialEvents } from './EventSystem.js'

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
  const r = regionAt(pos.x, pos.z)
  const id = r?.id ?? null
  if (id === st.currentRegion) return
  st.setRegion(id)
  if (!r) return
  const isNew = st.discover(r.id)
  st.pushToast({ kind: 'region', title: r.name, body: r.subtitle, isNew })
  celestialEvents.emit('regionEntered', { id: r.id, isNew })
}
