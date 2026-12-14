// Street furniture, market, camp, farm and waterside props. Each builder writes
// geometry in LOCAL space; `put` moves a group into the world and records simple
// colliders (boxes / cylinders, never render meshes).
import * as THREE from 'three'
import { box, P, MAT, jitter, ROOFS, gableRoof } from './kit.js'
import { blob, jaggedRock } from '../../core/geometryUtils.js'

export function put(out, lp, x, y, z, rot = 0) {
  for (const g of lp) { g.rotateY(rot); g.translate(x, y, z) }
  out.parts.push(...lp)
}
/** Box collider given in the group's local frame. */
export function colBox(out, x, y, z, rot, { lx = 0, ly = 0, lz = 0, hx, hy, hz }) {
  const c = Math.cos(rot), s = Math.sin(rot)
  out.colliders.push({ type: 'box', x: x + lx * c + lz * s, y: y + ly, z: z - lx * s + lz * c, hx, hy, hz, ry: rot })
}
export function colCyl(out, x, y, z, radius, halfHeight) { out.colliders.push({ type: 'cylinder', x, y, z, radius, halfHeight }) }

export function barrel(lp, x, z, y = 0, rng, s = 1) {
  lp.push(P(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 0.85 * s, 10), jitter('#8a5f3c', rng, 0.1), { x, y: y + 0.42 * s, z, sx: 1, sz: 1 }, { shade: 0.3 }))
  for (const hy of [0.15, 0.7]) lp.push(P(new THREE.CylinderGeometry(0.335 * s, 0.335 * s, 0.06, 10), MAT.iron, { x, y: y + hy * s, z }))
}
export function crate(lp, x, z, y = 0, rng, s = 0.6, ry = 0) {
  lp.push(P(box(s, s, s), jitter('#a37a52', rng, 0.12), { x, y: y + s / 2, z, ry }, { shade: 0.25 }))
  for (const k of [-1, 1]) lp.push(P(box(s * 1.02, 0.07, 0.07), '#6b4c33', { x, y: y + s / 2 + k * s * 0.35, z: z + s * 0.5, ry }))
}
export function sack(lp, x, z, y = 0, rng) {
  lp.push(P(blob(0.26, 1, 0.12, x * 3), jitter('#d9c79e', rng, 0.08), { x, y: y + 0.22, z, sy: 1.15 }, { shade: 0.3 }))
}
export function lampPost(lp, x, z, y = 0, h = 2.6) {
  lp.push(P(new THREE.CylinderGeometry(0.06, 0.1, h, 6), MAT.iron, { x, y: y + h / 2, z }))
  lp.push(P(box(0.55, 0.05, 0.05), MAT.iron, { x: x + 0.22, y: y + h - 0.05, z }))
  lp.push(P(box(0.24, 0.32, 0.24), '#ffd59a', { x: x + 0.45, y: y + h - 0.32, z }, { glow: 2.6 }))
  lp.push(P(new THREE.ConeGeometry(0.22, 0.18, 4).rotateY(Math.PI / 4), MAT.iron, { x: x + 0.45, y: y + h - 0.08, z }))
  // a hanging flower basket on the other side of the post
  const bx = x - 0.32, by = y + h - 0.75
  lp.push(P(box(0.32, 0.03, 0.03), MAT.iron, { x: x - 0.16, y: y + h - 0.35, z }))
  lp.push(P(new THREE.CylinderGeometry(0.006, 0.006, 0.32, 3), MAT.iron, { x: bx, y: by + 0.24, z }))
  lp.push(P(new THREE.SphereGeometry(0.2, 9, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#7a5a3a', { x: bx, y: by + 0.06, z }, { shade: 0.3 }))
  lp.push(P(new THREE.IcosahedronGeometry(0.22, 1), '#5f8f4a', { x: bx, y: by + 0.1, z, sy: 0.6 }, { sway: 0.3 }))
  const cols = ['#D5B6C8', '#9B85BB', '#f0a7c0', '#E5C991']
  for (let k = 0; k < 7; k++) { const a = k * 0.9 + x, r = 0.15 + (k % 2) * 0.06; lp.push(P(new THREE.IcosahedronGeometry(0.045, 0), cols[k % cols.length], { x: bx + Math.cos(a) * r, y: by + 0.12 - (k % 3) * 0.08, z: z + Math.sin(a) * r }, { sway: 0.4 })) }
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.4; lp.push(P(box(0.03, 0.28, 0.03), '#4f7a3e', { x: bx + Math.cos(a) * 0.17, y: by - 0.12, z: z + Math.sin(a) * 0.17 }, { sway: 0.6 })) }
}
export function bench(lp, x, z, y = 0, ry = 0) {
  const g = []
  g.push(P(box(1.6, 0.08, 0.45), '#8a6446', { y: 0.45 }))
  g.push(P(box(1.6, 0.4, 0.07), '#8a6446', { y: 0.75, z: -0.22, rx: -0.15 }))
  for (const s of [-1, 1]) g.push(P(box(0.08, 0.45, 0.4), MAT.iron, { x: s * 0.7, y: 0.22 }))
  for (const p of g) { p.rotateY(ry); p.translate(x, y, z) }
  lp.push(...g)
}
export function planter(lp, x, z, y = 0, rng) {
  lp.push(P(box(1.2, 0.45, 0.6), MAT.stone, { x, y: y + 0.22, z }, { shade: 0.3 }))
  const cols = [MAT.flowerPink, MAT.flowerGold, MAT.flowerViolet, MAT.flowerWhite, '#ff9e7a']
  for (let i = 0; i < 6; i++) lp.push(P(blob(0.16, 0, 0.2, i), i % 2 ? '#5c8a45' : cols[Math.floor(rng() * cols.length)], { x: x + (i / 5 - 0.5) * 0.9, y: y + 0.55, z: z + (rng() - 0.5) * 0.25 }, { glow: 0.06, sway: 0.3 }))
}

export function marketStall(out, x, y, z, rot, rng, goods = 'fruit', colors = ['#c86f6f', '#efe1c4']) {
  const lp = []
  const w = 2.6, d = 1.5
  lp.push(P(box(w, 0.9, d * 0.7), '#8a6446', { y: 0.45, z: 0.2 }, { shade: 0.2 }))
  lp.push(P(box(w + 0.1, 0.08, d * 0.75), '#a37a52', { y: 0.92, z: 0.2 }))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lp.push(P(box(0.1, 2.3, 0.1), MAT.timber, { x: sx * w / 2, y: 1.15, z: sz * d / 2 }))
  const n = 8
  for (let i = 0; i < n; i++) {
    lp.push(P(box(w / n + 0.01, 0.05, d + 0.6), colors[i % 2], { x: (i + 0.5) / n * w - w / 2, y: 2.4, z: 0.1, rx: -0.25 }))
    lp.push(P(new THREE.ConeGeometry(w / n / 2, 0.22, 3).rotateX(Math.PI), colors[i % 2], { x: (i + 0.5) / n * w - w / 2, y: 2.12, z: d / 2 + 0.38 }))
  }
  // goods
  const fruit = ['#e2574c', '#f0b247', '#8bbf4a', '#c06fd0', '#f28c3a']
  if (goods === 'fruit') for (let i = 0; i < 4; i++) {
    lp.push(P(new THREE.CylinderGeometry(0.28, 0.22, 0.18, 8), '#b08654', { x: -0.9 + i * 0.6, y: 1.04, z: 0.35 }))
    const c = fruit[Math.floor(rng() * fruit.length)]
    for (let k = 0; k < 5; k++) lp.push(P(new THREE.SphereGeometry(0.08, 6, 4), c, { x: -0.9 + i * 0.6 + (rng() - 0.5) * 0.25, y: 1.16, z: 0.35 + (rng() - 0.5) * 0.2 }))
  } else if (goods === 'jars') for (let i = 0; i < 9; i++) {
    const c = ['#8ff0d8', '#c49bff', '#ffcf7a', '#f0a7c0'][i % 4]
    lp.push(P(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 7), c, { x: -1 + i * 0.25, y: 1.07, z: 0.3 + (i % 2) * 0.15 }, { glow: 0.5 }))
  } else if (goods === 'cloth') for (let i = 0; i < 5; i++) {
    lp.push(P(box(0.4, 0.12 + i * 0.02, 0.35), ['#9B85BB', '#668F91', '#D5B6C8', '#E5C991', '#A7BD8A'][i], { x: -0.9 + i * 0.45, y: 1.02, z: 0.3 }))
    lp.push(P(box(0.35, 0.8, 0.02), ['#9B85BB', '#668F91', '#D5B6C8', '#E5C991', '#A7BD8A'][(i + 2) % 5], { x: -1 + i * 0.5, y: 1.75, z: -0.6 }, { sway: 0.3 }))
  } else if (goods === 'bread') for (let i = 0; i < 7; i++) {
    lp.push(P(new THREE.SphereGeometry(0.14, 8, 6).scale(1.5, 0.7, 1), '#c88a4a', { x: -1 + i * 0.33, y: 1.04, z: 0.3 }, { shade: -0.3 }))
  }
  crate(lp, w / 2 + 0.4, -0.2, 0, rng, 0.5, 0.3); barrel(lp, -w / 2 - 0.4, -0.3, 0, rng, 0.8); sack(lp, -w / 2 - 0.3, 0.5, 0, rng)
  put(out, lp, x, y, z, rot)
  colBox(out, x, y, z, rot, { ly: 0.6, lz: 0.2, hx: w / 2 + 0.1, hy: 0.6, hz: d * 0.4 })
}

/** String of pennant flags between two world points. */
export function bunting(out, a, b, sag = 0.7, rng) {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.55))
  const cols = ['#c86f6f', '#E5C991', '#668F91', '#9B85BB', '#D5B6C8', '#A7BD8A']
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t
    const y = a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * sag
    const ry = Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2
    out.parts.push(P(new THREE.ConeGeometry(0.15, 0.36, 3).rotateX(Math.PI).scale(1, 1, 0.15), cols[i % cols.length], { x, y: y - 0.18, z, ry }, { sway: 0.9, glow: 0.04 }))
  }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6
    const p0 = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0 - Math.sin(Math.PI * t0) * sag, a[2] + (b[2] - a[2]) * t0]
    const p1 = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1 - Math.sin(Math.PI * t1) * sag, a[2] + (b[2] - a[2]) * t1]
    const g = new THREE.CylinderGeometry(0.015, 0.015, len / 6 + 0.05, 3)
    const dir = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
    g.translate((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2)
    out.parts.push(P(g, '#5a4a40'))
  }
  void rng
}

