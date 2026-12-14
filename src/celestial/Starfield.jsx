// Layered starfield (single GPU point cloud) + constellations (single line set).
// Twinkle, colour and horizon fading all happen in the shader.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from './celestialUniforms.js'
import { mulberry32 } from '../core/random.js'
import { useWorldStore } from '../store/worldStore.js'

const R = 1300
const BAND = new THREE.Vector3(0.35, 0.55, 0.76).normalize()
const STAR_COLORS = ['#ffffff', '#dfe8ff', '#cfe0ff', '#fff1d6', '#E5C991', '#f6d2e4', '#c9f4ff']

// Lore constellations: points in degrees on the tangent plane around a centre direction.
export const CONSTELLATIONS = [
  { name: 'The Wanderer', az: 20, el: 62, pts: [[0, 0], [2, 5], [4, 9], [1, 12], [6, 11], [7, 5], [10, 2]], lines: [[0, 1], [1, 2], [2, 3], [2, 4], [1, 5], [5, 6]] },
  { name: 'The Heart Tree', az: 150, el: 48, pts: [[0, 0], [0, 4], [0, 8], [-4, 11], [4, 11], [-2, 13], [2, 13], [-3, 1], [3, 1]], lines: [[0, 1], [1, 2], [2, 3], [2, 4], [3, 5], [4, 6], [0, 7], [0, 8]] },
  { name: 'The Lantern', az: 260, el: 40, pts: [[0, 0], [3, 0], [3, 4], [0, 4], [1.5, 6.5], [1.5, 8]], lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [2, 4], [4, 5]] },
  { name: 'The Leaping Hare', az: 300, el: 66, pts: [[0, 0], [3, 2], [6, 2], [8, 5], [9, 8], [7, 9], [2, -2]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [0, 6]] },
  { name: 'Crown of Velora', az: 80, el: 35, pts: [[0, 0], [2, 3], [4, 0.5], [6, 3.5], [8, 0], [4, -2]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 4]] },
]

function dirFromAzEl(az, el) {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el)
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))
}

function constellationPoints() {
  const stars = [], segs = []
  for (const c of CONSTELLATIONS) {
    const C = dirFromAzEl(c.az, c.el)
    const T = new THREE.Vector3(0, 1, 0).cross(C).normalize()
    const B = C.clone().cross(T).normalize()
    const pts = c.pts.map(([x, y]) => C.clone().addScaledVector(T, THREE.MathUtils.degToRad(x)).addScaledVector(B, THREE.MathUtils.degToRad(y)).normalize().multiplyScalar(R * 0.98))
    pts.forEach((p) => stars.push(p))
    for (const [a, b] of c.lines) segs.push(pts[a], pts[b])
  }
  return { stars, segs }
}

const vert = /* glsl */ `
  attribute float aSize; attribute vec3 aColor; attribute vec2 aTwinkle;
  uniform float uTime, uStarVis, uPixelRatio;
  varying vec3 vColor; varying float vAlpha; varying float vSize;
  void main(){
    vec3 wdir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
    float tw = 0.75 + 0.25 * sin(uTime * aTwinkle.y + aTwinkle.x) * sin(uTime * aTwinkle.y * 0.37 + aTwinkle.x * 2.0);
    float horizon = smoothstep(-0.02, 0.12, wdir.y);
    vColor = aColor;
    // faint stars hide in daylight first; bright ones linger
    float vis = clamp(uStarVis * 1.15 - (1.0 - smoothstep(1.5, 4.0, aSize)) * (1.0 - uStarVis) * 0.9, 0.0, 1.0);
    vAlpha = tw * horizon * max(vis, step(3.2, aSize) * 0.35);
    vSize = aSize;
    gl_PointSize = aSize * uPixelRatio * (0.85 + 0.3 * tw);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const frag = /* glsl */ `
  varying vec3 vColor; varying float vAlpha; varying float vSize;
  void main(){
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    float core = smoothstep(1.0, 0.0, r);
    core *= core;
    float spikes = 0.0;
    if (vSize > 3.0) spikes = (max(0.0, 1.0 - abs(p.x) * 14.0) + max(0.0, 1.0 - abs(p.y) * 14.0)) * (1.0 - r) * 0.8;
    float a = (core + spikes) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a * 1.4, a);
  }`

export function Stars() {
  const count = useWorldStore((s) => s.qualitySettings().starCount)
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(99)
    const pos = [], size = [], col = [], tw = []
    const c = new THREE.Color()
    const v = new THREE.Vector3()
    const push = (p, s, colorHex) => {
      pos.push(p.x, p.y, p.z); size.push(s)
      c.set(colorHex); col.push(c.r, c.g, c.b)
      tw.push(rand() * 100, 0.6 + rand() * 2.2)
    }
    while (size.length < count) {
      v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1)
      const l = v.length(); if (l > 1 || l < 0.01) continue
      v.divideScalar(l)
      const band = Math.exp(-Math.pow(v.dot(BAND), 2) * 9)
      if (rand() > 0.3 + 0.7 * band) continue
      const r = rand()
      const s = r < 0.8 ? 0.9 + rand() * 1.1 : r < 0.97 ? 2 + rand() * 1.4 : 3.2 + rand() * 2.2
      push(v.multiplyScalar(R), s, STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)])
    }
    for (const p of constellationPoints().stars) push(p, 4.2 + rand() * 1.2, rand() < 0.5 ? '#fff4dc' : '#E5C991')
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('aTwinkle', new THREE.Float32BufferAttribute(tw, 2))
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: celestialUniforms.uTime, uStarVis: celestialUniforms.uStarVis, uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    return { geometry: g, material: m }
  }, [count])
  return <points geometry={geometry} material={material} renderOrder={-7} frustumCulled={false} />
}

export function Constellations() {
  const { geometry, material } = useMemo(() => {
    const { segs } = constellationPoints()
    const g = new THREE.BufferGeometry().setFromPoints(segs)
    const m = new THREE.ShaderMaterial({
      uniforms: { uStarVis: celestialUniforms.uStarVis, uTime: celestialUniforms.uTime, uConstellation: celestialUniforms.uConstellation ?? { value: 1 } },
      vertexShader: `varying float vH; void main(){ vH = normalize((modelMatrix*vec4(position,0.0)).xyz).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform float uStarVis, uTime, uConstellation; varying float vH;
        void main(){ float a = 0.16 * smoothstep(0.5, 1.0, uStarVis) * smoothstep(0.0, 0.15, vH) * (0.8 + 0.2*sin(uTime*0.3)) * uConstellation;
          gl_FragColor = vec4(vec3(0.9, 0.79, 0.57) * a, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    return { geometry: g, material: m }
  }, [])
  return <lineSegments geometry={geometry} material={material} renderOrder={-7} frustumCulled={false} />
}
