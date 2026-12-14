// Mossmere Village: the named shops, the square, the market, homes and the farm.
// Built from the kit and props, then merged into a few draw calls.
import * as THREE from 'three'
import { getHeight } from '../Terrain/heightfield.js'
import { rngFor } from '../../core/random.js'
import { blob } from '../../core/geometryUtils.js'
import { house, box, P, MAT, ROOFS, jitter, spireRoof, windowAt, doorAt, chimney, gableRoof, ivy, signBoard } from './kit.js'
import { put, colBox, colCyl, barrel, crate, sack, lampPost, bench, planter, marketStall, bunting, well, noticeBoard, signpost, cropField, fenceLine, laundryLine, cart, table, woodpile } from './props.js'
import { BUILDINGS, MARKET, FIELDS, SQUARE } from '../Regions/settlements.js'

const COTTAGE_STYLES = [
  { wall: MAT.plaster, roof: ROOFS.slate, shutters: '#4f7f86', dormers: 1, ridgeX: true },
  { wall: MAT.plasterWarm, roof: ROOFS.terracotta, shutters: '#8a5a8f', crossGable: true, ridgeX: true },
  { wall: MAT.plaster, roof: ROOFS.plum, shutters: '#5e7f4a', floors: 2, jetty: true, stoneGround: true, ridgeX: true, dormers: 0 },
  { wall: '#a3825e', timber: false, roof: ROOFS.thatch, shutters: '#4d6b8a', porch: true, ridgeX: true, moss: 0.25 },
]

function finish(out, lp, emit, b, y) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot)
  const tf = (p) => [b.x + p[0] * c + p[2] * s, y + p[1], b.z - p[0] * s + p[2] * c]
  for (const e of emit.smoke) out.emitters.smoke.push(tf(e))
  for (const e of emit.fires ?? []) out.emitters.fires.push(tf(e))
  for (const d of emit.doors ?? []) {
    // hinge on the door's left edge (seen from outside), just proud of the wall
    const hinge = tf([d.x - d.w / 2, d.y, d.z + 0.04])
    out.doors.push({ id: b.id, building: b, hinge, rot: b.rot, w: d.w, h: d.h, color: d.color, noLeaf: b.kind === 'barn',
      front: tf([d.x, d.y, d.z + 1.15]), sill: tf([d.x, d.y, d.z]) })
  }
  put(out, lp, b.x, y, b.z, b.rot)
}

function garden(out, b, y, rng, { fenceBack = true, laundry = false, veg = false } = {}) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot)
  const L = (lx, lz) => { const wx = b.x + lx * c + lz * s, wz = b.z - lx * s + lz * c; return [wx, getHeight(wx, wz), wz] }
  const hw = b.w / 2 + 2.2, front = b.d / 2 + 3.2, back = -b.d / 2 - (fenceBack ? 4.5 : 2)
  const gateL = -0.9, gateR = 0.9
  fenceLine(out, [L(gateL, front), L(-hw, front), L(-hw, back), L(hw, back), L(hw, front), L(gateR, front)], rng)
  const lp = []
  if (laundry) laundryLine(out, L(-hw + 0.8, back + 1.2), L(hw - 0.8, back + 1.4), rng)
  if (veg) for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) lp.push(P(blob(0.22, 0, 0.15, i * 4 + k), jitter('#7fb35a', rng, 0.12), { x: -hw + 1 + k * 0.7, y: 0.2, z: back + 1 + i * 0.8, sy: 0.7 }, { sway: 0.2 }))
  woodpile(lp, hw - 0.8, -b.d / 2 - 0.6, 0, Math.PI / 2, rng)
  if (rng() < 0.6) bench(lp, -hw + 1.2, b.d / 2 + 1.6, 0, Math.PI / 2)
  barrel(lp, b.w / 2 + 0.5, b.d / 2 - 0.4, 0, rng, 0.9)
  // flower borders inside the front fence, either side of the gate
  for (const [x0, x1] of [[-hw + 0.45, gateL - 0.35], [gateR + 0.35, hw - 0.45]]) flowerBed(lp, x0, x1, front - 0.45, rng)
  // stepping stones from the gate to the door
  const steps = 4
  for (let i = 0; i < steps; i++) {
    const z = front - 0.5 - (i + 0.5) * ((front - 0.5 - (b.d / 2 + 0.5)) / steps)
    lp.push(P(new THREE.CylinderGeometry(0.28 + rng() * 0.08, 0.3 + rng() * 0.08, 0.06, 7), jitter(MAT.stone, rng, 0.08), { x: (rng() - 0.5) * 0.2, y: 0.03, z, ry: rng() * 3 }, { shade: 0.2 }))
  }
  // potted plants by the door
  for (const sx of [-1, 1]) if (rng() < 0.7) pottedShrub(lp, sx * 0.95, b.d / 2 + 0.45, rng)
  // a small fruit tree in the back garden
  if (!laundry) {
    const tx = hw - 1.3, tz = back + 1.3
    fruitTree(lp, tx, tz, rng)
    const [wx, , wz] = L(tx, tz)
    colCyl(out, wx, y, wz, 0.14, 1.0)
  }
  put(out, lp, b.x, y, b.z, b.rot)
}

