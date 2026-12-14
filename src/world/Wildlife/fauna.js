// Ground animals: where they live and how they think. Each animal is a small
// finite-state brain (graze, idle, walk, alert, flee, rest, fly, hidden) run on
// the CPU for the few dozen creatures near the player; Fauna.jsx turns the
// results into instance transforms and per-instance animation values.
import { mulberry32 } from '../../core/random.js'
import { runtime } from '../../core/runtime.js'
import { hourOf } from '../../core/gameTime.js'
import { getHeight, sampleBiome, WATER_LEVEL } from '../Terrain/heightfield.js'
import { BUILDINGS } from '../Regions/settlements.js'
import { VILLAGE_BOUNDS, blocked, obstaclesReady } from '../../npc/navgraph.js'

const rand = mulberry32(4242)
const TAU = Math.PI * 2

// Movement, senses and animation per species. stride = leg-cycle radians per metre.
export const SPECIES = {
  deer: { walk: 1.1, run: 7.5, flee: 16, alert: 26, turn: 2.4, stride: 2.6, amp: 0.42, runAmp: 0.85, graze: 1.9, lieDrop: 0.55, bob: 0.025, runBob: 0.14, gait: 0, wary: 1 },
  stag: { walk: 1.1, run: 7.5, flee: 18, alert: 28, turn: 2.2, stride: 2.4, amp: 0.42, runAmp: 0.85, graze: 1.9, lieDrop: 0.55, bob: 0.025, runBob: 0.14, gait: 0, wary: 1 },
  rabbit: { walk: 0.7, run: 5.2, flee: 6.5, alert: 10, turn: 5, stride: 9, amp: 0.7, runAmp: 1.0, graze: 0.55, lieDrop: 0.03, bob: 0.07, runBob: 0.16, gait: 1, wary: 1 },
  sheep: { walk: 0.55, run: 2.8, flee: 4.5, alert: 7, turn: 1.6, stride: 4.6, amp: 0.4, runAmp: 0.7, graze: 1.45, lieDrop: 0.3, bob: 0.015, runBob: 0.06, gait: 0, wary: 0.6 },
  cow: { walk: 0.6, run: 2.0, flee: 2.0, alert: 4, turn: 0.9, stride: 2.4, amp: 0.32, runAmp: 0.55, graze: 1.25, lieDrop: 0.42, bob: 0.02, runBob: 0.05, gait: 0, wary: 0.3 },
  goat: { walk: 0.8, run: 3.0, flee: 2.2, alert: 5, turn: 2.4, stride: 4.8, amp: 0.45, runAmp: 0.8, graze: 1.3, lieDrop: 0.24, bob: 0.02, runBob: 0.08, gait: 0, wary: 0.2, curious: true },
  chicken: { walk: 0.45, run: 2.6, flee: 2.0, alert: 3.2, turn: 4, stride: 18, amp: 0.6, runAmp: 0.9, graze: 1.4, lieDrop: 0.08, bob: 0.012, runBob: 0.03, gait: 0, wary: 0.5 },
  bird: { walk: 0.35, run: 0.9, flee: 4.5, alert: 6, turn: 6, stride: 20, amp: 0.5, runAmp: 0.7, graze: 1.0, lieDrop: 0, bob: 0.03, runBob: 0.04, gait: 1, wary: 1, flies: true },
}

export const fauna = []

// --- habitats ---------------------------------------------------------------
const inVillage = (x, z) => x > VILLAGE_BOUNDS.x0 - 4 && x < VILLAGE_BOUNDS.x1 + 4 && z > VILLAGE_BOUNDS.z0 - 4 && z < VILLAGE_BOUNDS.z1 + 4
const slopeAt = (x, z) => Math.max(Math.abs(getHeight(x + 1, z) - getHeight(x - 1, z)), Math.abs(getHeight(x, z + 1) - getHeight(x, z - 1))) / 2
const dry = (x, z, m = 0.35) => getHeight(x, z) > WATER_LEVEL + m

