// Screen transitions: going through doors (street <-> interior) and sleeping.
// The door swings, the screen fades, the interior loads behind the fade, the
// player is placed on the other side and the fade lifts.
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'
import { interiorById, interiorLayout, exteriorDoors } from '../world/Interiors/registry.js'
import { openDoor } from '../world/Structures/doorState.js'
import { clockOfHour, hourOf } from '../core/gameTime.js'
import { chunkManager } from '../world/Streaming/ChunkManager.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let busy = false
const savedCam = { distance: null }

async function transition(fn, { before = 0, hold = 300 } = {}) {
  if (busy) return
  busy = true
  try {
    await wait(before)
    runtime.player.frozen = true
    useWorldStore.getState().setFade(true)
    await wait(420)
    await fn()
    await wait(hold)
    useWorldStore.getState().setFade(false)
  } finally {
    runtime.player.frozen = false
    busy = false
  }
}

export const isTravelling = () => busy

/** Walk through a building's front door into its interior. */
export function enterInterior(id) {
  const r = interiorById[id]
  if (!r || runtime.interior) return
  if (runtime.player.mode === 'sit') runtime.player.mode = 'walk'
  openDoor(id, 2.5)
  return transition(async () => {
    const ctx = interiorLayout(id)
    runtime.interior = { id, origin: r.origin, building: r.building, name: r.name }
    useWorldStore.getState().setInterior(id)
    // give React a few frames to mount the interior and its colliders
    await wait(160)
    const o = r.origin
    runtime.teleport = { x: o.x + ctx.exit.spawn.x, y: o.y + 0.05, z: o.z + ctx.exit.spawn.z, facing: Math.PI, yaw: 0 }
    savedCam.distance = runtime.camera.distance
    runtime.camera.distance = Math.min(runtime.camera.distance, 3.6)
    runtime.camera.pitch = 0.22
    openDoor(`${id}:exit`, 1.2)
  }, { before: 260 })
}

/** Step back out onto the street in front of the door. */
export function exitInterior() {
  const cur = runtime.interior
  if (!cur) return
  openDoor(`${cur.id}:exit`, 2)
  return transition(async () => {
    const door = exteriorDoors.get(cur.id)
    const b = cur.building
    const [fx, fy, fz] = door.front
    chunkManager.update(fx, fz)
    chunkManager.forcePhysicsReady()
    runtime.interior = null
    useWorldStore.getState().setInterior(null)
    runtime.teleport = { x: fx, y: fy + 0.1, z: fz, facing: b.rot, yaw: b.rot + Math.PI }
    if (savedCam.distance) runtime.camera.distance = savedCam.distance
    runtime.camera.pitch = 0.18
    openDoor(cur.id, 1.4)
  }, { before: 200 })
}

/** Sleep in a bed: until 07:00 if it is evening or night, otherwise a two-hour nap. */
export function sleep() {
  const h = hourOf(runtime.clockTime)
  const night = h >= 19 || h < 6
  return transition(async () => {
    await wait(900)
    const base = Math.floor(runtime.clockTime)
    let target = night ? clockOfHour(7) : clockOfHour(h + 2)
    let t = base + target
    while (t <= runtime.clockTime) t += 1
    runtime.clockTime = t
    useWorldStore.getState().pushToast({ kind: 'place', title: night ? 'A good night\'s sleep' : 'A short nap', body: night ? 'You wake rested as the morning light finds the window.' : 'The afternoon has moved on without you.', duration: 4500 })
  }, { hold: 500 })
}