export function well(out, x, y, z, rot, rng) {
  const lp = []
  lp.push(P(new THREE.CylinderGeometry(1.0, 1.1, 0.9, 14, 1, true), MAT.stone, { y: 0.45 }, { shade: 0.3 }))
  lp.push(P(new THREE.TorusGeometry(1.0, 0.12, 6, 16).rotateX(Math.PI / 2), MAT.stoneDark, { y: 0.9 }))
  lp.push(P(new THREE.CircleGeometry(0.95, 14).rotateX(-Math.PI / 2), '#2f5f66', { y: 0.5 }, { glow: 0.2 }))
  for (const s of [-1, 1]) lp.push(P(box(0.14, 2.2, 0.14), MAT.timber, { x: s * 0.95, y: 1.1 }))
  lp.push(P(new THREE.CylinderGeometry(0.1, 0.1, 2.1, 6).rotateZ(Math.PI / 2), MAT.timberLight, { y: 1.7 }))
  lp.push(P(new THREE.CylinderGeometry(0.16, 0.13, 0.25, 8), '#8a5f3c', { y: 1.2 }))
  const rp = []
  gableRoof(rp, { w: 2.4, d: 1.4, y: 2.2, pitchH: 0.75, color: ROOFS.terracotta, overhang: 0.15, rng })
  for (const g of rp) g.rotateY(Math.PI / 2)
  lp.push(...rp)
  put(out, lp, x, y, z, rot)
  colCyl(out, x, y, z, 1.15, 0.6)
}

