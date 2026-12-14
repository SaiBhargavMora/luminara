// Atmosphere dome: gradient sky, horizon glow band, sun disk/bloom and a faint
// dust lane. Rendered behind everything (depthWrite off), follows the camera.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from './celestialUniforms.js'
import { NOISE3D } from './glsl.js'

export const SKY_RADIUS = 1500

export default function SkyDome() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: celestialUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uHorizonGlow, uSunDir, uSunColor;
      uniform float uSunDisk, uNight, uTime;
      varying vec3 vDir;
      ${NOISE3D}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        float t = pow(smoothstep(-0.02, 0.75, h), 0.55);
        vec3 col = mix(uHorizon, uZenith, t);
        // warm/pink band hugging the horizon, stronger toward the sun
        float sunSide = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSunDir.xz + 1e-4));
        col += uHorizonGlow * exp(-abs(h) * 9.0) * (0.35 + 0.65 * sunSide) * 0.55;
        // soft cloud streaks near the horizon (pink and violet in twilight)
        float streak = smoothstep(0.15, 0.7, snoise(vec3(d.x * 3.0, h * 22.0, d.z * 3.0) + uTime * 0.004));
        col = mix(col, uHorizonGlow * 1.05, streak * smoothstep(0.32, 0.06, h) * smoothstep(-0.02, 0.05, h) * 0.35 * (1.0 - uNight * 0.6));
        // below the horizon: fade into the fog colour so mountains sit in haze
        col = mix(col, uHorizon * 0.85, smoothstep(0.0, -0.25, h));
        // sun
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.6) * uSunDisk;
        col += uSunColor * smoothstep(0.9993, 0.9997, s) * 3.0 * uSunDisk;
        // subtle vertical night gradient tint (violet at mid sky)
        col += vec3(0.12, 0.06, 0.2) * uNight * smoothstep(0.1, 0.5, h) * (1.0 - smoothstep(0.5, 1.0, h)) * 0.35;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [])
  return (
    <mesh material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[SKY_RADIUS, 48, 32]} />
    </mesh>
  )
}
