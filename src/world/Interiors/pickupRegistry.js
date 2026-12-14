// Every loose object the player can pick up, indoors and out. Positions are kept
// here (not in the physics bodies), so a mug you leave on the bar is still on the
// bar the next time you walk in.
const entries = new Map() // id -> { id, kind, space, x, y, z, q: [x, y, z, w] }
const registered = new Set()
const listeners = new Set()
let version = 0

const notify = () => { version++; listeners.forEach((l) => l()) }
export const subscribePickups = (l) => { listeners.add(l); return () => listeners.delete(l) }
export const pickupsVersion = () => version
export const allPickups = () => [...entries.values()]
export const getPickup = (id) => entries.get(id)

/** Register a space's pickups once (positions in the space's local frame plus origin). */
export function registerPickups(space, list, origin = { x: 0, y: 0, z: 0 }) {
  if (registered.has(space)) return
  registered.add(space)
  list.forEach((p, i) => {
    const id = `${space}:pk${i}`
    entries.set(id, { id, kind: p.kind, space, x: p.x + origin.x, y: p.y + origin.y + 0.02, z: p.z + origin.z, q: [0, 0, 0, 1] })
  })
  notify()
}
