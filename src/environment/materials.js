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

export function createLuminaraMaterial({ doubleSide = false, farMask = false, wind = true, roughness = 0.92, keepNormal = false, surface = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide })
  mat.onBeforeCompile = (shader) => {
    if (surface) applySurfaceDetail(shader)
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
    if (!surface) {
      // foliage and props: darker when rain-soaked, snow resting on upward faces
      shader.uniforms.uWet = surfaceUniforms.uWet
      shader.uniforms.uSnow = surfaceUniforms.uSnow
      Object.assign(shader.uniforms, seasonUniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n varying vec3 vLWN; varying vec3 vLWP;')
        .replace('#include <fog_vertex>', `#include <fog_vertex>
          vLWN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
          vLWP = (vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.0) * viewMatrix).xyz;`)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n varying vec3 vLWN; varying vec3 vLWP; uniform float uWet; uniform float uSnow;\n' + SEASON_GLSL)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (vGlow < 0.5) {
            diffuseColor.rgb = seasonal(diffuseColor.rgb, vLWP.xz, 1.0);
            diffuseColor.rgb *= 1.0 - uWet * 0.16;
            if (uSnow > 0.001) {
              float sn = fract(sin(dot(floor(vLWP.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
              float cover = smoothstep(0.35, 0.8, vLWN.y + (sn - 0.5) * 0.3 + (uSnow - 0.6) * 0.6) * smoothstep(0.0, 0.7, uSnow);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97), cover * 0.85);
            }
          }`)
    }
    // thin foliage cards: light both faces with the authored (upward) normal
    if (keepNormal) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(vNormal);`)
  }
  mat.customProgramCacheKey = () => `lum-${doubleSide}-${farMask}-${wind}-${keepNormal}-${surface}`
  return mat
}

// Terrain: vertex colours + world-space breakup noise so close-up ground has texture.
export function createTerrainMaterial({ far = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNearMask = { value: nearMaskTexture }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWPos;')
      .replace('#include <common>', '#include <common>\n varying vec3 vWN; attribute vec2 ground; varying vec2 vGround;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vWN = normalize(mat3(modelMatrix) * objectNormal);\n vGround = ground;')
    shader.uniforms.uWet = surfaceUniforms.uWet
    shader.uniforms.uSnow = surfaceUniforms.uSnow
    Object.assign(shader.uniforms, seasonUniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${SEASON_GLSL}
        varying vec3 vWPos; varying vec3 vWN; varying vec2 vGround;
        uniform float uWet; uniform float uSnow;
        float tWetRough = 0.0; float gH = 0.0; float gBump = 0.0; float gRough = -1.0;
        ${NOISE_GLSL}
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
          // cobbled streets in the village and ruins: rounded setts with dark joints
          // and moss creeping in from the verges; a ragged edge where they meet grass
          float paveK = smoothstep(0.25, 0.6, vGround.x + (svn(vWPos.xz * 0.9) - 0.5) * 0.45);
          if (paveK > 0.001) {
            vec2 cp = vWPos.xz * vec2(2.4, 2.9);
            vec2 ce = cells(cp);
            float joint = smoothstep(0.03, 0.13, ce.x);
            float dome = smoothstep(0.0, 0.35, ce.x);
            float tone = 0.82 + ce.y * 0.3 + (svn(cp * 4.0) - 0.5) * 0.12;
            vec3 sett = mix(vec3(0.47, 0.44, 0.39), vec3(0.44, 0.42, 0.44), step(0.6, ce.y)) * tone;
            sett = mix(sett, diffuseColor.rgb * 0.8, 0.2);
            vec3 jointCol = mix(vec3(0.26, 0.24, 0.2), vec3(0.3, 0.38, 0.2), smoothstep(0.4, 0.8, svn(vWPos.xz * 0.5)) * (1.0 - vGround.x * 0.6));
            vec3 paved = mix(jointCol, sett, joint);
            diffuseColor.rgb = mix(diffuseColor.rgb, paved, paveK);
            gH = mix(gH, joint * 0.6 + dome * 0.4, paveK);
            gBump = max(gBump, paveK * 1.3);
            gRough = mix(0.97, mix(0.98, 0.78, joint), paveK);
          }
          // dirt tracks: wheel ruts, scattered pebbles and a trodden middle
          float dirtK = smoothstep(0.1, 0.5, vGround.y) * (1.0 - paveK);
          if (dirtK > 0.001) {
            vec2 pc = cells(vWPos.xz * 5.0);
            float pebble = smoothstep(0.22, 0.32, pc.x) * step(0.72, pc.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.85 + pc.y * 0.3) + vec3(0.04), pebble * dirtK);
            float grit = svn(vWPos.xz * 7.0);
            diffuseColor.rgb *= 1.0 - dirtK * (grit - 0.5) * 0.12;
            gH = mix(gH, pebble * 0.6 + grit * 0.25, dirtK);
            gBump = max(gBump, dirtK * 0.8);
          }
          // seasons: meadows go golden in autumn and dull in winter (softer than foliage)
          diffuseColor.rgb = seasonal(diffuseColor.rgb, vWPos.xz * 0.2, 0.5);
          // weather: rain darkens soil and grass, pools gather on paths and in
          // hollows, and snow settles on the flatter ground first
          if (uWet > 0.001) {
            float earth = smoothstep(0.0, 0.07, diffuseColor.r - diffuseColor.g);
            float flatK = smoothstep(0.86, 0.97, vWN.y);
            float pn = vnoise(vWPos.xz * 0.35) * 0.65 + vnoise(vWPos.xz * 1.3) * 0.35;
            float puddle = smoothstep(0.62, 0.7, pn + (1.0 - uWet) * 0.25) * earth * flatK * smoothstep(0.35, 0.8, uWet);
            diffuseColor.rgb *= 1.0 - uWet * (0.22 + earth * 0.18);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(0.05, 0.06, 0.08), puddle);
            tWetRough = max(uWet * (0.35 + earth * 0.2), puddle * 0.97);
          }
          if (uSnow > 0.001) {
            float cover = smoothstep(0.55, 0.85, vWN.y + (vnoise(vWPos.xz * 0.6) - 0.5) * 0.35 + (uSnow - 0.5) * 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97) * (0.92 + vnoise(vWPos.xz * 4.0) * 0.08), cover * smoothstep(0.0, 0.6, uSnow));
            tWetRough *= 1.0 - cover;
          }
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (gRough > 0.0) roughnessFactor = gRough;
        roughnessFactor = mix(roughnessFactor, 0.12, tWetRough);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gBump > 0.0) {
          vec3 vp = -vViewPosition;
          vec3 dpx = dFdx(vp), dpy = dFdy(vp);
          float hx = dFdx(gH) * 0.012 * gBump, hy = dFdy(gH) * 0.012 * gBump;
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2));
        }`)
  }
  mat.customProgramCacheKey = () => `terrain-${far}`
  return mat
}

// Shared GLSL noise used by the surface and terrain shaders.
export const NOISE_GLSL = /* glsl */ `
  float sh21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float sh31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float svn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(sh21(i), sh21(i+vec2(1,0)), f.x), mix(sh21(i+vec2(0,1)), sh21(i+vec2(1,1)), f.x), f.y); }
  float sfbm(vec2 p){ return svn(p) * 0.5 + svn(p * 2.03 + 7.1) * 0.25 + svn(p * 4.01 + 3.7) * 0.125 + svn(p * 8.1 + 1.3) * 0.0625; }
  // distance to the nearest cell edge (x) and a per-cell random id (y)
  vec2 cells(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; float id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(sh21(i + g), sh21(i + g + 17.0)) * 0.8 + 0.1;
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; id = sh21(i + g + 3.3); } else if (d < d2) d2 = d; }
    return vec2(d2 - d1, id); }