/** The barn's animal pen as a polygon (same corners village.js fences). */
function barnPen(inset = 0.7) {
  const b = BUILDINGS.find((q) => q.id === 'barn')
  const c = Math.cos(b.rot), s = Math.sin(b.rot)
  const L = (lx, lz) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c]
  return [L(-b.w / 2 + inset, -b.d / 2 - 0.5 - inset), L(-b.w / 2 - 1 + inset, -b.d / 2 - 7 + inset), L(b.w / 2 + 1 - inset, -b.d / 2 - 7 + inset), L(b.w / 2 - inset, -b.d / 2 - 0.5 - inset)]
}
function inPoly(x, z, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
const PEN = barnPen()

/** Pick a point where `score` passes, for spawning a herd. */
function findSpot(score, tries = 3000) {
  const b = {}
  for (let i = 0; i < tries; i++) {
    const x = (rand() - 0.5) * 360, z = (rand() - 0.5) * 360
    const h = getHeight(x, z)
    if (h < WATER_LEVEL + 0.5 || inVillage(x, z) || slopeAt(x, z) > 0.45) continue
    sampleBiome(x, z, h, b)
    if (rand() < score(b, x, z, h)) return [x, z]
  }
  return null
}

// --- spawning ---------------------------------------------------------------
function spawn(kind, x, z, home) {
  const a = {
    i: fauna.length, kind, sp: SPECIES[kind], home, x, z, y: getHeight(x, z), yaw: rand() * TAU,
    mode: 'graze', timer: 1 + rand() * 6, tx: x, tz: z, speed: 0, phase: rand() * TAU,
    head: 0, headYaw: 0, lie: 0, wing: 1.4, tail: 0, pitch: 0, roll: 0, bob: 0,
    scale: kind === 'stag' ? 1.08 : 0.9 + rand() * 0.2, tint: 0.85 + rand() * 0.25, hidden: false, fy: 0, vx: 0, vy: 0, vz: 0,
  }
  fauna.push(a)
  return a
}

function herd(kinds, center, radius, homeRadius) {
  for (const kind of kinds) {
    for (let t = 0; t < 40; t++) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * radius
      const x = center[0] + Math.cos(a) * r, z = center[1] + Math.sin(a) * r
      if (!dry(x, z) || slopeAt(x, z) > 0.5) continue
      spawn(kind, x, z, { x: center[0], z: center[1], r: homeRadius })
      break
    }
  }
}

let spawned = false
export function spawnFauna() {
  if (spawned) return fauna
  spawned = true
  // deer: herds in woodland clearings and on the hill meadows
  const deerSpots = [
    findSpot((b) => b.woods * 0.9 * (b.path > 6 ? 1 : 0)),
    findSpot((b) => b.woods * 0.7 * (b.path > 6 ? 1 : 0)),
    findSpot((b) => b.hills * 0.8 * (b.path > 8 ? 1 : 0) * (b.height < 22 ? 1 : 0)),
  ]
  deerSpots.forEach((c, i) => c && herd(i === 1 ? ['stag', 'deer', 'deer'] : ['stag', 'deer', 'deer', 'deer'], c, 5, 30))
  // rabbits: meadows near the heart glade, the hills and the village edge
  for (let k = 0; k < 5; k++) {
    const c = findSpot((b) => (b.hills * 0.6 + b.heart * 0.8 + b.village * 0.3) * (1 - b.woods) * (b.path > 3 ? 1 : 0.2))
    if (c) herd(['rabbit', 'rabbit', 'rabbit'], c, 3, 12)
  }
  // sheep graze the slope below Shepherd's Rest
  const fold = [127, 72]
  herd(['sheep', 'sheep', 'sheep', 'sheep', 'sheep', 'sheep', 'sheep', 'sheep', 'sheep'], fold, 7, 15)
  // farm animals in the barn pen
  const pc = PEN.reduce((s, p) => [s[0] + p[0] / PEN.length, s[1] + p[1] / PEN.length], [0, 0])
  const pen = { x: pc[0], z: pc[1], r: 6, poly: PEN }
  spawn('cow', pc[0] - 1.2, pc[1] - 2, pen)
  spawn('cow', pc[0] + 1.2, pc[1] + 2, pen)
  spawn('goat', pc[0] + 1.5, pc[1] - 2.5, pen)
  for (let i = 0; i < 6; i++) spawn('chicken', pc[0] + (rand() - 0.5) * 3, pc[1] + (rand() - 0.5) * 5, { ...pen, coop: true })
  // small birds pecking along the lanes, by the fields and in the meadows
  const birdSpots = [[-24, 50], [-6, 74], [30, 92], [20, 60], [-40, 18], [100, 50], [-70, -20], [60, -60]]
  for (const c of birdSpots) {
    const g = { x: c[0], z: c[1], r: 5 }
    for (let i = 0; i < 4; i++) {
      for (let t = 0; t < 20; t++) {
        const x = c[0] + (rand() - 0.5) * 6, z = c[1] + (rand() - 0.5) * 6
        if (dry(x, z) && !(obstaclesReady() && blocked(x, z, 0.2))) { spawn('bird', x, z, g); break }
      }
    }
  }
  return fauna
}

