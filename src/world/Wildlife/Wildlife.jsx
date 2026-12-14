// Ambient wildlife: butterflies and dragonflies by day, fireflies at night, and
// flocks of birds wheeling overhead. Every creature moves in the vertex shader
// around a fixed anchor, so the whole layer costs a few draw calls and no CPU.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { mulberry32 } from '../../core/random.js'
import { getHeight, sampleBiome, WATER_LEVEL, STREAM_CURVES, FOREST_POND_LEVEL } from '../Terrain/heightfield.js'
import { HEART_TREE, LAKE, FOREST_POND, RIVER } from '../Regions/regions.js'
import { SITES } from '../Regions/settlements.js'

const rand = mulberry32(777)
const _b = {}

/** Scatter anchors where a biome score is high (rejection sampling over the playable area). */
function anchors(count, score, { tries = 4000, lift = 0.6 } = {}) {
  const out = []
  for (let i = 0; i < tries && out.length < count; i++) {
    const x = (rand() - 0.5) * 380, z = (rand() - 0.5) * 380
    const h = getHeight(x, z)
    const b = sampleBiome(x, z, h, _b)
    b.x = x; b.z = z
    if (rand() < score(b)) out.push([x, Math.max(h, WATER_LEVEL) + lift, z])
  }
  return out
}

const fliers = /* glsl */ `
  attribute vec3 aAnchor; attribute vec4 aRnd; attribute float aWing;
  uniform float uTime, uNight, uRange, uSpeed, uFlap, uDay;
  varying vec2 vUv; varying float vA; varying vec3 vCol;
  uniform vec3 uColA, uColB, uColC;
  void main(){
    float t = uTime * uSpeed * (0.7 + aRnd.x * 0.6) + aRnd.y * 100.0;
    // lazy figure-of-eight wander with sudden darts
    vec3 off = vec3(sin(t * 0.7) * cos(t * 0.31 + aRnd.z * 6.0), 0.0, sin(t * 0.53 + aRnd.w * 6.0) * cos(t * 0.23));
    off.xz *= uRange;
    off.y = sin(t * 1.3 + aRnd.z * 9.0) * 0.45 + sin(t * 3.1) * 0.12;
    vec3 vel = vec3(cos(t * 0.7) * 0.7 * cos(t * 0.31) , 0.0, cos(t * 0.53) * 0.53 * cos(t * 0.23));
    float yaw = atan(vel.x, vel.z);
    // wing: rotate around the body axis
    float flap = sin(uTime * uFlap * (0.8 + aRnd.w * 0.4) + aRnd.x * 20.0) * 1.1;
    vec3 p = position;
    float ang = aWing * (0.25 + flap * 0.55);
    p = vec3(p.x * cos(ang), abs(p.x) * sin(ang) + p.y, p.z);
    float cy = cos(yaw), sy = sin(yaw);
    p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
    vec3 wp = aAnchor + off + p * (0.8 + aRnd.z * 0.5);
    vUv = uv;
    float pick = fract(aRnd.w * 7.13);
    vCol = pick < 0.4 ? uColA : pick < 0.75 ? uColB : uColC;
    vA = uDay > 0.5 ? (1.0 - uNight) : uNight;
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mv;
  }`

function flierGeometry(list, wingShape) {
  // one butterfly = two wing quads sharing a hinge along the body (z axis)
  const per = 8
  const pos = new Float32Array(list.length * per * 3), uv = new Float32Array(list.length * per * 2)
  const anc = new Float32Array(list.length * per * 3), rnd = new Float32Array(list.length * per * 4), wing = new Float32Array(list.length * per)
  const idx = []
  const [w, l] = wingShape
  list.forEach((a, k) => {
    const r = [rand(), rand(), rand(), rand()]
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1
      const quad = [[0, 0, -l], [side * w, 0, -l * 0.8], [side * w, 0, l * 0.9], [0, 0, l]]
      quad.forEach((q, i) => {
        const v = k * per + s * 4 + i
        pos.set(q, v * 3); uv.set([i === 0 || i === 3 ? 0 : 1, i < 2 ? 0 : 1], v * 2)
        anc.set(a, v * 3); rnd.set(r, v * 4); wing[v] = side
      })
      const o = k * per + s * 4
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('aAnchor', new THREE.BufferAttribute(anc, 3))
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4))
  g.setAttribute('aWing', new THREE.BufferAttribute(wing, 1))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400)
  return g
}

