// Stylised water for Silverstream, Starfall Lake and Mirror Pond. One plane at
// water level; a baked terrain heightmap gives depth colour, soft shores and foam.
// Reflections are approximated from the live sky colours (no extra render pass),
// with sun/moon glints and star sparkles at night.
import { useMemo } from 'react'
import * as THREE from 'three'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { NOISE2D } from '../../celestial/glsl.js'
import { worldData } from '../../core/WorldManager.js'
import { CONFIG } from '../../core/GameConfig.js'
import { weatherUniforms } from '../Weather/Weather.jsx'

export default function Water() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      ...celestialUniforms,
      uHeight: { value: worldData.heightTexture },
      uExtent: { value: worldData.far.extent },
      uLevel: { value: CONFIG.world.waterLevel },
      uShallow: { value: new THREE.Color('#6fc0b8') },
      uDeep: { value: new THREE.Color('#1f4a63') },
      uRain: weatherUniforms.uRain, uCloud: weatherUniforms.uCloud, uFlash: weatherUniforms.uFlash, uWindVec: weatherUniforms.uWindVec,
      fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 2000 },
    },
    fog: true,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uHeight; uniform float uExtent, uLevel, uTime, uStarVis, uSunDisk, uGlow, uAurora, uRain, uCloud, uFlash; uniform vec2 uWindVec;
      uniform vec3 uShallow, uDeep, uZenith, uHorizon, uHorizonGlow, uSunDir, uSunColor;
      varying vec3 vWPos;
      #include <fog_pars_fragment>
      ${NOISE2D}
      vec2 waveN(vec2 p){
        float e = 0.15;
        float h0 = fbm2(p), hx = fbm2(p + vec2(e, 0.0)), hz = fbm2(p + vec2(0.0, e));
        return vec2(h0 - hx, h0 - hz) / e;
      }
      void main(){
        vec2 uv = (vWPos.xz + uExtent) / (2.0 * uExtent);
        float ground = texture2D(uHeight, uv).r;
        float depth = uLevel - ground;
        if (depth < -0.05) discard;
        vec2 p = vWPos.xz * 0.35;
        // wind roughens the surface and pushes the ripples downwind
        float rough = 0.2 + length(uWindVec) * 0.12;
        vec2 drift = uWindVec * uTime * 0.18;
        vec2 n2 = waveN(p + vec2(uTime * 0.12, uTime * 0.07) + drift) * 0.6 + waveN(p * 2.3 - vec2(uTime * 0.09, -uTime * 0.11) + drift * 1.7) * 0.4;
        // raindrop rings: one expanding ring per cell, restarting at random times
        if (uRain > 0.01) {
          for (int k = 0; k < 2; k++) {
            vec2 rp = vWPos.xz * (k == 0 ? 1.6 : 2.3) + float(k) * 7.3;
            vec2 ci = floor(rp), cf = fract(rp) - 0.5;
            float rnd = vn2(ci * 1.7 + float(k) * 3.1);
            vec2 c = (vec2(vn2(ci + 11.0), vn2(ci + 23.0)) - 0.5) * 0.5;
            float t = fract(uTime * (0.9 + rnd * 0.6) + rnd * 13.0);
            float d = length(cf - c);
            float ring = sin((d - t * 0.45) * 60.0) * smoothstep(0.08, 0.0, abs(d - t * 0.45)) * (1.0 - t);
            vec2 dir = (cf - c) / max(d, 0.001);
            n2 += dir * ring * 2.4 * step(rnd, uRain * 0.9 + 0.1);
          }
        }
        vec3 N = normalize(vec3(n2.x * rough, 1.0, n2.y * rough));
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 R = reflect(-V, N);
        float ry = clamp(R.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uZenith, pow(ry, 0.6)) + uHorizonGlow * exp(-ry * 8.0) * 0.4;
        // faint aurora tint in reflections
        sky += vec3(0.2, 0.9, 0.7) * uAurora * smoothstep(0.2, 0.6, ry) * 0.12;
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 3.2, depth));
        body *= 0.55 + 0.45 * max(dot(vec3(0.0, 1.0, 0.0), normalize(uSunDir + vec3(0.0, 0.3, 0.0))), 0.0);
        body = mix(body, body * (uZenith * 2.0 + 0.35), 0.5);
        // overcast: the sky in the water goes grey
        sky = mix(sky, vec3(0.55, 0.6, 0.66) * (0.3 + 0.7 * (1.0 - uStarVis)), uCloud * 0.6) + uFlash * 0.5;
        vec3 col = mix(body, sky, fres * 0.7);
        // glints
        float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0);
        col += uSunColor * spec * (1.5 + uSunDisk * 2.0) * (1.0 - uCloud * 0.85);
        // star sparkles at night
        float sp = step(0.985, vn2(vWPos.xz * 3.0 + floor(uTime * 2.0))) * uStarVis * fres * 3.0;
        col += vec3(0.85, 0.9, 1.0) * sp;
        // magical shimmer: faint teal luminescence that follows the night glow
        col += vec3(0.15, 0.45, 0.42) * uGlow * 0.12 * (0.5 + 0.5 * sin(fbm2(vWPos.xz * 0.15 + uTime * 0.05) * 12.0));
        // shoreline foam
        float foam = smoothstep(0.35, 0.0, depth) * (0.55 + 0.45 * sin(depth * 30.0 - uTime * 1.6 + fbm2(vWPos.xz) * 6.0));
        col = mix(col, vec3(0.92, 0.95, 0.95) * (0.6 + 0.4 * (1.0 - uStarVis)), clamp(foam, 0.0, 1.0) * 0.55);
        float alpha = smoothstep(-0.05, 0.6, depth) * 0.92 + fres * 0.08;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }), [])
  const ext = worldData.far.extent
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, CONFIG.world.waterLevel, 0]} material={material} renderOrder={1}>
      <planeGeometry args={[ext * 2, ext * 2, 1, 1]} />
    </mesh>
  )
}
