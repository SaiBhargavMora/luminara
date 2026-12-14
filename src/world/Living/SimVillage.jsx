// The living-world simulation made visible: houses the village builds on its
// plots (foundations, frame and scaffolding, then a finished home with a garden),
// scaffolding on buildings under repair, and statues for legendary heroes.
// Geometry is rebuilt only when what the simulation shows actually changes.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { getWorld } from '../../sim/live.js'
import { PLOTS } from '../../sim/buildings.js'
import { BUILDINGS, SQUARE } from '../Regions/settlements.js'
import { getHeight } from '../Terrain/heightfield.js'
import { rngFor } from '../../core/random.js'
import { merge, blob } from '../../core/geometryUtils.js'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { createStaticColliders, removeBody } from '../../physics/CollisionSystem.js'
import { addObstacles } from '../../npc/navgraph.js'
import { Smoke } from '../Structures/Effects.jsx'
import { house, box, P, MAT, ROOFS, jitter } from '../Structures/kit.js'
import { put, colBox, colCyl, barrel, crate, woodpile, fenceLine, laundryLine, bench, planter } from '../Structures/props.js'

const HOUSE_W = 6.4, HOUSE_D = 5.2
const PLOT_BY_ID = Object.fromEntries(PLOTS.map((p) => [p.id, p]))
const FOOT = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]))

const WALLS = {
  'timber-framed': { wall: MAT.plaster }, 'half-timbered with jetties': { wall: MAT.plasterWarm, jetty: true },
  fieldstone: { wall: MAT.plaster, stoneGround: true }, 'river-stone': { wall: MAT.plasterRose, stoneGround: true },
  'whitewashed cob': { wall: '#eee4d2', timber: false }, 'brick and beam': { wall: '#b9735a' },
  'slate-hung': { wall: '#8c9aa0', timber: false }, shingled: { wall: '#a37a52', timber: false },
}
const ROOF_OF = { thatch: ROOFS.thatch, slate: ROOFS.slate, 'terracotta tile': ROOFS.terracotta, 'oak shingle': ROOFS.plum, turf: ROOFS.moss, 'copper-capped': ROOFS.teal }
const SHUTTERS = ['#4f7f86', '#8a5a8f', '#5e7f4a', '#4d6b8a', '#7a4f3a', '#9B85BB']

/** What the simulation currently shows, as a compact comparable key. */
function snapshot(w) {
  const plots = [], repairs = []
  for (const b of Object.values(w.buildings)) {
    if (b.plot) plots.push([b.id, b.plot, b.project?.kind === 'build' ? Math.min(2, Math.floor(b.project.progress / 34)) : 3, b.level, b.upgrades.length, b.households.length > 0 ? 1 : 0])
    else if (FOOT[b.id] && (b.project?.kind === 'repair' || b.condition < 62)) repairs.push(b.id)
  }
  return JSON.stringify({ plots, repairs, monuments: w.monuments.slice(0, 6).map((m) => m.id) })
}

/** Ground height range under a footprint, so homes on a slope get a foundation. */
function ground(x, z, rot, w, d) {
  const c = Math.cos(rot), s = Math.sin(rot)
  let lo = Infinity, hi = -Infinity
  for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) {
    const lx = a * w, lz = b * d, h = getHeight(x + lx * c + lz * s, z - lx * s + lz * c)
    lo = Math.min(lo, h); hi = Math.max(hi, h)
  }
  return { lo, hi, y: (lo + hi) / 2 + 0.15 }
}

function scaffold(parts, w, d, h, rng) {
  const poles = []
  const ox = w / 2 + 0.7, oz = d / 2 + 0.7
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) poles.push([sx * ox, sz * oz])
  for (let x = -ox + 2; x < ox - 0.5; x += 2) { poles.push([x, oz]); poles.push([x, -oz]) }
  for (const [x, z] of poles) parts.push(P(box(0.12, h, 0.12), jitter(MAT.timberLight, rng, 0.08), { x, y: h / 2, z }))
  for (const lvl of [1.2, 2.4, 3.6].filter((v) => v < h)) {
    for (const z of [-oz, oz]) parts.push(P(box(ox * 2, 0.08, 0.1), MAT.timber, { y: lvl, z }))
    for (const x of [-ox, ox]) parts.push(P(box(0.1, 0.08, oz * 2), MAT.timber, { x, y: lvl }))
  }
  // walkway planks along the front and back at the top level
  const top = h > 2.6 ? 2.4 : 1.2
  for (const z of [-oz, oz]) parts.push(P(box(ox * 2, 0.06, 0.6), MAT.plank, { y: top + 0.07, z: z - Math.sign(z) * 0.3 }))
  // diagonal braces on the front
  parts.push(P(box(0.08, Math.hypot(ox * 2, top), 0.08), MAT.timber, { y: top / 2, z: oz + 0.06, rz: Math.atan2(ox * 2, top) }))
}

