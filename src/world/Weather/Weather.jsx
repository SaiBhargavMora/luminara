// What the weather looks like: a moving cloud deck, rain streaks and splashes,
// snowflakes, and lightning bolts. Reads runtime.weather (see WeatherSystem.js)
// and drives the shared material uniforms for wet and snowy surfaces and wind.
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { runtime } from '../../core/runtime.js'
import { celestialState as S, celestialUniforms } from '../../celestial/celestialUniforms.js'
import { surfaceUniforms, windUniforms, seasonUniforms } from '../../environment/materials.js'
import { SEASONS, SEASON_DAYS } from '../../systems/WeatherSystem.js'
import { daylight } from '../../core/gameTime.js'
import { getHeight, WATER_LEVEL } from '../Terrain/heightfield.js'
import { useWorldStore } from '../../store/worldStore.js'
import { mulberry32 } from '../../core/random.js'
import { obstacleColliders, onObstaclesChanged } from '../../npc/navgraph.js'

// --- shelter map: the highest solid top (roof, porch, stall) per 0.5 m cell over the
// village, so rain and splashes stop at roofs instead of falling into rooms and porches
const OCC = { x0: -90, z0: -20, size: 200, res: 0.5 }
const OCC_N = OCC.size / OCC.res
const occData = new Float32Array(OCC_N * OCC_N).fill(-1000)
const occTexture = new THREE.DataTexture(occData, OCC_N, OCC_N, THREE.RedFormat, THREE.FloatType)
occTexture.magFilter = occTexture.minFilter = THREE.NearestFilter
function rebuildShelter() {
  occData.fill(-1000)
  for (const c of obstacleColliders()) {
    if (c.rx || c.rz) continue
    let top, r
    if (c.type === 'box') { top = c.y + c.hy; r = Math.hypot(c.hx, c.hz) } else { if (c.radius < 0.45) continue; top = c.y + c.halfHeight; r = c.radius }
    const ry = c.ry ?? 0, cs = Math.cos(ry), sn = Math.sin(ry)
    const i0 = Math.max(0, Math.floor((c.x - r - OCC.x0) / OCC.res)), i1 = Math.min(OCC_N - 1, Math.ceil((c.x + r - OCC.x0) / OCC.res))
    const j0 = Math.max(0, Math.floor((c.z - r - OCC.z0) / OCC.res)), j1 = Math.min(OCC_N - 1, Math.ceil((c.z + r - OCC.z0) / OCC.res))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = OCC.x0 + (i + 0.5) * OCC.res, z = OCC.z0 + (j + 0.5) * OCC.res
      const dx = x - c.x, dz = z - c.z
      let inside
      if (c.type === 'box') { const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; inside = Math.abs(lx) < c.hx + 0.35 && Math.abs(lz) < c.hz + 0.35 } else inside = dx * dx + dz * dz < c.radius * c.radius
      if (inside && top > occData[j * OCC_N + i]) occData[j * OCC_N + i] = top
    }
  }
  occTexture.needsUpdate = true
}
onObstaclesChanged(rebuildShelter)
rebuildShelter()
/** Height of the shelter over a point (-1000 where open sky). */
export function shelterAt(x, z) {
  const i = Math.floor((x - OCC.x0) / OCC.res), j = Math.floor((z - OCC.z0) / OCC.res)
  if (i < 0 || j < 0 || i >= OCC_N || j >= OCC_N) return -1000
  return occData[j * OCC_N + i]
}

export const weatherUniforms = {
  uRain: { value: 0 }, uSnowFall: { value: 0 }, uCloud: { value: 0 }, uWindVec: { value: new THREE.Vector2(0.8, 0.6) },
  uOcc: { value: occTexture }, uOccBox: { value: new THREE.Vector3(OCC.x0, OCC.z0, OCC.size) },
  uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uFlash: { value: 0 }, uCamPos: { value: new THREE.Vector3() },
}

