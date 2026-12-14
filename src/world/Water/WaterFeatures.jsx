// Moving water above sea level: forest streams, the woodland pond, waterfall
// pools, cascading waterfalls with foam and mist, and a flow layer that shows
// Silverstream's current. All animation is in shaders: no per-frame CPU work.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { NOISE2D } from '../../celestial/glsl.js'
import { STREAM_CURVES, RIVER_CURVE, FOREST_POND_LEVEL, getHeight } from '../Terrain/heightfield.js'
import { CLIFFS, FOREST_POND, RIVER } from '../Regions/regions.js'
import { mulberry32 } from '../../core/random.js'

const SKY = /* glsl */ `
  uniform vec3 uZenith, uHorizon, uHorizonGlow, uSunDir, uSunColor;
  uniform float uTime, uStarVis, uGlow, uNight;
  vec3 skyRefl(vec3 N, vec3 V) {
    vec3 R = reflect(-V, N); float ry = clamp(R.y, 0.0, 1.0);
    return mix(uHorizon, uZenith, pow(ry, 0.6)) + uHorizonGlow * exp(-ry * 8.0) * 0.4;
  }
`

/** Ribbon along a polyline. uv.x across (0..1), uv.y = metres along the curve. */
function ribbon(curve, width, heightAt) {
  const pos = [], uv = [], idx = []
  let along = 0
  for (let i = 0; i < curve.length; i++) {
    const p = curve[i], a = curve[Math.max(0, i - 1)], b = curve[Math.min(curve.length - 1, i + 1)]
    const tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1
    const nx = -tz / tl, nz = tx / tl
    if (i > 0) along += Math.hypot(p[0] - curve[i - 1][0], p[1] - curve[i - 1][1])
    const w = typeof width === 'function' ? width(i) : width
    for (const s of [-1, 1]) {
      const x = p[0] + nx * w * s, z = p[1] + nz * w * s
      pos.push(x, heightAt(i, x, z), z)
      uv.push(s < 0 ? 0 : 1, along)
    }
    if (i > 0) { const o = (i - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

function flowMaterial({ speed = 1.2, opacity = 0.85, streakOnly = false, color = '#3f8f8c' }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...celestialUniforms, uSpeed: { value: speed }, uOpacity: { value: opacity }, uColor: { value: new THREE.Color(color) },
      fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 2000 } },
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWPos;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uSpeed, uOpacity; uniform vec3 uColor;
      varying vec2 vUv; varying vec3 vWPos;
      ${SKY}
      ${NOISE2D}
      #include <fog_pars_fragment>
      void main(){
        float across = vUv.x, along = vUv.y;
        float t = uTime * uSpeed;
        // streaks stretched along the flow, drifting downstream
        float n1 = fbm2(vec2(across * 6.0, along * 0.35 - t * 0.6));
        float n2 = vn2(vec2(across * 18.0, along * 1.3 - t * 1.4));
        float streak = smoothstep(0.55, 0.85, n1 * 0.7 + n2 * 0.5);
        float edge = 1.0 - abs(across * 2.0 - 1.0);
        float foam = smoothstep(0.28, 0.0, edge) * (0.5 + 0.5 * n2);
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 N = normalize(vec3((n1 - 0.5) * 0.25, 1.0, (n2 - 0.5) * 0.25));
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 body = uColor * (0.45 + 0.55 * (uZenith * 1.6 + 0.4)) * mix(1.0, 0.35, uNight);
        vec3 col = mix(body, skyRefl(N, V), fres * 0.6);
        col += uSunColor * pow(max(dot(reflect(-V, N), normalize(uSunDir)), 0.0), 120.0) * 1.5;
        vec3 white = vec3(0.92, 0.96, 0.96) * mix(1.0, 0.55, uNight);
        col = mix(col, white, clamp(streak * 0.3 + foam * 0.55, 0.0, 1.0));
        col += vec3(0.15, 0.45, 0.42) * uGlow * 0.15 * streak;
        float a = ${streakOnly ? 'streak * 0.35 * smoothstep(0.0, 0.25, edge)' : 'uOpacity * smoothstep(0.0, 0.12, edge) + foam * 0.2'};
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

function poolMaterial(color = '#3a8483') {
  return new THREE.ShaderMaterial({
    uniforms: { ...celestialUniforms, uColor: { value: new THREE.Color(color) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 2000 } },
    fog: true, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWPos;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying vec2 vUv; varying vec3 vWPos;
      ${SKY}
      ${NOISE2D}
      #include <fog_pars_fragment>
      void main(){
        float r = length(vUv - 0.5) * 2.0;
        vec2 p = vWPos.xz * 0.6;
        float n = fbm2(p + uTime * 0.15) - fbm2(p * 1.7 - uTime * 0.1);
        // ripples spreading from where the fall lands / the stream enters
        float ring = sin(r * 26.0 - uTime * 3.0) * 0.5 + 0.5;
        vec3 N = normalize(vec3(n * 0.3, 1.0, ring * 0.06));
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 body = uColor * (0.45 + 0.55 * (uZenith * 1.6 + 0.4)) * mix(1.0, 0.3, uNight);
        vec3 col = mix(body, skyRefl(N, V), fres * 0.7);
        col += uSunColor * pow(max(dot(reflect(-V, N), normalize(uSunDir)), 0.0), 160.0) * 1.6;
        float foam = smoothstep(0.82, 1.0, r) * (0.5 + 0.5 * n);
        col = mix(col, vec3(0.9, 0.95, 0.95) * mix(1.0, 0.55, uNight), foam * 0.6);
        col += vec3(0.15, 0.45, 0.42) * uGlow * 0.1;
        float a = 0.86 * smoothstep(1.0, 0.94, r) + foam * 0.1;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
}

/** A falling sheet: from the lip it arcs out and down to the plunge point. */
function fallGeometry(from, to, topY, bottomY, width) {
  const segs = 22, cols = 6
  const dx = to[0] - from[0], dz = to[1] - from[1], len = Math.hypot(dx, dz)
  const fx = dx / len, fz = dz / len, nx = -fz, nz = fx
  const pos = [], uv = [], idx = []
  for (let j = 0; j <= segs; j++) {
    const t = j / segs
    // horizontal progress eases out (water leaves the lip, then drops)
    const h = 1 - Math.pow(1 - t, 1.6)
    const y = topY + (bottomY - topY) * Math.pow(t, 1.35)
    const ground = getHeight(from[0] + fx * len * h, from[1] + fz * len * h)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, spread = width * (0.85 + t * 0.45)
      const x = from[0] + fx * len * h + nx * (u - 0.5) * spread
      const z = from[1] + fz * len * h + nz * (u - 0.5) * spread
      // keep the sheet just above the rock face it slides over
      pos.push(x, Math.max(y, ground + 0.25), z)
      uv.push(u, t)
    }
  }
  for (let j = 0; j < segs; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

const fallMaterial = () => new THREE.ShaderMaterial({
  uniforms: { ...celestialUniforms, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 2000 } },
  fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vWPos;
    #include <fog_pars_vertex>
    void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWPos = wp.xyz;
      vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vWPos;
    ${SKY}
    ${NOISE2D}
    #include <fog_pars_fragment>
    void main(){
      float t = vUv.y;
      float n = fbm2(vec2(vUv.x * 7.0, t * 3.0 - uTime * 2.2));
      float n2 = vn2(vec2(vUv.x * 22.0, t * 9.0 - uTime * 4.5));
      float streak = smoothstep(0.35, 0.8, n * 0.8 + n2 * 0.45);
      vec3 water = vec3(0.36, 0.64, 0.66) * (0.5 + 0.5 * (uZenith * 1.6 + 0.4)) * mix(1.0, 0.45, uNight);
      vec3 white = vec3(0.95, 0.98, 1.0) * mix(1.0, 0.6, uNight);
      float foam = smoothstep(0.65, 1.0, t);
      vec3 col = mix(water, white, clamp(streak * 0.8 + foam * 0.6 + 0.15, 0.0, 1.0));
      col += vec3(0.2, 0.55, 0.5) * uGlow * 0.25 * streak;
      float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
      float a = edge * (0.55 + streak * 0.4) * smoothstep(0.0, 0.05, t);
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
})

/** Rising spray and drifting mist where a waterfall lands. */
function mist(points) {
  const per = 70, n = points.length * per
  const r = mulberry32(5)
  const pos = new Float32Array(n * 3), rnd = new Float32Array(n * 4)
  points.forEach((p, k) => { for (let i = 0; i < per; i++) { pos.set(p, (k * per + i) * 3); rnd.set([r(), r(), r(), r()], (k * per + i) * 4) } })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4))
  g.computeBoundingSphere(); g.boundingSphere.radius += 10
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: celestialUniforms.uTime, uNight: celestialUniforms.uNight },
    vertexShader: /* glsl */ `
      attribute vec4 aRnd; uniform float uTime; varying float vA;
      void main(){
        float life = 2.5 + aRnd.y * 2.0; float t = fract(uTime / life + aRnd.x);
        float a = aRnd.z * 6.2832, sp = 0.6 + aRnd.w * 2.2;
        vec3 p = position + vec3(cos(a) * sp * t, t * (1.0 + aRnd.w * 2.4) - t * t * 0.8, sin(a) * sp * t);
        vA = smoothstep(0.0, 0.15, t) * (1.0 - t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (40.0 + 160.0 * t) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d) * vA * 0.45;
        if (a < 0.01) discard; gl_FragColor = vec4(vec3(0.95, 0.98, 1.0) * mix(1.0, 0.5, uNight), a); }`,
    transparent: true, depthWrite: false,
  })
  return { g, m }
}

export default function WaterFeatures() {
  const d = useMemo(() => {
    const streams = STREAM_CURVES.map((sc) => ribbon(sc.curve, (i) => sc.width * (0.9 + 0.15 * Math.sin(i * 0.9)), (i) => sc.surface[i] + 0.02))
    const streamMat = flowMaterial({ speed: 1.6, opacity: 0.82 })
    const riverFlow = ribbon(RIVER_CURVE, RIVER.width * 0.8, () => 0.04)
    const riverMat = flowMaterial({ speed: 0.9, streakOnly: true })
    const pools = [
      ...CLIFFS.map((c) => ({ x: c.pool.x, z: c.pool.z, y: c.pool.level - 0.6, r: c.pool.radius + 0.6 })),
      { x: FOREST_POND.x, z: FOREST_POND.z, y: FOREST_POND_LEVEL - 0.05, r: FOREST_POND.radius + 1.2 },
    ]
    const poolGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)
    const poolMat = poolMaterial()
    const falls = CLIFFS.map((c) => {
      const bottom = getHeight(c.fall.to[0], c.fall.to[1])
      return { geo: fallGeometry(c.fall.from, c.fall.to, c.pool.level - 0.55, Math.max(bottom, 0) + 0.1, c.id === 'starfallFalls' ? 3.2 : 2.2), base: [c.fall.to[0], Math.max(bottom, 0) + 0.2, c.fall.to[1]] }
    })
    const fallMat = fallMaterial()
    const spray = mist(falls.map((f) => f.base))
    return { streams, streamMat, riverFlow, riverMat, pools, poolGeo, poolMat, falls, fallMat, spray }
  }, [])
  return (
    <group>
      {d.streams.map((g, i) => <mesh key={i} geometry={g} material={d.streamMat} renderOrder={1} />)}
      <mesh geometry={d.riverFlow} material={d.riverMat} renderOrder={1} />
      {d.pools.map((p, i) => <mesh key={i} geometry={d.poolGeo} material={d.poolMat} position={[p.x, p.y, p.z]} scale={[p.r, 1, p.r]} renderOrder={1} />)}
      {d.falls.map((f, i) => <mesh key={i} geometry={f.geo} material={d.fallMat} renderOrder={2} />)}
      <points geometry={d.spray.g} material={d.spray.m} renderOrder={3} />
    </group>
  )
}
