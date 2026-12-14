// TEMPORARY CHARACTER ASSET.
// A procedural stand-in for the final rigged wanderer model. It exposes the same
// contract the real asset will use: an `anim` ref with { speed, grounded, vy,
// landedImpact, turnRate } that drives idle / walk / run / jump / fall / land /
// turn poses. Replace this component with a glTF-based one without touching the
// controller (see README > Character asset).
import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { celestialUniforms } from '../celestial/celestialUniforms.js'

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra })

const PlaceholderWanderer = forwardRef(function PlaceholderWanderer(_, ref) {
  const root = useRef(), body = useRef(), legL = useRef(), legR = useRef(), armL = useRef(), armR = useRef(), hat = useRef(), lantern = useRef(), light = useRef(), cloak = useRef()
  const anim = useRef({ speed: 0, grounded: true, vy: 0, landedImpact: 0, turnRate: 0, phase: 0, squash: 0, lean: 0, roll: 0 })
  useImperativeHandle(ref, () => anim.current)

  const m = useMemo(() => ({
    cloak: mat('#7f6aa8'), cloakInner: mat('#6d5c92'), skin: mat('#f2d8c2'), hat: mat('#263B50'), band: mat('#E5C991', { metalness: 0.3, roughness: 0.4 }),
    scarf: mat('#668F91'), boot: mat('#5a4134'), glow: new THREE.MeshStandardMaterial({ color: '#ffe0a0', emissive: '#ffcf7a', emissiveIntensity: 1.4 }), eye: mat('#263B50'),
  }), [])
  const cloakGeo = useMemo(() => {
    const pts = [[0.0, 0.95], [0.16, 0.92], [0.24, 0.8], [0.3, 0.5], [0.36, 0.2], [0.4, 0.05], [0.0, 0.05]].map(([r, y]) => new THREE.Vector2(r, y))
    return new THREE.LatheGeometry(pts, 14)
  }, [])

  useFrame((state, dt) => {
    const a = anim.current
    const t = state.clock.elapsedTime
    const sp = a.speed
    const moving = sp > 0.4
    a.phase += dt * (moving ? 2.2 + sp * 1.25 : 0)
    const swing = moving ? Math.min(1, sp / 8) : 0
    const stride = Math.sin(a.phase)
    // legs and arms
    const legAmp = a.grounded ? 0.35 + swing * 0.55 : 0
    const tuck = a.grounded ? 0 : (a.vy > 0 ? 0.7 : 0.35)
    legL.current.rotation.x = stride * legAmp - tuck
    legR.current.rotation.x = -stride * legAmp - tuck * 0.6
    armL.current.rotation.x = -stride * legAmp * 0.8 + (a.grounded ? 0 : -0.9)
    armR.current.rotation.x = stride * legAmp * 0.6 + (a.grounded ? -0.35 : -0.7)
    // body bob, breathing, lean, squash on landing
    a.squash = Math.max(0, a.squash - dt * 4)
    if (a.landedImpact > 0) { a.squash = Math.max(a.squash, a.landedImpact); a.landedImpact = 0 }
    const bob = moving && a.grounded ? Math.abs(Math.sin(a.phase)) * (0.04 + swing * 0.05) : 0
    const breathe = Math.sin(t * 2.1) * 0.012
    body.current.position.y = bob
    const sq = a.squash * 0.18
    body.current.scale.set(1 + sq * 0.6, 1 - sq + breathe, 1 + sq * 0.6)
    a.lean += ((moving ? 0.08 + swing * 0.18 : 0) - a.lean) * Math.min(1, dt * 8)
    a.roll += (THREE.MathUtils.clamp(-a.turnRate * 0.06, -0.25, 0.25) - a.roll) * Math.min(1, dt * 6)
    body.current.rotation.x = a.lean + (a.grounded ? 0 : (a.vy > 0 ? -0.1 : 0.12))
    body.current.rotation.z = a.roll
    // cloak flare and hat tip sway
    const flare = 1 + swing * 0.12 + (a.grounded ? 0 : 0.15)
    cloak.current.scale.set(flare, 1, flare)
    hat.current.rotation.x = -a.lean * 1.5 + Math.sin(t * 1.3) * 0.04 - (a.grounded ? 0 : a.vy * 0.02)
    hat.current.rotation.z = Math.sin(t * 0.9) * 0.05 - a.roll
    lantern.current.rotation.x = -armR.current.rotation.x * 0.9 + Math.sin(a.phase * 2) * 0.1 * swing
    light.current.intensity = 0.4 + celestialUniforms.uGlow.value * 2.2 + Math.sin(t * 7) * 0.08
  })

  return (
    <group ref={root}>
      <group ref={body}>
        {/* cloak */}
        <mesh ref={cloak} geometry={cloakGeo} material={m.cloak} castShadow position={[0, 0.12, 0]} />
        <mesh material={m.scarf} position={[0, 0.96, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow><torusGeometry args={[0.15, 0.055, 6, 14]} /></mesh>
        <mesh material={m.scarf} position={[0.06, 0.86, -0.18]} rotation={[0.3, 0, 0.2]} castShadow><boxGeometry args={[0.09, 0.3, 0.04]} /></mesh>
        {/* head */}
        <mesh material={m.skin} position={[0, 1.2, 0]} castShadow><sphereGeometry args={[0.2, 16, 12]} /></mesh>
        <mesh material={m.eye} position={[-0.07, 1.23, 0.18]}><sphereGeometry args={[0.025, 6, 6]} /></mesh>
        <mesh material={m.eye} position={[0.07, 1.23, 0.18]}><sphereGeometry args={[0.025, 6, 6]} /></mesh>
        {/* hat */}
        <group ref={hat} position={[0, 1.32, 0]}>
          <mesh material={m.hat} castShadow><cylinderGeometry args={[0.34, 0.36, 0.04, 18]} /></mesh>
          <mesh material={m.band} position={[0, 0.06, 0]}><cylinderGeometry args={[0.19, 0.2, 0.08, 14]} /></mesh>
          <mesh material={m.hat} position={[0.02, 0.3, -0.04]} rotation={[-0.25, 0, 0.1]} castShadow><coneGeometry args={[0.19, 0.55, 14]} /></mesh>
          <mesh material={m.glow} position={[0.07, 0.56, -0.12]}><sphereGeometry args={[0.035, 6, 6]} /></mesh>
        </group>
        {/* arms */}
        <group ref={armL} position={[-0.27, 0.92, 0]}>
          <mesh material={m.cloakInner} position={[0, -0.18, 0]} castShadow><cylinderGeometry args={[0.055, 0.065, 0.36, 6]} /></mesh>
          <mesh material={m.skin} position={[0, -0.38, 0]}><sphereGeometry args={[0.055, 6, 6]} /></mesh>
        </group>
        <group ref={armR} position={[0.27, 0.92, 0]}>
          <mesh material={m.cloakInner} position={[0, -0.18, 0]} castShadow><cylinderGeometry args={[0.055, 0.065, 0.36, 6]} /></mesh>
          <group ref={lantern} position={[0, -0.4, 0]}>
            <mesh material={m.hat} position={[0, -0.06, 0]}><cylinderGeometry args={[0.01, 0.01, 0.12, 4]} /></mesh>
            <mesh material={m.glow} position={[0, -0.17, 0]}><boxGeometry args={[0.1, 0.12, 0.1]} /></mesh>
            <pointLight ref={light} position={[0.15, -0.1, 0.25]} color="#ffcf8a" distance={10} decay={1.4} />
          </group>
        </group>
      </group>
      {/* legs (outside the body group so feet stay planted under squash) */}
      <group ref={legL} position={[-0.11, 0.32, 0]}>
        <mesh material={m.boot} position={[0, -0.14, 0]} castShadow><cylinderGeometry args={[0.065, 0.07, 0.3, 6]} /></mesh>
        <mesh material={m.boot} position={[0, -0.28, 0.05]} castShadow><boxGeometry args={[0.13, 0.08, 0.22]} /></mesh>
      </group>
      <group ref={legR} position={[0.11, 0.32, 0]}>
        <mesh material={m.boot} position={[0, -0.14, 0]} castShadow><cylinderGeometry args={[0.065, 0.07, 0.3, 6]} /></mesh>
        <mesh material={m.boot} position={[0, -0.28, 0.05]} castShadow><boxGeometry args={[0.13, 0.08, 0.22]} /></mesh>
      </group>
    </group>
  )
})

export default PlaceholderWanderer
