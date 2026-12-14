// Where every interior lives and how it connects to the outside world.
// Interiors are separate "cells" built below the valley (y = -300), the
// technique used by large open-world RPGs: a door is a portal between the street
// and the room, so rooms can be roomy for a third-person camera and the outdoor
// world can be skipped entirely while you are inside.
import { BUILDINGS } from '../Regions/settlements.js'
import { LAYOUTS } from './layouts.js'

export const INTERIOR_Y = -300

export const INTERIORS = BUILDINGS.filter((b) => LAYOUTS[b.kind]).map((b, i) => ({
  id: b.id,
  building: b,
  name: b.name ?? (b.kind === 'cottage' ? 'Cottage' : b.kind),
  origin: { x: -168 + (i % 8) * 44, y: INTERIOR_Y, z: -172 + Math.floor(i / 8) * 44 },
}))
export const interiorById = Object.fromEntries(INTERIORS.map((r) => [r.id, r]))

const cache = new Map()
/** Build (once) and return the layout of an interior, in its local frame. */
export function interiorLayout(id) {
  if (!cache.has(id)) {
    const r = interiorById[id]
    cache.set(id, LAYOUTS[r.building.kind](r.building))
  }
  return cache.get(id)
}

/** Which interior a world position belongs to (null = outdoors). */
export function interiorAt(x, y, z) {
  if (y > INTERIOR_Y + 60) return null
  let best = null, bd = Infinity
  for (const r of INTERIORS) { const d = (r.origin.x - x) ** 2 + (r.origin.z - z) ** 2; if (d < bd) { bd = d; best = r } }
  return bd < 22 * 22 ? best : null
}

// Exterior door records, filled in when the village is built (see village.js finish()).
export const exteriorDoors = new Map()