const FLOWER_COLS = ['#D5B6C8', '#9B85BB', '#E5C991', '#f0a7c0', '#f4efe6', '#c86f6f', '#e39b5c']
function flowerBed(lp, x0, x1, z, rng) {
  const len = x1 - x0
  if (len < 0.6) return
  lp.push(P(box(len, 0.12, 0.6), '#5a4232', { x: (x0 + x1) / 2, y: 0.04, z }, { shade: 0.2 }))
  const n = Math.max(2, Math.round(len / 0.38))
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * (len / n) + (rng() - 0.5) * 0.12, zz = z + (rng() - 0.5) * 0.25
    const hgt = 0.25 + rng() * 0.25
    lp.push(P(blob(0.17, 0, 0.2, i), jitter('#5f8f4a', rng, 0.12), { x, y: hgt * 0.5, z: zz, sy: hgt * 3 }, { sway: 0.25 }))
    const col = FLOWER_COLS[Math.floor(rng() * FLOWER_COLS.length)]
    for (let k = 0; k < 3; k++) lp.push(P(new THREE.IcosahedronGeometry(0.055 + rng() * 0.03, 0), jitter(col, rng, 0.08), { x: x + (rng() - 0.5) * 0.24, y: hgt + 0.05 + rng() * 0.1, z: zz + (rng() - 0.5) * 0.22 }, { sway: 0.4 }))
  }
}

function pottedShrub(lp, x, z, rng) {
  lp.push(P(new THREE.CylinderGeometry(0.2, 0.15, 0.32, 9), jitter('#b0603e', rng, 0.06), { x, y: 0.16, z }, { shade: 0.25 }))
  lp.push(P(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 9), '#9a4f33', { x, y: 0.32, z }))
  lp.push(P(blob(0.24, 1, 0.22, x * 7), jitter('#557f45', rng, 0.1), { x, y: 0.55, z, sy: 1.15 }, { sway: 0.2 }))
  if (rng() < 0.6) { const col = FLOWER_COLS[Math.floor(rng() * FLOWER_COLS.length)]; for (let k = 0; k < 5; k++) lp.push(P(new THREE.IcosahedronGeometry(0.05, 0), col, { x: x + (rng() - 0.5) * 0.36, y: 0.55 + rng() * 0.3, z: z + (rng() - 0.5) * 0.36 })) }
}

function fruitTree(lp, x, z, rng) {
  lp.push(P(new THREE.CylinderGeometry(0.09, 0.14, 1.7, 7), '#6b4c33', { x, y: 0.85, z, rz: (rng() - 0.5) * 0.12 }, { shade: 0.3 }))
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + rng(), r = i === 0 ? 0 : 0.45
    lp.push(P(blob(0.6 + rng() * 0.15, 1, 0.2, i + x), jitter('#5e8a46', rng, 0.1), { x: x + Math.cos(a) * r, y: 2.0 + (i === 0 ? 0.35 : rng() * 0.2), z: z + Math.sin(a) * r, sy: 0.85 }, { sway: 0.5, shade: 0.35 }))
  }
  const fruit = rng() < 0.5 ? '#c8402e' : '#e0b04a'
  for (let k = 0; k < 9; k++) { const a = rng() * 6.28, r = 0.5 + rng() * 0.35; lp.push(P(new THREE.IcosahedronGeometry(0.06, 0), fruit, { x: x + Math.cos(a) * r, y: 1.75 + rng() * 0.6, z: z + Math.sin(a) * r }, { sway: 0.5 })) }
}

