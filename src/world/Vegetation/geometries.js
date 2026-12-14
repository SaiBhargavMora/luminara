// Procedural, original vegetation assets. Each returns ONE merged BufferGeometry
// so a whole species renders in a single instanced draw call.
import * as THREE from 'three'
import { colorize, place, merge, blob, jaggedRock, paintByNormal } from '../../core/geometryUtils.js'

const swayAbove = (h0, h1) => (x, y) => Math.min(1, Math.max(0, (y - h0) / (h1 - h0)))

// Flared roots that grip the ground around a trunk base.
function roots(parts, r, n, color, seed = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed
    const len = r * (2.2 + ((i * 7 + seed * 3) % 3) * 0.35)
    const root = new THREE.CylinderGeometry(r * 0.12, r * 0.42, len, 5)
    parts.push(colorize(place(root, { x: Math.cos(a) * len * 0.34, y: 0.12, z: Math.sin(a) * len * 0.34, ry: -a, rz: Math.PI / 2 - 0.38 }), color, { shade: 0.3 }))
  }
}

export function oakGeometry() {
  const parts = []
  const trunk = new THREE.CylinderGeometry(0.24, 0.48, 3.0, 9, 4)
  // gentle bend + bark ridges
  const p = trunk.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i))
    const k = 1 + 0.07 * Math.sin(a * 6 + y * 1.5)
    p.setX(i, p.getX(i) * k + Math.sin((y + 1.5) * 0.9) * 0.14); p.setZ(i, p.getZ(i) * k)
  }
  parts.push(colorize(place(trunk, { y: 1.5 }), '#5e4536', { shade: 0.4, colorTop: '#7d5f4a', sway: swayAbove(1, 4) }))
  roots(parts, 0.48, 5, '#5e4536', 0.4)
  const branches = [[0.55, 2.7, 0, -0.95, 0, 1.7], [-0.5, 2.9, 0.2, 0.85, 0.3, 1.5], [0.1, 3.0, -0.5, 0.2, -0.9, 1.4], [0.2, 3.2, 0.5, -0.3, 0.8, 1.3]]
  for (const [x, y, z, rz, rx, l] of branches) parts.push(colorize(place(new THREE.CylinderGeometry(0.06, 0.14, l, 5), { x, y, z, rz, rx }), '#5e4536', { sway: 0.4 }))
  const blobs = [
    [0, 4.2, 0, 1.75], [1.3, 3.6, 0.4, 1.2], [-1.2, 3.7, -0.3, 1.25], [0.2, 3.5, -1.2, 1.1], [-0.3, 4.9, 0.6, 1.05], [0.7, 3.4, 1.2, 1.0],
    [-0.9, 3.4, 1.0, 0.85], [1.0, 4.6, -0.6, 0.9], [-1.4, 4.4, 0.4, 0.75],
  ]
  blobs.forEach(([x, y, z, r], i) => {
    parts.push(colorize(place(blob(r, 2, 0.2, i * 1.7, 0.82), { x, y, z }), '#43703f', { tint: 1, shade: 0.6, colorTop: '#97bb6c', sway: 0.6 + y * 0.08 }))
  })
  return merge(parts)
}

export function mapleGeometry() {
  const parts = []
  const trunk = new THREE.CylinderGeometry(0.16, 0.32, 2.6, 7, 3)
  const p = trunk.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) + Math.sin((y + 1.3) * 1.1) * 0.1) }
  parts.push(colorize(place(trunk, { y: 1.3 }), '#6a5244', { shade: 0.35, sway: swayAbove(1, 4) }))
  roots(parts, 0.32, 4, '#6a5244', 1.1)
  // stacked, slightly flattened layers: a tall rounded crown
  const layers = [[0, 3.0, 0, 1.45, 0.7], [0.3, 3.8, 0.2, 1.3, 0.75], [-0.25, 4.5, -0.1, 1.05, 0.8], [0.1, 5.1, 0.1, 0.7, 0.9], [0.9, 3.3, -0.5, 0.8, 0.8], [-0.9, 3.5, 0.5, 0.85, 0.8]]
  layers.forEach(([x, y, z, r, sq], i) => parts.push(colorize(place(blob(r, 2, 0.24, i * 2.9 + 1, sq), { x, y, z }), '#b5643a', { tint: 1, shade: 0.55, colorTop: '#f0b25a', sway: 0.55 + y * 0.08 })))
  return merge(parts)
}