function materials(lp, x, z, rng) {
  for (let i = 0; i < 5; i++) lp.push(P(box(2.6, 0.12, 0.3), jitter(MAT.plank, rng, 0.06), { x, y: 0.06 + i * 0.13, z: z + (i % 2) * 0.05 }))
  for (let i = 0; i < 4; i++) lp.push(P(box(0.5, 0.35, 0.4), jitter(MAT.stone, rng, 0.08), { x: x + 1.9 + (i % 2) * 0.55, y: 0.17 + Math.floor(i / 2) * 0.36, z }))
}

function specFor(b, rng) {
  const look = b.look
  const storeys = Math.max(1, Math.min(2, look.storeys + (b.upgrades.includes('a second storey') ? 1 : 0)))
  return {
    ...(WALLS[look.style] || { wall: MAT.plaster }), roof: ROOF_OF[look.roof] || ROOFS.slate, w: HOUSE_W, d: HOUSE_D,
    floors: storeys, shutters: SHUTTERS[look.hue % SHUTTERS.length], dormers: storeys === 1 ? 1 : 0, ridgeX: true,
    porch: look.features.includes('a deep porch') || b.upgrades.includes('a carved oak door'),
    crossGable: b.level >= 3, moss: look.roof === 'thatch' ? 0.2 : 0.08,
    chimneys: look.features.includes('twin chimneys') ? [{ x: -HOUSE_W * 0.3, z: -HOUSE_D * 0.15 }, { x: HOUSE_W * 0.3, z: -HOUSE_D * 0.15 }] : undefined,
    ivy: rng() < 0.4 ? [{ x: HOUSE_W * 0.3, z: HOUSE_D / 2 + 0.05, w: 1.2, h: 1.8 }] : null,
  }
}

function garden(out, lp, b, rng, occupied) {
  const hw = HOUSE_W / 2 + 2, front = HOUSE_D / 2 + 3, back = -HOUSE_D / 2 - 3.5
  const pts = [[-0.9, front], [-hw, front], [-hw, back], [hw, back], [hw, front], [0.9, front]]
  const c = Math.cos(b.rot), s = Math.sin(b.rot)
  fenceLine(out, pts.map(([lx, lz]) => { const wx = b.x + lx * c + lz * s, wz = b.z - lx * s + lz * c; return [wx, getHeight(wx, wz), wz] }), rng)
  woodpile(lp, hw - 0.8, -HOUSE_D / 2 - 0.6, 0, Math.PI / 2, rng)
  barrel(lp, HOUSE_W / 2 + 0.5, HOUSE_D / 2 - 0.4, 0, rng, 0.9)
  if (occupied) {
    bench(lp, -hw + 1.2, HOUSE_D / 2 + 1.6, 0, Math.PI / 2)
    planter(lp, 1.4, HOUSE_D / 2 + 0.9, 0, rng)
  }
  return occupied && rng() < 0.7 ? [[-hw + 0.8, back + 1.2], [hw - 0.8, back + 1.4]] : null
}

