// Villager brains: each villager follows their daily schedule, walks the village
// path network between places, opens doors and disappears inside buildings,
// gathers with others on the square to talk, shelters from rain, turns to look
// at the player, waves, and stops to talk when spoken to.
// The simulation runs whether or not the player can see it, so the village keeps
// living while you are indoors.
import { VILLAGERS, LEISURE } from './villagers.js'
import { findPath, nodeByKey, getGraph, doorX, VILLAGE_BOUNDS, blocked, obstaclesReady } from './navgraph.js'
import { getHeight } from '../world/Terrain/heightfield.js'
import { BUILDINGS, MARKET, FIELDS, SQUARE, SITES } from '../world/Regions/settlements.js'
import { runtime } from '../core/runtime.js'
import { hourOf } from '../core/gameTime.js'
import { openDoor } from '../world/Structures/doorState.js'
import { mulberry32 } from '../core/random.js'
import { villagerLine } from '../sim/live.js'

const byId = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]))
const WALK = 1.35, HURRY = 2.3

export const villagers = VILLAGERS.map((def, i) => ({
  def, i, rnd: mulberry32(1000 + i * 77),
  x: 0, z: 0, y: 0, yaw: 0, speed: 0,
  mode: 'inside', building: def.home, spot: 'bed', clip: 'sleep',
  path: null, pi: 0, actKey: null, act: null, face: null,
  talkUntil: 0, waveUntil: 0, greetedAt: -1e9, look: { yaw: 0, pitch: 0 },
  wanderNext: 0, lastClock: null,
}))

function currentActivity(def, h) {
  let act = def.day[def.day.length - 1][1]
  for (const [hr, a] of def.day) if (h >= hr) act = a
  // rain sends leisure indoors; heavy rain or storms bring farmers and fishermen in too
  const rain = runtime.weather?.rain ?? 0
  if (rain > 0.35 && LEISURE(act)) return { in: 'inn', spot: 'seat', clip: 'sit', sheltering: true }
  if (rain > 0.7 && act.at && (act.at.startsWith('field') || act.at === 'dock')) return { in: act.at === 'dock' ? 'inn' : 'barn', spot: act.at === 'dock' ? 'seat' : 'workbench', clip: act.at === 'dock' ? 'sit' : 'idle', sheltering: true }
  return act
}

const keyOf = (a) => (a.in ? `in:${a.in}:${a.spot}` : a.at ? `at:${a.at}` : a.square ? 'square' : 'wander')

function doorNode(bid) { return nodeByKey(`door:${bid}`) }

function faceYaw(v, act, node) {
  if (!act.face) return null
  if (act.face === 'stall') { const m = MARKET[+act.at.split(':')[1]]; return act.at.endsWith('vendor') ? m.rot : m.rot + Math.PI }
  if (act.face === 'anvil') { const b = byId.smith; return b.rot + Math.PI }
  if (act.face === 'field') { const f = FIELDS[+act.at.split(':')[1]]; return Math.atan2(f.x - node.x, f.z - node.z) }
  if (act.face === 'water') { const d = SITES.find((s) => s.id === 'riverdock'); return d.rot + Math.PI }
  if (act.face === 'sky') return Math.atan2(SQUARE.x - node.x, SQUARE.z - node.z) + Math.PI
  return null
}

// square chats: three circles around the fountain, people share the nearest free one
const CHATS = [0, 1, 2].map((k) => { const a = k * 2.1 + 0.6; return { x: SQUARE.x + Math.cos(a) * 7.2, z: SQUARE.z + Math.sin(a) * 7.2 } })
function chatSlot(v) {
  const members = villagers.filter((o) => o.act?.square && o !== v)
  const k = (v.i + members.length) % CHATS.length
  const c = CHATS[v.i % CHATS.length] ?? CHATS[k]
  const peers = villagers.filter((o) => o.act?.square && (o.i % CHATS.length) === (v.i % CHATS.length))
  const idx = peers.indexOf(v), n = Math.max(2, peers.length)
  const a = (idx / n) * Math.PI * 2 + v.i
  return { x: c.x + Math.cos(a) * 0.85, z: c.z + Math.sin(a) * 0.85, cx: c.x, cz: c.z }
}

