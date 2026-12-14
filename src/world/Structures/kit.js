// Luminara building kit. A small set of high-quality, reusable parts (walls,
// timber framing, shingled roofs, windows, doors, chimneys, dormers, porches)
// combined into varied buildings. Everything is vertex-coloured and merged, so a
// whole neighbourhood is a single draw call.
//
// Local space of a building: origin at the centre of the footprint at floor level,
// +z is the front (door side), +x is the building's right when facing it.
import * as THREE from 'three'
import { colorize, place, blob, registerSurface, surfaceOf, SURF } from '../../core/geometryUtils.js'

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
export const P = (geo, color, t = {}, opts = {}) => colorize(place(geo, t), color, opts)

const _c = new THREE.Color()
export function jitter(hex, rng, amt = 0.06) {
  _c.set(hex)
  const k = 1 + (rng() - 0.5) * 2 * amt
  const out = '#' + _c.multiplyScalar(k).getHexString()
  const surf = surfaceOf(hex)
  if (surf) registerSurface(out, surf)
  return out
}

export const MAT = {
  timber: '#5b4130', timberLight: '#7a5a42', plank: '#8a6a4e',
  plaster: '#ece0c6', plasterWarm: '#e6cfa8', plasterRose: '#e8d2cf',
  stone: '#a49d90', stoneDark: '#837b70', cobble: '#b8ab95',
  window: '#ffcc7a', windowCool: '#bde8ff', glassViolet: '#c49bff', glassTeal: '#8ff0d8',
  door: '#6b4a36', gold: '#E5C991', iron: '#3c3a40',
  moss: '#6f9a4f', ivy: '#4f7f3f', flowerPink: '#e79ab8', flowerGold: '#f0cc6e', flowerViolet: '#a885d8', flowerWhite: '#f6f0e4',
}

export const ROOFS = {
  slate: ['#4d6472', '#58707d'], teal: ['#3f6f72', '#4a7e80'], plum: ['#6c5486', '#7a6194'],
  terracotta: ['#a4583f', '#b8684a'], thatch: ['#c6a15c', '#d4b36d'], moss: ['#5f7a4c', '#6d8a58'],
}

// What each palette colour is made of (drives the procedural surface detail).
for (const c of [MAT.timber, MAT.timberLight, MAT.plank, MAT.door, '#3e2b20', '#8a6446', '#a37a52', '#8a5f3c', '#6b4c33', '#6b4a36', '#7a5236', '#6a4b33', '#8a6a50', '#5e4434', '#7a5a44', '#a0785a', '#94704f', '#6b4d38', '#4d3b30', '#5a4232', '#b99a80', '#6e5848', '#6a5444', '#5b4130', '#7a4f3a', '#9a7656', '#c9a982'])
  registerSurface(c, SURF.wood)
for (const c of [MAT.stone, MAT.stoneDark, MAT.cobble, '#9d978d', '#a29d94', '#b2ab9f', '#a39c90', '#c7bfb0', '#837b70', '#a3825e', '#ddd3c2', '#b3ab9d'])
  registerSurface(c, SURF.stone)
for (const c of [MAT.plaster, MAT.plasterWarm, MAT.plasterRose, '#e9dfc8', '#eee4d2'])
  registerSurface(c, SURF.plaster)
for (const k of ['slate', 'teal', 'plum', 'terracotta', 'moss']) for (const c of ROOFS[k]) registerSurface(c, SURF.roof)
for (const c of ROOFS.thatch) registerSurface(c, SURF.thatch)
for (const c of [MAT.iron, MAT.gold, '#3d3a45', '#2f2c36', '#b5924f'])
  registerSurface(c, SURF.metal)
for (const c of ['#efe6d6', '#efe1c4', '#d9c79e', '#d9c7a0', '#c86f6f', '#5f8a5a', '#668F91', '#9B85BB'])
  registerSurface(c, SURF.fabric)