function cottage(out, b, y, rng) {
  const style = COTTAGE_STYLES[b.style % COTTAGE_STYLES.length]
  const h = house({ ...style, w: b.w, d: b.d, ivy: rng() < 0.6 ? [{ x: b.w * 0.3, z: b.d / 2 + 0.05, w: 1.3, h: 2 }] : null }, rng)
  finish(out, h.parts, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2 - 0.3, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  garden(out, b, y, rng, { laundry: b.style % 2 === 0, veg: b.style % 2 === 1 })
}

function inn(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, floors: 2, jetty: true, wall: MAT.plasterWarm, roof: ROOFS.teal, shutters: '#7a4f3a', dormers: 3, porch: true, sign: { color: MAT.gold, icon: 'mug' }, ridgeX: true,
    chimneys: [{ x: -b.w * 0.32, z: -b.d * 0.1 }, { x: b.w * 0.34, z: -b.d * 0.2 }], ivy: [{ x: -b.w * 0.35, z: b.d / 2 + 0.3, w: 1.6, h: 3.4 }] }, rng)
  const lp = h.parts
  // outdoor seating and barrels
  for (const [tx, tz] of [[-3, 6.2], [0.2, 7], [3.4, 6.2]]) table(lp, tx, tz, 0, rng)
  for (let i = 0; i < 3; i++) barrel(lp, b.w / 2 + 0.6, -1 + i * 0.75, 0, rng)
  // stable lean-to on the side
  const sx = b.w / 2 + 2.2
  for (const sz of [-1.8, 1.8]) lp.push(P(box(0.18, 2.4, 0.18), MAT.timber, { x: sx + 1.2, y: 1.2, z: sz }))
  lp.push(P(box(2.8, 0.14, 4.4), ROOFS.teal[0], { x: sx + 0.1, y: 2.55, rz: 0.25 }))
  for (let i = 0; i < 3; i++) lp.push(P(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 10).rotateZ(Math.PI / 2), '#d8bd6a', { x: sx + 0.3, y: 0.45 + (i === 2 ? 0.8 : 0), z: -1 + i * 0.9 - (i === 2 ? 0.5 : 0) }, { shade: 0.2 }))
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  colBox(out, b.x, y, b.z, b.rot, { lx: sx + 0.3, ly: 0.7, hx: 0.6, hy: 0.7, hz: 1.6 })
}

function library(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, floors: 2, floorH: 2.9, stoneGround: true, wall: '#ddd3c2', roof: ROOFS.slate, shutters: null, glass: '#ffe2a8', ridgeX: true, dormers: 2, sign: { color: '#bde8ff', icon: 'book' }, flowerBoxes: false,
    chimneys: [{ x: b.w * 0.3, z: 0 }] }, rng)
  const lp = h.parts
  // round reading tower with a star-spire
  const tx = -b.w / 2 - 0.6, tz = -b.d / 2 + 0.8
  lp.push(P(new THREE.CylinderGeometry(1.7, 1.9, 8.4, 14), MAT.stone, { x: tx, y: 4.2, z: tz }, { shade: 0.35 }))
  for (let i = 0; i < 5; i++) { const a = i * 1.25 + 0.4; windowAt(lp, { x: tx + Math.sin(a) * 1.75, y: 2.2 + (i % 2) * 3.2, z: tz + Math.cos(a) * 1.75, ry: a, w: 0.5, h: 1.2, glass: '#bde8ff', glow: 1.5, rng }) }
  const sp = []
  spireRoof(sp, { r: 2.2, y: 8.4, h: 4.2, color: ROOFS.slate, twist: 0.2, rng })
  for (const g of sp) g.translate(tx, 0, tz)
  lp.push(...sp)
  // stone string courses and a crenellated walk under the spire
  for (const ty of [2.9, 6.1]) lp.push(P(new THREE.CylinderGeometry(1.8, 1.8, 0.18, 14), MAT.stoneDark, { x: tx, y: ty, z: tz }))
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; lp.push(P(box(0.4, 0.4, 0.3), MAT.stone, { x: tx + Math.sin(a) * 1.85, y: 8.5, z: tz + Math.cos(a) * 1.85, ry: a })) }
  ivy(lp, { x: tx + 1.2, y: 0.3, z: tz + 1.35, ry: 0.7, w: 1.2, h: 3.5, rng })
  // tall front windows with book-stack silhouettes inside
  for (const s of [-1, 1]) {
    windowAt(lp, { x: s * 2, y: 1.9, z: b.d / 2 + 0.05, w: 1.1, h: 1.9, glass: '#ffe2a8', glow: 1.6, rng })
    for (let k = 0; k < 5; k++) lp.push(P(box(0.14, 0.5 + rng() * 0.3, 0.1), ['#6c5486', '#4d6472', '#9b5f4c', '#5e7f4a'][k % 4], { x: s * 2 - 0.35 + k * 0.17, y: 1.25, z: b.d / 2 - 0.05 }))
  }
  // reading bench and a globe outside
  bench(lp, 2.8, b.d / 2 + 2.2, 0, 0)
  lp.push(P(new THREE.SphereGeometry(0.35, 12, 8), '#668F91', { x: -2.8, y: 1.3, z: b.d / 2 + 1.6 }, { glow: 0.3 }))
  lp.push(P(new THREE.CylinderGeometry(0.05, 0.25, 0.95, 6), MAT.gold, { x: -2.8, y: 0.47, z: b.d / 2 + 1.6 }))
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  const c = Math.cos(b.rot), s = Math.sin(b.rot)
  colCyl(out, b.x + tx * c + tz * s, y, b.z - tx * s + tz * c, 1.9, 4.2)
}

