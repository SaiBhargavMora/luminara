// Drifting points of light (heart-seeds, lake wisps). All motion is in the vertex
// shader: one draw call, no per-frame CPU work.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { mulberry32 } from '../../core/random.js'

export default function Motes({ center, radius = 10, height = 12, count = 120, color = '#bff7e8', size = 7, seed = 1, minGlow = 0.25 }) {
  const { geometry, material } = useMemo(() => {
    const r = mulberry32(seed)
    const pos = new Float32Array(count * 3), rnd = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * radius
      pos.set([center[0] + Math.cos(a) * d, center[1] + r() * height, center[2] + Math.sin(a) * d], i * 3)
      rnd.set([r(), r(), r(), r()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius + height)
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: celestialUniforms.uTime, uGlow: celestialUniforms.uGlow, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uHeight: { value: height }, uMin: { value: minGlow } },
      vertexShader: /* glsl */ `
        attribute vec4 aRnd; uniform float uTime, uSize, uHeight; varying float vA;
        void main(){
          vec3 p = position;
          float t = uTime * (0.15 + aRnd.x * 0.25) + aRnd.y * 50.0;
          p.y += mod(t * 0.8, uHeight) - uHeight * 0.5 * aRnd.z;
          p.x += sin(t * 1.3 + aRnd.w * 6.0) * 0.8; p.z += cos(t * 1.1 + aRnd.x * 6.0) * 0.8;
          vA = (0.5 + 0.5 * sin(uTime * (1.5 + aRnd.z * 2.0) + aRnd.w * 20.0)) * smoothstep(0.0, 0.2, fract(t * 0.8 / uHeight)) * smoothstep(1.0, 0.75, fract(t * 0.8 / uHeight));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uSize * (0.6 + aRnd.z) * (30.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uGlow, uMin; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); a = a * a * vA * max(uMin, uGlow);
          if (a < 0.01) discard; gl_FragColor = vec4(uColor * a * 2.0, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    return { geometry: g, material: m }
  }, [center, radius, height, count, color, size, seed, minGlow])
  return <points geometry={geometry} material={material} />
}