export function noticeBoard(out, x, y, z, rot, rng) {
  const lp = []
  for (const s of [-1, 1]) lp.push(P(box(0.14, 2.2, 0.14), MAT.timber, { x: s * 0.85, y: 1.1 }))
  lp.push(P(box(1.8, 1.1, 0.08), '#8a6446', { y: 1.45 }))
  const notes = ['#f4ecd8', '#e9dcb8', '#f0d6d6', '#dce8e4']
  for (let i = 0; i < 7; i++) lp.push(P(box(0.3 + rng() * 0.15, 0.36 + rng() * 0.12, 0.02), notes[i % 4], { x: -0.6 + (i % 4) * 0.4 + rng() * 0.05, y: 1.15 + Math.floor(i / 4) * 0.5 + rng() * 0.05, z: 0.05, rz: (rng() - 0.5) * 0.2 }))
  const rp = []
  gableRoof(rp, { w: 0.6, d: 2.1, y: 2.1, pitchH: 0.35, color: ROOFS.teal, overhang: 0.1, rng })
  for (const g of rp) g.rotateY(Math.PI / 2)
  lp.push(...rp)
  put(out, lp, x, y, z, rot)
  colBox(out, x, y, z, rot, { ly: 1.1, hx: 0.95, hy: 1.1, hz: 0.15 })
}