export function birchGeometry() {
  const parts = []
  for (const [x, z, h, lean] of [[0, 0, 4.6, 0.05], [0.45, 0.3, 3.6, -0.14]]) {
    parts.push(colorize(place(new THREE.CylinderGeometry(0.07, 0.13, h, 6), { x, y: h / 2, z, rz: lean }), '#eeeae2', { shade: 0.25, sway: swayAbove(1.5, h) }))
    for (let k = 0; k < 7; k++) parts.push(colorize(place(new THREE.BoxGeometry(0.15, 0.05, 0.06), { x: x - Math.sin(lean) * (0.4 + k * 0.55), y: 0.4 + k * 0.55, z: z + 0.09, ry: k }), '#3a3634', { sway: swayAbove(1.5, h) }))
  }
  const leaves = [[0, 4.4, 0, 0.9], [0.4, 3.7, 0.3, 0.75], [-0.3, 3.9, -0.3, 0.7], [0.6, 3.1, 0.4, 0.6], [0.1, 5.0, 0.1, 0.55]]
  leaves.forEach(([x, y, z, r], i) => parts.push(colorize(place(blob(r, 1, 0.3, i * 4.1, 1.1), { x, y, z }), '#7ea852', { tint: 1, shade: 0.45, colorTop: '#cfe08a', sway: 0.8 })))
  return merge(parts)
}

export function willowGeometry() {
  const parts = []
  const trunk = new THREE.CylinderGeometry(0.28, 0.55, 2.6, 8, 3)
  const p = trunk.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin((y + 1.3) * 0.8) * 0.25) }
  parts.push(colorize(place(trunk, { y: 1.3 }), '#5b4a3c', { shade: 0.4, sway: swayAbove(1, 4) }))
  roots(parts, 0.55, 6, '#5b4a3c', 0.2)
  parts.push(colorize(place(blob(2.0, 2, 0.2, 7, 0.55), { y: 3.6 }), '#6f9a52', { tint: 1, shade: 0.5, colorTop: '#b9d47c', sway: 0.6 }))
  // hanging curtains of leaves
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.1
    const r = 1.6 + (i % 4) * 0.18
    const len = 1.8 + ((i * 5) % 7) * 0.22
    const strand = new THREE.ConeGeometry(0.2, len, 4).rotateX(Math.PI)
    parts.push(colorize(place(strand, { x: Math.cos(a) * r, y: 3.5 - len / 2, z: Math.sin(a) * r }), '#5f8a48', { tint: 1, shade: 0.4, colorTop: '#a6c674', sway: (x, y) => Math.min(1.6, Math.max(0.3, (3.6 - y) * 0.6)) }))
  }
  return merge(parts)
}

export function saplingGeometry() {
  const parts = []
  parts.push(colorize(place(new THREE.CylinderGeometry(0.03, 0.06, 1.3, 5), { y: 0.65 }), '#6b5040', { sway: swayAbove(0.2, 1.3) }))
  ;[[0, 1.35, 0, 0.42], [0.22, 1.05, 0.1, 0.3], [-0.2, 1.15, -0.1, 0.3]].forEach(([x, y, z, r], i) => parts.push(colorize(place(blob(r, 1, 0.25, i * 3 + 2), { x, y, z }), '#5b8a4a', { tint: 1, shade: 0.4, colorTop: '#a6c674', sway: 0.9 })))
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
  for (let i = 0; i < 9; i++) {
    const frond = new THREE.PlaneGeometry(0.26, 1.2, 1, 4)
    const fp = frond.attributes.position
    for (let k = 0; k < fp.count; k++) {
      const y = fp.getY(k) + 0.55
      fp.setXYZ(k, fp.getX(k) * (1 - y * 0.7), y, -y * y * 0.45) // taper + arch
    }
    parts.push(colorize(place(frond, { ry: (i / 9) * Math.PI * 2 + i * 0.3, rx: -0.3 - (i % 3) * 0.12 }), '#3f6e45', { tint: 1, shade: 0.5, colorTop: '#8fbe72', sway: swayAbove(0, 0.9) }))
  }
  const g = merge(parts)
  const nrm = g.attributes.normal
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, nrm.getX(i) * 0.4, 1, nrm.getZ(i) * 0.4)
  return g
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

