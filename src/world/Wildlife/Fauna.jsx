// Renders the ground animals (one instanced mesh per species) and the fish.
// The vertex shader poses each instance from two per-instance vec4s:
//   aAnim  = (leg phase, stride amplitude, head pitch, head yaw)
//   aAnim2 = (wing angle, lie 0..1, tail wag, unused)
// so walking, grazing, lying down and flapping cost no skeletons and no extra draws.
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MODELS } from './animalModels.js'
import { fauna, spawnFauna, updateFauna, SPECIES } from './fauna.js'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { mulberry32 } from '../../core/random.js'
import { getHeight, WATER_LEVEL, FOREST_POND_LEVEL } from '../Terrain/heightfield.js'
import { LAKE, POND, FOREST_POND, ISLANDS } from '../Regions/regions.js'

const POSE_GLSL = /* glsl */ `
  attribute float aPart; attribute vec3 aPivot; attribute vec4 aAnim; attribute vec4 aAnim2;
  uniform float uTime, uGait;
  mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
  mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
  mat3 rotZ(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
  mat3 poseRot(){
    int part = int(aPart + 0.5);
    if (part == 1) return rotY(aAnim.w) * rotX(aAnim.z);
    if (part >= 2 && part <= 5) {
      bool front = part <= 3;
      // walk: diagonal pairs; hop (uGait 1): front pair then back pair
      float off = uGait > 0.5 ? (front ? 0.0 : 2.4) : ((part == 2 || part == 5) ? 0.0 : 3.14159);
      float a = sin(aAnim.x + off) * aAnim.y;
      a += aAnim2.y * (front ? 1.45 : -1.35); // fold under the body when lying
      return rotX(a);
    }
    if (part == 6) return rotY(sin(uTime * (4.0 + aAnim2.z * 6.0) + aAnim.x) * 0.3 * aAnim2.z) * rotX(-0.25 * aAnim2.z);
    if (part == 7) return rotZ(-aAnim2.x);
    if (part == 8) return rotZ(aAnim2.x);
    return mat3(1.0);
  }
`

function poseMaterial(gait) {
  const uniforms = { uTime: celestialUniforms.uTime, uGait: { value: gait } }
  const inject = (shader, withNormal) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = POSE_GLSL + shader.vertexShader
    if (withNormal) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'mat3 poseR = poseRot();\nvec3 objectNormal = poseR * vec3(normal);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif')
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', (withNormal ? '' : 'mat3 poseR = poseRot();\n') + 'vec3 transformed = poseR * (position - aPivot) + aPivot;')
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
  m.onBeforeCompile = (s) => inject(s, true)
  m.customProgramCacheKey = () => 'fauna-pose'
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.onBeforeCompile = (s) => inject(s, false)
  depth.customProgramCacheKey = () => 'fauna-pose-depth'
  return { m, depth }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color()

function useSpecies(kind, list) {
  return useMemo(() => {
    if (!list.length) return null
    const geo = MODELS[kind]().clone()
    const n = list.length
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    const anim2 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    anim.setUsage(THREE.DynamicDrawUsage); anim2.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aAnim', anim); geo.setAttribute('aAnim2', anim2)
    const { m, depth } = poseMaterial(SPECIES[kind].gait)
    const mesh = new THREE.InstancedMesh(geo, m, n)
    mesh.customDepthMaterial = depth
    mesh.castShadow = true; mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    list.forEach((a, i) => { _c.setScalar(a.tint); mesh.setColorAt(i, _c) })
    return { mesh, anim, anim2, list }
  }, [kind, list])
}

function Species({ kind, list }) {
  const s = useSpecies(kind, list)
  useEffect(() => () => { s?.mesh.geometry.dispose(); s?.mesh.material.dispose() }, [s])
  useFrame(() => {
    if (!s) return
    const { mesh, anim, anim2 } = s
    s.list.forEach((a, i) => {
      if (a.hidden) { _m.makeScale(0, 0, 0); mesh.setMatrixAt(i, _m); return }
      const lieDrop = a.lie * a.sp.lieDrop
      _p.set(a.x, a.y + a.fy + a.bob - lieDrop, a.z)
      _e.set(a.pitch, a.yaw, 0)
      _q.setFromEuler(_e)
      _s.setScalar(a.scale)
      mesh.setMatrixAt(i, _m.compose(_p, _q, _s))
      anim.setXYZW(i, a.phase, a.amp ?? 0, a.head, a.headYaw)
      anim2.setXYZW(i, a.wing, a.lie, a.tail, 0)
    })
    mesh.instanceMatrix.needsUpdate = true
    anim.needsUpdate = true; anim2.needsUpdate = true
  })
  return s ? <primitive object={s.mesh} /> : null
}