function store(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, floors: 2, wall: MAT.plaster, roof: ROOFS.moss, shutters: '#a4583f', dormers: 1, ridgeX: true, sign: { color: MAT.gold, icon: 'coin' }, awning: { colors: ['#5f8a5a', '#efe1c4'], w: b.w * 0.8 }, doorX: -1.4 }, rng)
  const lp = h.parts
  for (let i = 0; i < 4; i++) crate(lp, 1.0 + (i % 2) * 0.65, b.d / 2 + 1.0 + Math.floor(i / 2) * 0.65, 0, rng, 0.55, rng() * 0.3)
  crate(lp, 1.3, b.d / 2 + 1.3, 0.55, rng, 0.45)
  for (let i = 0; i < 3; i++) sack(lp, 2.4, b.d / 2 + 0.6 + i * 0.55, 0, rng)
  barrel(lp, -b.w / 2 - 0.5, b.d / 2 - 0.3, 0, rng)
  cart(lp, -b.w / 2 - 2.2, 1.0, 0, 0.3, rng)
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
}

function potion(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, floors: 1, floorH: 2.6, stoneGround: true, roofType: 'spire', roof: ROOFS.plum, twist: 1.3, glass: MAT.glassViolet, sign: { color: '#c49bff', icon: 'bottle' }, flowerBoxes: false, chimneys: [{ x: 1.0, z: -1.0 }], ivy: [{ x: -1.2, z: b.d / 2 + 0.05, w: 1, h: 2.2 }] }, rng)
  const lp = h.parts
  // cauldron bubbling with teal light
  lp.push(P(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, Math.PI / 2.6, Math.PI / 1.6), '#2f2c36', { x: 1.6, y: 0.6, z: b.d / 2 + 1.4 }))
  lp.push(P(new THREE.CircleGeometry(0.45, 12).rotateX(-Math.PI / 2), '#7dffd0', { x: 1.6, y: 0.78, z: b.d / 2 + 1.4 }, { glow: 3 }))
  for (const a of [0, 2.1, 4.2]) lp.push(P(box(0.06, 0.5, 0.06), MAT.iron, { x: 1.6 + Math.cos(a) * 0.45, y: 0.25, z: b.d / 2 + 1.4 + Math.sin(a) * 0.45 }))
  h.emitters.smoke.push([1.6, 1.1, b.d / 2 + 1.4])
  // hanging herb bundles and glowing jars on a shelf by the door
  for (let i = 0; i < 6; i++) lp.push(P(new THREE.ConeGeometry(0.1, 0.35, 5).rotateX(Math.PI), ['#7fae68', '#a28be0', '#d6c36a'][i % 3], { x: -b.w / 2 + 0.4 + i * 0.7, y: 2.75, z: b.d / 2 + 0.45 }, { sway: 0.6 }))
  lp.push(P(box(1.4, 0.08, 0.35), MAT.timberLight, { x: -1.7, y: 1.0, z: b.d / 2 + 0.25 }))
  for (let i = 0; i < 5; i++) lp.push(P(new THREE.CylinderGeometry(0.07, 0.09, 0.24 + rng() * 0.1, 7), [MAT.glassViolet, MAT.glassTeal, '#ffcf7a', '#f0a7c0'][i % 4], { x: -2.25 + i * 0.27, y: 1.17, z: b.d / 2 + 0.25 }, { glow: 1.4 }))
  // floating crystal above the spire tip
  lp.push(P(new THREE.OctahedronGeometry(0.3, 0), '#d8c0ff', { x: 1.3, y: 9.4, z: 0 }, { glow: 3 }))
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: 2, hx: h.footprint.w / 2, hy: 2.2, hz: h.footprint.d / 2 })
  out.emitters.lights.push({ pos: [b.x, y + 2.5, b.z], color: '#b98cff', intensity: 14, distance: 14 })
}

