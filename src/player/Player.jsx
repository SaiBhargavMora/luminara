// Third-person player: Rapier kinematic capsule driven by Rapier's character
// controller (slopes, steps, snapping, collision), fed by the pure Movement model.
// Visuals live in a separate character component.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RigidBody, CapsuleCollider, useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { CONFIG } from '../core/GameConfig.js'
import { runtime } from '../core/runtime.js'
import { getHeight } from '../world/Terrain/heightfield.js'
import { createMoverState, stepMovement, afterCollision } from './Movement.js'
import Explorer from './Explorer.jsx'
import { useWorldStore } from '../store/worldStore.js'
import { surfaceUnder } from './surface.js'

const P = CONFIG.player
const FOOT = P.halfHeight + P.radius
const LIMIT = CONFIG.world.half - CONFIG.world.playableMargin
const MAX_WADE = 0.75 // metres of water the wanderer will step into

export default function Player({ spawn }) {
  const body = useRef(), collider = useRef(), visual = useRef(), anim = useRef()
  const { world, rapier } = useRapier()
  const mover = useMemo(() => { const s = createMoverState(); s.facing = spawn.facing ?? 0; return s }, [spawn])
  const controller = useMemo(() => {
    const c = world.createCharacterController(0.03)
    c.setUp({ x: 0, y: 1, z: 0 })
    c.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(P.maxSlopeDeg))
    c.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(P.maxSlopeDeg + 4))
    c.enableAutostep(0.45, 0.18, true)
    c.enableSnapToGround(0.45)
    c.setApplyImpulsesToDynamicBodies(true)
    c.setSlideEnabled(true)
    return c
  }, [world])
  useEffect(() => () => world.removeCharacterController(controller), [world, controller])

  const start = useMemo(() => [spawn.x, (spawn.y ?? getHeight(spawn.x, spawn.z)) + FOOT + 0.3, spawn.z], [spawn])
  useEffect(() => {
    runtime.player.position.set(spawn.x, start[1] - FOOT, spawn.z)
    runtime.player.ready = true
    return () => { runtime.player.ready = false; runtime.player.collider = null }
  }, [spawn, start])

  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, delta) => {
    const b = body.current, c = collider.current
    if (!b || !c) return
    runtime.player.collider = c
    runtime.player.body = b
    const playing = useWorldStore.getState().phase === 'playing'
    const dt = Math.min(delta, 1 / 20)
    // one-shot teleports (doors, sleeping, debug tours)
    const tp = runtime.teleport
    if (tp) {
      runtime.teleport = null
      const y = tp.y + FOOT + 0.02
      b.setTranslation({ x: tp.x, y, z: tp.z }, true)
      b.setNextKinematicTranslation({ x: tp.x, y, z: tp.z })
      mover.vx = mover.vy = mover.vz = 0
      if (tp.facing != null) mover.facing = tp.facing
      if (tp.yaw != null) runtime.camera.yaw = tp.yaw
      runtime.camera.snap = true
      runtime.player.mode = 'walk'; runtime.player.seat = null
      runtime.player.position.set(tp.x, tp.y, tp.z)
      return
    }
    const cur = b.translation()
    const inp = runtime.input
    const wantsMove = inp.forward || inp.back || inp.left || inp.right || inp.jump
    if (runtime.player.mode === 'sit' && runtime.player.seat) {
      const s = runtime.player.seat
      if (playing && wantsMove && !runtime.player.frozen) {
        // stand up in front of the seat
        const nx = s.x + Math.sin(s.facing) * 0.62, nz = s.z + Math.cos(s.facing) * 0.62
        const ny = s.floorY + FOOT + 0.05
        b.setTranslation({ x: nx, y: ny, z: nz }, true)
        b.setNextKinematicTranslation({ x: nx, y: ny, z: nz })
        runtime.player.mode = 'walk'; runtime.player.seat = null
        mover.vx = mover.vz = 0; mover.vy = 0
        runtime.player.position.set(nx, ny - FOOT, nz)
      } else {
        // hips on the seat: the body capsule rides along without colliding
        b.setNextKinematicTranslation({ x: s.x, y: s.y + 0.4, z: s.z })
        mover.facing = s.facing
        runtime.player.velocity.set(0, 0, 0)
        runtime.player.position.set(s.x, s.y - 0.5, s.z)
      }
    } else if (playing && !runtime.player.frozen) {
      const desired = stepMovement(mover, runtime.input, runtime.camera.yaw, dt, performance.now())
      controller.computeColliderMovement(c, desired, rapier.QueryFilterFlags.EXCLUDE_SENSORS)
      const corr = controller.computedMovement()
      const grounded = controller.computedGrounded()
      afterCollision(mover, desired, corr, grounded, dt)
      let nx = cur.x + corr.x, ny = cur.y + corr.y, nz = cur.z + corr.z
      // world boundary
      nx = THREE.MathUtils.clamp(nx, -LIMIT, LIMIT); nz = THREE.MathUtils.clamp(nz, -LIMIT, LIMIT)
      const inside = runtime.interior
      if (!inside) {
        // Deep water (lake, river channel) cannot be waded into: cross on bridges.
        const curGround = getHeight(cur.x, cur.z), nextGround = getHeight(nx, nz)
        const WL = CONFIG.world.waterLevel
        if (nextGround < WL - MAX_WADE && nextGround < curGround && ny - FOOT < WL + 0.2) { nx = cur.x; nz = cur.z; mover.vx *= 0.5; mover.vz *= 0.5 }
        // safety net: never fall through the world
        const gh = getHeight(nx, nz)
        if (ny - FOOT < gh - 2.5) { ny = gh + FOOT + 0.2; mover.vy = 0 }
      } else if (ny - FOOT < inside.origin.y - 2) {
        // fell out of a room: put the player back by the door
        ny = inside.origin.y + FOOT + 0.3; nx = cur.x; nz = cur.z; mover.vy = 0
      }
      b.setNextKinematicTranslation({ x: nx, y: ny, z: nz })
      runtime.player.velocity.set(corr.x / dt, corr.y / dt, corr.z / dt)
      runtime.player.position.set(nx, ny - FOOT, nz)
    } else {
      runtime.player.velocity.set(0, 0, 0)
      runtime.player.position.set(cur.x, cur.y - FOOT, cur.z)
    }
    runtime.player.grounded = mover.grounded
    runtime.player.facing = mover.facing
    runtime.player.speed = Math.hypot(runtime.player.velocity.x, runtime.player.velocity.z)

    // visuals
    const v = visual.current
    v.position.copy(runtime.player.position)
    const prev = v.rotation.y
    v.rotation.y = mover.facing
    const a = anim.current
    if (a) {
      a.speed = runtime.player.speed
      a.grounded = mover.grounded
      a.vy = mover.vy
      a.turnRate = dt > 0 ? Math.atan2(Math.sin(mover.facing - prev), Math.cos(mover.facing - prev)) / dt : 0
      a.sitting = runtime.player.mode === 'sit'
      a.carrying = !!runtime.carry.id
      if (mover.landedImpact > 0) { a.landedImpact = mover.landedImpact; mover.landedImpact = 0 }
    }
    runtime.player.surface = surfaceUnder(runtime.player.position)
    void tmp
  }, -5)

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={start} enabledRotations={[false, false, false]} ccd>
        <CapsuleCollider ref={collider} args={[P.halfHeight, P.radius]} />
      </RigidBody>
      <group ref={visual}>
        <Explorer ref={anim} />
      </group>
    </>
  )
}