// A tuft of tapered blades; instance colour comes from the ground under it, so
// dense grass always blends into the terrain palette.
export function grassGeometry() {
  const parts = []
  const n = 11
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + i * 0.7
    const h = 0.3 + ((i * 37) % 10) * 0.03
    const blade = new THREE.BufferGeometry()
    const w = 0.085
    // 3-segment tapered, curved blade
    const v = [], idx = []
    for (let k = 0; k <= 3; k++) {
      const t = k / 3, bw = w * (1 - t * 0.9)
      const bend = t * t * 0.16
      v.push(-bw, t * h, bend, bw, t * h, bend)
    }
    for (let k = 0; k < 3; k++) { const o = k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    blade.setIndex(idx)
    blade.computeVertexNormals()
    const r = 0.1 + (i % 3) * 0.1
    parts.push(colorize(place(blade, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: -a + Math.PI / 2 + (i % 2) * 0.6, rx: -0.12 }), '#b4c690', { tint: 1, shade: 0.38, colorTop: '#ffffff', sway: (x, y) => Math.min(1, y / 0.5) * 1.6 }))
  }
  // normals pointing up make tufts read as soft ground cover, not dark slivers
  const g = merge(parts)
  const nrm = g.attributes.normal
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, nrm.getX(i) * 0.3, 1, nrm.getZ(i) * 0.3)
  nrm.needsUpdate = true
  return g
}

export function cloverGeometry() {
  const parts = []
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, r = 0.12 + (i % 3) * 0.1
    parts.push(colorize(place(new THREE.CircleGeometry(0.13 + (i % 2) * 0.05, 6), { x: Math.cos(a) * r, y: 0.04 + i * 0.006, z: Math.sin(a) * r, rx: -Math.PI / 2 }), '#5f8f4a', { tint: 1, shade: 0, colorTop: '#5f8f4a' }))
  }
  parts.push(colorize(place(new THREE.SphereGeometry(0.035, 5, 3), { y: 0.12 }), '#f4efe6', { glow: 0.15 }))
  return merge(parts)
}

export function litterGeometry() {
  // fallen leaves and twigs on the forest floor
  const parts = []
  const cols = ['#6f5a3a', '#86703f', '#5e4a34', '#7a6440']
  for (let i = 0; i < 9; i++) {
    const a = i * 2.1, r = 0.15 + (i % 4) * 0.14
    const leaf = new THREE.CircleGeometry(0.09, 4).scale(1, 1.6, 1)
    parts.push(colorize(place(leaf, { x: Math.cos(a) * r, y: 0.03 + i * 0.004, z: Math.sin(a) * r, rx: -Math.PI / 2, rz: a }), cols[i % 4], { tint: 0.4 }))
  }
  parts.push(colorize(place(new THREE.CylinderGeometry(0.015, 0.02, 0.6, 3), { y: 0.03, rz: Math.PI / 2, ry: 0.7 }), '#5e4434', {}))
  return merge(parts)
}

export function logGeometry() {
  const parts = []
  const log = new THREE.CylinderGeometry(0.34, 0.4, 3.6, 9, 3)
  const p = log.attributes.position
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.06 * Math.sin(a * 5 + p.getY(i) * 2); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) }
  const g = colorize(place(log, { y: 0.3, rz: Math.PI / 2 }), '#6b5040', { shade: 0.35 })
  paintByNormal(g, '#6f9a4f', 0.85, 0.55) // moss along the top
  parts.push(g)
  // pale cut ends with rings
  for (const s of [-1, 1]) parts.push(colorize(place(new THREE.CircleGeometry(0.36, 9), { x: s * 1.81, y: 0.3, ry: s * Math.PI / 2 }), '#c9a77c', {}))
  // shelf fungi and a branch stub
  for (let i = 0; i < 4; i++) parts.push(colorize(place(new THREE.CylinderGeometry(0.16 - i * 0.02, 0.2 - i * 0.02, 0.05, 8, 1, false, 0, Math.PI), { x: -0.8 + i * 0.32, y: 0.38 + (i % 2) * 0.12, z: 0.36, ry: Math.PI }), '#e8c78a', { glow: 0.05 }))
  parts.push(colorize(place(new THREE.CylinderGeometry(0.06, 0.1, 0.8, 5), { x: 0.6, y: 0.8, z: -0.1, rz: -0.5 }), '#6b5040', {}))
  // ferns tucked at one end
  for (let i = 0; i < 4; i++) parts.push(colorize(place(blob(0.25, 0, 0.3, i), { x: 1.5 + (i % 2) * 0.3, y: 0.18, z: -0.45 + i * 0.3, sy: 0.6 }), '#4f7f3f', { tint: 1, sway: 0.4 }))
  return merge(parts)
}