function flowers(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, wall: MAT.plasterRose, roof: ROOFS.teal, shutters: '#9B85BB', sign: { color: '#f0a7c0', icon: 'flower' }, ridgeX: true, crossGable: true, ivy: [{ x: -1.4, z: b.d / 2 + 0.05, w: 1.4, h: 2.4 }, { x: 1.6, z: b.d / 2 + 0.05, w: 1, h: 1.8 }] }, rng)
  const lp = h.parts
  for (let i = 0; i < 4; i++) planter(lp, -2.4 + i * 1.6, b.d / 2 + 2.3, 0, rng)
  // little glasshouse
  const gx = b.w / 2 + 2.2
  lp.push(P(box(2.4, 1.7, 2.6), '#b9e8dc', { x: gx, y: 0.85 }, { glow: 0.25 }))
  for (const s of [-1, 1]) lp.push(P(box(1.4, 0.06, 2.7), '#d7f2ea', { x: gx + s * 0.62, y: 2.05, rz: s * 0.6 }, { glow: 0.2 }))
  for (let i = 0; i < 4; i++) lp.push(P(box(0.06, 1.7, 0.06), '#f4efe6', { x: gx - 1.2 + i * 0.8, y: 0.85, z: 1.3 }))
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  colBox(out, b.x, y, b.z, b.rot, { lx: gx, ly: 1, hx: 1.25, hy: 1, hz: 1.35 })
}