function wanderTarget(v) {
  const g = getGraph()
  for (let k = 0; k < 20; k++) {
    const n = g.nodes[Math.floor(v.rnd() * g.nodes.length)]
    if (n.edges.length && (!n.key || n.key.startsWith('square') || n.key.startsWith('stall'))) return n
  }
  return nodeByKey('squareOuter:0')
}

function leaveBuilding(v) {
  const n = doorNode(v.building)
  openDoor(v.building, 1.6)
  v.mode = 'out'
  if (n) { v.x = n.x; v.z = n.z; const b = byId[v.building]; v.yaw = b ? b.rot : 0 }
  v.building = null
}

function plan(v, act, snap = false) {
  v.act = act
  v.path = null; v.pi = 0; v.face = null
  let dest = null, final = null
  if (act.in) {
    if (v.mode === 'inside' && v.building === act.in) { v.spot = act.spot; v.clip = act.clip; return }
    dest = doorNode(act.in)
  } else if (act.at) {
    dest = nodeByKey(act.at)
  } else if (act.square) {
    const s = chatSlot(v); final = [s.x, s.z]; v.chat = s
    dest = nodeByKey('square:0')
    let bd = Infinity
    for (const n of getGraph().nodes) { const d = (n.x - s.x) ** 2 + (n.z - s.z) ** 2; if (n.edges.length && d < bd) { bd = d; dest = n } }
  } else if (act.wander) {
    dest = wanderTarget(v); v.wanderNext = 0
  }
  if (!dest) { // nowhere to go (missing node): stay home
    v.mode = 'inside'; v.building = v.def.home; v.spot = 'living'; v.clip = 'idle'; return
  }
  if (snap) {
    if (act.in) { v.mode = 'inside'; v.building = act.in; v.spot = act.spot; v.clip = act.clip; return }
    v.mode = 'out'; v.building = null
    v.x = final ? final[0] : dest.x; v.z = final ? final[1] : dest.z
    arrive(v)
    return
  }
  if (v.mode === 'inside') leaveBuilding(v)
  const path = findPath(v.x, v.z, dest)
  v.path = path ? (final ? [...path, final] : path) : [[dest.x, dest.z]]
  v.pi = 0
  v.clip = 'walk'
}

function arrive(v) {
  const act = v.act
  v.path = null
  if (act.in) {
    openDoor(act.in, 1.4)
    v.mode = 'inside'; v.building = act.in; v.spot = act.spot; v.clip = act.clip
    return
  }
  if (act.at) { const n = nodeByKey(act.at); v.face = faceYaw(v, act, n); v.clip = act.clip }
  else if (act.square) { v.face = Math.atan2(v.chat.cx - v.x, v.chat.cz - v.z); v.clip = 'talk' }
  else if (act.wander) { v.clip = 'idle'; v.wanderNext = runtime.elapsed + 6 + v.rnd() * 10 }
}

const now = () => runtime.elapsed

/** Start talking to the player: stop, face them, gesture. Returns the line spoken. */
export function talkTo(v) {
  v.talkUntil = now() + 6
  // First what is on their mind in the living-world simulation, else the authored lines.
  v.talks = (v.talks ?? 0) + 1
  const lived = villagerLine(v.def.id, v.talks)
  if (lived) return lived
  const h = hourOf(runtime.clockTime)
  const L = v.def.lines
  const rain = (runtime.weather?.rain ?? 0) > 0.35
  const working = v.act && (v.act.at?.startsWith('stall') || v.act.at === 'anvil' || v.act.at?.startsWith('field') || (v.act.in && v.act.spot !== 'seat' && v.act.spot !== 'bed' && v.act.in !== v.def.home))
  const pool = rain ? [...L.rain, ...L.greet] : h >= 19 || h < 5 ? [...L.evening, ...L.greet] : working ? [...L.work, ...L.work, ...L.greet] : [...L.greet, ...L.work]
  v.lineIdx = ((v.lineIdx ?? Math.floor(v.rnd() * pool.length)) + 1) % pool.length
  return pool[v.lineIdx]
}

