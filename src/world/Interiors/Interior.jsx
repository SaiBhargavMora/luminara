// The interior the player is currently in: one merged mesh for the room and its
// furniture, daylight-lit window panes, static colliders, hinged doors with
// kinematic colliders, a pool of flickering lamp lights and every interaction
// (sit, sleep, read, light or snuff a lamp, open doors, leave).
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RigidBody, CuboidCollider, useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { createStaticColliders, removeBody } from '../../physics/CollisionSystem.js'
import { merge } from '../../core/geometryUtils.js'
import { doorLeafParts } from '../Structures/kit.js'
import { interiorById, interiorLayout } from './registry.js'
import { addInteractable } from '../../systems/Interaction.js'
import { exitInterior, sleep } from '../../systems/Travel.js'
import { stepDoor, toggleDoor, getDoor } from '../Structures/doorState.js'
import { runtime } from '../../core/runtime.js'
import { useWorldStore } from '../../store/worldStore.js'
import { BOOKS } from './books.js'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { daylight, hourOf } from '../../core/gameTime.js'
import { registerPickups } from './pickupRegistry.js'

const material = createLuminaraMaterial({ wind: false, roughness: 0.85, surface: true })
const leafGeometry = merge(doorLeafParts(1, 2.05))

// Window panes glow with the sky outside: bright by day, deep blue at night.
const windowMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: true })
const _day = new THREE.Color('#cfe0f5'), _dusk = new THREE.Color(), _night = new THREE.Color('#1b2850')

export const lampState = new Map() // lamp id -> lit

function InteriorLights({ lamps }) {
  const refs = useRef([])
  const POOL = 6
  const st = useRef({ t: 0, assigned: [] })
  useFrame(({ camera }, dt) => {
    const s = st.current
    s.t -= dt
    if (s.t <= 0) {
      s.t = 0.3
      const c = camera.position
      s.assigned = lamps.map((l, i) => ({ i, d: (l.x - c.x) ** 2 + (l.y - c.y) ** 2 + (l.z - c.z) ** 2 * 1, on: lampState.get(l.id) !== false }))
        .filter((o) => o.on).sort((a, b) => a.d - b.d).slice(0, POOL).map((o) => o.i)
    }
    const time = celestialUniforms.uTime.value
    for (let k = 0; k < POOL; k++) {
      const L = refs.current[k]
      if (!L) continue
      const i = s.assigned[k]
      if (i === undefined) { L.intensity = 0; continue }
      const l = lamps[i]
      L.position.set(l.x, l.y, l.z)
      L.color.set(l.color)
      L.distance = l.distance
      const f = l.flicker ? 0.85 + 0.09 * Math.sin(time * 11 + i * 1.7) + 0.06 * Math.sin(time * 23 + i) : 1
      L.intensity = l.intensity * f
    }
  })
  return Array.from({ length: POOL }, (_, k) => <pointLight key={k} ref={(r) => (refs.current[k] = r)} intensity={0} decay={1.4} />)
}

function HingedDoor({ door, id, onUse, label }) {
  const body = useRef()
  const q = useMemo(() => new THREE.Quaternion(), [])
  const e = useMemo(() => new THREE.Euler(), [])
  useEffect(() => addInteractable({
    id, space: door.space, x: door.center.x, y: door.y + 1, z: door.center.z, radius: 1.7,
    prompt: () => (onUse ? { verb: 'Leave', label } : { verb: getDoor(id).target > 0.5 ? 'Close' : 'Open', label: 'door' }),
    use: onUse ?? (() => toggleDoor(id)),
  }), [door, id, onUse, label])
  useFrame((_, dt) => {
    const a = stepDoor(id, Math.min(dt, 0.1))
    q.setFromEuler(e.set(0, door.ry + a * 1.6 * door.swing, 0))
    body.current?.setNextKinematicRotation(q)
  })
  const sx = door.w / 1
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[door.hinge.x, door.y, door.hinge.z]} rotation={[0, door.ry, 0]}>
      <mesh geometry={leafGeometry} material={material} scale={[sx, door.h / 2.05, 1]} castShadow />
      <CuboidCollider args={[door.w / 2, door.h / 2, 0.05]} position={[door.w / 2, door.h / 2, 0]} />
    </RigidBody>
  )
}