function bakery(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, wall: MAT.plasterWarm, roof: ROOFS.terracotta, shutters: '#668F91', ridgeX: true, dormers: 1, sign: { color: '#e8b46a', icon: 'bread' }, awning: { colors: ['#E5C991', '#c86f6f'], w: b.w * 0.6 }, chimneys: [{ x: -b.w * 0.3, z: 0 }] }, rng)
  const lp = h.parts
  // domed bread oven on the side with a glowing mouth
  const ox = b.w / 2 + 1.3
  lp.push(P(new THREE.SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#b99a80', { x: ox, y: 0.5 }, { shade: 0.3 }))
  lp.push(P(box(2.8, 0.5, 2.8), MAT.stone, { x: ox, y: 0.25 }))
  lp.push(P(new THREE.CircleGeometry(0.45, 10, 0, Math.PI), '#ffa44a', { x: ox, y: 0.55, z: 1.28 }, { glow: 3.5 }))
  chimney(lp, h.emitters, { x: ox, y: 1.5, z: -0.6, h: 1.4, w: 0.4 })
  h.emitters.fires.push([ox, 0.8, 1.5])
  // bread table and flour sacks
  lp.push(P(box(1.8, 0.8, 0.7), '#8a6446', { x: -1.2, y: 0.4, z: b.d / 2 + 1.0 }))
  for (let i = 0; i < 6; i++) lp.push(P(new THREE.SphereGeometry(0.13, 8, 6).scale(1.5, 0.7, 1), '#c88a4a', { x: -1.9 + i * 0.28, y: 0.86, z: b.d / 2 + 1.0 + (i % 2) * 0.12 }))
  for (let i = 0; i < 3; i++) sack(lp, 1.5 + i * 0.5, b.d / 2 + 0.8, 0, rng)
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  colBox(out, b.x, y, b.z, b.rot, { lx: ox, ly: 0.8, hx: 1.4, hy: 0.8, hz: 1.4 })
}

function smith(out, b, y, rng) {
  const lp = [], emit = { smoke: [], fires: [] }
  const { w, d } = b
  lp.push(P(box(w + 0.3, 0.3, d + 0.3), MAT.stone, { y: 0.05 }))
  // back and side walls in stone, open front with timber posts
  lp.push(P(box(w, 2.6, 0.5), jitter(MAT.stone, rng, 0.05), { y: 1.4, z: -d / 2 + 0.25 }, { shade: 0.3 }))
  for (const s of [-1, 1]) lp.push(P(box(0.5, 2.6, d * 0.6), MAT.stone, { x: s * (w / 2 - 0.25), y: 1.4, z: -d * 0.2 }, { shade: 0.3 }))
  for (const s of [-1, 0, 1]) lp.push(P(box(0.22, 2.7, 0.22), MAT.timber, { x: s * (w / 2 - 0.2), y: 1.45, z: d / 2 - 0.2 }))
  lp.push(P(box(w + 0.4, 0.22, 0.22), MAT.timber, { y: 2.8, z: d / 2 - 0.2 }))
  const rp = []
  gableRoof(rp, { w: d + 0.4, d: w + 0.4, y: 2.9, pitchH: 1.7, color: ROOFS.slate, overhang: 0.4, rng, moss: 0.1 })
  for (const g of rp) g.rotateY(Math.PI / 2)
  lp.push(...rp)
  // forge with glowing coals, bellows, chimney
  lp.push(P(box(1.8, 1.0, 1.4), MAT.stoneDark, { x: -w / 2 + 1.4, y: 0.6, z: -d / 2 + 1.2 }, { shade: 0.3 }))
  lp.push(P(box(1.3, 0.1, 0.9), '#ff8a3a', { x: -w / 2 + 1.4, y: 1.12, z: -d / 2 + 1.2 }, { glow: 4 }))
  chimney(lp, emit, { x: -w / 2 + 1.4, y: 1.1, z: -d / 2 + 0.7, h: 4.3, w: 0.7 })
  emit.fires.push([-w / 2 + 1.4, 1.5, -d / 2 + 1.4])
  lp.push(P(box(0.8, 0.5, 0.6), '#7a4f3a', { x: -w / 2 + 2.6, y: 0.9, z: -d / 2 + 0.8, rz: 0.3 }))
  // anvil on a stump, quench trough, tool rack, grindstone
  lp.push(P(new THREE.CylinderGeometry(0.35, 0.4, 0.6, 8), '#6b4c33', { x: 0.4, y: 0.45, z: 0.2 }))
  lp.push(P(box(0.9, 0.3, 0.35), '#3c3a40', { x: 0.4, y: 0.9, z: 0.2 }))
  lp.push(P(new THREE.ConeGeometry(0.15, 0.45, 4).rotateZ(Math.PI / 2), '#3c3a40', { x: 1.0, y: 0.92, z: 0.2 }))
  lp.push(P(box(1.6, 0.5, 0.6), '#7a5a44', { x: w / 2 - 1.3, y: 0.4, z: 0.3 }))
  lp.push(P(box(1.5, 0.06, 0.5), '#3f6f7a', { x: w / 2 - 1.3, y: 0.66, z: 0.3 }, { glow: 0.2 }))
  lp.push(P(box(2.4, 0.1, 0.1), MAT.timber, { x: 0.6, y: 1.9, z: -d / 2 + 0.55 }))
  for (let i = 0; i < 6; i++) lp.push(P(box(0.06, 0.8, 0.12), '#8a8a92', { x: -0.4 + i * 0.4, y: 1.5, z: -d / 2 + 0.6 }))
  lp.push(P(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 14).rotateX(Math.PI / 2), '#a39d90', { x: w / 2 + 0.8, y: 0.8, z: d / 2 - 0.5 }))
  woodpile(lp, w / 2 + 0.9, -0.6, 0, Math.PI / 2, rng)
  signBoard(lp, { x: -w / 2 - 0.3, y: 2.2, z: d / 2 + 0.4, color: '#ff9a4a', icon: 'anvil', rng })
  finish(out, lp, emit, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: 1.4, lz: -d / 2 + 0.25, hx: w / 2, hy: 1.4, hz: 0.3 })
  for (const s of [-1, 1]) colBox(out, b.x, y, b.z, b.rot, { lx: s * (w / 2 - 0.25), ly: 1.4, lz: -d * 0.2, hx: 0.3, hy: 1.4, hz: d * 0.3 })
  colBox(out, b.x, y, b.z, b.rot, { lx: -w / 2 + 1.4, ly: 0.6, lz: -d / 2 + 1.2, hx: 0.9, hy: 0.6, hz: 0.7 })
  out.emitters.lights.push({ pos: [b.x, y + 1.6, b.z], color: '#ff9a4a', intensity: 16, distance: 13 })
}