export function signpost(out, x, y, z, rot, arms = 3, rng) {
  const lp = [P(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 6), MAT.timber, { y: 1.2 })]
  for (let i = 0; i < arms; i++) {
    const a = i * 2.1 + rng() * 0.4
    const g = [P(box(1.1, 0.24, 0.05), jitter('#a37a52', rng, 0.1), { x: 0.5, y: 0 }), P(new THREE.ConeGeometry(0.17, 0.25, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.3), '#a37a52', { x: 1.17 })]
    for (const p of g) { p.rotateY(a); p.translate(0, 2.05 - i * 0.32, 0) }
    lp.push(...g)
  }
  lp.push(P(new THREE.ConeGeometry(0.13, 0.2, 6), MAT.timber, { y: 2.5 }))
  put(out, lp, x, y, z, rot)
  colCyl(out, x, y, z, 0.12, 1.2)
}

export function tent(out, x, y, z, rot, rng, color = '#d9c7a0') {
  const lp = []
  const g = new THREE.CylinderGeometry(0.02, 1.5, 2.1, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, 1.4)
  lp.push(P(g, color, { y: 1.05 }, { shade: 0.35, sway: 0.08 }))
  lp.push(P(box(0.9, 1.3, 0.05), '#3a2f2a', { y: 0.65, z: 1.42, rx: -0.55 }))
  lp.push(P(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 4), MAT.timber, { y: 1.2 }))
  lp.push(P(box(0.5, 0.25, 0.02), '#c86f6f', { y: 2.35, x: 0.25 }, { sway: 0.8 }))
  put(out, lp, x, y, z, rot)
  colBox(out, x, y, z, rot, { ly: 0.8, hx: 1.1, hy: 0.8, hz: 1.4 })
}

export function campfire(out, x, y, z, rng) {
  const lp = []
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; lp.push(P(jaggedRock(0.2, i), '#8a857e', { x: Math.cos(a) * 0.65, y: 0.08, z: Math.sin(a) * 0.65 })) }
  for (let i = 0; i < 4; i++) lp.push(P(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 5).rotateZ(1.2), '#5a3d2a', { y: 0.25, ry: i * 0.8 }))
  lp.push(P(new THREE.ConeGeometry(0.32, 0.8, 6), '#ffb055', { y: 0.55 }, { glow: 3.2 }))
  lp.push(P(new THREE.ConeGeometry(0.18, 0.55, 5), '#fff0b0', { y: 0.5, ry: 0.4 }, { glow: 4 }))
  // log seats
  for (const [a, l] of [[0.3, 1.8], [2.4, 1.6], [4.3, 1.7]]) lp.push(P(new THREE.CylinderGeometry(0.22, 0.22, l, 8).rotateZ(Math.PI / 2), '#6b4c33', { x: Math.cos(a) * 1.9, y: 0.22, z: Math.sin(a) * 1.9, ry: -a + Math.PI / 2 }, { shade: 0.3 }))
  put(out, lp, x, y, z, 0)
  out.emitters.smoke.push([x, y + 1, z])
  out.emitters.fires.push([x, y + 0.8, z])
  void rng
}

export function woodpile(lp, x, z, y = 0, ry = 0, rng) {
  const g = []
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) g.push(P(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 6).rotateX(Math.PI / 2), jitter('#8a6446', rng, 0.15), { x: (i - (5 - r) / 2) * 0.27, y: 0.13 + r * 0.24 }, { shade: 0.2 }))
  for (const p of g) { p.rotateY(ry); p.translate(x, y, z) }
  lp.push(...g)
}

