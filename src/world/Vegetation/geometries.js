// Procedural, original vegetation assets. Each returns ONE merged BufferGeometry
// so a whole species renders in a single instanced draw call.
import * as THREE from 'three'
import { colorize, place, merge, blob, jaggedRock, paintByNormal } from '../../core/geometryUtils.js'

const swayAbove = (h0, h1) => (x, y) => Math.min(1, Math.max(0, (y - h0) / (h1 - h0)))

export function oakGeometry() {
  const parts = []
  const trunk = new THREE.CylinderGeometry(0.22, 0.42, 2.8, 7, 3)
  // gentle bend
  const p = trunk.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin((y + 1.4) * 0.9) * 0.12) }
  parts.push(colorize(place(trunk, { y: 1.4 }), '#6b5040', { shade: 0.35, colorTop: '#7d5f4a', sway: swayAbove(1, 4) }))
  parts.push(colorize(place(new THREE.CylinderGeometry(0.08, 0.15, 1.6, 5), { x: 0.5, y: 2.6, rz: -0.9 }), '#6b5040', { sway: 0.4 }))
  parts.push(colorize(place(new THREE.CylinderGeometry(0.07, 0.13, 1.4, 5), { x: -0.4, y: 2.8, z: 0.2, rz: 0.8, rx: 0.3 }), '#6b5040', { sway: 0.4 }))
  const blobs = [
    [0, 3.9, 0, 1.7], [1.1, 3.4, 0.4, 1.15], [-1.0, 3.5, -0.3, 1.2], [0.2, 3.3, -1.0, 1.05], [-0.3, 4.6, 0.6, 1.0], [0.6, 3.2, 1.0, 0.9],
  ]
  blobs.forEach(([x, y, z, r], i) => {
    parts.push(colorize(place(blob(r, 2, 0.16, i * 1.7, 0.85), { x, y, z }), '#4d7a45', { tint: 1, shade: 0.55, colorTop: '#8fb36a', sway: 0.6 + y * 0.08 }))
  })
  return merge(parts)
}

export function pineGeometry() {
  const parts = []
  parts.push(colorize(place(new THREE.CylinderGeometry(0.12, 0.26, 2.2, 6), { y: 1.1 }), '#5c4336', { shade: 0.3, sway: swayAbove(0.5, 3) }))
  const tiers = [[1.4, 1.75, 2.2], [2.5, 1.4, 1.9], [3.5, 1.05, 1.7], [4.4, 0.7, 1.4]]
  tiers.forEach(([y, r, h], i) => {
    const cone = new THREE.ConeGeometry(r, h, 8, 2)
    const cp = cone.attributes.position
    for (let k = 0; k < cp.count; k++) {
      const a = Math.atan2(cp.getZ(k), cp.getX(k))
      const s = 1 + 0.08 * Math.sin(a * 4 + i * 2)
      cp.setX(k, cp.getX(k) * s); cp.setZ(k, cp.getZ(k) * s)
    }
    parts.push(colorize(place(cone, { y: y + h * 0.35, ry: i * 0.7 }), '#2f5a4c', { tint: 1, shade: 0.5, colorTop: '#5f8f6a', sway: 0.3 + i * 0.22 }))
  })
  return merge(parts)
}

// A slender pale tree with pink-violet blooms: Luminara's signature fantasy accent.
export function blossomGeometry() {
  const parts = []
  const trunk = new THREE.CylinderGeometry(0.1, 0.22, 2.6, 6, 3)
  const p = trunk.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) + Math.sin((y + 1.3) * 1.2) * 0.18) }
  parts.push(colorize(place(trunk, { y: 1.3 }), '#d8cfc6', { shade: 0.35, sway: swayAbove(1, 3) }))
  const blobs = [[0, 3.1, 0.1, 1.05], [0.7, 2.7, -0.3, 0.75], [-0.65, 2.8, 0.35, 0.7], [0.1, 3.7, -0.2, 0.65]]
  blobs.forEach(([x, y, z, r], i) => {
    parts.push(colorize(place(blob(r, 2, 0.2, i * 2.3 + 5, 0.9), { x, y, z }), '#b996c4', { tint: 1, shade: 0.45, colorTop: '#f0d2e2', glow: 0.04, sway: 0.7 }))
  })
  return merge(parts)
}

export function bushGeometry() {
  const parts = []
  ;[[0, 0.45, 0, 0.62], [0.5, 0.35, 0.2, 0.45], [-0.4, 0.38, -0.25, 0.48]].forEach(([x, y, z, r], i) => {
    parts.push(colorize(place(blob(r, 1, 0.15, i * 3.1, 0.8), { x, y, z }), '#4f7744', { tint: 1, shade: 0.5, colorTop: '#89ad66', sway: 0.25 }))
  })
  return merge(parts)
}