/** A gable roof with visible shingle courses, ridge cap and fascia. */
export function gableRoof(parts, { w, d, y, pitchH, color = ROOFS.slate, overhang = 0.5, rng, moss = 0 }) {
  const halfW = w / 2 + overhang
  const len = d + overhang * 2
  const slope = Math.hypot(halfW, pitchH)
  const ang = Math.atan2(pitchH, halfW)
  const rows = Math.max(4, Math.round(slope / 0.34))
  for (const side of [-1, 1]) {
    // base slab
    parts.push(P(box(slope + 0.05, 0.16, len), color[0], { x: side * halfW / 2, y: y + pitchH / 2, rz: -side * ang }, { shade: 0.15 }))
    // shingle courses: overlapping strips with tonal variation
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows
      const sx = side * halfW * (1 - t)
      const sy = y + pitchH * t
      const c = rng() < moss ? MAT.moss : jitter(color[r % 2], rng, 0.08)
      const strip = box(slope / rows + 0.06, 0.09, len + 0.02)
      parts.push(P(strip, c, { x: sx + side * 0.06 * Math.cos(ang), y: sy + 0.1, rz: -side * ang + side * 0.05 }))
    }
    // fascia board along the eave
    parts.push(P(box(0.08, 0.22, len), MAT.timber, { x: side * (halfW - 0.02), y: y - 0.04 }))
  }
  // ridge cap
  parts.push(P(new THREE.CylinderGeometry(0.13, 0.13, len + 0.1, 6).rotateX(Math.PI / 2), MAT.stoneDark, { y: y + pitchH + 0.08 }))
  // gable end walls (triangles)
  const tri = new THREE.Shape(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, pitchH - 0.05); tri.closePath()
  for (const s of [-1, 1]) {
    const g = new THREE.ShapeGeometry(tri)
    parts.push(P(g, MAT.plaster, { y, z: s * (d / 2 + 0.01), ry: s > 0 ? 0 : Math.PI }, { shade: 0.1 }))
    // timber king post and collar on the gable
    parts.push(P(box(0.14, pitchH * 0.8, 0.06), MAT.timber, { y: y + pitchH * 0.4, z: s * (d / 2 + 0.03) }))
    parts.push(P(box(w * 0.55, 0.12, 0.06), MAT.timber, { y: y + pitchH * 0.45, z: s * (d / 2 + 0.03) }))
    // barge boards
    for (const k of [-1, 1]) parts.push(P(box(slope + 0.3, 0.12, 0.08), MAT.timber, { x: k * halfW / 2, y: y + pitchH / 2 + 0.05, z: s * (len / 2), rz: -k * ang }))
  }
}

/** Conical / spire roof (towers, potion shop). twist bends the tip like a wizard hat. */
export function spireRoof(parts, { r, y, h, color, twist = 0, segs = 10, rng }) {
  const cone = new THREE.ConeGeometry(r, h, segs, 6, true)
  const p = cone.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) + h / 2) / h))
    p.setX(i, p.getX(i) + Math.pow(t, 2.2) * twist)
    // shingle bands
    const band = Math.floor(t * 7) % 2 ? 1.0 : 1.04
    p.setX(i, p.getX(i) * (t < 0.98 ? band : 1)); p.setZ(i, p.getZ(i) * (t < 0.98 ? band : 1))
  }
  cone.computeVertexNormals()
  parts.push(P(cone, color[0], { y: y + h / 2 }, { shade: 0.3, colorTop: color[1] }))
  parts.push(P(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.16, segs), MAT.timber, { y: y + 0.05 }))
  parts.push(P(new THREE.OctahedronGeometry(0.16, 0), MAT.gold, { x: twist, y: y + h + 0.1 }, { glow: 0.6 }))
  void rng
}