// --- cloud deck: a wide plane high above the player with drifting fbm clouds
function Clouds() {
  const mesh = useMemo(() => {
    const g = new THREE.PlaneGeometry(2400, 2400, 1, 1).rotateX(Math.PI / 2)
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: celestialUniforms.uTime, ...weatherUniforms },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vW;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uCloud, uFlash; uniform vec2 uWindVec; uniform vec3 uCloudLit, uCloudDark, uCamPos;
        varying vec3 vW;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += n(p) * a; p = p * 2.02 + 3.1; a *= 0.5; } return s; }
        void main(){
          vec2 p = vW.xz * 0.004 + uWindVec * uTime * 0.004;
          float base = fbm(p);
          float detail = fbm(p * 3.1 - uWindVec * uTime * 0.006);
          float cover = mix(0.72, 0.18, uCloud);
          float d = smoothstep(cover, cover + 0.22, base * 0.8 + detail * 0.32);
          d = max(d, smoothstep(0.55, 1.0, uCloud) * 0.85); // overcast fills the gaps
          // thicker cloud is darker underneath
          float thick = smoothstep(0.3, 1.0, base + detail * 0.3) * uCloud;
          vec3 col = mix(uCloudLit, uCloudDark, thick * 0.85);
          col += vec3(0.75, 0.78, 0.95) * uFlash * (0.4 + thick);
          float far = length(vW.xz - uCamPos.xz);
          float alpha = d * smoothstep(1150.0, 650.0, far) * smoothstep(0.02, 0.25, uCloud + 0.08);
          gl_FragColor = vec4(col, alpha * 0.96);
        }`,
    })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    return mesh
  }, [])
  useFrame(() => { const p = runtime.player.position; mesh.position.set(p.x, 150, p.z) })
  return <primitive object={mesh} />
}

// --- falling particles: rain streaks or snowflakes wrapped in a box around the camera
function Precip({ snow = false, count }) {
  const mesh = useMemo(() => {
    const rand = mulberry32(snow ? 31 : 17)
    const per = 4, pos = new Float32Array(count * per * 3), seed = new Float32Array(count * per * 4), corner = new Float32Array(count * per * 2)
    const idx = []
    for (let i = 0; i < count; i++) {
      const s = [rand(), rand(), rand(), rand()]
      for (let k = 0; k < per; k++) {
        seed.set(s, (i * per + k) * 4)
        corner.set([k & 1 ? 0.5 : -0.5, k & 2 ? 1 : 0], (i * per + k) * 2)
      }
      const o = i * per
      idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
    g.setIndex(idx)
    const BOX = snow ? 'vec3(36.0, 22.0, 36.0)' : 'vec3(30.0, 18.0, 30.0)'
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: celestialUniforms.uTime, ...weatherUniforms, uLight: { value: new THREE.Color() } },
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute vec2 aCorner;
        uniform float uTime, uRain, uSnowFall; uniform vec2 uWindVec; uniform vec3 uCamPos;
        uniform sampler2D uOcc; uniform vec3 uOccBox;
        varying float vA; varying vec2 vC;
        void main(){
          vec3 box = ${BOX};
          float amount = ${snow ? 'uSnowFall' : 'uRain'};
          float speed = ${snow ? '1.3 + aSeed.w * 0.8' : '17.0 + aSeed.w * 6.0'};
          vec3 drift = vec3(uWindVec.x, 0.0, uWindVec.y) * ${snow ? '1.6' : '3.5'};
          vec3 p = vec3(aSeed.x, aSeed.y, aSeed.z) * box;
          p -= vec3(0.0, uTime * speed, 0.0) - drift * uTime;
          ${snow ? 'p.x += sin(uTime * 0.9 + aSeed.w * 20.0) * 0.6; p.z += cos(uTime * 0.7 + aSeed.x * 20.0) * 0.6;' : ''}
          // wrap the particle into the box around the camera
          p = mod(p - uCamPos + box * 0.5, box) + uCamPos - box * 0.5;
          float dist = length(p - uCamPos);
          // only a share of the particles show in light rain
          float on = step(aSeed.w, amount * 1.05);
          // sheltered: under a roof, porch or stall canopy
          vec2 ouv = (p.xz - uOccBox.xy) / uOccBox.z;
          if (ouv.x > 0.0 && ouv.y > 0.0 && ouv.x < 1.0 && ouv.y < 1.0 && p.y < texture2D(uOcc, ouv).r) on = 0.0;
          vec3 fall = normalize(vec3(-drift.x / speed, -1.0, -drift.z / speed));
          vec3 toCam = normalize(uCamPos - p);
          vec3 side = normalize(cross(fall, toCam));
          ${snow
            ? 'vec3 up = normalize(cross(toCam, side)); float s = 0.035 + aSeed.x * 0.03; vec3 wp = p + side * aCorner.x * s * 2.0 + up * (aCorner.y - 0.5) * s * 2.0;'
            : 'float len = 0.55 + aSeed.y * 0.35; vec3 wp = p + side * aCorner.x * (0.012 + dist * 0.0022) - fall * aCorner.y * len;'}
                    vA = on * smoothstep(${snow ? '18.0' : '15.0'}, 3.0, dist) * smoothstep(0.3, 1.2, dist);
          vC = aCorner;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; uniform float uFlash; varying float vA; varying vec2 vC;
        void main(){
          ${snow
            ? 'float r = length(vec2(vC.x, vC.y - 0.5)) * 2.0; float a = smoothstep(1.0, 0.3, r) * vA * 0.9; vec3 c = mix(uLight, vec3(1.0), 0.5);'
            : 'float a = vA * 0.45 * (1.0 - abs(vC.x) * 1.4) * smoothstep(0.0, 0.35, vC.y) * smoothstep(1.0, 0.7, vC.y); vec3 c = uLight * 1.25;'}
          c += uFlash * 0.6;
          if (a < 0.01) discard;
          gl_FragColor = vec4(c, a);
        }`,
    })
    m.uniforms.uLight = { value: new THREE.Color() }
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = 5
    return mesh
  }, [snow, count])
  useFrame(() => {
    const w = runtime.weather
    const d = daylight(runtime.clockTime)
    mesh.visible = (snow ? w.snow : w.rain) > 0.01
    mesh.material.uniforms.uLight.value.copy(S.hemiSky).lerp(new THREE.Color('#c8d0dc'), 0.5).multiplyScalar(0.35 + d * 0.65)
  })
  return <primitive object={mesh} />
}