`

/**
 * Procedural surface detail for vertex-coloured structures. Each vertex carries a
 * material code (see SURF in geometryUtils): the fragment shader turns it into
 * wood grain and plank seams, masonry with mortar, mottled plaster, shingle tiles,
 * woven cloth and polished metal, with matching roughness and a bump-mapped normal
 * built from the same height pattern. Everything is world-space and triplanar, so
 * it needs no UVs and no texture downloads.
 */
function applySurfaceDetail(shader) {
  shader.uniforms.uWet = surfaceUniforms.uWet
  shader.uniforms.uSnow = surfaceUniforms.uSnow
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float surf; varying float vSurf; varying vec3 vSWPos; varying vec3 vSWNormal;`)
    .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      {
        vec4 swp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          swp = instanceMatrix * swp;
        #endif
        swp = modelMatrix * swp;
        vSWPos = swp.xyz;
        vSWNormal = normalize(mat3(modelMatrix) * objectNormal);
        vSurf = surf;
      }`)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying float vSurf; varying vec3 vSWPos; varying vec3 vSWNormal;
      uniform float uWet; uniform float uSnow;
      ${NOISE_GLSL}
      float surfH; float surfRough; float surfMetal; float surfBump;
      // planar projection that follows the face direction
      vec2 projUV(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > max(a.x, a.z) ? p.xz : (a.x > a.z ? p.zy : p.xy); }
      vec3 surfaceAlbedo(vec3 col, float code, vec3 p, vec3 n){
        surfH = 0.0; surfRough = -1.0; surfMetal = 0.0; surfBump = 0.0;
        vec3 a = abs(n);
        bool top = a.y > max(a.x, a.z);
        if (code < 0.5) return col;
        if (code < 1.5) { // wood: long grain, rings and plank seams
          vec2 uv = top ? p.xz : (a.x > a.z ? vec2(p.y, p.z) : vec2(p.y, p.x));
          if (!top) uv = uv.yx;
          float along = uv.x, across = uv.y;
          float plank = floor(across * 5.0);
          float seam = smoothstep(0.035, 0.0, abs(fract(across * 5.0) - 0.5) - 0.465);
          float grain = sfbm(vec2(along * 0.9 + plank * 3.1, across * 38.0)) ;
          float rings = sin((across * 60.0 + sfbm(vec2(along * 0.6, across * 4.0)) * 9.0)) * 0.5 + 0.5;
          float pv = sh21(vec2(plank, floor(along * 0.7)));
          surfH = grain * 0.6 + rings * 0.25 - seam * 0.9;
          surfRough = 0.72 + grain * 0.2; surfBump = 0.9;
          return col * (0.78 + grain * 0.3 + rings * 0.08 + (pv - 0.5) * 0.16) * (1.0 - seam * 0.45);
        }
        if (code > 8.5) { // dressed stone / brick / tile: coursed blocks of varying length
          vec2 uv = projUV(p, n);
          float rowH = 0.28;
          float row = floor(uv.y / rowH);
          float len = 0.42 + sh21(vec2(row, 7.7)) * 0.3;
          float u = uv.x / len + sh21(vec2(row, 3.1));
          float bi = floor(u);
          vec2 f = vec2(fract(u), fract(uv.y / rowH));
          float edge = min(min(f.x, 1.0 - f.x) * len, min(f.y, 1.0 - f.y) * rowH);
          float mortar = smoothstep(0.018, 0.006, edge);
          float id = sh21(vec2(bi, row));
          float grit = sfbm(uv * 11.0);
          surfH = (1.0 - mortar) * (0.7 + grit * 0.3) - smoothstep(0.05, 0.0, edge) * 0.3;
          surfRough = 0.86 + grit * 0.1; surfBump = 1.2;
          return mix(col * (0.84 + id * 0.24 + grit * 0.14), col * 0.58, mortar);
        }
        if (code < 2.5) { // rubble stone masonry, cobbles and flagstones
          vec2 uv = projUV(p, n);
          vec2 c = cells(uv * (top ? vec2(2.2, 2.2) : vec2(3.0, 4.2)));
          float mortar = smoothstep(0.09, 0.02, c.x);
          float grit = sfbm(uv * 9.0);
          surfH = (1.0 - mortar) * (0.6 + grit * 0.4);
          surfRough = 0.88 + grit * 0.1; surfBump = 1.4;
          vec3 tone = col * (0.82 + c.y * 0.3 + grit * 0.18);
          tone = mix(tone, tone * vec3(0.86, 0.94, 0.78), smoothstep(0.55, 0.85, sfbm(uv * 1.3)) * (n.y > 0.3 ? 0.8 : 0.35)); // lichen
          return mix(tone, col * 0.55, mortar);
        }
        if (code < 3.5) { // lime plaster: soft mottling and fine trowel grit
          vec2 uv = projUV(p, n);
          float m = sfbm(uv * 1.7), g = svn(uv * 40.0);
          surfH = m * 0.4 + g * 0.2; surfRough = 0.93; surfBump = 0.35;
          return col * (0.88 + m * 0.18 + g * 0.05);
        }
        if (code < 4.5) { // roof shingles / slates
          vec2 uv = projUV(p, n);
          float row = floor(uv.y * 7.0);
          vec2 tile = vec2(uv.x * 4.0 + row * 0.5, uv.y * 7.0);
          vec2 f = fract(tile);
          float id = sh21(floor(tile));
          float edge = smoothstep(0.06, 0.0, min(f.x, 1.0 - f.x)) + smoothstep(0.12, 0.0, f.y);
          surfH = f.y * 0.6 - edge * 0.4; surfRough = 0.8; surfBump = 0.9;
          return col * (0.8 + id * 0.3) * (1.0 - edge * 0.3);
        }
        if (code < 5.5) { // metal
          float g = sfbm(projUV(p, n) * 6.0);
          surfH = g * 0.2; surfRough = 0.42 + g * 0.2; surfMetal = 0.65; surfBump = 0.2;
          return col * (0.85 + g * 0.25);
        }
        if (code < 6.5) { // woven cloth
          vec2 uv = projUV(p, n) * 90.0;
          float w = (sin(uv.x) * sin(uv.y)) * 0.5 + 0.5;
          surfH = w * 0.3; surfRough = 0.97; surfBump = 0.25;
          return col * (0.9 + w * 0.12) * (0.92 + svn(uv * 0.05) * 0.12);
        }
        if (code < 7.5) { // thatch: dense straw strands
          vec2 uv = projUV(p, n);
          float s = sfbm(vec2(uv.x * 40.0, uv.y * 3.0));
          float rows = smoothstep(0.2, 0.0, fract(uv.y * 3.0));
          surfH = s * 0.8 - rows * 0.5; surfRough = 0.95; surfBump = 1.2;
          return col * (0.7 + s * 0.45) * (1.0 - rows * 0.25);
        }
        // glass / emissive panes: smooth
        surfRough = 0.08; surfMetal = 0.0;
        return col;
      }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb = surfaceAlbedo(diffuseColor.rgb, vSurf, vSWPos, vSWNormal);
      {
        // weather: rain darkens and glosses up-facing outdoor surfaces, snow settles on top
        float up = clamp(vSWNormal.y, 0.0, 1.0);
        float wet = uWet * (0.55 + 0.45 * up) * step(vSurf, 7.5) * step(0.5, vSurf);
        diffuseColor.rgb *= 1.0 - wet * 0.32;
        float snow = uSnow * smoothstep(0.45, 0.85, vSWNormal.y + (sfbm(vSWPos.xz * 2.0) - 0.5) * 0.3) * step(vSurf, 7.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 1.0), snow);
        surfRough = mix(surfRough < 0.0 ? 0.9 : surfRough, 0.18, wet * 0.8);
        surfRough = mix(surfRough, 0.75, snow);
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (surfRough >= 0.0) roughnessFactor = surfRough;`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = max(metalnessFactor, surfMetal);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (surfBump > 0.0) {
        // bump from the procedural height (surface-gradient method)
        vec3 vp = -vViewPosition;
        vec3 dpx = dFdx(vp), dpy = dFdy(vp);
        float hx = dFdx(surfH) * 0.012 * surfBump, hy = dFdy(surfH) * 0.012 * surfBump;
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        vec3 grad = sign(det) * (hx * r1 + hy * r2);
        normal = normalize(abs(det) * normal - grad);
      }`)
}

export const surfaceUniforms = { uWet: { value: 0 }, uSnow: { value: 0 } }
// 0..1 strength of each season's look, blended across season changes (see Weather.jsx)
export const seasonUniforms = { uAutumn: { value: 0 }, uWinter: { value: 0 }, uSpring: { value: 0 } }

// Seasonal recolouring of green vertex colours: autumn turns broadleaf foliage gold,
// orange and red (dark conifer greens stay evergreen), winter dulls it brown-grey.
const SEASON_GLSL = /* glsl */ `
  uniform float uAutumn, uWinter, uSpring;
  vec3 seasonal(vec3 c, vec2 xz, float strength){
    float lum = dot(c, vec3(0.3, 0.59, 0.11));
    float leaf = smoothstep(0.008, 0.07, c.g - max(c.r, c.b)) * strength;
    if (leaf <= 0.0) return c;
    float evergreen = 1.0 - smoothstep(0.035, 0.09, lum);
    float n = fract(sin(dot(floor(xz * 0.3), vec2(12.9898, 78.233))) * 43758.5453);
    vec3 autumn = mix(mix(vec3(0.95, 0.62, 0.16), vec3(0.85, 0.32, 0.1), n), vec3(0.62, 0.16, 0.1), step(0.82, n)) * (lum * 2.1 + 0.03);
    c = mix(c, autumn, uAutumn * leaf * (1.0 - evergreen) * (0.55 + 0.45 * n));
    vec3 dull = mix(vec3(lum), vec3(0.5, 0.43, 0.32) * lum * 2.0, 0.6);
    c = mix(c, dull, uWinter * leaf * (1.0 - evergreen * 0.75) * 0.75);
    c.g *= 1.0 + 0.07 * uSpring * leaf;
    return c;
  }
`