function barn(out, b, y, rng) {
  const h = house({ w: b.w, d: b.d, floorH: 3.3, wall: '#9b4f3f', timber: true, roof: ROOFS.slate, ridgeX: false, shutters: null, flowerBoxes: false, beds: false, chimneys: [], glass: '#ffd59a' }, rng)
  const lp = h.parts
  lp.push(P(box(2.4, 2.6, 0.1), '#7a3f33', { y: 1.85, z: b.d / 2 + 0.08 }))
  for (const s of [-1, 1]) lp.push(P(box(0.08, 2.4, 0.06), '#f0e6d6', { x: s * 0.6, y: 1.85, z: b.d / 2 + 0.14, rz: s * 0.85 }))
  for (let i = 0; i < 5; i++) lp.push(P(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12).rotateZ(Math.PI / 2), '#dcc27a', { x: b.w / 2 + 1.2, y: 0.55 + (i > 2 ? 1.05 : 0), z: -1.6 + (i % 3) * 1.15 + (i > 2 ? 0.5 : 0) }, { shade: 0.25 }))
  cart(lp, -b.w / 2 - 1.8, 2, 0, 0.6, rng)
  finish(out, lp, h.emitters, b, y)
  colBox(out, b.x, y, b.z, b.rot, { ly: h.height / 2, hx: h.footprint.w / 2, hy: h.height / 2, hz: h.footprint.d / 2 })
  // animal pen behind the barn
  const c = Math.cos(b.rot), s = Math.sin(b.rot)
  const L = (lx, lz) => { const wx = b.x + lx * c + lz * s, wz = b.z - lx * s + lz * c; return [wx, getHeight(wx, wz), wz] }
  fenceLine(out, [L(-b.w / 2, -b.d / 2 - 0.5), L(-b.w / 2 - 1, -b.d / 2 - 7), L(b.w / 2 + 1, -b.d / 2 - 7), L(b.w / 2, -b.d / 2 - 0.5)], rng)
}

function shed(out, b, y, rng) {
  const lp = []
  lp.push(P(box(b.w, 2.2, b.d), '#8f6c4e', { y: 1.1 }, { shade: 0.3 }))
  for (let i = 0; i < 6; i++) lp.push(P(box(0.04, 2.2, 0.04), '#6b4c33', { x: -b.w / 2 + i * b.w / 5, y: 1.1, z: b.d / 2 + 0.02 }))
  lp.push(P(box(b.w + 0.5, 0.12, b.d + 0.6), ROOFS.moss[0], { y: 2.35, rx: 0.2 }))
  doorAt(lp, { x: 0, z: b.d / 2 + 0.03, w: 0.9, h: 1.7, lantern: false, step: false })
  woodpile(lp, b.w / 2 + 0.6, 0, 0, Math.PI / 2, rng)
  put(out, lp, b.x, y, b.z, b.rot)
  colBox(out, b.x, y, b.z, b.rot, { ly: 1.2, hx: b.w / 2, hy: 1.2, hz: b.d / 2 })
}

const BUILDERS = { cottage, inn, library, store, potion, flowers, bakery, smith, barn, shed }