function newHome(out, b, plot) {
  const rng = rngFor(Math.round(plot.x * 10), Math.round(plot.z * 10), 91)
  const place = { x: plot.x, z: plot.z, rot: plot.rot }
  const g = ground(plot.x, plot.z, plot.rot, HOUSE_W + 1, HOUSE_D + 1)
  const stage = b.project?.kind === 'build' ? Math.min(2, Math.floor(b.project.progress / 34)) : 3
  const lp = []
  // foundation down to the lowest ground under the house
  const footH = g.y - g.lo + 0.3
  lp.push(P(box(HOUSE_W + 0.5, footH, HOUSE_D + 0.5), jitter(MAT.stone, rng, 0.05), { y: -footH / 2 + 0.1 }, { shade: 0.35 }))
  if (stage < 3) {
    const wallH = 2.3 * (b.look.storeys > 1 ? 2 : 1)
    materials(lp, -HOUSE_W / 2 - 1.5, HOUSE_D / 2 + 2.6, rng)
    if (stage === 0) {
      // stakes and string marking the walls
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) lp.push(P(box(0.08, 0.7, 0.08), MAT.timberLight, { x: sx * HOUSE_W / 2, y: 0.45, z: sz * HOUSE_D / 2 }))
      crate(lp, HOUSE_W / 2 + 1.2, HOUSE_D / 2 + 1.5, 0, rng)
    } else {
      // timber frame
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) lp.push(P(box(0.2, wallH, 0.2), MAT.timber, { x: sx * (HOUSE_W / 2 - 0.1), y: 0.55 + wallH / 2, z: sz * (HOUSE_D / 2 - 0.1) }))
      for (const sz of [-1, 1]) lp.push(P(box(HOUSE_W, 0.18, 0.2), MAT.timber, { y: 0.55 + wallH, z: sz * (HOUSE_D / 2 - 0.1) }))
      for (const sx of [-1, 1]) lp.push(P(box(0.2, 0.18, HOUSE_D), MAT.timber, { x: sx * (HOUSE_W / 2 - 0.1), y: 0.55 + wallH }))
      lp.push(P(box(HOUSE_W, 0.1, HOUSE_D), MAT.plank, { y: 0.6 }))
      if (stage === 2) {
        // lower walls going up and the roof rafters
        lp.push(P(box(HOUSE_W - 0.3, 1.3, HOUSE_D - 0.3), jitter(specFor(b, rng).wall, rng, 0.03), { y: 0.55 + 0.65 }, { shade: 0.12 }))
        const pitch = HOUSE_D * 0.55, half = HOUSE_D / 2 + 0.3, len = Math.hypot(half, pitch)
        for (let x = -HOUSE_W / 2 + 0.2; x <= HOUSE_W / 2; x += 0.9)
          for (const s of [-1, 1]) lp.push(P(box(0.1, len, 0.12), MAT.timberLight, { x, y: 0.55 + wallH + pitch / 2, z: (s * half) / 2, rx: -s * Math.atan2(half, pitch) }))
        lp.push(P(box(HOUSE_W + 0.4, 0.14, 0.14), MAT.timber, { y: 0.55 + wallH + pitch }))
      }
      scaffold(lp, HOUSE_W, HOUSE_D, wallH + 1.2, rng)
    }
    put(out, lp, place.x, g.y, place.z, place.rot)
    colBox(out, place.x, g.y, place.z, place.rot, { ly: 1, hx: HOUSE_W / 2, hy: 1, hz: HOUSE_D / 2 })
    return
  }
  const h = house(specFor(b, rng), rng)
  lp.push(...h.parts)
  const occupied = b.households.length > 0
  const line = garden(out, lp, { ...place }, rng, occupied)
  put(out, lp, place.x, g.y, place.z, place.rot)
  if (line) {
    const c = Math.cos(place.rot), s = Math.sin(place.rot)
    const W = ([lx, lz]) => { const wx = place.x + lx * c + lz * s, wz = place.z - lx * s + lz * c; return [wx, getHeight(wx, wz), wz] }
    laundryLine(out, W(line[0]), W(line[1]), rng)
  }
  colBox(out, place.x, g.y, place.z, place.rot, { ly: h.height / 2 - 0.3, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  if (occupied) {
    const c = Math.cos(place.rot), s = Math.sin(place.rot)
    for (const e of h.emitters.smoke) out.smoke.push([place.x + e[0] * c + e[2] * s, g.y + e[1], place.z - e[0] * s + e[2] * c])
  }
}

function repairs(out, id) {
  const f = FOOT[id]
  const rng = rngFor(Math.round(f.x * 10), Math.round(f.z * 10), 92)
  const lp = []
  const floors = f.kind === 'inn' || f.kind === 'hall' ? 2 : 1
  scaffold(lp, f.w, f.d, floors * 2.3 + 1.4, rng)
  // a canvas sheet over the damaged side and the timber for the repair
  lp.push(P(box(f.w * 0.5, 1.6, 0.04), jitter('#d9c7a0', rng, 0.05), { x: -f.w * 0.15, y: 2.2, z: f.d / 2 + 0.85 }, { sway: 0.15 }))
  materials(lp, f.w / 2 + 2, f.d / 2 + 2.4, rng)
  put(out, lp, f.x, getHeight(f.x, f.z), f.z, f.rot)
}

// Six spots on a ring between the square's benches (r 6) and lamps (r 10.5),
// each at least 2.5 m from any lamp, bench, stall or the well; statues face the fountain.
const MONUMENT_SPOTS = [0, 1, 2, 3, 4, 5].map((i) => {
  const th = 0.3 + Math.PI / 6 + (i * Math.PI) / 3
  return { x: SQUARE.x + Math.cos(th) * 8.2, z: SQUARE.z + Math.sin(th) * 8.2, rot: Math.atan2(-Math.cos(th), -Math.sin(th)) }
})
function statue(out, m, i) {
  const spot = MONUMENT_SPOTS[i]
  const rng = rngFor(i + 7, 3, 93)
  const y = getHeight(spot.x, spot.z)
  const lp = [], bronze = '#b5924f', stone = MAT.stone
  lp.push(P(box(1.4, 0.3, 1.4), MAT.stoneDark, { y: 0.15 }))
  lp.push(P(box(1.0, 1.1, 1.0), jitter(stone, rng, 0.04), { y: 0.85 }, { shade: 0.2 }))
  lp.push(P(box(1.2, 0.14, 1.2), MAT.stoneDark, { y: 1.45 }))
  lp.push(P(box(0.6, 0.12, 0.02), MAT.gold, { y: 0.95, z: 0.51 }))
  // a cloaked hero holding a blade aloft
  for (const sx of [-1, 1]) lp.push(P(box(0.16, 0.7, 0.18), bronze, { x: sx * 0.12, y: 1.87 }))
  lp.push(P(new THREE.CylinderGeometry(0.3, 0.46, 1.0, 8, 1, true), bronze, { y: 2.1, z: -0.04 }, { shade: 0.2 }))
  lp.push(P(box(0.42, 0.6, 0.26), bronze, { y: 2.5 }))
  lp.push(P(box(0.66, 0.16, 0.3), bronze, { y: 2.82 }))
  lp.push(P(blob(0.15, 1, 0.04, i), bronze, { y: 3.08 }))
  lp.push(P(box(0.11, 0.62, 0.13), bronze, { x: 0.36, y: 3.05, rz: -0.25 }))
  lp.push(P(box(0.05, 0.9, 0.03), '#d8d2c4', { x: 0.47, y: 3.75, rz: -0.08 }))
  lp.push(P(box(0.24, 0.05, 0.06), bronze, { x: 0.44, y: 3.32, rz: -0.08 }))
  lp.push(P(box(0.11, 0.58, 0.13), bronze, { x: -0.34, y: 2.5, rz: 0.15 }))
  put(out, lp, spot.x, y, spot.z, spot.rot)
  out.colliders.push({ type: 'cylinder', x: spot.x, y: y + 1, z: spot.z, radius: 0.75, halfHeight: 1 })
}

function build(w) {
  const out = { parts: [], colliders: [], smoke: [] }
  for (const b of Object.values(w.buildings)) {
    if (b.plot && PLOT_BY_ID[b.plot]) newHome(out, b, PLOT_BY_ID[b.plot])
    else if (FOOT[b.id] && (b.project?.kind === 'repair' || b.condition < 62)) repairs(out, b.id)
  }
  // the first six honoured stand in the square
  w.monuments.slice(0, MONUMENT_SPOTS.length).forEach((m, i) => statue(out, m, i))
  return { geometry: out.parts.length ? merge(out.parts) : null, colliders: out.colliders, smoke: out.smoke }
}

export default function SimVillage() {
  const [key, setKey] = useState(() => snapshot(getWorld()))
  const clock = useRef(0)
  useFrame((_, dt) => {
    clock.current += dt
    if (clock.current < 2) return
    clock.current = 0
    const k = snapshot(getWorld())
    if (k !== key) setKey(k)
  })
  const data = useMemo(() => build(getWorld()), [key])
  useEffect(() => () => data.geometry?.dispose(), [data])
  const material = useMemo(() => createLuminaraMaterial({ wind: false, roughness: 0.85, surface: true }), [])
  const { world, rapier } = useRapier()
  useEffect(() => {
    if (!data.colliders.length) return
    const body = createStaticColliders(world, rapier, data.colliders)
    const remove = addObstacles(data.colliders)
    return () => { removeBody(world, body); remove() }
  }, [world, rapier, data])
  return (
    <group>
      {data.geometry && <mesh geometry={data.geometry} material={material} castShadow receiveShadow />}
      <Smoke key={key} emitters={data.smoke} />
    </group>
  )
}
