// Cosmic nebula: additive procedural clouds concentrated along a tilted "galactic"
// band, so it decorates the sky without washing over the landscape.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from './celestialUniforms.js'
import { NOISE3D } from './glsl.js'

export default function Nebula({ radius = 1400 }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { ...celestialUniforms, uBand: { value: new THREE.Vector3(0.35, 0.55, 0.76).normalize() } },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uNebula, uTime; uniform vec3 uBand;
      varying vec3 vDir;
      ${NOISE3D}
      void main(){
        vec3 d = normalize(vDir);
        float band = exp(-pow(dot(d, uBand), 2.0) * 7.0);
        vec3 p = d * 2.2 + vec3(0.0, uTime * 0.0015, 0.0);
        float n = fbm3(p);
        float n2 = fbm3(p * 2.3 + 7.1);
        float dens = smoothstep(-0.05, 0.6, n * 0.8 + band * 0.55 - 0.15) * band;
        vec3 violet = vec3(0.61, 0.52, 0.73), pink = vec3(0.84, 0.55, 0.7), teal = vec3(0.35, 0.65, 0.7), blue = vec3(0.25, 0.32, 0.62);
        vec3 col = mix(blue, violet, smoothstep(-0.3, 0.3, n2));
        col = mix(col, pink, smoothstep(0.25, 0.6, n2) * 0.8);
        col = mix(col, teal, smoothstep(0.2, 0.6, -n2 + n * 0.5) * 0.6);
        // darker dust lanes
        float dust = smoothstep(0.1, 0.5, fbm3(p * 4.0 + 3.0));
        float horizonFade = smoothstep(-0.05, 0.25, d.y);
        float a = dens * (0.75 - dust * 0.5) * uNebula * horizonFade * 0.55;
        gl_FragColor = vec4(col * a, a);
      }`,
  }), [])
  return (
    <mesh material={material} renderOrder={-8} frustumCulled={false}>
      <sphereGeometry args={[radius, 48, 32]} />
    </mesh>
  )
}
