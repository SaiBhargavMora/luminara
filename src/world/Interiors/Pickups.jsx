// Loose physics objects: apples, mugs, loaves, books, bottles, pumpkins, crates.
// Pick up with E, put down with E, throw with F. Bodies only simulate while the
// player shares their space (the street or a particular room); otherwise they
// are frozen where they were left.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useFrame } from '@react-three/fiber'
import { RigidBody, BallCollider, CuboidCollider, CylinderCollider, useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { colorize, merge, place, blob, SURF } from '../../core/geometryUtils.js'
import { allPickups, subscribePickups, pickupsVersion, registerPickups, getPickup } from './pickupRegistry.js'
import { addInteractable, currentSpace } from '../../systems/Interaction.js'
import { runtime } from '../../core/runtime.js'
import { getHeight } from '../Terrain/heightfield.js'
import { MARKET, FIELDS } from '../Regions/settlements.js'

const material = createLuminaraMaterial({ wind: false, roughness: 0.7, surface: true })
const C = (g, c, t, o) => colorize(place(g, t), c, o)

const KINDS = {
  apple: { name: 'apple', col: 'ball', r: 0.05, mass: 0.15, geo: () => merge([C(new THREE.SphereGeometry(0.05, 10, 8), '#c0392b', {}), C(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 4), '#5e4434', { y: 0.055 }), C(new THREE.SphereGeometry(0.015, 4, 3).scale(1.6, 0.4, 1), '#5c8a45', { x: 0.015, y: 0.06 })]) },
  mug: { name: 'mug', col: 'cyl', r: 0.05, h: 0.13, mass: 0.3, geo: () => merge([C(new THREE.CylinderGeometry(0.05, 0.045, 0.13, 10), '#9a7656', {}, { surf: SURF.wood }), C(new THREE.CylinderGeometry(0.044, 0.044, 0.01, 10), '#f4ead2', { y: 0.06 }), C(new THREE.TorusGeometry(0.03, 0.008, 4, 8), '#9a7656', { x: 0.06 }, { surf: SURF.wood })]) },
  bread: { name: 'loaf of bread', col: 'box', hx: 0.11, hy: 0.05, hz: 0.065, mass: 0.4, geo: () => merge([C(new THREE.SphereGeometry(0.07, 10, 8).scale(1.6, 0.75, 0.95), '#c88a4a', {}), C(new THREE.BoxGeometry(0.02, 0.01, 0.1), '#e8c48a', { y: 0.05, rz: 0.3 })]) },
  book: { name: 'book', col: 'box', hx: 0.1, hy: 0.025, hz: 0.14, mass: 0.5, geo: () => merge([C(new THREE.BoxGeometry(0.2, 0.05, 0.28), '#6c5486', {}, { surf: SURF.fabric }), C(new THREE.BoxGeometry(0.19, 0.042, 0.27), '#f2ead8', { x: 0.006 })]) },
  bottle: { name: 'bottle', col: 'cyl', r: 0.04, h: 0.28, mass: 0.5, geo: () => merge([C(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), '#3f6a3a', { y: -0.04 }, { surf: SURF.glass }), C(new THREE.CylinderGeometry(0.014, 0.03, 0.08, 8), '#3f6a3a', { y: 0.1 }, { surf: SURF.glass })]) },
  potion: { name: 'potion', col: 'ball', r: 0.065, mass: 0.3, geo: () => merge([C(new THREE.SphereGeometry(0.065, 10, 8), '#c49bff', {}, { glow: 1.8 }), C(new THREE.CylinderGeometry(0.02, 0.025, 0.08, 6), '#c49bff', { y: 0.08 }, { glow: 1.2 }), C(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 6), '#8a6448', { y: 0.13 })]) },
  pumpkin: { name: 'pumpkin', col: 'ball', r: 0.24, mass: 5, geo: () => merge([C(blob(0.24, 2, 0.1, 4, 0.8), '#e08a2e', {}, { shade: 0.2 }), C(new THREE.CylinderGeometry(0.02, 0.03, 0.1, 5), '#5e7f4a', { y: 0.22 })]) },
  crate: { name: 'small crate', col: 'box', hx: 0.2, hy: 0.2, hz: 0.2, mass: 6, geo: () => merge([C(new THREE.BoxGeometry(0.4, 0.4, 0.4), '#a37a52', {}, { surf: SURF.wood }), C(new THREE.BoxGeometry(0.41, 0.05, 0.41), '#6b4c33', { y: 0.14 }, { surf: SURF.wood }), C(new THREE.BoxGeometry(0.41, 0.05, 0.41), '#6b4c33', { y: -0.14 }, { surf: SURF.wood })]) },
  pot: { name: 'flower pot', col: 'cyl', r: 0.09, h: 0.3, mass: 1, geo: () => merge([C(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 10), '#b8684a', { y: -0.08 }, { surf: SURF.brick }), C(blob(0.1, 0, 0.2, 2), '#5c8a45', { y: 0.06 }), C(new THREE.SphereGeometry(0.035, 5, 4), '#e79ab8', { y: 0.13, x: 0.03 }, { glow: 0.1 })]) },
}
const geos = {}
const geoFor = (k) => (geos[k] ??= KINDS[k].geo())