export function rockGeometry() {
  const g = colorize(jaggedRock(0.9, 1.3), '#8f8b88', { shade: 0.3, colorTop: '#a7a39c' })
  paintByNormal(g, '#7f9b5f', 0.75, 0.35) // moss
  return g
}

export function fernGeometry() {
  const parts = []
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.PlaneGeometry(0.22, 1.1, 1, 4)
    const fp = frond.attributes.position
    for (let k = 0; k < fp.count; k++) {
      const y = fp.getY(k) + 0.55
      fp.setXYZ(k, fp.getX(k) * (1 - y * 0.7), y, -y * y * 0.45) // taper + arch
    }
    parts.push(colorize(place(frond, { ry: (i / 7) * Math.PI * 2 + i * 0.3, rx: -0.35 }), '#3f6e45', { tint: 1, shade: 0.6, colorTop: '#7fae68', sway: swayAbove(0, 0.9) }))
  }
  return merge(parts)
}

export function mushroomGeometry() {
  const parts = []
  ;[[0, 0, 0, 1], [0.28, 0, 0.12, 0.65], [-0.18, 0, 0.24, 0.5]].forEach(([x, , z, s]) => {
    parts.push(colorize(place(new THREE.CylinderGeometry(0.05, 0.07, 0.36, 6), { x, y: 0.18 * s, z, sx: s, sy: s, sz: s }), '#eee5d6', {}))
    parts.push(colorize(place(new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), { x, y: 0.34 * s, z, sx: s, sy: s * 0.8, sz: s }), '#ffffff', { tint: 1, glow: 1 }))
  })
  return merge(parts)
}

export function flowerGeometry() {
  const parts = []
  ;[[0, 0, 0, 1], [0.16, 0, 0.1, 0.8], [-0.1, 0, 0.16, 0.9]].forEach(([x, , z, s], i) => {
    parts.push(colorize(place(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 3), { x, y: 0.21 * s, z, sy: s }), '#5d8a4a', { sway: swayAbove(0, 0.42) }))
    parts.push(colorize(place(new THREE.CircleGeometry(0.075, 5), { x, y: 0.43 * s, z, rx: -Math.PI / 2 + 0.3, ry: i }), '#ffffff', { tint: 1, glow: 0.12, sway: 1 }))
    parts.push(colorize(place(new THREE.SphereGeometry(0.025, 4, 3), { x, y: 0.44 * s, z }), '#f3d98a', { sway: 1 }))
  })
  return merge(parts)
}

// Low-detail far versions for distant LOD.
export function oakFarGeometry() {
  return merge([
    colorize(place(new THREE.CylinderGeometry(0.25, 0.4, 3, 4), { y: 1.5 }), '#5e4738'),
    colorize(place(new THREE.IcosahedronGeometry(2.1, 0), { y: 3.9, sy: 0.85 }), '#55804a', { tint: 1, shade: 0.4, colorTop: '#86ab64' }),
  ])
}
export function pineFarGeometry() {
  return merge([
    colorize(place(new THREE.CylinderGeometry(0.15, 0.25, 1.6, 4), { y: 0.8 }), '#5c4336'),
    colorize(place(new THREE.ConeGeometry(1.7, 4.6, 5), { y: 3.2 }), '#2f5a4c', { tint: 1, shade: 0.4, colorTop: '#5a8a66' }),
  ])
}
export function blossomFarGeometry() {
  return merge([
    colorize(place(new THREE.CylinderGeometry(0.1, 0.2, 2.6, 4), { y: 1.3 }), '#d8cfc6'),
    colorize(place(new THREE.IcosahedronGeometry(1.3, 0), { y: 3.1 }), '#b996c4', { tint: 1, shade: 0.4, colorTop: '#f0d2e2' }),
  ])
}

export const SPECIES = {
  oak: { build: oakGeometry, far: oakFarGeometry, collider: { radius: 0.38, height: 3.2 }, castShadow: true },
  pine: { build: pineGeometry, far: pineFarGeometry, collider: { radius: 0.26, height: 3 }, castShadow: true },
  blossom: { build: blossomGeometry, far: blossomFarGeometry, collider: { radius: 0.2, height: 2.6 }, castShadow: true },
  bush: { build: bushGeometry, castShadow: true },
  rock: { build: rockGeometry, castShadow: true },
  fern: { build: fernGeometry, doubleSide: true },
  mushroom: { build: mushroomGeometry },
  flower: { build: flowerGeometry, doubleSide: true },
}