// --- behaviour --------------------------------------------------------------
function walkable(a, x, z) {
  const h = a.home
  if (h.poly) return inPoly(x, z, h.poly)
  if ((x - h.x) ** 2 + (z - h.z) ** 2 > (h.r * 1.6) ** 2 && a.mode !== 'flee') return false
  if (!dry(x, z, 0.3)) return false
  if (slopeAt(x, z) > 0.6) return false
  if (a.kind !== 'bird' && inVillage(x, z)) return false
  if (obstaclesReady() && x > VILLAGE_BOUNDS.x0 - 6 && x < VILLAGE_BOUNDS.x1 + 6 && z > VILLAGE_BOUNDS.z0 - 6 && z < VILLAGE_BOUNDS.z1 + 6 && blocked(x, z, 0.4)) return false
  return true
}

function pickTarget(a, dist) {
  const h = a.home
  for (let t = 0; t < 8; t++) {
    const ang = rand() * TAU, r = dist * (0.4 + rand() * 0.6)
    // drift back toward home when far away
    const bx = a.x + (h.x - a.x) * 0.25, bz = a.z + (h.z - a.z) * 0.25
    const x = bx + Math.cos(ang) * r, z = bz + Math.sin(ang) * r
    if (walkable(a, x, z)) { a.tx = x; a.tz = z; return true }
  }
  return false
}

const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d }
const approach = (v, t, k) => v + (t - v) * Math.min(1, k)

/** Is this animal asleep / tucked away right now? */
function resting(a, hour) {
  const night = hour >= 21.5 || hour < 5.5
  if (a.kind === 'cow' || a.kind === 'sheep' || a.kind === 'goat') return night
  if (a.kind === 'deer' || a.kind === 'stag') return (hour > 12.5 && hour < 14.5 && a.i % 3 === 0) || (hour > 1 && hour < 4.5)
  return false
}
function tucked(a, hour) {
  const night = hour >= 20.5 || hour < 6
  if (a.kind === 'chicken') return night // in the coop
  if (a.kind === 'bird') return night
  if (a.kind === 'rabbit') return (hour > 11 && hour < 15 && a.i % 2 === 0) || runtime.weather.rain > 0.5 // in the burrow
  return false
}

