// Open/close state for every hinged door, outside and in. Villagers and the
// player both open doors through here, so a door swings when anyone walks through.
export const doorState = new Map() // id -> { angle, target, holdUntil, locked }

const now = () => performance.now() / 1000

export function getDoor(id) {
  let d = doorState.get(id)
  if (!d) { d = { angle: 0, target: 0, holdUntil: 0 }; doorState.set(id, d) }
  return d
}
/** Swing a door open; it closes itself after `hold` seconds (Infinity = stays open). */
export function openDoor(id, hold = 1.6) { const d = getDoor(id); d.target = 1; d.holdUntil = hold === Infinity ? Infinity : now() + hold }
export function closeDoor(id) { const d = getDoor(id); d.target = 0; d.holdUntil = 0 }
export function toggleDoor(id) { const d = getDoor(id); if (d.target > 0.5) closeDoor(id); else openDoor(id, Infinity) }

/** Advance one door's swing; returns the eased angle fraction 0..1. */
export function stepDoor(id, dt) {
  const d = getDoor(id)
  if (d.target > 0 && now() > d.holdUntil) d.target = 0
  const speed = d.target > d.angle ? 2.6 : 1.8
  d.angle += Math.sign(d.target - d.angle) * Math.min(Math.abs(d.target - d.angle), dt * speed)
  const t = d.angle
  return t * t * (3 - 2 * t)
}
