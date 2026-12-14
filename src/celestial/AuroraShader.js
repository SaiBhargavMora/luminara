// Aurora curtains: custom GLSL. Each layer is a tall ribbon of quads arranged along
// an arc high in the sky. The vertex shader folds the curtain with slow travelling
// waves; the fragment shader builds vertical rays from scrolling noise.
import * as THREE from 'three'
import { celestialUniforms } from './celestialUniforms.js'
import { NOISE2D } from './glsl.js'

export const auroraVertex = /* glsl */ `
  uniform float uTime, uSpeed, uAmplitude, uSeed;
  attribute vec2 auv;
  varying vec2 vUv;
  varying float vFold;
  void main(){
    vUv = auv;
    vec3 p = position;
    float t = uTime * uSpeed;
    // folds: lateral displacement along the arc
    float fold = sin(auv.x * 9.0 + t * 0.6 + uSeed) * 0.6 + sin(auv.x * 23.0 - t * 0.9 + uSeed * 2.0) * 0.25 + sin(auv.x * 3.0 + t * 0.25) * 0.8;
    vec3 radial = normalize(vec3(p.x, 0.0, p.z));
    p += radial * fold * uAmplitude;
    // gentle vertical breathing
    p.y += sin(auv.x * 5.0 + t * 0.4 + uSeed) * uAmplitude * 0.35 * auv.y;
    vFold = fold;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`

export const auroraFragment = /* glsl */ `
  uniform float uTime, uSpeed, uIntensity, uOpacity, uNoiseScale, uSeed, uAurora;
  uniform vec3 uColorA, uColorB, uColorC;
  varying vec2 vUv;
  varying float vFold;
  ${NOISE2D}
  void main(){
    float t = uTime * uSpeed;
    float x = vUv.x * uNoiseScale;
    // vertical rays: high-frequency noise stretched vertically, drifting sideways
    float rays = fbm2(vec2(x * 6.0 + t * 0.05 + uSeed, vUv.y * 0.6 - t * 0.03));
    rays = pow(smoothstep(0.25, 0.85, rays), 1.4);
    float fine = vn2(vec2(x * 38.0 - t * 0.12, uSeed));
    rays = rays * (0.65 + 0.55 * fine);
    // brightness pulses travel along the curtain
    float pulse = 0.65 + 0.35 * sin(vUv.x * 12.0 - t * 0.35 + uSeed) * sin(vUv.x * 5.0 + t * 0.21);
    float bottom = smoothstep(0.0, 0.08, vUv.y);
    float top = pow(1.0 - vUv.y, 1.7);
    float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    vec3 col = mix(uColorA, uColorB, smoothstep(0.05, 0.45, vUv.y));
    col = mix(col, uColorC, smoothstep(0.4, 0.95, vUv.y));
    col += uColorA * smoothstep(0.12, 0.0, vUv.y) * 0.6; // bright lower edge
    float a = bottom * top * ends * (0.25 + rays * 1.6) * pulse * uIntensity * uAurora * uOpacity * 2.2;
    a *= 0.75 + 0.25 * vFold;
    gl_FragColor = vec4(col * a, a);
  }`

export function createAuroraMaterial({ colorA = '#4dffb0', colorB = '#3fd6d0', colorC = '#b07cff', speed = 1, intensity = 1, amplitude = 18, opacity = 0.9, noiseScale = 1, seed = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: celestialUniforms.uTime,
      uAurora: celestialUniforms.uAurora,
      uSpeed: { value: speed },
      uIntensity: { value: intensity },
      uAmplitude: { value: amplitude },
      uOpacity: { value: opacity },
      uNoiseScale: { value: noiseScale },
      uSeed: { value: seed },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uColorC: { value: new THREE.Color(colorC) },
    },
    vertexShader: auroraVertex,
    fragmentShader: auroraFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}

/** Curtain geometry: arc from azimuth a0..a1 at elevation e0 with height eh (degrees), radius R. */
export function createCurtainGeometry({ a0, a1, e0, eh, radius = 900, segments = 220, wobble = 6 }) {
  const pos = [], uv = [], idx = []
  const D = Math.PI / 180
  for (let i = 0; i <= segments; i++) {
    const u = i / segments
    const az = (a0 + (a1 - a0) * u) * D
    const sway = Math.sin(u * Math.PI * 2.3 + a0) * wobble * D
    for (let j = 0; j <= 1; j++) {
      const el = (e0 + Math.sin(u * Math.PI * 1.7) * 3 + j * eh) * D
      const r = radius
      const a = az + sway
      pos.push(Math.sin(a) * Math.cos(el) * r, Math.sin(el) * r, -Math.cos(a) * Math.cos(el) * r)
      uv.push(u, j)
    }
    if (i < segments) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('auv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}