function flierMaterial({ range, speed, flap, colors, day = true, glow = 0 }) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: celestialUniforms.uTime, uNight: celestialUniforms.uNight, uRange: { value: range }, uSpeed: { value: speed }, uFlap: { value: flap }, uDay: { value: day ? 1 : 0 },
      uColA: { value: new THREE.Color(colors[0]) }, uColB: { value: new THREE.Color(colors[1]) }, uColC: { value: new THREE.Color(colors[2]) }, uGlowAmt: { value: glow } },
    vertexShader: fliers,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vA; varying vec3 vCol; uniform float uGlowAmt;
      void main(){
        // rounded wing silhouette with a darker edge and a pale spot
        vec2 c = vUv - vec2(0.0, 0.5);
        float shape = 1.0 - smoothstep(0.85, 1.0, length(vec2(c.x * 1.05, c.y * 1.5)));
        if (shape < 0.5 || vA < 0.05) discard;
        float rim = smoothstep(0.55, 0.85, length(vec2(c.x, c.y * 1.4)));
        vec3 col = mix(vCol, vCol * 0.25, rim);
        col += vec3(1.0) * smoothstep(0.12, 0.0, length(c - vec2(0.55, 0.1))) * 0.6;
        gl_FragColor = vec4(col * (1.0 + uGlowAmt), 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
  })
}