export function dock(out, x, y, z, rot, length = 9, rng) {
  const lp = []
  const w = 1.8
  for (let i = 0; i < length / 0.5; i++) lp.push(P(box(w, 0.1, 0.45), jitter('#9a7656', rng, 0.1), { y: 0, z: i * 0.5 }))
  for (let i = 0; i <= length / 2; i++) for (const s of [-1, 1]) lp.push(P(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 6), '#5e4434', { x: s * (w / 2 + 0.05), y: -0.9, z: i * 2 }))
  lp.push(P(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 6), '#5e4434', { x: w / 2, y: 0.45, z: length - 0.3 }))
  lp.push(P(box(0.2, 0.3, 0.2), '#ffd59a', { x: w / 2, y: 1.0, z: length - 0.3 }, { glow: 2.4 }))
  // little rowing boat moored alongside
  const hull = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.65, 0.4, 1.7)
  lp.push(P(hull, '#7a5a44', { x: w / 2 + 0.9, y: -0.05 + 0.22, z: length * 0.6, rx: 0 }, { shade: -0.3 }))
  lp.push(P(box(1.1, 0.06, 0.25), '#8a6a4e', { x: w / 2 + 0.9, y: 0.1, z: length * 0.6 }))
  put(out, lp, x, y, z, rot)
  colBox(out, x, y, z, rot, { ly: -0.1, lz: length / 2, hx: w / 2, hy: 0.15, hz: length / 2 })
}

export function watchtower(out, x, y, z, rot, rng) {
  const lp = []
  const h = 7
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lp.push(P(new THREE.CylinderGeometry(0.16, 0.22, h, 6), MAT.timber, { x: sx * 1.2, y: h / 2, z: sz * 1.2, rx: sz * 0.04, rz: -sx * 0.04 }))
  for (let k = 1; k < 4; k++) for (const s of [-1, 1]) {
    lp.push(P(box(2.5, 0.1, 0.1), MAT.timberLight, { y: k * 1.7, z: s * 1.2 }))
    lp.push(P(box(0.1, 0.1, 2.5), MAT.timberLight, { y: k * 1.7, x: s * 1.2 }))
  }
  lp.push(P(new THREE.CylinderGeometry(0.03, 0.03, h + 0.3, 4), '#5e4434', { x: -1.25, y: h / 2, z: 0.6, rx: 0.12 }))
  lp.push(P(box(3.2, 0.18, 3.2), '#8a6446', { y: h }))
  for (const s of [-1, 1]) { lp.push(P(box(3.2, 0.8, 0.1), '#8a6446', { y: h + 0.45, z: s * 1.6 })); lp.push(P(box(0.1, 0.8, 3.2), '#8a6446', { y: h + 0.45, x: s * 1.6 })) }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lp.push(P(box(0.14, 2.0, 0.14), MAT.timber, { x: sx * 1.5, y: h + 1, z: sz * 1.5 }))
  const g = new THREE.ConeGeometry(2.6, 1.8, 4).rotateY(Math.PI / 4)
  lp.push(P(g, ROOFS.terracotta[0], { y: h + 2.8 }, { shade: 0.3, colorTop: ROOFS.terracotta[1] }))
  lp.push(P(box(0.4, 0.5, 0.4), '#ffd59a', { y: h + 1.4 }, { glow: 2.2 }))
  lp.push(P(box(0.6, 0.4, 0.02), '#9B85BB', { y: h + 3.6, x: 0.3 }, { sway: 0.9 }))
  lp.push(P(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), MAT.iron, { y: h + 3.6 }))
  put(out, lp, x, y, z, rot)
  colBox(out, x, y, z, rot, { ly: h / 2, hx: 1.4, hy: h / 2 + 0.6, hz: 1.4 })
}

export function cropField(out, x, y, z, rot, w, d, crop, rng) {
  const lp = []
  lp.push(P(box(w, 0.12, d), '#7a5a3e', { y: 0.02 }))
  const rows = Math.floor(d / 0.8)
  const colors = { wheat: ['#e2c46a', '#d4b55a'], cabbage: ['#7fb35a', '#93c46a'], pumpkin: ['#5e8a42', '#ef8a3a'], lavender: ['#8c78c8', '#a28be0'] }[crop]
  for (let r = 0; r < rows; r++) {
    const rz = (r + 0.5) / rows * d - d / 2
    lp.push(P(box(w - 0.3, 0.12, 0.35), '#6b4b33', { y: 0.1, z: rz }))
    const n = Math.floor(w / 0.45)
    for (let i = 0; i < n; i++) {
      const rx = (i + 0.5) / n * w - w / 2
      if (crop === 'wheat') lp.push(P(new THREE.ConeGeometry(0.16, 0.9, 4), jitter(colors[i % 2], rng, 0.08), { x: rx, y: 0.55, z: rz }, { sway: 1 }))
      else if (crop === 'lavender') lp.push(P(new THREE.ConeGeometry(0.15, 0.6, 5), jitter(colors[i % 2], rng, 0.1), { x: rx, y: 0.4, z: rz }, { sway: 0.8, glow: 0.05 }))
      else if (crop === 'pumpkin' && (i + r) % 2 === 0) lp.push(P(new THREE.SphereGeometry(0.22, 8, 6).scale(1, 0.75, 1), colors[1], { x: rx, y: 0.3, z: rz }))
      else lp.push(P(blob(0.2, 0, 0.15, i), jitter(colors[0], rng, 0.1), { x: rx, y: 0.3, z: rz, sy: 0.8 }, { sway: 0.2 }))
    }
  }
  put(out, lp, x, y, z, rot)
}

