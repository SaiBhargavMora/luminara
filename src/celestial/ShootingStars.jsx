// Pooled shooting stars. A handful of ribbon meshes are recycled; nothing is
// allocated while they fly. The event system can raise the rate (meteor showers).
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { celestialUniforms } from './celestialUniforms.js'
import { celestialEvents } from '../systems/EventSystem.js'

const POOL = 8
const R = 1200

function ribbon() {
  const g = new THREE.BufferGeometry()
  const along = [], side = [], idx = []
  const N = 16
  for (let i = 0; i <= N; i++) { along.push(i / N, i / N); side.push(-1, 1); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(along.length * 3).fill(0), 3))
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1))
  g.setIndex(idx)
  return g
}

const vert = /* glsl */ `
  attribute float along; attribute float side;
  uniform vec3 uStart, uDir; uniform float uProgress, uLen, uWidth;
  varying float vAlong; varying float vSide;
  void main(){
    vec3 head = uStart + uDir * uProgress;
    vec3 p = head - uDir * uLen * (1.0 - along);
    vec3 s = normalize(cross(uDir, normalize(p)));
    p += s * side * uWidth * (0.2 + along);
    vAlong = along; vSide = side;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`
const frag = /* glsl */ `
  uniform float uAlpha; varying float vAlong; varying float vSide;
  void main(){
    float a = pow(vAlong, 2.2) * (1.0 - abs(vSide) * 0.0) * uAlpha;
    vec3 col = mix(vec3(0.6, 0.75, 1.0), vec3(1.0, 0.95, 0.82), vAlong);
    gl_FragColor = vec4(col * a * 2.0, a);
  }`

export default function ShootingStars() {
  const meshes = useRef([])
  const pool = useMemo(() => Array.from({ length: POOL }, () => ({
    active: false, t: 0, life: 1, speed: 600,
    material: new THREE.ShaderMaterial({
      uniforms: { uStart: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uProgress: { value: 0 }, uLen: { value: 120 }, uWidth: { value: 1.6 }, uAlpha: { value: 0 } },
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }),
    geometry: ribbon(),
  })), [])
  const timer = useRef(4)

  useFrame((_, dt) => {
    const vis = celestialUniforms.uStarVis.value
    const rate = (0.05 + vis * 0.07) * celestialEvents.meteorRateMultiplier // per second
    timer.current -= dt
    if (timer.current <= 0) {
      timer.current = -Math.log(1 - Math.random()) / rate
      const s = pool.find((x) => !x.active)
      if (s && vis > 0.05) {
        const az = Math.random() * Math.PI * 2, el = THREE.MathUtils.degToRad(25 + Math.random() * 45)
        const start = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(R)
        const tangent = new THREE.Vector3(Math.random() - 0.5, -0.35 - Math.random() * 0.5, Math.random() - 0.5)
        tangent.addScaledVector(start.clone().normalize(), -tangent.dot(start.clone().normalize())).normalize()
        s.material.uniforms.uStart.value.copy(start)
        s.material.uniforms.uDir.value.copy(tangent)
        s.material.uniforms.uLen.value = 90 + Math.random() * 120
        s.speed = 450 + Math.random() * 350
        s.life = 0.7 + Math.random() * 0.8
        s.t = 0; s.active = true
        celestialEvents.emit('shootingStar')
      }
    }
    pool.forEach((s, i) => {
      const m = meshes.current[i]
      if (!m) return
      if (!s.active) { m.visible = false; return }
      s.t += dt
      const k = s.t / s.life
      if (k >= 1) { s.active = false; m.visible = false; return }
      m.visible = true
      s.material.uniforms.uProgress.value = s.t * s.speed
      s.material.uniforms.uAlpha.value = Math.sin(Math.PI * k) * Math.max(0.35, vis)
    })
  })

  return pool.map((s, i) => <mesh key={i} ref={(r) => (meshes.current[i] = r)} geometry={s.geometry} material={s.material} visible={false} frustumCulled={false} renderOrder={-5} />)
}