export function updateFauna(dt, time) {
  if (!spawned) return
  const p = runtime.player.position
  const indoors = !!runtime.interior
  const hour = hourOf(runtime.clockTime)
  dt = Math.min(dt, 0.1)
  for (const a of fauna) {
    const sp = a.sp
    const dxp = a.x - p.x, dzp = a.z - p.z
    const d2 = dxp * dxp + dzp * dzp
    if (d2 > 160 * 160 && a.mode !== 'fly') { a.far = true; continue }
    a.far = false
    const dp = Math.sqrt(d2)
    const threat = !indoors && runtime.player.ready && !runtime.debugCalm ? dp : 1e9
    const running = runtime.player.speed > 4.5
    const fleeDist = sp.flee * (running ? 1.5 : 1)

    // hidden: in the coop / burrow / gone after flying off
    const hide = tucked(a, hour)
    if (a.mode === 'hidden') {
      a.timer -= dt
      if (!hide && a.timer <= 0 && threat > 20) { a.mode = 'graze'; a.hidden = false; a.timer = 2 + rand() * 4; if (a.kind === 'bird') { a.x = a.home.x + (rand() - 0.5) * 6; a.z = a.home.z + (rand() - 0.5) * 6; a.y = getHeight(a.x, a.z) } }
      continue
    }
    if (hide && a.mode !== 'fly' && a.mode !== 'flee' && threat > 12) { a.mode = 'hidden'; a.hidden = true; a.timer = 5 + rand() * 10; continue }

    // senses
    if (a.mode !== 'fly' && a.mode !== 'flee' && threat < fleeDist && !(sp.curious && a.mode === 'curious')) {
      if (sp.flies) { a.mode = 'fly'; a.timer = 5 + rand() * 2; const ang = Math.atan2(dxp, dzp) + (rand() - 0.5) * 1.2; a.vx = Math.sin(ang) * 6; a.vz = Math.cos(ang) * 6; a.vy = 3.2 + rand() * 1.5; a.yaw = ang }
      else { a.mode = 'flee'; a.timer = 2 + rand() * 2.5 * sp.wary; a.lie = Math.min(a.lie, 0.5) }
    } else if ((a.mode === 'graze' || a.mode === 'idle' || a.mode === 'walk') && threat < sp.alert && rand() < dt * 3) {
      a.mode = sp.curious && rand() < 0.5 ? 'curious' : 'alert'; a.timer = 2 + rand() * 3
    }

    let want = 0, heading = a.yaw, headT = 0, headYawT = 0
    switch (a.mode) {
      case 'graze': case 'idle': {
        headT = a.mode === 'graze' ? sp.graze * (a.kind === 'chicken' || a.kind === 'bird' ? (Math.sin(time * 9 + a.i) > 0.3 ? 1 : 0.2) : 0.85 + Math.sin(time * 0.7 + a.i) * 0.15) : 0
        headYawT = a.mode === 'idle' ? Math.sin(time * 0.4 + a.i * 2) * 0.5 : 0
        a.timer -= dt
        if (resting(a, hour)) { a.mode = 'rest'; a.timer = 20 + rand() * 30; break }
        if (a.timer <= 0) {
          const r = rand()
          if (r < 0.5 && pickTarget(a, a.kind === 'cow' || a.kind === 'chicken' ? 2.5 : a.kind === 'bird' ? 1.2 : 6)) { a.mode = 'walk'; a.timer = 12 }
          else { a.mode = r < 0.75 ? 'idle' : 'graze'; a.timer = 2 + rand() * 7 }
        }
        break
      }
      case 'walk': {
        heading = Math.atan2(a.tx - a.x, a.tz - a.z)
        want = Math.abs(angDiff(a.yaw, heading)) > 1.2 ? sp.walk * 0.3 : sp.walk
        a.timer -= dt
        if ((a.tx - a.x) ** 2 + (a.tz - a.z) ** 2 < 0.3 || a.timer <= 0) { a.mode = rand() < 0.7 ? 'graze' : 'idle'; a.timer = 3 + rand() * 8 }
        break
      }
      case 'alert': case 'curious': {
        // head up, ears toward the player; the curious goat walks over for a look
        const toP = Math.atan2(-dxp, -dzp)
        headT = -0.25; headYawT = Math.max(-0.9, Math.min(0.9, angDiff(a.yaw, toP)))
        if (a.mode === 'curious' && dp > 1.6) { heading = toP; want = sp.walk * 0.8 }
        else if (Math.abs(headYawT) > 0.8) { heading = toP }
        a.timer -= dt
        if (a.timer <= 0) { a.mode = threat < sp.alert ? 'alert' : 'graze'; a.timer = 2 + rand() * 3; if (a.mode === 'alert' && rand() < 0.4) { a.mode = 'walk'; pickTarget(a, 5) } }
        break
      }
      case 'flee': {
        heading = Math.atan2(dxp, dzp)
        want = sp.run * (a.home.poly ? 1 : 1)
        headT = -0.2
        a.timer -= dt
        if (a.timer <= 0 && threat > fleeDist * 1.2) { a.mode = 'alert'; a.timer = 3 + rand() * 4 }
        break
      }
      case 'rest': {
        a.timer -= dt
        headT = 0.35
        if (a.timer <= 0 && !resting(a, hour)) { a.mode = 'idle'; a.timer = 3 }
        else if (a.timer <= 0) a.timer = 20
        break
      }
      case 'fly': {
        // up and away in a climbing arc, then gone until the coast is clear
        a.vy = Math.max(a.vy - dt * 1.5, 0.8)
        a.x += a.vx * dt; a.z += a.vz * dt; a.fy += a.vy * dt
        a.wing = Math.sin(time * 38 + a.i) * 0.9
        a.timer -= dt
        if (a.timer <= 0) { a.mode = 'hidden'; a.hidden = true; a.fy = 0; a.timer = 25 + rand() * 30 }
        continue
      }
    }

    // move, steering around anything not walkable
    a.lie = approach(a.lie, a.mode === 'rest' ? 1 : 0, dt * 0.8)
    if (a.lie > 0.3) want = 0
    a.speed = approach(a.speed, want, dt * (a.mode === 'flee' ? 4 : 2))
    if (a.speed > 0.05) {
      let turned = false
      for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4]) {
        const hdg = heading + off
        const look = Math.max(0.6, a.speed * 0.5)
        if (walkable(a, a.x + Math.sin(hdg) * look, a.z + Math.cos(hdg) * look)) { heading = hdg; turned = true; break }
      }
      if (!turned) { a.speed = 0; if (a.mode === 'walk') { a.mode = 'idle'; a.timer = 2 } }
      const turn = angDiff(a.yaw, heading)
      a.yaw += Math.sign(turn) * Math.min(Math.abs(turn), sp.turn * dt * (a.mode === 'flee' ? 1.8 : 1))
      if (a.speed > 0) {
        const nx = a.x + Math.sin(a.yaw) * a.speed * dt, nz = a.z + Math.cos(a.yaw) * a.speed * dt
        if (walkable(a, nx, nz)) { a.x = nx; a.z = nz }
      }
    }
    // gait: leg phase follows distance travelled; idle animals shuffle a little
    const runK = Math.min(1, Math.max(0, (a.speed - sp.walk) / Math.max(0.1, sp.run - sp.walk)))
    a.phase += a.speed * dt * sp.stride * (1 - runK * 0.45) * (1 / a.scale)
    a.amp = approach(a.amp ?? 0, a.speed > 0.05 ? sp.amp + (sp.runAmp - sp.amp) * runK : 0, dt * 6)
    a.bob = sp.gait === 1 ? Math.abs(Math.sin(a.phase)) * (sp.bob + (sp.runBob - sp.bob) * runK) * Math.min(1, a.speed * 3) : Math.abs(Math.sin(a.phase)) * (sp.bob + (sp.runBob - sp.bob) * runK)
    a.head = approach(a.head, headT, dt * (a.kind === 'chicken' || a.kind === 'bird' ? 14 : 3))
    a.headYaw = approach(a.headYaw, headYawT, dt * 3)
    a.wing = approach(a.wing, a.kind === 'chicken' && a.mode === 'flee' ? 0.4 + Math.sin(time * 30) * 0.6 : 1.4, dt * 10)
    a.tail = a.mode === 'alert' || a.mode === 'flee' ? 1 : 0.35
    // follow the ground, leaning with the slope
    a.y = getHeight(a.x, a.z)
    const fwd = 0.6 * a.scale
    const hf = getHeight(a.x + Math.sin(a.yaw) * fwd, a.z + Math.cos(a.yaw) * fwd), hb = getHeight(a.x - Math.sin(a.yaw) * fwd, a.z - Math.cos(a.yaw) * fwd)
    // grazing animals drop their shoulders to reach the grass
    const lean = a.head > 0.8 && a.lie < 0.2 ? (a.kind === 'deer' || a.kind === 'stag' ? 0.16 : a.kind === 'sheep' || a.kind === 'goat' ? 0.12 : a.kind === 'cow' ? 0.06 : 0) : 0
    a.pitch = approach(a.pitch, Math.atan2(hb - hf, fwd * 2) * 0.8 + lean, dt * 5)
  }
}