export function fenceLine(out, pts, rng, color = '#8a6a50') {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    const ry = Math.atan2(bx - ax, bz - az)
    const n = Math.max(1, Math.round(len / 1.4))
    for (let k = 0; k <= n; k++) {
      const t = k / n
      out.parts.push(P(box(0.11, 0.9, 0.11), jitter('#7a5a44', rng, 0.1), { x: ax + (bx - ax) * t, y: ay + (by - ay) * t + 0.4, z: az + (bz - az) * t }))
    }
    for (const hy of [0.35, 0.7]) out.parts.push(P(box(0.06, 0.08, len), color, { x: (ax + bx) / 2, y: (ay + by) / 2 + hy, z: (az + bz) / 2, ry }))
    out.colliders.push({ type: 'box', x: (ax + bx) / 2, y: (ay + by) / 2 + 0.45, z: (az + bz) / 2, hx: 0.08, hy: 0.45, hz: len / 2, ry })
  }
}

export function laundryLine(out, a, b, rng) {
  const cols = ['#f4efe6', '#9B85BB', '#D5B6C8', '#8fc6d0', '#efe1c4']
  for (const p of [a, b]) out.parts.push(P(new THREE.CylinderGeometry(0.05, 0.06, 2, 5), MAT.timber, { x: p[0], y: p[1] + 1, z: p[2] }))
  const n = 5
  for (let i = 0; i < n; i++) {
    const t = (i + 0.7) / (n + 0.6)
    const ry = Math.atan2(b[0] - a[0], b[2] - a[2]) + Math.PI / 2
    out.parts.push(P(box(0.45, 0.55 + rng() * 0.3, 0.02), cols[i % cols.length], { x: a[0] + (b[0] - a[0]) * t, y: a[1] + 1.55 - Math.sin(Math.PI * t) * 0.15, z: a[2] + (b[2] - a[2]) * t, ry }, { sway: 1 }))
  }
}

export function cart(lp, x, z, y = 0, ry = 0, rng) {
  const g = []
  g.push(P(box(1.4, 0.45, 2.0), '#8a6446', { y: 0.75 }, { shade: 0.2 }))
  for (const s of [-1, 1]) g.push(P(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 12).rotateZ(Math.PI / 2), '#5e4434', { x: s * 0.78, y: 0.5, z: -0.3 }))
  g.push(P(box(0.08, 0.08, 1.6), MAT.timber, { x: -0.3, y: 0.55, z: 1.7, rx: 0.3 }))
  g.push(P(box(0.08, 0.08, 1.6), MAT.timber, { x: 0.3, y: 0.55, z: 1.7, rx: 0.3 }))
  for (let i = 0; i < 4; i++) g.push(P(new THREE.SphereGeometry(0.2, 6, 4), ['#ef8a3a', '#e2574c', '#d9c79e', '#8bbf4a'][i], { x: (i % 2 - 0.5) * 0.6, y: 1.1, z: (Math.floor(i / 2) - 0.5) * 0.8 }))
  for (const p of g) { p.rotateY(ry); p.translate(x, y, z) }
  lp.push(...g)
  void rng
}

export function table(lp, x, z, y = 0, rng) {
  lp.push(P(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 10), '#8a6446', { x, y: y + 0.78, z }))
  lp.push(P(new THREE.CylinderGeometry(0.07, 0.12, 0.78, 6), MAT.timber, { x, y: y + 0.39, z }))
  for (let i = 0; i < 3; i++) { const a = i * 2.1; lp.push(P(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 8), '#7a5a44', { x: x + Math.cos(a) * 0.9, y: y + 0.22, z: z + Math.sin(a) * 0.9 })) }
  lp.push(P(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 6), '#d9b06a', { x: x + 0.15, y: y + 0.9, z }))
  lp.push(P(new THREE.SphereGeometry(0.06, 5, 4), '#ffd59a', { x: x - 0.2, y: y + 0.88, z: z + 0.1 }, { glow: 2 }))
  void rng
}
