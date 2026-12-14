// Helpers for building procedural, vertex-coloured assets that merge into a
// single draw call. Every part can carry masks used by the Luminara materials:
//   tint  – how much the per-instance colour affects this vertex (foliage/petals)
//   glow  – emissive weight (windows, mushroom caps, lanterns)
//   sway  – wind response weight (0 at roots, 1 at tips)
import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const _c = new THREE.Color()

// Surface material codes, read by the structure shader to add procedural detail
// (wood grain, masonry, plaster, shingles, metal, cloth) and per-material roughness.
export const SURF = { none: 0, wood: 1, stone: 2, plaster: 3, roof: 4, metal: 5, fabric: 6, thatch: 7, glass: 8, brick: 9 }
const surfByColor = new Map()
const norm = (c) => (typeof c === 'string' ? c.toLowerCase() : '#' + _c.set(c).getHexString())
/** Teach the shader what a palette colour is made of; jittered variants inherit it. */
export function registerSurface(color, surf) { surfByColor.set(norm(color), surf) }
export function surfaceOf(color) { return surfByColor.get(norm(color)) ?? 0 }

export function colorize(geo, color, { tint = 0, glow = 0, sway = null, shade = 0, colorTop = null, surf = null } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const pos = g.attributes.position
  const n = pos.count
  const col = new Float32Array(n * 3)
  const tintA = new Float32Array(n).fill(tint)
  const glowA = new Float32Array(n).fill(glow)
  const swayA = new Float32Array(n)
  const surfA = new Float32Array(n).fill(surf ?? (glow > 0.5 ? SURF.glass : surfaceOf(color)))
  g.computeBoundingBox()
  const { min, max } = g.boundingBox
  const base = _c.set(color).clone()
  const top = colorTop ? new THREE.Color(colorTop) : base
  for (let i = 0; i < n; i++) {
    const y = pos.getY(i)
    const t = max.y > min.y ? (y - min.y) / (max.y - min.y) : 1
    _c.copy(base).lerp(top, t)
    const s = 1 - shade + shade * t // fake ambient occlusion: darker at the bottom
    col[i * 3] = _c.r * s; col[i * 3 + 1] = _c.g * s; col[i * 3 + 2] = _c.b * s
    swayA[i] = typeof sway === 'function' ? sway(pos.getX(i), y, pos.getZ(i)) : sway ?? 0
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('tint', new THREE.BufferAttribute(tintA, 1))
  g.setAttribute('glow', new THREE.BufferAttribute(glowA, 1))
  g.setAttribute('sway', new THREE.BufferAttribute(swayA, 1))
  g.setAttribute('surf', new THREE.BufferAttribute(surfA, 1))
  if (g.attributes.uv) g.deleteAttribute('uv')
  if (!g.attributes.normal) g.computeVertexNormals()
  return g
}

// Rotation order is YXZ (yaw, then pitch, then roll), matching CollisionSystem.
export function place(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(sx, sy, sz),
  )
  geo.applyMatrix4(m)
  return geo
}

export function merge(parts) {
  const g = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  g.computeBoundingSphere()
  return g
}

// Organic blob: subdivided icosahedron displaced by smooth trig noise, smooth shaded.
export function blob(radius, detail = 2, wobble = 0.18, seed = 0, squashY = 1) {
  let g = new THREE.IcosahedronGeometry(radius, detail)
  g.deleteAttribute('normal'); g.deleteAttribute('uv')
  g = mergeVertices(g)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + wobble * (Math.sin(x * 2.1 + seed) * Math.cos(z * 1.7 + seed * 1.3) + 0.6 * Math.sin(y * 2.9 + seed * 2.1))
    p.setXYZ(i, x * k, y * k * squashY, z * k)
  }
  g.computeVertexNormals()
  return g
}

export function jaggedRock(radius, seed = 0) {
  let g = new THREE.IcosahedronGeometry(radius, 1)
  g.deleteAttribute('normal'); g.deleteAttribute('uv')
  g = mergeVertices(g)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + 0.22 * Math.sin(x * 3.1 + seed) * Math.cos(z * 2.3 - seed) + 0.12 * Math.sin(y * 5 + seed)
    p.setXYZ(i, x * k * 1.15, Math.max(y * k * 0.72, -radius * 0.25), z * k)
  }
  const ng = g.toNonIndexed() // faceted rocks read better
  ng.computeVertexNormals()
  return ng
}

// Paint vertices by their normal (e.g. moss on top of rocks).
export function paintByNormal(geo, topColor, amount = 0.6, threshold = 0.45) {
  const n = geo.attributes.normal, c = geo.attributes.color
  const tc = new THREE.Color(topColor)
  for (let i = 0; i < n.count; i++) {
    const up = n.getY(i)
    const t = Math.min(1, Math.max(0, (up - threshold) / (1 - threshold))) * amount
    c.setXYZ(i, c.getX(i) + (tc.r - c.getX(i)) * t, c.getY(i) + (tc.g - c.getY(i)) * t, c.getZ(i) + (tc.b - c.getZ(i)) * t)
  }
  return geo
}
