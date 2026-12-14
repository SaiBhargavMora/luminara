// Dedicated third-person camera: orbit (yaw/pitch), zoom, smooth follow, collision
// avoidance (Rapier ray cast, excluding the player) and terrain clearance.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { CONFIG } from '../core/GameConfig.js'
import { runtime } from '../core/runtime.js'
import { getHeight } from '../world/Terrain/heightfield.js'
import { useWorldStore } from '../store/worldStore.js'

const C = CONFIG.camera

export default function CameraController() {
  const { camera } = useThree()
  const { world, rapier } = useRapier()
  const target = useRef(new THREE.Vector3().copy(runtime.player.position))
  const dist = useRef(runtime.camera.distance)
  const ray = useMemo(() => new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }), [rapier])
  const dir = useMemo(() => new THREE.Vector3(), [])
  const init = useRef(false)

  useEffect(() => { camera.fov = C.fov; camera.updateProjectionMatrix() }, [camera])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    const cam = runtime.camera
    const inp = runtime.input
    const st = useWorldStore.getState()
    const sens = C.sensitivity * st.settings.sensitivity
    if (st.phase === 'playing') {
      cam.yaw -= inp.lookDX * sens
      cam.pitch += inp.lookDY * sens * (st.settings.invertY ? -1 : 1)
      cam.pitch = THREE.MathUtils.clamp(cam.pitch, C.minPitch, C.maxPitch)
      if (inp.zoom) cam.distance = THREE.MathUtils.clamp(cam.distance * (1 + inp.zoom * 0.1), C.minDistance, runtime.interior ? 4.5 : C.maxDistance)
    }
    inp.lookDX = 0; inp.lookDY = 0; inp.zoom = 0

    // smooth follow (vertical a bit softer so slopes and jumps feel calm)
    const p = runtime.player.position
    const t = target.current
    if (!init.current || cam.snap) { t.copy(p); init.current = true }
    const kH = 1 - Math.exp(-C.followSharpness * dt), kV = 1 - Math.exp(-C.followSharpness * 0.6 * dt)
    t.x += (p.x - t.x) * kH; t.z += (p.z - t.z) * kH; t.y += (p.y - t.y) * kV
    const focus = dir.set(t.x, t.y + C.targetHeight, t.z)
    const fx = focus.x, fy = focus.y, fz = focus.z

    // desired offset
    const cp = Math.cos(cam.pitch)
    const ox = Math.sin(cam.yaw) * cp, oy = Math.sin(cam.pitch), oz = Math.cos(cam.yaw) * cp
    let want = cam.distance
    ray.origin = { x: fx, y: fy, z: fz }
    ray.dir = { x: ox, y: oy, z: oz }
    const hit = world.castRay(ray, want + C.collisionPadding, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, runtime.player.collider ?? undefined, runtime.player.body ?? undefined)
    if (hit) want = Math.max(C.minDistance * 0.5, hit.timeOfImpact - C.collisionPadding)
    // pull in fast, ease out slowly
    if (cam.snap) dist.current = want
    dist.current += (want - dist.current) * (want < dist.current ? 1 - Math.exp(-25 * dt) : 1 - Math.exp(-3 * dt))
    let x = fx + ox * dist.current, y = fy + oy * dist.current, z = fz + oz * dist.current
    if (!runtime.interior) {
      const ground = Math.max(getHeight(x, z), CONFIG.world.waterLevel) + 0.45
      if (y < ground) y = ground
    }
    if (cam.snap) { dist.current = want; cam.snap = false }
    camera.position.set(x, y, z)
    camera.lookAt(fx, fy, fz)
  }, -1)
  return null
}