/** Window with frame, mullions, sill, optional shutters and flower box. Placed on a wall plane facing +z (local). */
export function windowAt(parts, { x, y, z, ry = 0, w = 0.7, h = 0.8, glass = MAT.window, glow = 1.3, shutters = null, flowers = false, arch = false, rng }) {
  const lp = []
  lp.push(P(box(w + 0.14, h + 0.14, 0.1), MAT.timber, {}))
  lp.push(P(box(w, h, 0.06), glass, { z: 0.03 }, { glow }))
  lp.push(P(box(0.05, h, 0.04), MAT.timber, { z: 0.07 }))
  lp.push(P(box(w, 0.05, 0.04), MAT.timber, { y: h * 0.1, z: 0.07 }))
  if (arch) lp.push(P(new THREE.CylinderGeometry(w / 2 + 0.07, w / 2 + 0.07, 0.1, 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2 * 0), MAT.timber, { y: h / 2, rz: Math.PI / 2 }))
  lp.push(P(box(w + 0.3, 0.07, 0.2), MAT.stone, { y: -h / 2 - 0.08, z: 0.06 }))
  if (shutters) for (const s of [-1, 1]) lp.push(P(box(w * 0.5, h + 0.04, 0.05), shutters, { x: s * (w * 0.5 + 0.28), z: 0.18, ry: s * 0.5 }))
  if (flowers) {
    lp.push(P(box(w + 0.2, 0.18, 0.24), '#7a5236', { y: -h / 2 - 0.2, z: 0.16 }))
    const cols = [MAT.flowerPink, MAT.flowerGold, MAT.flowerViolet, MAT.flowerWhite]
    for (let i = 0; i < 5; i++) {
      const fx = (i / 4 - 0.5) * (w + 0.05)
      lp.push(P(blob(0.09 + rng() * 0.04, 0, 0.1, i), i % 2 ? '#5c8a45' : cols[Math.floor(rng() * cols.length)], { x: fx, y: -h / 2 - 0.06, z: 0.2 }, { glow: 0.05 }))
    }
  }
  for (const g of lp) { g.rotateY(ry); g.translate(x, y, z) }
  parts.push(...lp)
}

/** Door leaf in hinge space: hinge on the local y axis, leaf extends along +x, outside face +z. */
export function doorLeafParts(w = 0.95, h = 1.75, color = MAT.door) {
  const lp = []
  lp.push(P(box(w, h, 0.08), color, { x: w / 2, y: h / 2 }, { shade: 0.2 }))
  for (let i = -1; i <= 1; i++) lp.push(P(box(0.03, h * 0.95, 0.03), '#3e2b20', { x: w / 2 + i * w * 0.28, y: h / 2, z: 0.05 }))
  for (const hy of [0.35, h - 0.35]) lp.push(P(box(w * 0.7, 0.06, 0.03), MAT.iron, { x: w * 0.38, y: hy, z: 0.06 }))
  lp.push(P(new THREE.SphereGeometry(0.05, 6, 4), MAT.gold, { x: w * 0.82, y: h * 0.5, z: 0.08 }))
  lp.push(P(new THREE.SphereGeometry(0.05, 6, 4), MAT.gold, { x: w * 0.82, y: h * 0.5, z: -0.08 }))
  return lp
}

/**
 * Door frame, step and lantern. With leaf = false the leaf is left out (a dark
 * recess is drawn instead) because the door is a separate, animated object.
 */
export function doorAt(parts, { x, z, y = 0, ry = 0, w = 0.95, h = 1.75, color = MAT.door, lantern = true, step = true, leaf = true }) {
  const lp = []
  lp.push(P(box(w + 0.2, h + 0.12, 0.12), MAT.timber, { y: h / 2 }))
  if (leaf) {
    for (const g of doorLeafParts(w, h, color)) lp.push(g.translate(-w / 2, 0, 0.04))
  } else lp.push(P(box(w, h, 0.02), '#15100c', { y: h / 2, z: 0.02 }, { surf: 0 }))
  if (step) lp.push(P(box(w + 0.6, 0.18, 0.6), MAT.stone, { y: 0.02, z: 0.32 }))
  if (lantern) {
    lp.push(P(box(0.06, 0.06, 0.3), MAT.iron, { x: w / 2 + 0.3, y: h + 0.05, z: 0.15 }))
    lp.push(P(box(0.18, 0.26, 0.18), '#ffd28a', { x: w / 2 + 0.3, y: h - 0.15, z: 0.3 }, { glow: 2.2 }))
    lp.push(P(new THREE.ConeGeometry(0.15, 0.12, 4).rotateY(Math.PI / 4), MAT.iron, { x: w / 2 + 0.3, y: h + 0.0, z: 0.3 }))
  }
  for (const g of lp) { g.rotateY(ry); g.translate(x, y, z) }
  parts.push(...lp)
}

