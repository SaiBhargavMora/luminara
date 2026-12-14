// Shared Luminara materials. One stylised lit material handles all vertex-coloured
// assets (vegetation, buildings, rocks), with three extra per-vertex masks:
// tint (per-instance colour), glow (emissive, follows night), sway (wind).
import * as THREE from 'three'
import { celestialUniforms } from '../celestial/celestialUniforms.js'

export const nearMaskTexture = (() => {
  const t = new THREE.DataTexture(new Uint8Array(10 * 10 * 4), 10, 10, THREE.RGBAFormat)
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
})()

export const windUniforms = {
  uWindStrength: { value: 1 },
  uWindDir: { value: new THREE.Vector2(0.8, 0.6) },
}

const nearMaskChunk = /* glsl */ `
  uniform sampler2D uNearMask;
  float nearMaskAt(vec2 xz) {
    vec2 uv = (xz + 200.0) / 400.0;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return 0.0;
    return texture2D(uNearMask, uv).r;
  }
`

export function createLuminaraMaterial({ doubleSide = false, farMask = false, wind = true, roughness = 0.92, keepNormal = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = celestialUniforms.uTime
    shader.uniforms.uGlow = celestialUniforms.uGlow
    shader.uniforms.uWindStrength = windUniforms.uWindStrength
    shader.uniforms.uWindDir = windUniforms.uWindDir
    shader.uniforms.uNearMask = { value: nearMaskTexture }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float tint; attribute float glow; attribute float sway;
        varying float vGlow;
        uniform float uTime; uniform float uWindStrength; uniform vec2 uWindDir;
        ${farMask ? nearMaskChunk : ''}`)
      .replace('#include <color_vertex>', `
        vColor = color;
        #ifdef USE_INSTANCING_COLOR
          vColor = mix(color, color * instanceColor, tint);
        #endif
        vGlow = glow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${wind ? `{
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float ph = dot(ip.xz, vec2(0.13, 0.17));
          float g = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.7) * 0.25 + sin(uTime * 0.5 + ip.x * 0.02) * 0.5;
          float w = sway * uWindStrength * 0.06 * (1.0 + g);
          transformed.xz += uWindDir * w * (0.6 + 0.4 * g);
          transformed.y -= w * w * 0.3;
        }` : ''}
        ${farMask ? `{
          vec3 ip2 = vec3(0.0);
          #ifdef USE_INSTANCING
            ip2 = instanceMatrix[3].xyz;
          #endif
          if (nearMaskAt(ip2.xz) > 0.5) transformed *= 0.0;
        }` : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vGlow; uniform float uGlow;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * vGlow * uGlow;`)
    // thin foliage cards: light both faces with the authored (upward) normal
    if (keepNormal) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);`)
  }
  mat.customProgramCacheKey = () => `lum-${doubleSide}-${farMask}-${wind}-${keepNormal}`
  return mat
}

// Terrain: vertex colours + world-space breakup noise so close-up ground has texture.
export function createTerrainMaterial({ far = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNearMask = { value: nearMaskTexture }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        ${nearMaskChunk}
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${far ? 'if (nearMaskAt(vWPos.xz) > 0.5) discard;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float n = vnoise(vWPos.xz * 0.9) * 0.55 + vnoise(vWPos.xz * 3.7) * 0.3 + vnoise(vWPos.xz * 0.15) * 0.4;
          diffuseColor.rgb *= 0.84 + n * 0.28;
        }`)
  }
  mat.customProgramCacheKey = () => `terrain-${far}`
  return mat
}