export function stumpGeometry() {
  const parts = []
  const st = new THREE.CylinderGeometry(0.42, 0.5, 0.7, 9, 1)
  parts.push(colorize(place(st, { y: 0.35 }), '#6b5040', { shade: 0.35 }))
  parts.push(colorize(place(new THREE.CircleGeometry(0.42, 9), { y: 0.705, rx: -Math.PI / 2 }), '#c9a77c', {}))
  parts.push(colorize(place(new THREE.TorusGeometry(0.25, 0.015, 3, 12), { y: 0.71, rx: -Math.PI / 2 }), '#a5835c', {}))
  roots(parts, 0.5, 5, '#6b5040', 0.9)
  for (let i = 0; i < 3; i++) {
    const x = 0.5 + i * 0.12, z = 0.2 - i * 0.18
    parts.push(colorize(place(new THREE.CylinderGeometry(0.025, 0.035, 0.2, 5), { x, y: 0.1, z }), '#eee5d6', {}))
    parts.push(colorize(place(new THREE.SphereGeometry(0.08, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), { x, y: 0.19, z }), '#ffffff', { tint: 1, glow: 0.8 }))
  }
  return merge(parts)
}

export function bigShroomGeometry() {
  // storybook mushroom taller than the player, with a glowing spotted cap
  const parts = []
  const stem = new THREE.CylinderGeometry(0.22, 0.34, 2.2, 9, 3)
  const p = stem.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin((y + 1.1) * 1.3) * 0.12) }
  parts.push(colorize(place(stem, { y: 1.1 }), '#efe6d6', { shade: 0.3, sway: swayAbove(0.5, 2.4) }))
  parts.push(colorize(place(new THREE.SphereGeometry(1.15, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), { x: 0.12, y: 2.15, sy: 0.6 }), '#ffffff', { tint: 1, glow: 0.45, shade: -0.2, sway: 0.15 }))
  parts.push(colorize(place(new THREE.CylinderGeometry(1.12, 0.3, 0.2, 14, 1, true), { x: 0.12, y: 2.05 }), '#f5e8d8', { glow: 0.25 }))
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.35 + (i % 3) * 0.25
    parts.push(colorize(place(new THREE.SphereGeometry(0.11, 6, 4), { x: 0.12 + Math.cos(a) * r, y: 2.15 + Math.sqrt(Math.max(0, 1 - (r / 1.15) ** 2)) * 0.68, z: Math.sin(a) * r, sy: 0.4 }), '#fff6e6', { glow: 1.2 }))
  }
  for (let i = 0; i < 3; i++) parts.push(colorize(place(new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), { x: 0.6 + i * 0.25, y: 0.12, z: 0.3 - i * 0.3, sy: 0.7 }), '#ffffff', { tint: 1, glow: 0.8 }))
  return merge(parts)
}

export function reedGeometry() {
  const parts = []
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39, r = 0.05 + (i % 4) * 0.08, h = 1.0 + ((i * 13) % 7) * 0.1
    parts.push(colorize(place(new THREE.CylinderGeometry(0.008, 0.02, h, 3), { x: Math.cos(a) * r, y: h / 2, z: Math.sin(a) * r, rz: Math.cos(a) * 0.08 }), '#6f8f4a', { tint: 0.5, colorTop: '#b5c47a', sway: swayAbove(0, h) }))
    if (i % 3 === 0) parts.push(colorize(place(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 5), { x: Math.cos(a) * r, y: h - 0.05, z: Math.sin(a) * r }), '#6b4b33', { sway: 1 }))
  }
  return merge(parts)
}