export function chimney(parts, emitters, { x, y, z, h = 1.8, w = 0.6, smoke = true }) {
  parts.push(P(box(w, h, w), MAT.stoneDark, { x, y: y + h / 2, z }, { shade: 0.25 }))
  parts.push(P(box(w + 0.15, 0.14, w + 0.15), MAT.stone, { x, y: y + h, z }))
  parts.push(P(box(w * 0.55, 0.1, w * 0.55), '#2e2a28', { x, y: y + h + 0.08, z }))
  if (smoke) emitters.smoke.push([x, y + h + 0.2, z])
}

/** Ivy / climbing plant patch flattened against a wall facing +z (local). */
export function ivy(parts, { x, y, z, ry = 0, w = 1.2, h = 1.8, rng, flowers = true }) {
  const n = Math.round(w * h * 5)
  const lp = []
  for (let i = 0; i < n; i++) {
    const t = rng()
    const px = (rng() - 0.5) * w * (1 - t * 0.5), py = t * h
    lp.push(P(blob(0.12 + rng() * 0.1, 0, 0.2, i), jitter(MAT.ivy, rng, 0.15), { x: px, y: py, z: 0.06, sz: 0.4 }, { tint: 0, sway: 0.15, shade: -0.2 }))
    if (flowers && rng() < 0.18) lp.push(P(new THREE.SphereGeometry(0.05, 4, 3), rng() < 0.5 ? MAT.flowerPink : MAT.flowerWhite, { x: px, y: py, z: 0.14 }, { glow: 0.1 }))
  }
  for (const g of lp) { g.rotateY(ry); g.translate(x, y, z) }
  parts.push(...lp)
}

/** Timber-framed wall section helpers: corner posts, floor beams, braces. */
function framing(parts, { w, d, y0, h, rng }) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(P(box(0.2, h, 0.2), MAT.timber, { x: sx * w / 2, y: y0 + h / 2, z: sz * d / 2 }))
  for (const yy of [y0 + 0.06, y0 + h - 0.06]) {
    parts.push(P(box(w + 0.12, 0.16, 0.12), MAT.timber, { y: yy, z: d / 2 + 0.02 }))
    parts.push(P(box(w + 0.12, 0.16, 0.12), MAT.timber, { y: yy, z: -d / 2 - 0.02 }))
    parts.push(P(box(0.12, 0.16, d + 0.12), MAT.timber, { x: w / 2 + 0.02, y: yy }))
    parts.push(P(box(0.12, 0.16, d + 0.12), MAT.timber, { x: -w / 2 - 0.02, y: yy }))
  }
  // diagonal braces on the side walls, studs on the back
  for (const sx of [-1, 1]) {
    const len = Math.hypot(d * 0.45, h * 0.8)
    parts.push(P(box(0.1, len, 0.1), MAT.timber, { x: sx * (w / 2 + 0.03), y: y0 + h / 2, z: -d * 0.22, rx: Math.atan2(d * 0.45, h * 0.8) * sx }))
  }
  for (let i = 1; i < 4; i++) parts.push(P(box(0.1, h, 0.08), MAT.timber, { x: -w / 2 + (w * i) / 4, y: y0 + h / 2, z: -d / 2 - 0.03 }))
  void rng
}

