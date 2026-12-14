// The four celestial bodies of Luminara: real spheres with procedural surfaces,
// terminator shading, atmospheric rims, additive halos and (for Auralis) rings.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { celestialUniforms } from './celestialUniforms.js'
import { NOISE3D } from './glsl.js'

export const PLANETS = [
  { name: 'Auralis', az: 38, el: 34, dist: 1150, radius: 96, colorA: '#3fb6b0', colorB: '#8fe0d0', atmo: '#9ff5ff', bands: 14, light: [-0.6, 0.35, 0.7], rings: { inner: 1.45, outer: 2.45, tilt: [1.15, 0.2, 0.35], color: '#bfe3dc' }, halo: '#78e8e0', haloSize: 3.2, seed: 1.7, spin: 0.01 },
  { name: 'Velora', az: -48, el: 52, dist: 1000, radius: 38, colorA: '#a996d6', colorB: '#e6dcf6', atmo: '#d8c8ff', bands: 3, light: [0.5, 0.3, 0.8], halo: '#b9a3ff', haloSize: 3.6, seed: 4.2, spin: 0.004, craters: true },
  { name: 'Solune', az: 128, el: 22, dist: 1100, radius: 30, colorA: '#d9a443', colorB: '#f7e2a6', atmo: '#ffe2a0', bands: 6, light: [-0.4, 0.2, 0.9], halo: '#ffcf7a', haloSize: 4.2, seed: 2.9, spin: 0.008, emissive: 0.35 },
  { name: 'Nymera', az: 212, el: 40, dist: 1250, radius: 62, colorA: '#3a2a58', colorB: '#6d4c8e', atmo: '#9B85BB', bands: 9, light: [0.7, 0.1, 0.6], halo: '#7a5aa8', haloSize: 2.4, seed: 8.1, spin: 0.006, dark: true },
]

const planetVert = /* glsl */ `
  varying vec3 vObjN; varying vec3 vWN; varying vec3 vWPos;
  void main(){ vObjN = normalize(position); vWN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position,1.0); vWPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`
const planetFrag = /* glsl */ `
  uniform vec3 uColorA, uColorB, uAtmo, uLight; uniform float uBands, uSeed, uTime, uSpin, uPlanetVis, uEmissive, uCraters;
  varying vec3 vObjN; varying vec3 vWN; varying vec3 vWPos;
  ${NOISE3D}
  void main(){
    float a = uTime * uSpin;
    vec3 n = vObjN; n = vec3(n.x*cos(a) - n.z*sin(a), n.y, n.x*sin(a) + n.z*cos(a));
    float warp = fbm3(n * 2.5 + uSeed);
    float bands = sin(n.y * uBands + warp * 3.0) * 0.5 + 0.5;
    float detail = fbm3(n * 7.0 + uSeed * 2.0) * 0.5 + 0.5;
    vec3 base = mix(uColorA, uColorB, bands * 0.75 + detail * 0.25);
    if (uCraters > 0.5) { float cr = smoothstep(0.55, 0.75, fbm3(n * 5.0 + 3.0) * 0.5 + 0.5); base *= 1.0 - cr * 0.25; }
    vec3 L = normalize(uLight);
    float ndl = dot(normalize(vWN), L);
    float diff = smoothstep(-0.2, 0.7, ndl);
    vec3 V = normalize(cameraPosition - vWPos);
    float fres = pow(1.0 - max(dot(normalize(vWN), V), 0.0), 2.6);
    vec3 col = base * (0.08 + 1.05 * diff) + base * uEmissive;
    col += uAtmo * fres * (0.25 + 0.9 * smoothstep(-0.4, 0.5, ndl));
    gl_FragColor = vec4(col, uPlanetVis);
  }`