let initialised = false
export function updateVillagers(dt) {
  if (!obstaclesReady()) return
  const h = hourOf(runtime.clockTime)
  const jump = runtime.lastVillageClock != null && Math.abs(runtime.clockTime - runtime.lastVillageClock) > 0.015
  runtime.lastVillageClock = runtime.clockTime
  const p = runtime.player.position
  const playerOut = !runtime.interior
  for (const v of villagers) {
    const act = currentActivity(v.def, h)
    const key = keyOf(act)
    if (!initialised || jump) { v.actKey = key; plan(v, act, true); continue }
    if (key !== v.actKey) { v.actKey = key; plan(v, act) }
    const talking = v.talkUntil > now()
    // follow the path
    if (v.mode === 'out' && v.path && !talking) {
      const [tx, tz] = v.path[v.pi]
      const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz)
      const sp = (act.sheltering || (runtime.weather?.rain ?? 0) > 0.35 ? HURRY : WALK) * (v.def.look.height < 0.8 ? 1.15 : 1)
      if (d < 0.25) { v.pi++; if (v.pi >= v.path.length) arrive(v) }
      else {
        let mx = dx / d, mz = dz / d
        // gentle avoidance of the player and of each other
        const avoid = (ox, oz, r) => { const ax = v.x - ox, az = v.z - oz, ad = Math.hypot(ax, az); if (ad < r && ad > 0.01) { const k = (r - ad) / r; mx += (ax / ad) * k * 1.2; mz += (az / ad) * k * 1.2 } }
        if (playerOut) avoid(p.x, p.z, 1.3)
        for (const o of villagers) if (o !== v && o.mode === 'out') avoid(o.x, o.z, 0.9)
        const ml = Math.hypot(mx, mz) || 1
        const step = Math.min(d, sp * dt)
        const nx = v.x + (mx / ml) * step, nz = v.z + (mz / ml) * step
        if (!blocked(nx, nz, 0.15) || blocked(v.x, v.z, 0.15)) { v.x = nx; v.z = nz }
        else { v.x += (dx / d) * step; v.z += (dz / d) * step }
        const want = Math.atan2(mx, mz)
        v.yaw += Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw)) * Math.min(1, dt * 7)
        v.speed = sp
      }
    } else v.speed = 0
    if (v.mode === 'out' && !v.path && act.wander && now() > v.wanderNext && v.wanderNext > 0) plan(v, act)
    // facing when stopped
    if (v.mode === 'out' && !v.path && v.face != null && !talking) v.yaw += Math.atan2(Math.sin(v.face - v.yaw), Math.cos(v.face - v.yaw)) * Math.min(1, dt * 3)
    if (v.mode === 'out') v.y = getHeight(v.x, v.z)
    // the player: look at them, wave hello, face them while talking
    const sameSpace = (v.mode === 'out' && playerOut) || (v.mode === 'inside' && runtime.interior?.id === v.building)
    const px = v.renderX ?? v.x, pz = v.renderZ ?? v.z
    const dpx = p.x - px, dpz = p.z - pz, dp = Math.hypot(dpx, dpz)
    const ryaw = v.renderYaw ?? v.yaw
    if (sameSpace && dp < 6) {
      let rel = Math.atan2(dpx, dpz) - ryaw
      rel = Math.atan2(Math.sin(rel), Math.cos(rel))
      const yawT = Math.abs(rel) < 1.9 ? Math.max(-1.1, Math.min(1.1, rel)) : 0
      v.look.yaw += (yawT - v.look.yaw) * Math.min(1, dt * 4)
      if (dp < 4.5 && now() - v.greetedAt > 90 && !v.path && v.clip !== 'sleep' && v.clip !== 'sit') { v.greetedAt = now(); v.waveUntil = now() + 1.8 }
      if (talking && v.mode === 'out') v.yaw += Math.atan2(Math.sin(Math.atan2(dpx, dpz) - v.yaw), Math.cos(Math.atan2(dpx, dpz) - v.yaw)) * Math.min(1, dt * 5)
    } else v.look.yaw *= 1 - Math.min(1, dt * 2)
  }
  initialised = true
}

export function villagerClip(v) {
  if (v.talkUntil > now()) return v.clip === 'sit' ? 'sit' : 'talk'
  if (v.waveUntil > now() && v.clip !== 'sit' && v.clip !== 'sleep') return 'wave'
  if (v.mode === 'out' && v.path) return 'walk'
  return v.clip
}

export { VILLAGE_BOUNDS, doorX }