/**
 * Build a house in local space.
 * spec: { w, d, floors, wall, roof, pitch, shutters, jetty, dormers, crossGable, porch, chimneys, ivy, door, windows }
 */
export function house(spec, rng) {
  const parts = [], emitters = { smoke: [], lights: [], fires: [] }
  const { w, d } = spec
  const floors = spec.floors ?? 1
  const fh = spec.floorH ?? 2.3
  const base = 0.55
  const wallCol = jitter(spec.wall ?? MAT.plaster, rng, 0.04)
  // stone plinth with irregular stones
  parts.push(P(box(w + 0.35, base + 0.4, d + 0.35), MAT.stone, { y: base / 2 - 0.2 }, { shade: 0.35 }))
  for (let i = 0; i < 14; i++) {
    const side = rng() < 0.5 ? 1 : -1, onFront = rng() < 0.5
    const sx = onFront ? (rng() - 0.5) * w : side * (w / 2 + 0.18)
    const sz = onFront ? side * (d / 2 + 0.18) : (rng() - 0.5) * d
    parts.push(P(box(0.35 + rng() * 0.3, 0.22, 0.08), jitter(MAT.stoneDark, rng, 0.1), { x: sx, y: rng() * base * 0.8, z: sz, ry: onFront ? 0 : Math.PI / 2 }))
  }
  let y = base
  let ww = w, dd = d
  for (let f = 0; f < floors; f++) {
    const jet = f > 0 && spec.jetty ? 0.25 : 0
    ww = w + jet * 2; dd = d + jet * 2
    const stoneFloor = spec.stoneGround && f === 0
    parts.push(P(box(ww, fh, dd), stoneFloor ? jitter(MAT.stone, rng, 0.05) : wallCol, { y: y + fh / 2 }, { shade: 0.12 }))
    if (!stoneFloor && spec.timber !== false) framing(parts, { w: ww, d: dd, y0: y, h: fh, rng })
    // windows on front, back and sides
    const nf = Math.max(1, Math.floor(ww / 1.6))
    for (let i = 0; i < nf; i++) {
      const fx = (i + 0.5) / nf * ww - ww / 2
      if (f === 0 && Math.abs(fx - (spec.doorX ?? 0)) < 0.9) continue
      windowAt(parts, { x: fx, y: y + fh * 0.55, z: dd / 2 + 0.04, w: 0.66, h: 0.78, glass: spec.glass ?? MAT.window, shutters: spec.shutters, flowers: f === 0 && spec.flowerBoxes !== false, rng })
      if (rng() < 0.7) windowAt(parts, { x: fx, y: y + fh * 0.55, z: -dd / 2 - 0.04, ry: Math.PI, w: 0.6, h: 0.7, glass: spec.glass ?? MAT.window, glow: 1.0, rng })
    }
    const ns = Math.max(1, Math.floor(dd / 2))
    for (let i = 0; i < ns; i++) {
      const fz = (i + 0.5) / ns * dd - dd / 2
      for (const s of [-1, 1]) if (rng() < 0.8) windowAt(parts, { x: s * (ww / 2 + 0.04), y: y + fh * 0.55, z: fz, ry: s * Math.PI / 2, w: 0.6, h: 0.72, glass: spec.glass ?? MAT.window, shutters: rng() < 0.5 ? spec.shutters : null, rng })
    }
    y += fh
  }
  // door
  doorAt(parts, { x: spec.doorX ?? 0, z: d / 2 + 0.04, y: base, color: spec.doorColor ?? MAT.door, leaf: false })
  emitters.doors = [{ x: spec.doorX ?? 0, y: base, z: d / 2 + 0.04, w: 0.95, h: 1.75, color: spec.doorColor ?? MAT.door }]
  // roof
  const ridgeX = spec.ridgeX ?? ww > dd
  const pitch = spec.pitch ?? Math.max(1.5, (ridgeX ? dd : ww) * 0.55)
  if (spec.roofType === 'spire') spireRoof(parts, { r: Math.max(ww, dd) * 0.72, y, h: pitch * 1.7, color: spec.roof, twist: spec.twist ?? 0.8, rng })
  else if (spec.roofType === 'hip') {
    const g = new THREE.ConeGeometry(Math.hypot(ww, dd) * 0.62, pitch, 4, 1).rotateY(Math.PI / 4)
    g.scale(ww / Math.max(ww, dd) * 1.05, 1, dd / Math.max(ww, dd) * 1.05)
    parts.push(P(g, spec.roof[0], { y: y + pitch / 2 }, { shade: 0.3, colorTop: spec.roof[1] }))
  } else {
    const rp = []
    if (ridgeX) { gableRoof(rp, { w: dd, d: ww, y, pitchH: pitch, color: spec.roof, overhang: spec.overhang ?? 0.45, rng, moss: spec.moss ?? 0.08 }); for (const g of rp) g.rotateY(Math.PI / 2) }
    else gableRoof(rp, { w: ww, d: dd, y, pitchH: pitch, color: spec.roof, overhang: spec.overhang ?? 0.45, rng, moss: spec.moss ?? 0.08 })
    parts.push(...rp)
  }
  // cross gable over the front door
  if (spec.crossGable && ridgeX && spec.roofType !== 'spire') {
    const cw = Math.min(ww * 0.45, 2.4), cd = dd * 0.5 + 0.4
    const lp = []
    gableRoof(lp, { w: cw, d: cd, y: y - 0.1, pitchH: pitch * 0.7, color: spec.roof, overhang: 0.25, rng, moss: 0.05 })
    windowAt(lp, { x: 0, y: y + pitch * 0.22, z: cd / 2 + 0.02, w: 0.5, h: 0.5, rng })
    for (const g of lp) g.translate(0, 0, dd / 2 - cd / 2 + 0.35)
    parts.push(...lp)
  }
  // dormers on the front slope
  for (let i = 0; i < (ridgeX ? spec.dormers ?? 0 : 0); i++) {
    const dx = ((i + 0.5) / spec.dormers - 0.5) * ww * 0.7
    const lp = []
    lp.push(P(box(0.95, 0.9, 1.0), wallCol, { y: 0.45 }))
    windowAt(lp, { x: 0, y: 0.48, z: 0.52, w: 0.5, h: 0.5, rng })
    const rl = []
    gableRoof(rl, { w: 0.95, d: 1.0, y: 0.9, pitchH: 0.5, color: spec.roof, overhang: 0.12, rng })
    for (const g of rl) g.rotateY(Math.PI / 2)
    lp.push(...rl)
    for (const g of lp) g.translate(dx, y + pitch * 0.22, dd / 2 - 0.25)
    parts.push(...lp)
  }
  // chimneys
  for (const c of spec.chimneys ?? [{ x: ww * 0.28, z: -dd * 0.15 }]) chimney(parts, emitters, { x: c.x, y: y + pitch * 0.3, z: c.z, h: pitch * 0.9 + 0.6, smoke: c.smoke !== false })
  // porch with posts and a little lean-to roof
  if (spec.porch) {
    const pw = Math.min(ww * 0.8, 3.4), pd = 1.6
    parts.push(P(box(pw, 0.2, pd), MAT.plank, { y: base - 0.05, z: d / 2 + pd / 2 }))
    for (const s of [-1, 1]) parts.push(P(box(0.14, 2.1, 0.14), MAT.timber, { x: s * (pw / 2 - 0.1), y: base + 1.05, z: d / 2 + pd - 0.1 }))
    parts.push(P(box(pw + 0.4, 0.12, pd + 0.4), spec.roof[0], { y: base + 2.2, z: d / 2 + pd / 2, rx: 0.25 }))
    parts.push(P(box(pw, 0.08, 0.08), MAT.timber, { y: base + 0.6, z: d / 2 + pd - 0.1 }))
  }
  if (spec.sign) signBoard(parts, { x: (spec.doorX ?? 0) - 1.25, y: base + 2.0, z: d / 2 + 0.75, color: spec.sign.color, icon: spec.sign.icon, rng })
  if (spec.awning) awning(parts, { x: spec.awning.x ?? 0, y: base + 1.95, z: d / 2 + 0.05, w: spec.awning.w ?? ww * 0.7, colors: spec.awning.colors })
  if (spec.ivy) for (const iv of spec.ivy) ivy(parts, { ...iv, y: base, rng })
  // flower beds along the front
  if (spec.beds !== false) {
    const cols = [MAT.flowerPink, MAT.flowerGold, MAT.flowerViolet, MAT.flowerWhite, '#ff9e7a']
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const bx = s * (0.9 + i * (ww / 2 - 0.9) / 3.5)
      if (Math.abs(bx - (spec.doorX ?? 0)) < 0.8) continue
      parts.push(P(blob(0.28, 1, 0.2, i + s), '#4f7d42', { x: bx, y: 0.15, z: d / 2 + 0.45, sy: 0.7 }, { shade: 0.4, colorTop: '#78a55a', sway: 0.2 }))
      for (let k = 0; k < 3; k++) parts.push(P(new THREE.SphereGeometry(0.06, 4, 3), cols[Math.floor(rng() * cols.length)], { x: bx + (rng() - 0.5) * 0.4, y: 0.32 + rng() * 0.1, z: d / 2 + 0.45 + (rng() - 0.5) * 0.3 }, { glow: 0.08, sway: 0.3 }))
    }
  }
  const height = y + pitch
  return { parts, emitters, height, footprint: { w: ww + 0.3, d: dd + 0.3 } }
}

