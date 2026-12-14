// Village life effects: chimney / campfire smoke and a pool of flickering warm
// lights that is re-assigned to the emitters nearest the player.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { celestialUniforms, celestialState } from '../../celestial/celestialUniforms.js'
import { mulberry32 } from '../../core/random.js'

const PUFFS = 16

/** Soft rising smoke from every emitter. All motion lives in the vertex shader. */
export function Smoke({ emitters }) {
  const { geometry, material } = useMemo(() => {
    const r = mulberry32(42)
    const n = emitters.length * PUFFS
    const pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4)
    const box = new THREE.Box3()
    emitters.forEach((e, k) => {
      for (let i = 0; i < PUFFS; i++) {
        const j = k * PUFFS + i
        pos.set(e, j * 3)
        rnd.set([i / PUFFS, r(), r(), r()], j * 4)
      }
      box.expandByPoint(new THREE.Vector3(...e))
    })
    box.expandByScalar(10)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4))
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: celestialUniforms.uTime, uNight: celestialUniforms.uNight, uFog: { value: celestialState.fogColor }, uLight: { value: celestialState.lightColor } },
      vertexShader: /* glsl */ `
        attribute vec4 aRnd; uniform float uTime; varying float vA; varying float vT;
        void main(){
          float life = 7.0 + aRnd.y * 3.0;
          float t = fract(uTime / life + aRnd.x);
          vec3 p = position;
          p.y += t * 6.5;
          // drift with a gentle prevailing wind toward +x, plus curl
          p.x += t * t * 3.2 + sin(uTime * 0.7 + aRnd.z * 6.28 + t * 4.0) * 0.35 * t;
          p.z += t * 0.8 + cos(uTime * 0.5 + aRnd.w * 6.28 + t * 3.0) * 0.35 * t;
          vT = t;
          vA = smoothstep(0.0, 0.08, t) * (1.0 - t);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (60.0 + 220.0 * t) * (0.7 + aRnd.w * 0.6) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; uniform vec3 uFog, uLight; varying float vA; varying float vT;
        void main(){
          vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0;
          float a = smoothstep(1.0, 0.2, d) * vA * 0.32;
          if (a < 0.004) discard;
          vec3 col = mix(vec3(0.86, 0.84, 0.86), uFog, 0.35 + vT * 0.4) * mix(vec3(1.0), uLight, 0.25);
          col *= mix(1.0, 0.45, uNight);
          gl_FragColor = vec4(col, a);
        }`,
      transparent: true, depthWrite: false,
    })
    return { geometry: g, material: m }
  }, [emitters])
  if (!emitters.length) return null
  return <points geometry={geometry} material={material} renderOrder={2} />
}

const POOL = 6
const _cam = new THREE.Vector3()

/**
 * A fixed number of point lights assigned each half-second to the warm emitters
 * nearest the camera, so shader cost never grows with the number of lamps.
 * Each emitter: { pos, color, intensity, distance, flicker }.
 */
export function LightPool({ emitters }) {
  const refs = useRef([])
  const state = useRef({ t: 0, assigned: [] })
  const colors = useMemo(() => emitters.map((e) => new THREE.Color(e.color)), [emitters])
  useFrame(({ camera }, dt) => {
    const st = state.current
    st.t -= dt
    if (st.t <= 0) {
      st.t = 0.5
      camera.getWorldPosition(_cam)
      st.assigned = emitters
        .map((e, i) => ({ i, d: (e.pos[0] - _cam.x) ** 2 + (e.pos[2] - _cam.z) ** 2 }))
        .sort((a, b) => a.d - b.d)
        .slice(0, POOL)
        .map((o) => o.i)
    }
    const glow = 0.2 + celestialUniforms.uGlow.value
    const time = celestialUniforms.uTime.value
    for (let k = 0; k < POOL; k++) {
      const l = refs.current[k]
      if (!l) continue
      const i = st.assigned[k]
      if (i === undefined) { l.intensity = 0; continue }
      const e = emitters[i]
      l.position.set(e.pos[0], e.pos[1], e.pos[2])
      l.color.copy(colors[i])
      l.distance = e.distance
      const f = e.flicker ? 0.82 + 0.1 * Math.sin(time * 13 + i) + 0.08 * Math.sin(time * 29 + i * 3) : 1
      l.intensity = e.intensity * glow * f
    }
  })
  return Array.from({ length: POOL }, (_, k) => <pointLight key={k} ref={(r) => (refs.current[k] = r)} intensity={0} decay={1.6} />)
}
