// The Explorer of Luminara, built procedurally from the character concept sheet:
// black long coat with a deep-purple lining, gold trim and filigree, high collar
// and resting hood, gold star brooch with a violet gem, compass-star emblem on the
// back, brown belt, black gloves and boots with gold accents, messy black hair,
// violet eyes, a sheathed sword and violet magic glowing in the right hand.
// Same `anim` contract as the old placeholder: { speed, grounded, vy, landedImpact, turnRate }.
import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { celestialUniforms } from '../celestial/celestialUniforms.js'

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra })

function starShape(points, outer, inner) {
  const s = new THREE.Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer, a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    i ? s.lineTo(x, y) : s.moveTo(x, y)
  }
  s.closePath()
  return s
}

/** Coat as a lathe that leaves the front open, so the purple lining shows. */
function coatGeometry(profile, gap, segs = 24) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y))
  // three.js lathe starts at +z when phiStart = 0; open the gap around +z (front)
  return new THREE.LatheGeometry(pts, segs, gap / 2, Math.PI * 2 - gap)
}

const Explorer = forwardRef(function Explorer(_, ref) {
  const body = useRef(), legL = useRef(), legR = useRef(), armL = useRef(), armR = useRef(), head = useRef(), coatBack = useRef(), coat = useRef(), magic = useRef(), light = useRef(), motes = useRef(), hood = useRef()
  const anim = useRef({ speed: 0, grounded: true, vy: 0, landedImpact: 0, turnRate: 0, phase: 0, squash: 0, lean: 0, roll: 0, flare: 0 })
  useImperativeHandle(ref, () => anim.current)

  const m = useMemo(() => ({
    coat: std('#17151c', { roughness: 0.62, side: THREE.DoubleSide }),
    lining: std('#3b1f5e', { roughness: 0.55, side: THREE.DoubleSide }),
    tunic: std('#2a1a40'),
    gold: std('#d9b25c', { metalness: 0.75, roughness: 0.32 }),
    skin: std('#f3dcc8', { roughness: 0.9 }),
    hair: std('#121117', { roughness: 0.7 }),
    belt: std('#5a3a26'),
    boot: std('#101014', { roughness: 0.5 }),
    trousers: std('#1d1b24'),
    glove: std('#0f0e12', { roughness: 0.5 }),
    eye: new THREE.MeshStandardMaterial({ color: '#8a5cf0', emissive: '#7a46ff', emissiveIntensity: 0.9 }),
    white: std('#f7f3ff'),
    gem: new THREE.MeshStandardMaterial({ color: '#b48cff', emissive: '#8f5cff', emissiveIntensity: 2.2, roughness: 0.2 }),
    magic: new THREE.MeshStandardMaterial({ color: '#d6bfff', emissive: '#9b6bff', emissiveIntensity: 3.5, transparent: true, opacity: 0.9 }),
    steel: std('#b8bcc8', { metalness: 0.8, roughness: 0.3 }),
  }), [])

  const g = useMemo(() => {
    const coatProfile = [[0.0, 1.02], [0.15, 1.0], [0.23, 0.94], [0.25, 0.78], [0.24, 0.6], [0.27, 0.42], [0.33, 0.2], [0.37, 0.04]]
    const coatOuter = coatGeometry(coatProfile, 0.75)
    const lining = coatGeometry(coatProfile.map(([r, y]) => [Math.max(0, r - 0.012), y]), 0.75)
    // hem trim follows the coat's bottom edge
    const hem = new THREE.TorusGeometry(0.37, 0.012, 4, 30, Math.PI * 2 - 0.75).rotateX(Math.PI / 2).rotateY(-(Math.PI / 2 + 0.375))
    // front edge trims: thin gold strips along both sides of the opening
    const edges = []
    for (const s of [-1, 1]) {
      const pts = coatProfile.slice(2).map(([r, y]) => new THREE.Vector3(Math.sin(s * 0.375) * (r + 0.004), y, Math.cos(s * 0.375) * (r + 0.004)))
      edges.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.011, 4))
    }
    const brooch = new THREE.ExtrudeGeometry(starShape(8, 0.07, 0.035), { depth: 0.015, bevelEnabled: false })
    const emblem = new THREE.ExtrudeGeometry(starShape(4, 0.11, 0.03), { depth: 0.006, bevelEnabled: false })
    const emblemRing = new THREE.TorusGeometry(0.075, 0.006, 4, 24)
    // high collar: a partial open cylinder flaring outward
    const collar = new THREE.CylinderGeometry(0.16, 0.13, 0.17, 18, 1, true, 0.6, Math.PI * 2 - 1.2)
    // hood resting on the shoulders
    const hoodG = new THREE.SphereGeometry(0.2, 14, 8, Math.PI * 0.15, Math.PI * 0.7, 0.2, Math.PI * 0.55).rotateY(Math.PI).scale(1.15, 0.8, 0.9)
    // messy hair: a cap plus spiky locks
    const hairParts = []
    hairParts.push(new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.4)) // crown
    hairParts.push(new THREE.SphereGeometry(0.207, 14, 10, Math.PI * 1.08, Math.PI * 0.84, 0, Math.PI * 0.74)) // back of the head
    const locks = [
      [0, 0.17, 0.12, -0.9, 0, 0.1, 0.16], [0.08, 0.15, 0.14, -1.0, 0, -0.35, 0.14], [-0.09, 0.15, 0.14, -1.0, 0, 0.35, 0.14], [0.14, 0.08, 0.12, -1.1, 0, -0.8, 0.12], [-0.15, 0.08, 0.12, -1.1, 0, 0.8, 0.12],
      [0, 0.2, -0.02, -0.4, 0, 0, 0.18], [0.1, 0.17, -0.1, 0.5, 0, -0.5, 0.16], [-0.1, 0.17, -0.1, 0.5, 0, 0.5, 0.16], [0, 0.12, -0.18, 1.1, 0, 0, 0.17], [0.17, 0.05, -0.08, 0.6, 0, -1.2, 0.13], [-0.17, 0.05, -0.08, 0.6, 0, 1.2, 0.13],
      [0.05, 0.21, 0.05, -0.2, 0, -0.6, 0.14], [-0.06, 0.21, 0.04, -0.2, 0, 0.7, 0.13],
    ]
    for (const [x, y, z, rx, ry, rz, l] of locks) {
      const c = new THREE.ConeGeometry(0.05, l, 5)
      c.translate(0, l / 2, 0)
      c.rotateX(rx); c.rotateZ(rz); c.rotateY(ry)
      c.translate(x, y, z)
      hairParts.push(c.index ? c.toNonIndexed() : c)
    }
    const hair = hairParts.map((p) => (p.index ? p.toNonIndexed() : p))
    const collarTrim = new THREE.TorusGeometry(0.162, 0.008, 4, 20, Math.PI * 2 - 1.2).rotateX(Math.PI / 2).rotateY(-(Math.PI / 2 + 0.6))
    return { coatOuter, lining, hem, edges, brooch, emblem, emblemRing, collar, collarTrim, hoodG, hair }
  }, [])

  useFrame((state, dt) => {
    const a = anim.current
    const t = state.clock.elapsedTime
    const sp = a.speed
    const moving = sp > 0.4
    a.phase += dt * (moving ? 2.2 + sp * 1.2 : 0)
    const swing = moving ? Math.min(1, sp / 8) : 0
    const stride = Math.sin(a.phase)
    const legAmp = a.grounded ? 0.4 + swing * 0.55 : 0
    const tuck = a.grounded ? 0 : (a.vy > 0 ? 0.75 : 0.35)
    legL.current.rotation.x = stride * legAmp - tuck
    legR.current.rotation.x = -stride * legAmp - tuck * 0.6
    armL.current.rotation.x = -stride * legAmp * 0.7 + (a.grounded ? 0 : -0.8)
    armL.current.rotation.z = 0.12
    // the right hand stays a little forward, holding the magic
    armR.current.rotation.x = stride * legAmp * 0.35 + (a.grounded ? -0.55 : -0.9)
    armR.current.rotation.z = -0.15
    a.squash = Math.max(0, a.squash - dt * 4)
    if (a.landedImpact > 0) { a.squash = Math.max(a.squash, a.landedImpact); a.landedImpact = 0 }
    const bob = moving && a.grounded ? Math.abs(Math.sin(a.phase)) * (0.035 + swing * 0.05) : 0
    const breathe = Math.sin(t * 2.0) * 0.01
    body.current.position.y = bob
    const sq = a.squash * 0.16
    body.current.scale.set(1 + sq * 0.6, 1 - sq + breathe, 1 + sq * 0.6)
    a.lean += ((moving ? 0.06 + swing * 0.18 : 0) - a.lean) * Math.min(1, dt * 8)
    a.roll += (THREE.MathUtils.clamp(-a.turnRate * 0.06, -0.25, 0.25) - a.roll) * Math.min(1, dt * 6)
    body.current.rotation.x = a.lean + (a.grounded ? 0 : (a.vy > 0 ? -0.1 : 0.12))
    body.current.rotation.z = a.roll
    // seated: thighs forward, hands resting on the knees
    a.sit = (a.sit ?? 0) + ((a.sitting ? 1 : 0) - (a.sit ?? 0)) * Math.min(1, dt * 8)
    if (a.sit > 0.01) {
      const k = a.sit
      legL.current.rotation.x += (-1.45 - legL.current.rotation.x) * k
      legR.current.rotation.x += (-1.38 - legR.current.rotation.x) * k
      armL.current.rotation.x += (-0.55 - armL.current.rotation.x) * k
      armR.current.rotation.x += (-0.7 - armR.current.rotation.x) * k
      body.current.rotation.x *= 1 - k
      body.current.position.y = 0
    }
    // carrying something in both hands
    a.hold = (a.hold ?? 0) + ((a.carrying ? 1 : 0) - (a.hold ?? 0)) * Math.min(1, dt * 10)
    if (a.hold > 0.01) {
      armL.current.rotation.x += (-1.15 - armL.current.rotation.x) * a.hold
      armR.current.rotation.x += (-1.15 - armR.current.rotation.x) * a.hold
      armL.current.rotation.z += (-0.25 - armL.current.rotation.z) * a.hold
      armR.current.rotation.z += (0.25 - armR.current.rotation.z) * a.hold
    }
    head.current.rotation.y = Math.sin(t * 0.5) * 0.08 * (1 - swing)
    head.current.rotation.x = -a.lean * 0.6
    // the coat tail streams out behind when running or falling
    a.flare += ((swing * 0.55 + (a.grounded ? 0 : 0.35)) - a.flare) * Math.min(1, dt * 5)
    const ripple = Math.sin(t * 9 + a.phase) * 0.04 * (swing + 0.2)
    coatBack.current.rotation.x = -a.flare * 0.7 - ripple
    coat.current.scale.set(1 + a.flare * 0.12, 1, 1 + a.flare * 0.05)
    hood.current.rotation.x = -a.flare * 0.2
    // violet magic: pulsing orb and orbiting sparks
    const glow = celestialUniforms.uGlow.value
    const pulse = 0.85 + Math.sin(t * 3.1) * 0.12 + Math.sin(t * 7.3) * 0.05
    magic.current.scale.setScalar(pulse)
    m.magic.emissiveIntensity = 2.5 + glow * 2 + Math.sin(t * 5) * 0.4
    light.current.intensity = (0.6 + glow * 2.6) * pulse
    motes.current.rotation.y = t * 2.4
    motes.current.rotation.z = Math.sin(t * 1.3) * 0.5
  })

  const H = 0.1 // hip height offset of the body group above the feet

  return (
    <group>
      <group ref={body}>
        {/* coat: outer black shell, purple lining, gold trims */}
        <group ref={coat} position={[0, H + 0.05, 0]}>
          <mesh geometry={g.coatOuter} material={m.coat} castShadow />
          <mesh geometry={g.lining} material={m.lining} />
          <mesh geometry={g.hem} material={m.gold} position={[0, 0.05, 0]} />
          {g.edges.map((e, i) => <mesh key={i} geometry={e} material={m.gold} />)}
        </group>
        {/* back coat panel that flares, with the gold compass-star emblem */}
        <group ref={coatBack} position={[0, H + 0.62, -0.2]}>
          <mesh material={m.coat} position={[0, -0.32, -0.04]} rotation={[0.08, 0, 0]} castShadow><boxGeometry args={[0.46, 0.62, 0.02]} /></mesh>
          <mesh material={m.lining} position={[0, -0.32, -0.025]} rotation={[0.08, 0, 0]}><boxGeometry args={[0.44, 0.6, 0.01]} /></mesh>
          <mesh material={m.gold} position={[0, -0.64, -0.065]} rotation={[0.08, 0, 0]}><boxGeometry args={[0.47, 0.02, 0.025]} /></mesh>
          <mesh geometry={g.emblem} material={m.gold} position={[0, -0.14, -0.06]} rotation={[0.08, Math.PI, 0]} />
          <mesh geometry={g.emblemRing} material={m.gold} position={[0, -0.14, -0.058]} rotation={[0.08, 0, 0]} />
        </group>
        {/* tunic, belt and buckle visible in the coat's front opening */}
        <mesh material={m.tunic} position={[0, H + 0.75, 0.0]} castShadow><cylinderGeometry args={[0.17, 0.19, 0.42, 12]} /></mesh>
        <mesh material={m.belt} position={[0, H + 0.56, 0]}><cylinderGeometry args={[0.205, 0.205, 0.06, 14]} /></mesh>
        <mesh material={m.gold} position={[0, H + 0.56, 0.205]}><boxGeometry args={[0.07, 0.055, 0.015]} /></mesh>
        {/* gold filigree lines on the chest */}
        {[-1, 1].map((s) => <mesh key={s} material={m.gold} position={[s * 0.09, H + 0.86, 0.165]} rotation={[0, 0, s * 0.5]}><boxGeometry args={[0.008, 0.14, 0.008]} /></mesh>)}
        {/* star brooch with violet gem */}
        <mesh geometry={g.brooch} material={m.gold} position={[0, H + 0.82, 0.175]} />
        <mesh material={m.gem} position={[0, H + 0.82, 0.198]}><octahedronGeometry args={[0.028, 0]} /></mesh>
        {/* high collar and resting hood */}
        <mesh geometry={g.collar} material={m.coat} position={[0, H + 1.06, 0]} castShadow />
        <mesh geometry={g.collarTrim} material={m.gold} position={[0, H + 1.145, 0]} />
        <group ref={hood} position={[0, H + 1.02, -0.13]}>
          <mesh geometry={g.hoodG} material={m.coat} castShadow />
        </group>
        {/* head: face, violet eyes, messy black hair */}
        <group ref={head} position={[0, H + 1.3, 0.01]}>
          <mesh material={m.skin} castShadow><sphereGeometry args={[0.18, 16, 12]} /></mesh>
          <mesh material={m.skin} position={[0, -0.07, 0.05]} scale={[0.8, 0.7, 0.8]}><sphereGeometry args={[0.14, 12, 8]} /></mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.062, 0.0, 0.158]} rotation={[0, s * 0.25, 0]}>
              <mesh material={m.white} scale={[1, 1.25, 0.4]}><sphereGeometry args={[0.034, 10, 8]} /></mesh>
              <mesh material={m.eye} position={[0, -0.003, 0.012]} scale={[0.8, 1.15, 0.4]}><sphereGeometry args={[0.026, 10, 8]} /></mesh>
              <mesh material={m.hair} position={[0, 0.048, 0.005]} rotation={[0, 0, s * -0.15]}><boxGeometry args={[0.065, 0.012, 0.01]} /></mesh>
            </group>
          ))}
          <group position={[0, 0.0, 0.0]}>
            {g.hair.map((h, i) => <mesh key={i} geometry={h} material={m.hair} castShadow />)}
          </group>
        </group>
        {/* left arm and sheathed sword at the left hip */}
        <group ref={armL} position={[-0.23, H + 0.98, 0]}>
          <mesh material={m.coat} position={[0, -0.2, 0]} castShadow><cylinderGeometry args={[0.058, 0.07, 0.42, 8]} /></mesh>
          <mesh material={m.gold} position={[0, -0.39, 0]}><cylinderGeometry args={[0.073, 0.073, 0.035, 10]} /></mesh>
          <mesh material={m.glove} position={[0, -0.45, 0]}><sphereGeometry args={[0.055, 8, 6]} /></mesh>
        </group>
        <group position={[-0.22, H + 0.52, 0.02]} rotation={[0.45, 0, 0.12]}>
          <mesh material={m.coat} position={[0, -0.28, 0]}><boxGeometry args={[0.05, 0.62, 0.025]} /></mesh>
          <mesh material={m.gold} position={[0, -0.6, 0]}><coneGeometry args={[0.03, 0.06, 4]} /></mesh>
          <mesh material={m.gold} position={[0, 0.04, 0]}><boxGeometry args={[0.16, 0.025, 0.035]} /></mesh>
          <mesh material={m.belt} position={[0, 0.12, 0]}><cylinderGeometry args={[0.018, 0.018, 0.15, 6]} /></mesh>
          <mesh material={m.gem} position={[0, 0.21, 0]}><octahedronGeometry args={[0.022, 0]} /></mesh>
        </group>
        {/* right arm with violet magic in the palm */}
        <group ref={armR} position={[0.23, H + 0.98, 0]}>
          <mesh material={m.coat} position={[0, -0.2, 0]} castShadow><cylinderGeometry args={[0.058, 0.07, 0.42, 8]} /></mesh>
          <mesh material={m.gold} position={[0, -0.39, 0]}><cylinderGeometry args={[0.073, 0.073, 0.035, 10]} /></mesh>
          <mesh material={m.glove} position={[0, -0.45, 0]}><sphereGeometry args={[0.055, 8, 6]} /></mesh>
          <group position={[0.02, -0.55, 0.06]}>
            <mesh ref={magic} material={m.magic}><icosahedronGeometry args={[0.055, 1]} /></mesh>
            <group ref={motes}>
              {[0, 2.1, 4.2].map((a) => <mesh key={a} material={m.magic} position={[Math.cos(a) * 0.12, Math.sin(a * 2) * 0.03, Math.sin(a) * 0.12]}><octahedronGeometry args={[0.014, 0]} /></mesh>)}
            </group>
            <pointLight ref={light} color="#a77bff" distance={9} decay={1.5} />
          </group>
        </group>
      </group>
      {/* legs: dark trousers, black boots with gold cuffs */}
      {[[legL, -0.09], [legR, 0.09]].map(([r, x], i) => (
        <group key={i} ref={r} position={[x, H + 0.4, 0]}>
          <mesh material={m.trousers} position={[0, -0.13, 0]} castShadow><cylinderGeometry args={[0.07, 0.065, 0.28, 8]} /></mesh>
          <mesh material={m.boot} position={[0, -0.33, 0]} castShadow><cylinderGeometry args={[0.068, 0.06, 0.2, 8]} /></mesh>
          <mesh material={m.gold} position={[0, -0.23, 0]}><cylinderGeometry args={[0.072, 0.072, 0.025, 10]} /></mesh>
          <mesh material={m.boot} position={[0, -0.45, 0.05]} castShadow><boxGeometry args={[0.11, 0.07, 0.22]} /></mesh>
          <mesh material={m.gold} position={[0, -0.43, 0.16]}><boxGeometry args={[0.112, 0.02, 0.02]} /></mesh>
        </group>
      ))}
    </group>
  )
})

export default Explorer