// --- splashes and ripples where raindrops land: rings that grow and fade
function Splashes({ count }) {
  const { mesh, items } = useMemo(() => {
    const rand = mulberry32(5)
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const off = new Float32Array(count * 4)
    const items = []
    for (let i = 0; i < count; i++) { items.push({ life: rand(), speed: 1.4 + rand() * 1.4 }); off.set([0, -1000, 0, 0], i * 4) }
    g.setAttribute('aSplash', new THREE.InstancedBufferAttribute(off, 4))
    const m = new THREE.ShaderMaterial({
      uniforms: { uLight: { value: new THREE.Color() } }, transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        attribute vec4 aSplash; varying vec2 vUv; varying float vT; varying float vWater;
        void main(){
          float t = fract(aSplash.w); vT = t; vUv = uv; vWater = step(1.5, aSplash.w);
          float s = mix(0.06, vWater > 0.5 ? 0.55 : 0.28, t);
          gl_Position = projectionMatrix * viewMatrix * vec4(aSplash.xyz + position * s, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; varying vec2 vUv; varying float vT; varying float vWater;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float ring = smoothstep(0.12, 0.0, abs(r - 0.8)) ;
          float a = ring * (1.0 - vT) * (vWater > 0.5 ? 0.55 : 0.4);
          if (a < 0.01) discard;
          gl_FragColor = vec4(uLight, a);
        }`,
    })
    const mesh = new THREE.InstancedMesh(g, m, count)
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4())
    mesh.frustumCulled = false
    mesh.renderOrder = 4
    return { mesh, items }
  }, [count])
  const rand = useMemo(() => mulberry32(77), [])
  useFrame((_, dt) => {
    const w = runtime.weather
    mesh.visible = w.rain > 0.05
    if (!mesh.visible) return
    const attr = mesh.geometry.attributes.aSplash
    const p = runtime.player.position
    const active = Math.floor(items.length * Math.min(1, w.rain * 1.1))
    for (let i = 0; i < items.length; i++) {
      const it = items[i]
      it.life += Math.min(dt, 0.1) * it.speed
      if (it.life >= 1) {
        it.life -= 1
        if (i >= active) { attr.setXYZW(i, 0, -1000, 0, 0); continue }
        const a = rand() * Math.PI * 2, r = 1 + Math.sqrt(rand()) * 16
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r
        const h = getHeight(x, z)
        if (shelterAt(x, z) > h + 0.3) { attr.setXYZW(i, 0, -1000, 0, 0); it.x = undefined; continue }
        const water = h < WATER_LEVEL
        it.x = x; it.y = (water ? WATER_LEVEL : h) + 0.04; it.z = z; it.water = water
      }
      if (it.x !== undefined) attr.setXYZW(i, it.x, it.y, it.z, it.life + (it.water ? 2 : 0))
    }
    attr.needsUpdate = true
    mesh.material.uniforms.uLight.value.copy(S.hemiSky).lerp(new THREE.Color('#dfe6ee'), 0.6).multiplyScalar(0.4 + daylight(runtime.clockTime) * 0.6)
  })
  return <primitive object={mesh} />
}

// --- lightning: a jagged bolt from the clouds to the ground for a split second
function Lightning() {
  const ref = useRef()
  const last = useRef(0)
  const geo = useMemo(() => new THREE.BufferGeometry(), [])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#e8ecff', transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), [])
  useFrame(({ camera }) => {
    const w = runtime.weather
    const L = w.lightning
    if (L && L.n !== last.current) {
      last.current = L.n
      const rand = mulberry32(L.n * 97 + 3)
      const top = 150, bottom = getHeight(L.x, L.z)
      const pts = []
      let x = L.x, z = L.z
      const steps = 14
      for (let i = 0; i <= steps; i++) { pts.push(new THREE.Vector3(x, top + (bottom - top) * (i / steps), z)); x += (rand() - 0.5) * 14; z += (rand() - 0.5) * 14 }
      // flat ribbon facing the camera
      const dir = new THREE.Vector3().subVectors(camera.position, pts[0]).setY(0).normalize()
      const side = new THREE.Vector3(-dir.z, 0, dir.x)
      const pos = []
      for (let i = 0; i < steps; i++) {
        const a = pts[i], b = pts[i + 1], wd = 1.4 * (1 - i / steps * 0.5)
        const a1 = a.clone().addScaledVector(side, -wd), a2 = a.clone().addScaledVector(side, wd), b1 = b.clone().addScaledVector(side, -wd), b2 = b.clone().addScaledVector(side, wd)
        pos.push(...a1.toArray(), ...a2.toArray(), ...b1.toArray(), ...b1.toArray(), ...a2.toArray(), ...b2.toArray())
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.computeBoundingSphere()
    }
    const t = L ? runtime.elapsed - L.at : 9
    mat.opacity = t < 0.08 ? 1 : t > 0.18 && t < 0.3 ? 0.8 : 0
    if (ref.current) ref.current.visible = mat.opacity > 0
  })
  return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />
}

// smooth 0..1 ramps around the year: pos runs 0..4 (spring, summer, autumn, winter)
const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)))
function seasonLook(clockTime) {
  const forced = new URLSearchParams(location.search).get('season')
  const pos = SEASONS.includes(forced) ? SEASONS.indexOf(forced) + 0.5 : (((clockTime + 0.1) / SEASON_DAYS) % 4 + 4) % 4
  const autumn = ramp(pos, 1.75, 2.2) * (1 - ramp(pos, 3.0, 3.35))
  const winter = pos >= 2 ? ramp(pos, 2.9, 3.2) * (1 - ramp(pos, 3.85, 4.0)) : 1 - ramp(pos, 0, 0.15)
  const spring = ramp(pos, 0.05, 0.3) * (1 - ramp(pos, 0.8, 1.1))
  return { autumn, winter: pos < 2 && pos > 0.15 ? 0 : winter, spring }
}


const _lit = new THREE.Color(), _dark = new THREE.Color(), _grey = new THREE.Color('#8d949c')

/** Pushes weather into shared uniforms every frame (runs indoors too, so materials stay in step). */
export function WeatherUniforms() {
  const { camera } = useThree()
  useFrame(() => {
    const w = runtime.weather
    const d = daylight(runtime.clockTime)
    weatherUniforms.uRain.value = w.rain
    weatherUniforms.uSnowFall.value = w.snow
    weatherUniforms.uCloud.value = w.cloud
    weatherUniforms.uFlash.value = w.flash ?? 0
    weatherUniforms.uCamPos.value.copy(camera.position)
    const ang = runtime.elapsed * 0.01
    weatherUniforms.uWindVec.value.set(Math.cos(ang) * 0.8 - 0.2, Math.sin(ang) * 0.6 + 0.6).normalize().multiplyScalar(0.4 + w.wind * 1.2)
    // clouds lit by the sky colour by day, dim blue-grey at night
    _lit.copy(S.lightColor).lerp(_grey, 0.35 + w.cloud * 0.4).multiplyScalar(0.25 + d * 0.95)
    _lit.lerp(S.hemiSky, 0.25)
    _dark.copy(_grey).multiplyScalar(0.18 + d * 0.42)
    weatherUniforms.uCloudLit.value.copy(_lit)
    weatherUniforms.uCloudDark.value.copy(_dark)
    const look = seasonLook(runtime.clockTime)
    seasonUniforms.uAutumn.value = look.autumn
    seasonUniforms.uWinter.value = look.winter
    seasonUniforms.uSpring.value = look.spring
    surfaceUniforms.uWet.value = w.wet
    surfaceUniforms.uSnow.value = w.snowCover ?? 0
    windUniforms.uWindStrength.value = 0.7 + w.wind * 1.3 + (w.gust ?? 0) * 0.8
    windUniforms.uWindDir.value.copy(weatherUniforms.uWindVec.value).normalize()
  }, -3)
  return null
}

export default function Weather() {
  const q = useWorldStore((s) => s.quality)
  const rainCount = q === 'low' ? 2500 : q === 'high' || q === 'ultra' ? 9000 : 5500
  return (
    <group>
      <Clouds />
      <Precip count={rainCount} />
      <Precip snow count={Math.round(rainCount * 0.6)} />
      <Splashes count={q === 'low' ? 120 : 260} />
      <Lightning />
    </group>
  )
}