function square(out, rng) {
  const { x, z } = SQUARE
  const y = getHeight(x, z)
  const lp = []
  // tiered fountain with a glowing star-crystal
  lp.push(P(new THREE.CylinderGeometry(3.2, 3.4, 0.7, 24), MAT.stone, { y: 0.35 }, { shade: 0.3 }))
  lp.push(P(new THREE.TorusGeometry(3.2, 0.18, 6, 32).rotateX(Math.PI / 2), MAT.stoneDark, { y: 0.72 }))
  lp.push(P(new THREE.CylinderGeometry(2.95, 2.95, 0.05, 24), '#5fb3b0', { y: 0.6 }, { glow: 0.6 }))
  lp.push(P(new THREE.CylinderGeometry(0.4, 0.6, 2.2, 10), MAT.stone, { y: 1.1 }))
  lp.push(P(new THREE.CylinderGeometry(1.4, 0.5, 0.45, 16), MAT.stone, { y: 2.2 }))
  lp.push(P(new THREE.CylinderGeometry(1.25, 1.25, 0.05, 16), '#6fc8c0', { y: 2.4 }, { glow: 0.7 }))
  lp.push(P(new THREE.CylinderGeometry(0.2, 0.3, 0.9, 8), MAT.stone, { y: 2.85 }))
  lp.push(P(new THREE.OctahedronGeometry(0.5, 0), '#b9f5ec', { y: 3.75 }, { glow: 3 }))
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; lp.push(P(new THREE.CylinderGeometry(0.04, 0.02, 1.0, 4), '#c8f5f0', { x: Math.cos(a) * 1.1, y: 2.0, z: Math.sin(a) * 1.1, rz: Math.cos(a) * 0.5, rx: -Math.sin(a) * 0.5 }, { glow: 0.8 })) }
  // ring of benches, planters and lamps
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    if (i % 2 === 0) bench(lp, Math.cos(a) * 6, Math.sin(a) * 6, 0, -a - Math.PI / 2)
    else planter(lp, Math.cos(a) * 6, Math.sin(a) * 6, 0, rng)
  }
  const lamps = []
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; const lx = Math.cos(a) * 10.5, lz = Math.sin(a) * 10.5; lampPost(lp, lx, lz, getHeight(x + lx, z + lz) - y); lamps.push([x + lx, getHeight(x + lx, z + lz) + 2.6, z + lz]) }
  put(out, lp, x, y, z, 0)
  colCyl(out, x, y - 0.2, z, 3.4, 0.6)
  colCyl(out, x, y, z, 0.6, 1.6)
  for (const l of lamps) colCyl(out, l[0], l[1] - 2.6, l[2], 0.1, 1.3)
  // bunting from the fountain crystal out to the lamps
  for (let i = 0; i < lamps.length; i += 2) bunting(out, [x, y + 3.4, z], lamps[i], 0.6, rng)
  well(out, x - 8.5, getHeight(x - 8.5, z - 7), z - 7, 0.4, rng)
  noticeBoard(out, x + 9, getHeight(x + 9, z - 7.5), z - 7.5, -0.9, rng)
  signpost(out, x + 11, getHeight(x + 11, z + 2), z + 2, 0, 3, rng)
  out.emitters.lights.push({ pos: [x, y + 4, z], color: '#ffd59a', intensity: 30, distance: 26 })
  return lamps
}

export function buildVillage() {
  const out = { parts: [], colliders: [], doors: [], emitters: { smoke: [], fires: [], lights: [] } }
  for (const b of BUILDINGS) {
    const rng = rngFor(Math.round(b.x * 10), Math.round(b.z * 10), 77)
    const y = getHeight(b.x, b.z)
    BUILDERS[b.kind](out, b, y, rng)
  }
  const rng = rngFor(1, 1, 1)
  square(out, rng)
  for (const m of MARKET) marketStall(out, m.x, getHeight(m.x, m.z), m.z, m.rot, rng, m.goods, m.colors)
  bunting(out, [MARKET[0].x, getHeight(MARKET[0].x, MARKET[0].z) + 2.6, MARKET[0].z], [MARKET[3].x, getHeight(MARKET[3].x, MARKET[3].z) + 2.6, MARKET[3].z], 0.5, rng)
  for (const f of FIELDS) cropField(out, f.x, getHeight(f.x, f.z), f.z, f.rot, f.w, f.d, f.crop, rng)
  // main street: bunting across the street between shops, lamp posts along it
  const street = [[-6, 56], [2, 54], [10, 51.6], [18, 49.4]]
  const lp = []
  for (const [sx, sz] of street) {
    const ox = 0.276 * 3.2, oz = 0.961 * 3.2
    lampPost(lp, sx + ox, sz + oz, getHeight(sx + ox, sz + oz))
    out.colliders.push({ type: 'cylinder', x: sx + ox, y: getHeight(sx + ox, sz + oz), z: sz + oz, radius: 0.1, halfHeight: 1.3 })
  }
  out.parts.push(...lp)
  for (let i = 0; i < street.length - 1; i++) {
    const [ax, az] = street[i], [bx, bz] = street[i + 1]
    bunting(out, [ax - 0.276 * 3.5, getHeight(ax, az) + 3.4, az - 0.961 * 3.5], [bx + 0.276 * 3.5, getHeight(bx, bz) + 3.4, bz + 0.961 * 3.5], 0.5, rng)
  }
  return out
}

export { ivy }