export default function Interior({ id }) {
  const r = interiorById[id]
  const { world, rapier } = useRapier()
  const data = useMemo(() => {
    const ctx = interiorLayout(id)
    const o = r.origin
    const tr = (g) => g.clone().translate(o.x, o.y, o.z)
    const geometry = merge(ctx.parts.map(tr))
    const glass = ctx.glass.length ? merge(ctx.glass.map(tr)) : null
    const W = (p) => ({ ...p, x: p.x + o.x, y: p.y + o.y, z: p.z + o.z })
    const lamps = ctx.lamps.map((l, i) => ({ ...W(l), id: `${id}:lamp${i}` }))
    const doors = ctx.doors.map((d, i) => ({ ...d, id: `${id}:door${i}`, space: id, y: o.y, hinge: { x: d.hinge.x + o.x, z: d.hinge.z + o.z }, center: { x: d.center.x + o.x, z: d.center.z + o.z } }))
    const exit = { ...ctx.exit, space: id, y: o.y, hinge: { x: ctx.exit.hinge.x + o.x, z: ctx.exit.hinge.z + o.z }, center: { x: ctx.exit.center.x + o.x, z: ctx.exit.center.z + o.z } }
    const colliders = ctx.cols.map((c) => ({ type: 'box', ...W(c) }))
    return { ctx, geometry, glass, lamps, doors, exit, colliders, seats: ctx.seats.map(W), beds: ctx.beds.map(W), books: ctx.books.map(W), origin: o }
  }, [id, r])

  // static colliders for walls, floor, ceiling and furniture
  useEffect(() => {
    const body = createStaticColliders(world, rapier, data.colliders)
    return () => removeBody(world, body)
  }, [world, rapier, data])
  // geometry is cached per interior with its layout; only free GPU buffers on unmount
  useEffect(() => () => { data.geometry.dispose(); data.glass?.dispose() }, [data])
  useEffect(() => registerPickups(id, data.ctx.pickups, data.origin), [id, data])

  // interactions
  useEffect(() => {
    const offs = []
    const add = (o) => offs.push(addInteractable({ space: id, ...o }))
    const floorY = data.origin.y
    data.seats.forEach((s, i) => add({
      id: `${id}:seat${i}`, x: s.x, y: s.y + 0.3, z: s.z, radius: 1.1, priority: 0.2,
      prompt: () => ({ verb: 'Sit', label: '' }),
      use: () => { runtime.player.mode = 'sit'; runtime.player.seat = { ...s, floorY } },
    }))
    data.beds.forEach((b, i) => add({
      id: `${id}:bed${i}`, x: b.x, y: b.y, z: b.z, radius: 1.7,
      prompt: () => { const h = hourOf(runtime.clockTime); return { verb: 'Sleep', label: h >= 19 || h < 6 ? 'until morning' : 'for a couple of hours' } },
      use: () => sleep(),
    }))
    data.books.forEach((b, i) => add({
      id: `${id}:book${i}`, x: b.x, y: b.y, z: b.z, radius: 1.4, priority: -0.35,
      prompt: () => ({ verb: 'Read', label: BOOKS[b.book]?.title ?? 'book' }),
      use: () => useWorldStore.getState().setReading(BOOKS[b.book]),
    }))
    data.lamps.forEach((l) => {
      if (!l.switchable) return
      add({
        id: l.id, x: l.x, y: l.y, z: l.z, radius: 1.3, priority: 0.4,
        prompt: () => ({ verb: lampState.get(l.id) === false ? 'Light' : 'Snuff', label: `the ${l.label}` }),
        use: () => lampState.set(l.id, lampState.get(l.id) === false),
      })
    })
    return () => offs.forEach((f) => f())
  }, [id, data])

  useFrame(() => {
    const d = daylight(runtime.clockTime)
    _dusk.copy(celestialUniforms.uHorizon.value).lerp(_day, 0.4)
    windowMaterial.color.copy(_night).lerp(_dusk, Math.min(1, d * 1.2)).multiplyScalar(0.35 + d * 0.5)
  })

  return (
    <group>
      <mesh geometry={data.geometry} material={material} castShadow receiveShadow />
      {data.glass && <mesh geometry={data.glass} material={windowMaterial} />}
      {data.doors.map((d) => <HingedDoor key={d.id} id={d.id} door={d} />)}
      <HingedDoor id={`${id}:exit`} door={data.exit} onUse={exitInterior} label={`to ${r.building.kind === 'cottage' ? 'the lane' : 'the street'}`} />
      <InteriorLights lamps={data.lamps} />
    </group>
  )
}