export function signBoard(parts, { x, y, z, color = MAT.gold, icon = 'circle', rng }) {
  parts.push(P(box(0.07, 0.07, 0.9), MAT.iron, { x, y: y + 0.45, z: z - 0.35 }))
  parts.push(P(box(0.75, 0.55, 0.06), '#6a4b33', { x, y: y + 0.12, z: z + 0.05, ry: Math.PI / 2 }))
  const ic = { circle: new THREE.CylinderGeometry(0.17, 0.17, 0.08, 10).rotateZ(Math.PI / 2), star: new THREE.OctahedronGeometry(0.2, 0), bottle: new THREE.CylinderGeometry(0.07, 0.15, 0.32, 8).rotateZ(Math.PI / 2), mug: box(0.08, 0.26, 0.22), anvil: box(0.08, 0.16, 0.34), bread: new THREE.SphereGeometry(0.18, 8, 6).scale(0.4, 0.7, 1.2), flower: new THREE.IcosahedronGeometry(0.18, 0), book: box(0.08, 0.28, 0.36), coin: new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10).rotateZ(Math.PI / 2) }[icon] ?? box(0.1, 0.2, 0.2)
  parts.push(P(ic, color, { x, y: y + 0.12, z: z + 0.05 }, { glow: 0.5 }))
  void rng
}

export function awning(parts, { x, y, z, w, colors = ['#c86f6f', '#efe1c4'] }) {
  const n = Math.max(4, Math.round(w / 0.35))
  for (let i = 0; i < n; i++) {
    const sx = x + (i + 0.5) / n * w - w / 2
    parts.push(P(box(w / n + 0.01, 0.05, 1.2), colors[i % colors.length], { x: sx, y, z: z + 0.55, rx: 0.42 }))
    // scalloped edge
    parts.push(P(new THREE.CylinderGeometry(w / n / 2, w / n / 2, 0.04, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI), colors[i % colors.length], { x: sx, y: y - 0.24, z: z + 1.1 }))
  }
  for (const s of [-1, 1]) parts.push(P(box(0.05, 0.05, 1.2), MAT.iron, { x: x + s * w / 2, y: y - 0.1, z: z + 0.55, rx: 0.42 }))
}