function fireflies(list) {
  const per = 6, n = list.length * per
  const pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4)
  list.forEach((a, k) => { for (let i = 0; i < per; i++) { pos.set([a[0] + (rand() - 0.5) * 6, a[1] + rand() * 1.6, a[2] + (rand() - 0.5) * 6], (k * per + i) * 3); rnd.set([rand(), rand(), rand(), rand()], (k * per + i) * 4) } })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400)
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: celestialUniforms.uTime, uNight: celestialUniforms.uNight },
    vertexShader: /* glsl */ `
      attribute vec4 aRnd; uniform float uTime, uNight; varying float vA; varying float vHue;
      void main(){
        float t = uTime * (0.25 + aRnd.x * 0.3) + aRnd.y * 40.0;
        vec3 p = position + vec3(sin(t) * 1.3 + sin(t * 2.3) * 0.3, sin(t * 0.8 + aRnd.z * 6.0) * 0.6, cos(t * 0.9) * 1.3);
        float blink = smoothstep(0.35, 1.0, sin(uTime * (1.2 + aRnd.w * 1.6) + aRnd.z * 30.0));
        vA = blink * smoothstep(0.15, 0.7, uNight);
        vHue = aRnd.w;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = max(2.5, 70.0 * (0.6 + aRnd.z * 0.6) / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying float vHue;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); a = a * a * vA;
        if (a < 0.02) discard;
        vec3 c = vHue < 0.7 ? vec3(0.95, 1.0, 0.55) : vec3(0.7, 1.0, 0.9);
        gl_FragColor = vec4(c * a * 3.0, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  return { g, m }
}

function birds() {
  // flocks circling over open country and water, high enough to read against the sky
  const flocks = [[60, 60, 34, 26], [86, -100, 30, 40], [-30, 120, 26, 22], [-100, -20, 40, 30], [10, 10, 30, 30]]
  const per = 9
  const list = []
  flocks.forEach(([x, z, h, r], f) => { for (let i = 0; i < per; i++) list.push({ c: [x, getHeight(x, z) + h, z], r, f, i }) })
  const vpb = 6
  const pos = new Float32Array(list.length * vpb * 3), anc = new Float32Array(list.length * vpb * 4), wing = new Float32Array(list.length * vpb)
  const idx = []
  list.forEach((b, k) => {
    // body point, wing tip, wing elbow per side (a simple gull-like V)
    const verts = [[0, 0, 0.35], [0, 0, -0.3], [-1.1, 0, -0.1], [1.1, 0, -0.1], [-0.5, 0, 0.1], [0.5, 0, 0.1]]
    verts.forEach((v, i) => { const o = k * vpb + i; pos.set(v, o * 3); anc.set([b.c[0], b.c[1], b.c[2], b.r], o * 4); wing[o] = i >= 2 ? (i % 2 === 0 ? -1 : 1) * (i < 4 ? 1 : 0.5) : 0 })
    const o = k * vpb
    idx.push(o, o + 4, o + 1, o + 4, o + 2, o + 1, o, o + 1, o + 5, o + 5, o + 1, o + 3)
  })
  const phase = new Float32Array(list.length * vpb)
  list.forEach((b, k) => { for (let i = 0; i < vpb; i++) phase[k * vpb + i] = b.i * 0.11 + b.f * 1.7 })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aCenter', new THREE.BufferAttribute(anc, 4))
  g.setAttribute('aWing', new THREE.BufferAttribute(wing, 1))
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500)
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: celestialUniforms.uTime, uNight: celestialUniforms.uNight, uHorizon: celestialUniforms.uHorizon },
    vertexShader: /* glsl */ `
      attribute vec4 aCenter; attribute float aWing, aPhase; uniform float uTime;
      void main(){
        float t = uTime * 0.12 + aPhase * 0.9;
        float idx = fract(aPhase * 9.09);
        float r = aCenter.w * (0.75 + 0.35 * sin(aPhase * 13.0));
        vec3 c = aCenter.xyz + vec3(cos(t) * r, sin(t * 2.0 + aPhase * 5.0) * 2.5, sin(t) * r * 0.75);
        float yaw = atan(-sin(t), cos(t) * 0.75);
        float flap = sin(uTime * 7.0 + aPhase * 30.0) * 0.6;
        vec3 p = position;
        p.y += abs(aWing) * flap * 1.1;
        float cy = cos(yaw), sy = sin(yaw);
        p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy) * 1.1;
        gl_Position = projectionMatrix * viewMatrix * vec4(c + p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      void main(){ gl_FragColor = vec4(mix(vec3(0.16, 0.15, 0.2), vec3(0.05, 0.05, 0.09), uNight), 1.0); }`,
    side: THREE.DoubleSide,
  })
  return { g, m }
}

export default function Wildlife() {
  const d = useMemo(() => {
    const garden = SITES.find((s) => s.kind === 'garden')
    const meadow = anchors(170, (b) => (b.hills * 0.5 + b.village * 0.35 + b.heart * 0.6) * (1 - b.woods) * (b.patch > -0.1 ? 1 : 0.3) * (b.path > 3 ? 1 : 0.2))
    for (let i = 0; i < 10; i++) meadow.push([garden.x + (rand() - 0.5) * 6, getHeight(garden.x, garden.z) + 0.8, garden.z + (rand() - 0.5) * 6])
    const butterflies = { g: flierGeometry(meadow, [0.16, 0.13]), m: flierMaterial({ range: 2.6, speed: 0.55, flap: 16, colors: ['#E5C991', '#9B85BB', '#f0a7c0'] }) }
    const waterside = anchors(60, (b) => (b.river < RIVER.width + 4 ? 0.8 : 0) + (b.lakeShore > 0.6 ? 0.25 : 0), { lift: 0.9 })
    for (const sc of STREAM_CURVES) for (let i = 0; i < sc.curve.length; i += 4) waterside.push([sc.curve[i][0], sc.surface[i] + 0.8, sc.curve[i][1]])
    const dragonflies = { g: flierGeometry(waterside, [0.24, 0.06]), m: flierMaterial({ range: 3.5, speed: 1.1, flap: 40, colors: ['#7fd8e8', '#8ff0b8', '#b79cff'] }) }
    const glow = anchors(220, (b) => b.woods * 0.5 + b.heart * 0.9 + (b.river < RIVER.width + 8 ? 0.35 : 0) + b.village * 0.12 + b.ruins * 0.2, { lift: 0.4 })
    glow.push([FOREST_POND.x, FOREST_POND_LEVEL + 0.5, FOREST_POND.z], [HEART_TREE.x, getHeight(HEART_TREE.x, HEART_TREE.z) + 1, HEART_TREE.z], [LAKE.x - LAKE.radius, 0.6, LAKE.z])
    const ff = fireflies(glow)
    const bd = birds()
    return { butterflies, dragonflies, ff, bd }
  }, [])
  return (
    <group>
      <mesh geometry={d.butterflies.g} material={d.butterflies.m} frustumCulled={false} />
      <mesh geometry={d.dragonflies.g} material={d.dragonflies.m} frustumCulled={false} />
      <points geometry={d.ff.g} material={d.ff.m} frustumCulled={false} />
      <mesh geometry={d.bd.g} material={d.bd.m} frustumCulled={false} />
    </group>
  )
}