export function lilyGeometry() {
  const parts = []
  ;[[0, 0, 0.42], [0.7, 0.35, 0.3], [-0.45, 0.6, 0.26], [0.25, -0.65, 0.34]].forEach(([x, z, r], i) => {
    parts.push(colorize(place(new THREE.CircleGeometry(r, 10, 0.35, Math.PI * 2 - 0.35), { x, y: 0.01 + i * 0.003, z, rx: -Math.PI / 2, rz: i * 1.7 }), '#4f8a4a', { tint: 1, colorTop: '#4f8a4a' }))
  })
  for (let k = 0; k < 6; k++) parts.push(colorize(place(new THREE.ConeGeometry(0.06, 0.16, 3), { x: 0.05 + Math.cos(k) * 0.07, y: 0.08, z: 0.05 + Math.sin(k) * 0.07, rz: Math.cos(k) * 0.6, rx: -Math.sin(k) * 0.6 }), '#f6d3e4', { glow: 0.5 }))
  parts.push(colorize(place(new THREE.SphereGeometry(0.04, 5, 3), { x: 0.05, y: 0.1, z: 0.05 }), '#ffe27a', { glow: 0.8 }))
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

export function mapleFarGeometry() {
  return merge([
    colorize(place(new THREE.CylinderGeometry(0.15, 0.3, 2.6, 4), { y: 1.3 }), '#6a5244'),
    colorize(place(new THREE.IcosahedronGeometry(1.5, 0), { y: 3.9, sy: 1.25 }), '#b5643a', { tint: 1, shade: 0.4, colorTop: '#f0b25a' }),
  ])
}
export function birchFarGeometry() {
  return merge([
    colorize(place(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 4), { y: 2.2 }), '#eeeae2'),
    colorize(place(new THREE.IcosahedronGeometry(1.0, 0), { y: 4.1, sy: 1.3 }), '#7ea852', { tint: 1, shade: 0.4, colorTop: '#cfe08a' }),
  ])
}
export function willowFarGeometry() {
  return merge([
    colorize(place(new THREE.CylinderGeometry(0.3, 0.5, 2.6, 4), { y: 1.3 }), '#5b4a3c'),
    colorize(place(new THREE.ConeGeometry(2.3, 3.4, 6), { y: 2.6 }), '#6f9a52', { tint: 1, shade: 0.3, colorTop: '#b9d47c' }),
  ])
}

export const SPECIES = {
  oak: { build: oakGeometry, far: oakFarGeometry, collider: { radius: 0.38, height: 3.2 }, castShadow: true },
  pine: { build: pineGeometry, far: pineFarGeometry, collider: { radius: 0.26, height: 3 }, castShadow: true },
  blossom: { build: blossomGeometry, far: blossomFarGeometry, collider: { radius: 0.2, height: 2.6 }, castShadow: true },
  bush: { build: bushGeometry, castShadow: true },
  rock: { build: rockGeometry, castShadow: true },
  fern: { build: fernGeometry, doubleSide: true, upNormals: true },
  mushroom: { build: mushroomGeometry },
  flower: { build: flowerGeometry, doubleSide: true },
  maple: { build: mapleGeometry, far: mapleFarGeometry, castShadow: true },
  birch: { build: birchGeometry, far: birchFarGeometry, castShadow: true },
  willow: { build: willowGeometry, far: willowFarGeometry, castShadow: true },
  sapling: { build: saplingGeometry, castShadow: true },
  grass: { build: grassGeometry, doubleSide: true, upNormals: true },
  clover: { build: cloverGeometry },
  litter: { build: litterGeometry },
  log: { build: logGeometry, castShadow: true },
  stump: { build: stumpGeometry, castShadow: true },
  bigshroom: { build: bigShroomGeometry, castShadow: true },
  reed: { build: reedGeometry, doubleSide: true, upNormals: true },
  lily: { build: lilyGeometry, doubleSide: true },
}