const haloFrag = /* glsl */ `
  uniform vec3 uColor; uniform float uPlanetVis, uInner, uBoost; varying vec2 vUv;
  void main(){ float r = length(vUv - 0.5) * 2.0;
    float a = smoothstep(1.0, uInner, r) ; a = a * a * 0.55 * (0.5 + 0.5 * uPlanetVis) * uBoost;
    gl_FragColor = vec4(uColor * a, a); }`
const ringFrag = /* glsl */ `
  uniform vec3 uColor; uniform float uInner, uOuter, uPlanetVis, uSeed; uniform vec3 uLight; varying vec3 vLocal; varying vec3 vWN;
  ${NOISE3D}
  void main(){
    float r = length(vLocal.xy);
    float t = (r - uInner) / (uOuter - uInner);
    float bands = 0.6 + 0.4 * sin(t * 26.0 + snoise(vec3(t * 6.0, uSeed, 0.0)) * 2.5) * (0.6 + 0.4 * snoise(vec3(t * 40.0, uSeed, 1.0)));
    float gap = smoothstep(0.48, 0.5, t) * smoothstep(0.56, 0.54, t);
    float a = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.85, t) * bands * (1.0 - gap * 0.85) * 0.5;
    float lit = 0.45 + 0.55 * abs(dot(normalize(vWN), normalize(uLight)));
    gl_FragColor = vec4(uColor * lit, a * uPlanetVis);
  }`

function Planet({ p }) {
  const haloRef = useRef()
  const { position, mats } = useMemo(() => {
    const a = THREE.MathUtils.degToRad(p.az), e = THREE.MathUtils.degToRad(p.el)
    const position = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(p.dist)
    const light = new THREE.Vector3(...p.light).normalize()
    const body = new THREE.ShaderMaterial({
      uniforms: { uTime: celestialUniforms.uTime, uPlanetVis: celestialUniforms.uPlanetVis, uColorA: { value: new THREE.Color(p.colorA) }, uColorB: { value: new THREE.Color(p.colorB) }, uAtmo: { value: new THREE.Color(p.atmo) }, uLight: { value: light }, uBands: { value: p.bands }, uSeed: { value: p.seed }, uSpin: { value: p.spin }, uEmissive: { value: p.emissive ?? 0 }, uCraters: { value: p.craters ? 1 : 0 } },
      vertexShader: planetVert, fragmentShader: planetFrag, transparent: true,
    })
    const halo = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(p.halo) }, uPlanetVis: celestialUniforms.uPlanetVis, uInner: { value: 1 / p.haloSize }, uBoost: celestialUniforms.uHaloBoost },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: haloFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    const ring = p.rings && new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(p.rings.color) }, uInner: { value: p.rings.inner * p.radius }, uOuter: { value: p.rings.outer * p.radius }, uPlanetVis: celestialUniforms.uPlanetVis, uSeed: { value: p.seed }, uLight: { value: light } },
      vertexShader: `varying vec3 vLocal; varying vec3 vWN; void main(){ vLocal = position; vWN = normalize(mat3(modelMatrix) * vec3(0.0,0.0,1.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: ringFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    })
    return { position, mats: { body, halo, ring } }
  }, [p])

  useFrame(() => { if (haloRef.current) haloRef.current.lookAt(0, 0, 0) })

  return (
    <group position={position}>
      <mesh ref={haloRef} material={mats.halo} renderOrder={-5}>
        <planeGeometry args={[p.radius * p.haloSize * 2, p.radius * p.haloSize * 2]} />
      </mesh>
      <mesh material={mats.body} renderOrder={-4}>
        <sphereGeometry args={[p.radius, 48, 32]} />
      </mesh>
      {mats.ring && (
        <mesh material={mats.ring} rotation={p.rings.tilt} renderOrder={-3}>
          <ringGeometry args={[p.radius * p.rings.inner, p.radius * p.rings.outer, 128, 1]} />
        </mesh>
      )}
    </group>
  )
}

export default function Planets() {
  return PLANETS.map((p) => <Planet key={p.name} p={p} />)
}