// --- fish: purely in the shader, circling under the surface, now and then leaping
function fishSchools() {
  const rand = mulberry32(99)
  const out = []
  const bodies = [
    { c: LAKE, level: WATER_LEVEL, n: 26 },
    { c: POND, level: WATER_LEVEL, n: 9 },
    { c: FOREST_POND, level: FOREST_POND_LEVEL, n: 5 },
  ]
  for (const { c, level, n } of bodies) {
    let made = 0
    for (let t = 0; t < n * 30 && made < n; t++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * c.radius * 0.75
      const cx = c.x + Math.cos(a) * r, cz = c.z + Math.sin(a) * r
      const orbit = 1.2 + rand() * Math.min(5, c.radius * 0.25)
      // the whole loop must be over water deep enough to swim in
      let ok = true
      for (let k = 0; k < 10 && ok; k++) { const q = (k / 10) * Math.PI * 2; if (getHeight(cx + Math.cos(q) * orbit, cz + Math.sin(q) * orbit) > level - 0.7) ok = false }
      if (ok && ISLANDS.some((i) => Math.hypot(cx - i.x, cz - i.z) < i.radius + orbit + 1)) ok = false
      if (!ok) continue
      const depth = Math.min(0.9, (level - getHeight(cx, cz)) * 0.35) * (0.5 + rand() * 0.5) + 0.25
      out.push({ cx, cz, orbit, y: level - depth, speed: (0.35 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1), phase: rand() * 100, size: 0.8 + rand() * 0.7, level })
      made++
    }
  }
  return out
}

function Fish() {
  const d = useMemo(() => {
    const list = fishSchools()
    const geo = MODELS.fish()
    const n = list.length
    const a1 = new Float32Array(n * 4), a2 = new Float32Array(n * 4)
    list.forEach((f, i) => { a1.set([f.cx, f.y, f.cz, f.orbit], i * 4); a2.set([f.speed, f.phase, f.size, f.level], i * 4) })
    geo.setAttribute('aFish', new THREE.InstancedBufferAttribute(a1, 4))
    geo.setAttribute('aFish2', new THREE.InstancedBufferAttribute(a2, 4))
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 })
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = celestialUniforms.uTime
      s.vertexShader = /* glsl */ `
        attribute float aPart; attribute vec4 aFish, aFish2; uniform float uTime;
        vec3 fishPose(vec3 p, out mat3 R){
          float t = uTime * aFish2.x / max(aFish.w, 0.5) + aFish2.y;
          // wobbling circle so loops don't look mechanical
          float r = aFish.w * (1.0 + 0.25 * sin(t * 0.37 + aFish2.y));
          vec3 c = vec3(aFish.x + cos(t) * r, aFish.y + sin(t * 0.8) * 0.12, aFish.z + sin(t) * r);
          float yaw = atan(-sin(t) * sign(aFish2.x), cos(t) * sign(aFish2.x));
          // leap: once every ~40 s for each fish, a 1.1 s arc out of the water
          float cyc = mod(uTime + aFish2.y * 7.0, 40.0 + mod(aFish2.y, 17.0));
          float pitch = 0.0;
          if (cyc < 1.1) { float k = cyc / 1.1; c.y = mix(aFish.y, aFish2.w + 0.75 * aFish2.z, sin(k * 3.14159)); pitch = (0.5 - k) * 2.2; }
          float wig = sin(uTime * 9.0 + aFish2.y) * (aPart > 5.5 ? 0.5 : 0.12) * (p.z < 0.0 ? 1.0 : 0.2);
          float cy = cos(yaw + wig), sy = sin(yaw + wig), cp = cos(pitch), spp = sin(pitch);
          mat3 Ry = mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy);
          mat3 Rx = mat3(1.,0.,0., 0.,cp,spp, 0.,-spp,cp);
          R = Ry * Rx;
          return c + R * (p * aFish2.z * 1.6);
        }
      ` + s.vertexShader
        .replace('#include <beginnormal_vertex>', 'mat3 fishR; vec3 fishP = fishPose(position, fishR);\nvec3 objectNormal = fishR * normal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = fishP;')
    }
    m.customProgramCacheKey = () => 'fish'
    const mesh = new THREE.InstancedMesh(geo, m, n)
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, _m.identity())
    mesh.frustumCulled = false
    return mesh
  }, [])
  return <primitive object={d} />
}

export default function Fauna() {
  const groups = useMemo(() => {
    spawnFauna()
    const by = {}
    for (const a of fauna) (by[a.kind] ??= []).push(a)
    return by
  }, [])
  useFrame((state, dt) => updateFauna(dt, state.clock.elapsedTime))
  return (
    <group>
      {Object.entries(groups).map(([kind, list]) => <Species key={kind} kind={kind} list={list} />)}
      <Fish />
    </group>
  )
}