/** Pickups that live outdoors: produce on the market stalls, pumpkins in the field. */
function worldPickups() {
  const list = []
  MARKET.forEach((m, i) => {
    const kinds = { fruit: 'apple', bread: 'bread', jars: 'bottle', cloth: 'mug' }
    const k = kinds[m.goods] ?? 'apple'
    for (let j = 0; j < 3; j++) {
      const lx = (j - 1) * 0.5, lz = 0.25
      const x = m.x + lx * Math.cos(m.rot) + lz * Math.sin(m.rot), z = m.z - lx * Math.sin(m.rot) + lz * Math.cos(m.rot)
      list.push({ kind: k, x, y: getHeight(m.x, m.z) + 1.02, z })
    }
    void i
  })
  const f = FIELDS.find((f) => f.crop === 'pumpkin')
  if (f) for (let j = 0; j < 4; j++) { const x = f.x - 3.8 - (j % 2) * 0.7, z = f.z - 1.5 + j * 0.8; list.push({ kind: 'pumpkin', x, y: getHeight(x, z) + 0.3, z }) }
  return list
}

const DYNAMIC = 0, FIXED = 1, KINEMATIC = 2
const _fwd = new THREE.Vector3()

function Pickup({ entry }) {
  const ref = useRef()
  const k = KINDS[entry.kind]
  const st = useRef({ type: FIXED, save: 0 })
  useEffect(() => addInteractable({
    id: entry.id, get space() { return entry.space }, get x() { return entry.x }, get y() { return entry.y }, get z() { return entry.z }, radius: 1.5, priority: -0.2,
    prompt: () => (runtime.carry.id ? null : { verb: 'Pick up', label: `the ${k.name}` }),
    use: () => { runtime.carry.id = entry.id; runtime.carry.kind = entry.kind },
  }), [entry, k])

  useFrame((_, dt) => {
    const b = ref.current
    if (!b) return
    const s = st.current
    const carried = runtime.carry.id === entry.id
    const p = runtime.player.position
    const near = entry.space === currentSpace() && (entry.space !== 'world' || (entry.x - p.x) ** 2 + (entry.z - p.z) ** 2 < 32 * 32)
    const want = carried ? KINEMATIC : near && !runtime.player.frozen ? DYNAMIC : FIXED
    if (want !== s.type) {
      b.setBodyType(want, true)
      const c = b.collider(0)
      c?.setSensor(want === KINEMATIC)
      s.type = want
      if (want === DYNAMIC && s.release) { b.setLinvel(s.release, true); s.release = null }
    }
    if (carried) {
      // held in front of the chest
      const f = runtime.player.facing
      _fwd.set(p.x + Math.sin(f) * 0.42, p.y + 1.0, p.z + Math.cos(f) * 0.42)
      b.setNextKinematicTranslation(_fwd)
      entry.x = _fwd.x; entry.y = _fwd.y; entry.z = _fwd.z
      entry.space = currentSpace()
      // put down (E via the __carry interactable) or throw (F)
      if (runtime.carry.release) {
        const throwIt = runtime.carry.release === 'throw'
        runtime.carry.release = null; runtime.carry.id = null
        const drop = { x: p.x + Math.sin(f) * 0.7, y: p.y + (throwIt ? 1.2 : 0.6), z: p.z + Math.cos(f) * 0.7 }
        b.setTranslation(drop, true)
        s.release = throwIt ? { x: Math.sin(f) * 7 + runtime.player.velocity.x, y: 3.2, z: Math.cos(f) * 7 + runtime.player.velocity.z } : { x: Math.sin(f) * 0.6, y: 0, z: Math.cos(f) * 0.6 }
      }
      return
    }
    if (s.type === DYNAMIC) {
      s.save -= dt
      if (s.save <= 0) {
        s.save = 0.5
        const t = b.translation(), r = b.rotation()
        entry.x = t.x; entry.y = t.y; entry.z = t.z; entry.q = [r.x, r.y, r.z, r.w]
        // never lose an object under the world
        if (entry.space === 'world' && t.y < getHeight(t.x, t.z) - 3) { const g = getHeight(t.x, t.z) + 0.5; b.setTranslation({ x: t.x, y: g, z: t.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true) }
      }
    }
  })

  const visible = true
  const q = entry.q
  return (
    <RigidBody ref={ref} type="fixed" colliders={false} position={[entry.x, entry.y, entry.z]} quaternion={q} ccd canSleep linearDamping={0.2} angularDamping={0.4}>
      {k.col === 'ball' && <BallCollider args={[k.r]} mass={k.mass} friction={0.8} restitution={0.25} />}
      {k.col === 'box' && <CuboidCollider args={[k.hx, k.hy, k.hz]} mass={k.mass} friction={0.8} restitution={0.15} />}
      {k.col === 'cyl' && <CylinderCollider args={[k.h / 2, k.r]} mass={k.mass} friction={0.8} restitution={0.2} />}
      <mesh geometry={geoFor(entry.kind)} material={material} castShadow visible={visible} />
    </RigidBody>
  )
}

export default function Pickups() {
  useMemo(() => registerPickups('world', worldPickups()), [])
  useSyncExternalStore(subscribePickups, pickupsVersion)
  const list = allPickups()
  const { rapier } = useRapier()
  void rapier
  useEffect(() => addInteractable({
    id: '__carry', space: '-', x: 0, y: 0, z: 0,
    prompt: () => (runtime.carry.id ? { verb: 'Put down', label: `the ${KINDS[runtime.carry.kind]?.name ?? 'item'} · F to throw` } : null),
    use: () => { if (runtime.carry.id) runtime.carry.release = 'drop' },
  }), [])
  const lastThrow = useRef(-1)
  useFrame(() => {
    const t = runtime.input.throwPressedAt
    if (t > lastThrow.current) { lastThrow.current = t; if (runtime.carry.id) runtime.carry.release = 'throw' }
  })
  return list.map((e) => <Pickup key={e.id} entry={e} />)
}

export { getPickup }
