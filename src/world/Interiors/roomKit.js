// Interior building kit: room shells (floors, walls with door and window
// openings, beamed ceilings) and a furniture library. Every builder writes into
// an "item" in its own local frame; place() moves the item into the room, so a
// chair knows where its seat is and a bookshelf knows where its books are,
// wherever the layout puts them.
//
// Item: { parts, glass, cols, seats, beds, books, lamps, pickups, fires, spots }
//   parts   – vertex-coloured geometry (merged into one draw call per interior)
//   glass   – window panes (lit by a daylight material, not by lamps)
//   cols    – box colliders { x, y, z, hx, hy, hz, ry }
//   seats   – { x, y, z, facing } where the sitter's hips go and which way they look
//   beds    – { x, y, z, facing }
//   books   – { x, y, z, book } readable books on shelves and tables
//   lamps   – { x, y, z, color, intensity, distance, flicker, switchable }
//   pickups – { kind, x, y, z } loose objects that become physics bodies
//   spots   – named places villagers use (counter, hearth, workbench...)
import * as THREE from 'three'
import { P, MAT, jitter, box } from '../Structures/kit.js'
import { blob, SURF } from '../../core/geometryUtils.js'

export const newItem = () => ({ parts: [], glass: [], cols: [], seats: [], beds: [], books: [], lamps: [], pickups: [], fires: [], spots: [] })

const rot = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]

/** Move an item into `into` at (x, y, z) turned by ry (radians, same convention as buildings). */
export function place(into, item, x, z, ry = 0, y = 0) {
  for (const g of item.parts) { g.rotateY(ry); g.translate(x, y, z); into.parts.push(g) }
  for (const g of item.glass) { g.rotateY(ry); g.translate(x, y, z); into.glass.push(g) }
  const pt = (o) => { const [rx, rz] = rot(o.x, o.z, ry); return { ...o, x: x + rx, y: y + o.y, z: z + rz } }
  for (const c of item.cols) into.cols.push({ ...pt(c), ry: (c.ry ?? 0) + ry })
  for (const s of item.seats) into.seats.push({ ...pt(s), facing: s.facing + ry })
  for (const s of item.beds) into.beds.push({ ...pt(s), facing: s.facing + ry })
  for (const s of item.spots) into.spots.push({ ...pt(s), facing: (s.facing ?? 0) + ry })
  for (const k of ['books', 'lamps', 'pickups', 'fires']) for (const o of item[k]) into[k].push(pt(o))
  return into
}

const add = (it, geo, color, t, opts) => { it.parts.push(P(geo, color, t, opts)); return it }
const col = (it, x, y, z, hx, hy, hz, ry = 0) => it.cols.push({ x, y, z, hx, hy, hz, ry })

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

/** Plank / flagstone / brick floor rectangle with skirting-free edges. */
export function floor(it, x0, z0, x1, z1, kind = 'plank', rng) {
  const w = x1 - x0, d = z1 - z0
  const color = { plank: '#8a6448', dark: '#5e4434', stone: '#9a9284', flag: '#a59c8d', earth: '#7d6a52', tile: '#c9b9a0' }[kind] ?? '#8a6448'
  const surf = kind === 'plank' || kind === 'dark' ? SURF.wood : kind === 'tile' ? SURF.brick : kind === 'earth' ? SURF.none : SURF.stone
  add(it, box(w, 0.2, d), jitter(color, rng, 0.04), { x: (x0 + x1) / 2, y: -0.1, z: (z0 + z1) / 2 }, { surf })
  col(it, (x0 + x1) / 2, -0.2, (z0 + z1) / 2, w / 2, 0.2, d / 2)
}

/** Ceiling with exposed joists. */
export function ceiling(it, x0, z0, x1, z1, h, { beams = true, color = '#e9dcc2', beamColor = MAT.timber } = {}) {
  const w = x1 - x0, d = z1 - z0
  add(it, box(w, 0.16, d), color, { x: (x0 + x1) / 2, y: h + 0.08, z: (z0 + z1) / 2 }, { surf: SURF.plaster })
  col(it, (x0 + x1) / 2, h + 0.3, (z0 + z1) / 2, w / 2, 0.25, d / 2)
  if (!beams) return
  const along = w > d
  const n = Math.floor((along ? w : d) / 1.1)
  for (let i = 1; i < n; i++) {
    const t = i / n
    if (along) add(it, box(0.16, 0.2, d), beamColor, { x: x0 + w * t, y: h - 0.1, z: (z0 + z1) / 2 })
    else add(it, box(w, 0.2, 0.16), beamColor, { x: (x0 + x1) / 2, y: h - 0.1, z: z0 + d * t })
  }
  // a heavy main beam across the short span
  if (along) add(it, box(w, 0.28, 0.26), beamColor, { x: (x0 + x1) / 2, y: h - 0.14, z: (z0 + z1) / 2 })
  else add(it, box(0.26, 0.28, d), beamColor, { x: (x0 + x1) / 2, y: h - 0.14, z: (z0 + z1) / 2 })
}

/**
 * A straight, axis-aligned wall from (ax, az) to (bx, bz) with openings.
 * openings: [{ at (metres from a to the opening's centre), w, h, sill = 0, kind: 'door'|'window'|'arch' }]
 * face: which side gets the skirting and wainscot (+1 = left of a->b, -1 = right, 0 = both).
 */
export function wall(it, ax, az, bx, bz, { h = 3, t = 0.2, openings = [], color = MAT.plaster, wainscot = null, rng, timber = true, stone = false, surf = null } = {}) {
  const len = Math.hypot(bx - ax, bz - az)
  const dx = (bx - ax) / len, dz = (bz - az) / len
  const ry = Math.atan2(dx, dz) - Math.PI / 2 // local +x runs along the wall
  const at = (s, y, hw, hh) => ({ x: ax + dx * s, y, z: az + dz * s, hw, hh })
  const wallColor = stone ? jitter(MAT.stone, rng, 0.04) : jitter(color, rng, 0.03)
  const seg = (s0, s1, y0, y1) => {
    if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return
    const c = at((s0 + s1) / 2, (y0 + y1) / 2)
    add(it, box(s1 - s0, y1 - y0, t), wallColor, { x: c.x, y: c.y, z: c.z, ry }, { surf: surf ?? (stone ? SURF.brick : SURF.plaster) })
    col(it, c.x, c.y, c.z, (s1 - s0) / 2, (y1 - y0) / 2, t / 2 + 0.02, ry)
  }
  const ops = [...openings].sort((a, b) => a.at - b.at)
  let s = 0
  for (const o of ops) {
    const s0 = o.at - o.w / 2, s1 = o.at + o.w / 2, sill = o.sill ?? (o.kind === 'window' ? 0.9 : 0)
    seg(s, s0, 0, h)
    seg(s0, s1, sill + o.h, h)
    if (sill > 0) seg(s0, s1, 0, sill)
    // frames
    const c = at(o.at, 0)
    const fr = o.kind === 'arch' ? MAT.stone : MAT.timber
    for (const k of [-1, 1]) add(it, box(0.1, o.h, t + 0.06), fr, { x: c.x + dx * k * (o.w / 2 + 0.05), y: sill + o.h / 2, z: c.z + dz * k * (o.w / 2 + 0.05), ry })
    add(it, box(o.w + 0.3, 0.14, t + 0.08), fr, { x: c.x, y: sill + o.h + 0.07, z: c.z, ry })
    if (o.kind === 'window') {
      add(it, box(o.w + 0.24, 0.07, t + 0.2), MAT.stone, { x: c.x, y: sill - 0.03, z: c.z, ry })
      it.glass.push(P(box(o.w, o.h, 0.03), '#ffffff', { x: c.x, y: sill + o.h / 2, z: c.z, ry }, { surf: SURF.glass }))
      add(it, box(0.05, o.h, t * 0.4), MAT.timber, { x: c.x, y: sill + o.h / 2, z: c.z, ry })
      add(it, box(o.w, 0.05, t * 0.4), MAT.timber, { x: c.x, y: sill + o.h * 0.55, z: c.z, ry })
    }
    s = s1
  }
  seg(s, len, 0, h)
  // timber posts at the ends and a top plate, so rooms read as timber-framed
  if (timber && !stone) {
    add(it, box(len, 0.14, t + 0.06), MAT.timber, { x: (ax + bx) / 2, y: h - 0.07, z: (az + bz) / 2, ry })
  }
  if (wainscot) {
    // wooden panelling on the lower wall, both faces, skipping door openings
    let s2 = 0
    const panel = (p0, p1) => {
      if (p1 - p0 < 0.05) return
      const c = at((p0 + p1) / 2, 0)
      add(it, box(p1 - p0, 0.95, t + 0.05), wainscot, { x: c.x, y: 0.475, z: c.z, ry }, { surf: SURF.wood })
      add(it, box(p1 - p0, 0.06, t + 0.1), MAT.timber, { x: c.x, y: 0.98, z: c.z, ry })
    }
    for (const o of ops) { if (o.kind === 'window') continue; panel(s2, o.at - o.w / 2 - 0.1); s2 = o.at + o.w / 2 + 0.1 }
    panel(s2, len)
  }
  return { ry, dx, dz }
}

// ---------------------------------------------------------------------------
// Furniture (local frame: origin on the floor at the item's centre, front = +z)
// ---------------------------------------------------------------------------

const WOODS = ['#7a5636', '#8a6448', '#6b4a32', '#9a7656', '#5e4434']

export function table(rng, { w = 1.4, d = 0.85, h = 0.78, color } = {}) {
  const it = newItem(), c = color ?? jitter(WOODS[Math.floor(rng() * WOODS.length)], rng, 0.05)
  add(it, box(w, 0.07, d), c, { y: h - 0.035 }, { surf: SURF.wood })
  add(it, box(w - 0.16, 0.1, d - 0.16), c, { y: h - 0.12 }, { surf: SURF.wood })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(it, box(0.07, h - 0.07, 0.07), c, { x: sx * (w / 2 - 0.08), y: (h - 0.07) / 2, z: sz * (d / 2 - 0.08) }, { surf: SURF.wood })
  col(it, 0, h / 2, 0, w / 2, h / 2, d / 2)
  return it
}

export function chair(rng, { color, cushion = null } = {}) {
  const it = newItem(), c = color ?? jitter(WOODS[Math.floor(rng() * WOODS.length)], rng, 0.05)
  add(it, box(0.44, 0.05, 0.42), c, { y: 0.45 }, { surf: SURF.wood })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(it, box(0.045, 0.45, 0.045), c, { x: sx * 0.19, y: 0.225, z: sz * 0.18 }, { surf: SURF.wood })
  for (const sx of [-1, 1]) add(it, box(0.045, 0.5, 0.045), c, { x: sx * 0.19, y: 0.72, z: -0.18 }, { surf: SURF.wood })
  for (const y of [0.62, 0.78, 0.92]) add(it, box(0.4, 0.06, 0.03), c, { y, z: -0.19 }, { surf: SURF.wood })
  if (cushion) add(it, box(0.38, 0.05, 0.36), cushion, { y: 0.495 }, { surf: SURF.fabric })
  col(it, 0, 0.25, 0, 0.21, 0.25, 0.2)
  it.seats.push({ x: 0, y: 0.47, z: 0.02, facing: 0 })
  return it
}

export function stool(rng) {
  const it = newItem(), c = jitter('#7a5636', rng, 0.08)
  add(it, new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), c, { y: 0.62 }, { surf: SURF.wood })
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(it, box(0.04, 0.62, 0.04), c, { x: Math.cos(a) * 0.13, y: 0.31, z: Math.sin(a) * 0.13, rz: Math.cos(a) * 0.12, rx: -Math.sin(a) * 0.12 }, { surf: SURF.wood }) }
  col(it, 0, 0.3, 0, 0.18, 0.3, 0.18)
  it.seats.push({ x: 0, y: 0.64, z: 0, facing: 0 })
  return it
}

export function bench(rng, { w = 1.6, back = false } = {}) {
  const it = newItem(), c = jitter('#7a5636', rng, 0.06)
  add(it, box(w, 0.07, 0.38), c, { y: 0.45 }, { surf: SURF.wood })
  for (const s of [-1, 1]) add(it, box(0.07, 0.45, 0.32), c, { x: s * (w / 2 - 0.12), y: 0.22 }, { surf: SURF.wood })
  if (back) add(it, box(w, 0.5, 0.06), c, { y: 0.8, z: -0.18, rx: -0.12 }, { surf: SURF.wood })
  col(it, 0, 0.25, 0, w / 2, 0.25, 0.19)
  const n = Math.max(1, Math.floor(w / 0.65))
  for (let i = 0; i < n; i++) it.seats.push({ x: ((i + 0.5) / n - 0.5) * w, y: 0.47, z: 0.02, facing: 0 })
  return it
}

export function armchair(rng, { color = '#7b5a8c' } = {}) {
  const it = newItem(), f = jitter(color, rng, 0.06)
  add(it, box(0.85, 0.35, 0.8), f, { y: 0.3 }, { surf: SURF.fabric, shade: 0.2 })
  add(it, box(0.85, 0.65, 0.2), f, { y: 0.75, z: -0.32, rx: -0.1 }, { surf: SURF.fabric })
  for (const s of [-1, 1]) add(it, box(0.16, 0.3, 0.75), f, { x: s * 0.38, y: 0.6 }, { surf: SURF.fabric })
  add(it, box(0.6, 0.1, 0.6), jitter(color, rng, 0.12), { y: 0.5, z: 0.04 }, { surf: SURF.fabric })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(it, box(0.06, 0.12, 0.06), '#4d3624', { x: sx * 0.36, y: 0.06, z: sz * 0.33 })
  col(it, 0, 0.45, 0, 0.43, 0.45, 0.4)
  it.seats.push({ x: 0, y: 0.52, z: 0.08, facing: 0 })
  return it
}

export function sofa(rng, { color = '#5f7a8a', w = 1.9 } = {}) {
  const it = newItem(), f = jitter(color, rng, 0.05)
  add(it, box(w, 0.36, 0.85), f, { y: 0.3 }, { surf: SURF.fabric, shade: 0.2 })
  add(it, box(w, 0.6, 0.2), f, { y: 0.75, z: -0.34, rx: -0.12 }, { surf: SURF.fabric })
  for (const s of [-1, 1]) add(it, box(0.18, 0.32, 0.82), f, { x: s * (w / 2 - 0.09), y: 0.62 }, { surf: SURF.fabric })
  for (const s of [-1, 1]) add(it, box(w / 2 - 0.22, 0.12, 0.62), jitter(color, rng, 0.1), { x: s * (w / 4 - 0.02), y: 0.52, z: 0.05 }, { surf: SURF.fabric })
  add(it, box(0.34, 0.3, 0.12), '#e8d9b8', { x: -w / 2 + 0.38, y: 0.72, z: -0.2, rz: 0.2 }, { surf: SURF.fabric })
  col(it, 0, 0.45, 0, w / 2, 0.45, 0.42)
  for (const s of [-1, 1]) it.seats.push({ x: s * w * 0.22, y: 0.54, z: 0.1, facing: 0 })
  return it
}

export function bed(rng, { w = 1.5, l = 2.1, blanket = '#7d6a96' } = {}) {
  const it = newItem(), c = jitter('#6b4a32', rng, 0.06)
  add(it, box(w, 0.3, l), c, { y: 0.25 }, { surf: SURF.wood })
  add(it, box(w - 0.08, 0.22, l - 0.1), '#efe6d6', { y: 0.5 }, { surf: SURF.fabric })
  add(it, box(w + 0.02, 0.12, l * 0.62), jitter(blanket, rng, 0.05), { y: 0.62, z: l * 0.17 }, { surf: SURF.fabric, shade: 0.2 })
  add(it, box(w + 0.04, 0.3, 0.05), jitter(blanket, rng, 0.05), { y: 0.5, z: l / 2 - 0.03 + l * 0 }, { surf: SURF.fabric })
  const np = w > 1.2 ? 2 : 1
  for (let i = 0; i < np; i++) add(it, blob(0.22, 1, 0.08, i * 3, 0.45).scale(1.4, 1, 0.9), '#f4efe6', { x: np > 1 ? (i - 0.5) * w * 0.5 : 0, y: 0.68, z: -l / 2 + 0.3 }, { surf: SURF.fabric })
  add(it, box(w + 0.1, 1.1, 0.08), c, { y: 0.55, z: -l / 2 - 0.02 }, { surf: SURF.wood })
  add(it, box(w + 0.1, 0.55, 0.08), c, { y: 0.3, z: l / 2 + 0.02 }, { surf: SURF.wood })
  for (const s of [-1, 1]) add(it, new THREE.SphereGeometry(0.06, 8, 6), MAT.timberLight, { x: s * (w / 2 + 0.02), y: 1.14, z: -l / 2 - 0.02 })
  col(it, 0, 0.35, 0, w / 2 + 0.03, 0.35, l / 2 + 0.05)
  it.beds.push({ x: 0, y: 0.72, z: -l * 0.08, facing: 0 })
  return it
}

export function wardrobe(rng, { w = 1.1, h = 2.0 } = {}) {
  const it = newItem(), c = jitter('#6b4a32', rng, 0.06)
  add(it, box(w, h, 0.6), c, { y: h / 2 }, { surf: SURF.wood, shade: 0.15 })
  add(it, box(w + 0.1, 0.08, 0.66), c, { y: h + 0.04 }, { surf: SURF.wood })
  add(it, box(0.02, h - 0.2, 0.02), '#3e2b20', { y: h / 2, z: 0.31 })
  for (const s of [-1, 1]) {
    add(it, box(w / 2 - 0.12, h - 0.4, 0.02), jitter(c, rng, 0.05), { x: s * w / 4, y: h / 2, z: 0.305 }, { surf: SURF.wood })
    add(it, new THREE.SphereGeometry(0.025, 6, 4), MAT.gold, { x: s * 0.07, y: h * 0.52, z: 0.33 })
  }
  col(it, 0, h / 2, 0, w / 2, h / 2, 0.3)
  return it
}

export function chest(rng, { color } = {}) {
  const it = newItem(), c = color ?? jitter('#7a5636', rng, 0.08)
  add(it, box(0.9, 0.45, 0.5), c, { y: 0.225 }, { surf: SURF.wood })
  add(it, new THREE.CylinderGeometry(0.25, 0.25, 0.9, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), c, { y: 0.45 }, { surf: SURF.wood })
  for (const s of [-0.3, 0.3]) add(it, box(0.05, 0.5, 0.52), MAT.iron, { x: s, y: 0.4 })
  add(it, box(0.1, 0.12, 0.03), MAT.gold, { y: 0.42, z: 0.26 })
  col(it, 0, 0.35, 0, 0.45, 0.35, 0.26)
  return it
}

export function nightstand(rng, { candle = true } = {}) {
  const it = newItem(), c = jitter('#7a5636', rng, 0.06)
  add(it, box(0.45, 0.55, 0.4), c, { y: 0.275 }, { surf: SURF.wood })
  add(it, box(0.38, 0.14, 0.02), jitter(c, rng, 0.08), { y: 0.38, z: 0.205 }, { surf: SURF.wood })
  add(it, new THREE.SphereGeometry(0.02, 6, 4), MAT.gold, { y: 0.38, z: 0.22 })
  if (candle) candleOn(it, 0.08, 0.55, 0.02, rng)
  col(it, 0, 0.28, 0, 0.23, 0.28, 0.2)
  return it
}

export function candleOn(it, x, y, z, rng, { switchable = true } = {}) {
  add(it, new THREE.CylinderGeometry(0.07, 0.08, 0.02, 10), MAT.iron, { x, y: y + 0.01, z })
  add(it, new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), '#f4ead2', { x, y: y + 0.09, z })
  add(it, new THREE.ConeGeometry(0.014, 0.05, 6), '#ffc46a', { x, y: y + 0.185, z }, { glow: 5 })
  it.lamps.push({ x, y: y + 0.3, z, color: '#ffb35c', intensity: 3.2, distance: 6, flicker: true, switchable, label: 'candle' })
  void rng
}

export function lanternOn(it, x, y, z, { hanging = false, color = '#ffc77a', ceil = null } = {}) {
  if (hanging) { const top = ceil ?? y + 0.85, len = Math.max(0.1, top - (y + 0.38)); add(it, box(0.02, len, 0.02), MAT.iron, { x, y: y + 0.38 + len / 2, z }) }
  add(it, box(0.2, 0.28, 0.2), color, { x, y: y + 0.14, z }, { glow: 3 })
  add(it, new THREE.ConeGeometry(0.17, 0.14, 4).rotateY(Math.PI / 4), MAT.iron, { x, y: y + 0.35, z })
  add(it, box(0.22, 0.03, 0.22), MAT.iron, { x, y, z })
  it.lamps.push({ x, y: y + 0.15, z, color: '#ffbf6a', intensity: 6, distance: 8, flicker: true, switchable: true, label: 'lantern' })
}

export function rug(rng, { w = 2.2, d = 1.5, colors = ['#8a4f4a', '#d8c39a', '#3f5f6a'] } = {}) {
  const it = newItem()
  add(it, box(w, 0.015, d), jitter(colors[0], rng, 0.04), { y: 0.008 }, { surf: SURF.fabric })
  add(it, box(w - 0.25, 0.018, d - 0.25), colors[1], { y: 0.01 }, { surf: SURF.fabric })
  add(it, box(w - 0.45, 0.02, d - 0.45), jitter(colors[2], rng, 0.05), { y: 0.012 }, { surf: SURF.fabric })
  add(it, new THREE.CylinderGeometry(Math.min(w, d) * 0.18, Math.min(w, d) * 0.18, 0.022, 6), colors[1], { y: 0.014 }, { surf: SURF.fabric })
  return it
}

/** Fireplace against a wall (back at -z): stone surround, mantel, fire and a flickering light. */
export function fireplace(rng, { w = 1.8 } = {}) {
  const it = newItem()
  const st = jitter(MAT.stone, rng, 0.05)
  add(it, box(w, 1.3, 0.55), st, { y: 0.65 }, { surf: SURF.stone, shade: 0.2 })
  add(it, box(w * 0.55, 0.75, 0.3), '#1c1714', { y: 0.45, z: 0.15 })
  add(it, box(w + 0.25, 0.12, 0.7), jitter(MAT.timber, rng, 0.05), { y: 1.36, z: 0.05 }, { surf: SURF.wood })
  add(it, box(w * 0.7, 1.6, 0.45), st, { y: 2.2, z: -0.05 }, { surf: SURF.stone })
  add(it, box(w + 0.1, 0.12, 0.85), jitter(MAT.stoneDark, rng, 0.05), { y: 0.06, z: 0.15 }, { surf: SURF.stone })
  // logs and fire
  for (let i = 0; i < 3; i++) add(it, new THREE.CylinderGeometry(0.06, 0.07, 0.6, 7).rotateZ(Math.PI / 2).rotateY(i * 0.5 - 0.5), '#4a3424', { y: 0.2 + (i === 2 ? 0.1 : 0), z: 0.2 }, { surf: SURF.wood })
  for (let i = 0; i < 4; i++) add(it, new THREE.ConeGeometry(0.08 + rng() * 0.05, 0.35 + rng() * 0.2, 5), i % 2 ? '#ffb347' : '#ff7a2e', { x: (i - 1.5) * 0.12, y: 0.42, z: 0.22 }, { glow: 6 })
  add(it, box(w * 0.5, 0.04, 0.3), '#ff6a2a', { y: 0.15, z: 0.2 }, { glow: 3 })
  // mantel things
  candleOn(it, -w / 2 + 0.25, 1.42, 0.1, rng, { switchable: false })
  add(it, new THREE.CylinderGeometry(0.06, 0.08, 0.22, 8), '#668F91', { x: w / 2 - 0.35, y: 1.53, z: 0.1 })
  add(it, box(0.32, 0.24, 0.04), MAT.gold, { x: 0.1, y: 1.55, z: -0.15 })
  col(it, 0, 1.0, -0.05, w / 2 + 0.1, 1.0, 0.33)
  it.fires.push({ x: 0, y: 0.5, z: 0.35 })
  it.lamps.push({ x: 0, y: 0.7, z: 0.6, color: '#ff8f45', intensity: 14, distance: 9, flicker: true, switchable: false, label: 'fire' })
  it.spots.push({ name: 'hearth', x: 0, y: 0, z: 1.3, facing: Math.PI })
  return it
}

export function stove(rng) {
  const it = newItem()
  add(it, box(1.0, 0.85, 0.65), '#2e2c30', { y: 0.425 }, { surf: SURF.metal })
  add(it, box(1.04, 0.05, 0.69), '#46434a', { y: 0.87 }, { surf: SURF.metal })
  add(it, box(0.35, 0.25, 0.02), '#ff7a2e', { x: -0.2, y: 0.35, z: 0.33 }, { glow: 2.5 })
  add(it, new THREE.CylinderGeometry(0.09, 0.09, 1.9, 8), '#2e2c30', { x: 0.3, y: 1.8, z: -0.2 }, { surf: SURF.metal })
  add(it, new THREE.CylinderGeometry(0.2, 0.18, 0.22, 12), '#8a8a92', { x: -0.2, y: 1.0, z: 0.05 }, { surf: SURF.metal })
  add(it, new THREE.CylinderGeometry(0.14, 0.12, 0.1, 12), '#b5743f', { x: 0.25, y: 0.94, z: 0.12 }, { surf: SURF.metal })
  col(it, 0, 0.45, 0, 0.52, 0.45, 0.34)
  it.fires.push({ x: -0.2, y: 1.1, z: 0.05 })
  it.lamps.push({ x: -0.2, y: 0.4, z: 0.6, color: '#ff8a3a', intensity: 3, distance: 4, flicker: true, switchable: false, label: 'stove' })
  it.spots.push({ name: 'stove', x: 0, y: 0, z: 0.85, facing: Math.PI })
  return it
}

export function kitchenCounter(rng, { w = 2.2, basin = true } = {}) {
  const it = newItem(), c = jitter('#8a6448', rng, 0.05)
  add(it, box(w, 0.85, 0.6), c, { y: 0.425 }, { surf: SURF.wood, shade: 0.2 })
  add(it, box(w + 0.04, 0.05, 0.64), '#cfc6b5', { y: 0.875 }, { surf: SURF.stone })
  for (let i = 0; i < Math.floor(w / 0.55); i++) add(it, box(0.48, 0.65, 0.02), jitter(c, rng, 0.06), { x: -w / 2 + 0.3 + i * 0.55, y: 0.42, z: 0.305 }, { surf: SURF.wood })
  if (basin) {
    add(it, box(0.6, 0.14, 0.42), '#e6e1d6', { x: w / 2 - 0.45, y: 0.85 }, { surf: SURF.stone })
    add(it, box(0.5, 0.02, 0.32), '#7aa6b0', { x: w / 2 - 0.45, y: 0.86 }, { surf: SURF.glass })
    add(it, new THREE.CylinderGeometry(0.02, 0.02, 0.35, 6), MAT.iron, { x: w / 2 - 0.45, y: 1.05, z: -0.22 })
    add(it, box(0.03, 0.03, 0.2), MAT.iron, { x: w / 2 - 0.45, y: 1.22, z: -0.13 })
  }
  // chopping board, bowls, a loaf
  add(it, box(0.45, 0.03, 0.3), '#b08a5a', { x: -w / 2 + 0.5, y: 0.915 }, { surf: SURF.wood })
  add(it, new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#d9c7a0', { x: -0.1, y: 1.02, z: -0.05 })
  col(it, 0, 0.45, 0, w / 2, 0.45, 0.32)
  it.spots.push({ name: 'counter', x: 0, y: 0, z: 0.75, facing: Math.PI })
  it.pickups.push({ kind: 'bread', x: -w / 2 + 0.5, y: 0.98, z: 0 })
  return it
}

export function wallShelf(rng, { w = 1.4, goods = 'kitchen', h = 1.55 } = {}) {
  const it = newItem(), c = jitter('#7a5636', rng, 0.06)
  for (const y of [h, h + 0.45]) {
    add(it, box(w, 0.04, 0.28), c, { y, z: 0.14 }, { surf: SURF.wood })
    for (const s of [-1, 1]) add(it, box(0.04, 0.18, 0.04), c, { x: s * (w / 2 - 0.1), y: y - 0.09, z: 0.05 })
    shelfGoods(it, goods, w, y + 0.02, 0.14, rng)
  }
  return it
}

/** Rows of goods on a shelf surface at height y. */
export function shelfGoods(it, goods, w, y, z, rng) {
  const n = Math.floor(w / 0.16)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.1 + (i / n) * (w - 0.15)
    const r = rng()
    if (goods === 'kitchen') {
      if (r < 0.4) add(it, new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12).rotateX(Math.PI / 2 - 0.25), jitter('#e8e0cf', rng, 0.05), { x, y: y + 0.11, z: z - 0.06 })
      else if (r < 0.7) add(it, new THREE.CylinderGeometry(0.05, 0.045, 0.1, 8), jitter('#c9a36a', rng, 0.15), { x, y: y + 0.05, z })
      else add(it, new THREE.CylinderGeometry(0.055, 0.06, 0.16, 8), ['#7a8f6a', '#a4583f', '#d8c39a'][i % 3], { x, y: y + 0.08, z })
    } else if (goods === 'jars') {
      add(it, new THREE.CylinderGeometry(0.055, 0.055, 0.15 + r * 0.06, 8), ['#c86f6f', '#E5C991', '#7fae68', '#d89a5a'][i % 4], { x, y: y + 0.08, z }, { surf: SURF.glass })
      add(it, new THREE.CylinderGeometry(0.058, 0.058, 0.03, 8), '#efe1c4', { x, y: y + 0.17 + r * 0.06, z }, { surf: SURF.fabric })
    } else if (goods === 'potions') {
      const cc = [MAT.glassViolet, MAT.glassTeal, '#ffcf7a', '#f0a7c0', '#9fe0ff'][i % 5]
      add(it, new THREE.SphereGeometry(0.06, 8, 6), cc, { x, y: y + 0.07, z }, { glow: 1.6 })
      add(it, new THREE.CylinderGeometry(0.018, 0.022, 0.08, 6), cc, { x, y: y + 0.15, z }, { glow: 1.2 })
      add(it, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), '#8a6448', { x, y: y + 0.2, z })
    } else if (goods === 'bottles') {
      const cc = ['#3f6a3a', '#6a3a2a', '#c9b37a', '#2f4f5f'][i % 4]
      add(it, new THREE.CylinderGeometry(0.04, 0.04, 0.2, 8), cc, { x, y: y + 0.1, z }, { surf: SURF.glass })
      add(it, new THREE.CylinderGeometry(0.014, 0.03, 0.08, 6), cc, { x, y: y + 0.24, z }, { surf: SURF.glass })
    } else if (goods === 'bread') {
      add(it, new THREE.SphereGeometry(0.08, 8, 6).scale(1.6, 0.7, 1), jitter('#c88a4a', rng, 0.12), { x, y: y + 0.05, z, ry: r }, {})
    } else if (goods === 'goods') {
      if (r < 0.3) add(it, new THREE.TorusGeometry(0.07, 0.025, 6, 12).rotateX(Math.PI / 2), '#c9b07a', { x, y: y + 0.03, z }, { surf: SURF.fabric })
      else if (r < 0.55) add(it, box(0.12, 0.12, 0.12), jitter('#a37a52', rng, 0.1), { x, y: y + 0.06, z }, { surf: SURF.wood })
      else if (r < 0.75) add(it, box(0.1, 0.16, 0.1), '#ffd28a', { x, y: y + 0.08, z }, { glow: 0.4 })
      else add(it, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8), '#8a8a92', { x, y: y + 0.07, z }, { surf: SURF.metal })
    } else if (goods === 'seeds') {
      add(it, box(0.1, 0.13, 0.05), ['#e79ab8', '#f0cc6e', '#a885d8', '#9fd6b2'][i % 4], { x, y: y + 0.065, z })
    } else if (goods === 'plants') {
      if (i % 2) continue
      add(it, new THREE.CylinderGeometry(0.08, 0.06, 0.12, 8), '#b8684a', { x, y: y + 0.06, z })
      add(it, blob(0.1, 0, 0.2, i), jitter('#5c8a45', rng, 0.15), { x, y: y + 0.2, z }, { sway: 0.1 })
      if (r < 0.6) add(it, new THREE.SphereGeometry(0.035, 5, 4), [MAT.flowerPink, MAT.flowerGold, MAT.flowerViolet][i % 3], { x: x + 0.03, y: y + 0.27, z: z + 0.03 }, { glow: 0.1 })
    } else if (goods === 'tools') {
      add(it, box(0.04, 0.4, 0.03), '#7a5636', { x, y: y + 0.2, z, rz: 0.1 }, { surf: SURF.wood })
      add(it, box(0.12, 0.06, 0.04), '#8a8a92', { x, y: y + 0.4, z }, { surf: SURF.metal })
    }
  }
}

/** Freestanding shop shelving with goods on every shelf. */
export function shelfUnit(rng, { w = 1.4, h = 1.8, shelves = 4, goods = 'goods' } = {}) {
  const it = newItem(), c = jitter('#6b4a32', rng, 0.06)
  add(it, box(w, h, 0.04), c, { y: h / 2, z: -0.2 }, { surf: SURF.wood })
  for (const s of [-1, 1]) add(it, box(0.05, h, 0.44), c, { x: s * w / 2, y: h / 2 }, { surf: SURF.wood })
  for (let k = 0; k <= shelves; k++) {
    const y = 0.1 + (k / shelves) * (h - 0.18)
    add(it, box(w, 0.04, 0.42), c, { y }, { surf: SURF.wood })
    if (k < shelves) { shelfGoods(it, goods, w - 0.1, y + 0.02, 0.08, rng); shelfGoods(it, goods, w - 0.1, y + 0.02, -0.1, rng) }
  }
  col(it, 0, h / 2, 0, w / 2 + 0.03, h / 2, 0.22)
  return it
}

/** Freestanding bookshelf; each shelf is readable. */
export function bookshelf(rng, { w = 1.2, h = 2.1, shelves = 5, books = [] } = {}) {
  const it = newItem(), c = jitter('#5e4434', rng, 0.06)
  add(it, box(w, h, 0.05), c, { y: h / 2, z: -0.16 }, { surf: SURF.wood })
  for (const s of [-1, 1]) add(it, box(0.05, h, 0.36), c, { x: s * w / 2, y: h / 2 }, { surf: SURF.wood })
  const cols = ['#6c5486', '#4d6472', '#9b5f4c', '#5e7f4a', '#a4583f', '#3f5f6a', '#c9a36a', '#7a3f33', '#2f4f5f']
  for (let k = 0; k <= shelves; k++) {
    const y = 0.08 + (k / shelves) * (h - 0.16)
    add(it, box(w, 0.04, 0.34), c, { y }, { surf: SURF.wood })
    if (k === shelves) continue
    let x = -w / 2 + 0.06
    while (x < w / 2 - 0.08) {
      const bw = 0.035 + rng() * 0.04, bh = 0.2 + rng() * 0.13
      if (rng() < 0.08) { x += 0.08; continue }
      const lean = rng() < 0.06 ? 0.25 : 0
      add(it, box(bw, bh, 0.22 + rng() * 0.06), jitter(cols[Math.floor(rng() * cols.length)], rng, 0.1), { x: x + bw / 2, y: y + 0.02 + bh / 2, z: 0.02, rz: lean }, { surf: SURF.fabric })
      x += bw + 0.004
    }
  }
  col(it, 0, h / 2, -0.02, w / 2 + 0.03, h / 2, 0.2)
  if (books.length) it.books.push({ x: 0, y: 1.2, z: 0.25, book: books[Math.floor(rng() * books.length)] })
  return it
}

export function counter(rng, { w = 2.4, color, top = '#9a7656' } = {}) {
  const it = newItem(), c = color ?? jitter('#6b4a32', rng, 0.05)
  add(it, box(w, 1.0, 0.6), c, { y: 0.5 }, { surf: SURF.wood, shade: 0.25 })
  add(it, box(w + 0.1, 0.06, 0.72), top, { y: 1.03 }, { surf: SURF.wood })
  for (let i = 0; i < Math.floor(w / 0.6); i++) add(it, box(0.5, 0.7, 0.02), jitter(c, rng, 0.08), { x: -w / 2 + 0.35 + i * 0.6, y: 0.5, z: 0.305 }, { surf: SURF.wood })
  col(it, 0, 0.55, 0, w / 2 + 0.05, 0.55, 0.36)
  // keeper stands behind (-z) facing the customer side (+z)
  it.spots.push({ name: 'keeper', x: 0, y: 0, z: -0.85, facing: 0 })
  it.spots.push({ name: 'customer', x: 0, y: 0, z: 0.9, facing: Math.PI })
  return it
}

export function barrelItem(rng, { s = 1, tap = false } = {}) {
  const it = newItem()
  add(it, new THREE.CylinderGeometry(0.3 * s, 0.33 * s, 0.85 * s, 12), jitter('#8a5f3c', rng, 0.1), { y: 0.425 * s }, { surf: SURF.wood, shade: 0.3 })
  for (const hy of [0.15, 0.7]) add(it, new THREE.CylinderGeometry(0.34 * s, 0.34 * s, 0.05, 12), MAT.iron, { y: hy * s }, { surf: SURF.metal })
  if (tap) add(it, box(0.04, 0.04, 0.15), MAT.gold, { y: 0.2 * s, z: 0.33 * s })
  col(it, 0, 0.42 * s, 0, 0.3 * s, 0.42 * s, 0.3 * s)
  return it
}

export function crateItem(rng, { s = 0.6 } = {}) {
  const it = newItem(), c = jitter('#a37a52', rng, 0.12)
  add(it, box(s, s, s), c, { y: s / 2 }, { surf: SURF.wood, shade: 0.2 })
  for (const k of [-1, 1]) add(it, box(s * 1.02, 0.06, s * 1.02), '#6b4c33', { y: s / 2 + k * s * 0.38 }, { surf: SURF.wood })
  col(it, 0, s / 2, 0, s / 2, s / 2, s / 2)
  return it
}

export function sackItem(rng) {
  const it = newItem()
  add(it, blob(0.26, 1, 0.12, rng() * 9), jitter('#d9c79e', rng, 0.08), { y: 0.22, sy: 1.15 }, { surf: SURF.fabric, shade: 0.3 })
  col(it, 0, 0.25, 0, 0.22, 0.25, 0.22)
  return it
}

export function painting(rng, { w = 0.8, h = 0.6, scene = 0 } = {}) {
  const it = newItem()
  add(it, box(w + 0.1, h + 0.1, 0.04), MAT.gold, {}, { surf: SURF.metal })
  const sky = ['#9ab7d1', '#e3a7b6', '#26365e', '#c9d8b0'][scene % 4]
  add(it, box(w, h * 0.55, 0.02), sky, { y: h * 0.22, z: 0.02 })
  add(it, box(w, h * 0.45, 0.02), ['#6f9a4f', '#668F91', '#3f5f6a', '#a7bd8a'][scene % 4], { y: -h * 0.27, z: 0.02 })
  add(it, new THREE.ConeGeometry(h * 0.3, h * 0.35, 4), '#4d6472', { x: -w * 0.2, y: -h * 0.02, z: 0.025 })
  add(it, new THREE.CircleGeometry(h * 0.08, 10), '#f6f0e4', { x: w * 0.28, y: h * 0.3, z: 0.035 }, { glow: 0.2 })
  return it
}

export function pottedPlant(rng, { big = false } = {}) {
  const it = newItem(), s = big ? 1.6 : 1
  add(it, new THREE.CylinderGeometry(0.18 * s, 0.13 * s, 0.32 * s, 10), jitter('#b8684a', rng, 0.08), { y: 0.16 * s }, { surf: SURF.brick })
  for (let i = 0; i < (big ? 7 : 4); i++) add(it, blob(0.16 * s, 0, 0.25, i * 2.3), jitter('#4f7d42', rng, 0.15), { x: (rng() - 0.5) * 0.2 * s, y: 0.42 * s + rng() * 0.3 * s, z: (rng() - 0.5) * 0.2 * s }, { sway: 0.15, shade: 0.3 })
  col(it, 0, 0.3 * s, 0, 0.17 * s, 0.3 * s, 0.17 * s)
  return it
}

export function bathtub(rng) {
  const it = newItem()
  add(it, new THREE.CylinderGeometry(0.42, 0.36, 0.55, 18, 1, true).scale(1.9, 1, 1), '#b5743f', { y: 0.38 }, { surf: SURF.metal })
  add(it, new THREE.CylinderGeometry(0.4, 0.4, 0.02, 18).scale(1.85, 1, 0.95), '#9fc9d0', { y: 0.5 }, { surf: SURF.glass })
  add(it, new THREE.TorusGeometry(0.42, 0.03, 6, 24).rotateX(Math.PI / 2).scale(1.9, 1, 1), '#c98a52', { y: 0.66 }, { surf: SURF.metal })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(it, new THREE.SphereGeometry(0.05, 6, 4), MAT.gold, { x: sx * 0.6, y: 0.06, z: sz * 0.25 })
  col(it, 0, 0.35, 0, 0.82, 0.35, 0.44)
  return it
}

export function washstand(rng) {
  const it = newItem(), c = jitter('#7a5636', rng, 0.06)
  add(it, box(0.8, 0.8, 0.45), c, { y: 0.4 }, { surf: SURF.wood })
  add(it, new THREE.SphereGeometry(0.2, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#eee8dc', { y: 0.95 }, { surf: SURF.stone })
  add(it, new THREE.CylinderGeometry(0.07, 0.1, 0.25, 10), '#eee8dc', { x: 0.27, y: 0.93 }, { surf: SURF.stone })
  // mirror above
  add(it, box(0.5, 0.65, 0.03), MAT.gold, { y: 1.65, z: -0.2 }, { surf: SURF.metal })
  add(it, box(0.42, 0.57, 0.02), '#cfe3ea', { y: 1.65, z: -0.18 }, { surf: SURF.glass })
  add(it, box(0.5, 0.04, 0.04), MAT.iron, { x: -0.55, y: 1.0, z: -0.15 })
  add(it, box(0.3, 0.5, 0.02), '#e8d2cf', { x: -0.55, y: 0.75, z: -0.13 }, { surf: SURF.fabric })
  col(it, 0, 0.45, 0, 0.4, 0.45, 0.23)
  return it
}

export function hangingPots(rng, { w = 1.4 } = {}) {
  const it = newItem()
  add(it, box(w, 0.04, 0.04), MAT.iron, { y: 2.0 })
  for (let i = 0; i < 5; i++) {
    const x = -w / 2 + 0.15 + i * (w - 0.3) / 4
    add(it, box(0.01, 0.2, 0.01), MAT.iron, { x, y: 1.9 })
    add(it, new THREE.CylinderGeometry(0.1 + (i % 2) * 0.03, 0.08, 0.12, 10), i % 2 ? '#b5743f' : '#46434a', { x, y: 1.72 }, { surf: SURF.metal })
  }
  void rng
  return it
}

export function herbRack(rng, { w = 1.6 } = {}) {
  const it = newItem()
  add(it, box(w, 0.05, 0.05), MAT.timber, { y: 2.2 }, { surf: SURF.wood })
  for (let i = 0; i < 8; i++) add(it, new THREE.ConeGeometry(0.07, 0.32, 5).rotateX(Math.PI), ['#7fae68', '#a28be0', '#d6c36a', '#9fbf7a'][i % 4], { x: -w / 2 + 0.1 + i * (w - 0.2) / 7, y: 2.0 }, { sway: 0.2 })
  void rng
  return it
}

export function cauldron(rng) {
  const it = newItem()
  add(it, new THREE.SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, Math.PI / 2.6, Math.PI / 1.6), '#2f2c36', { y: 0.6 }, { surf: SURF.metal })
  add(it, new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2), '#7dffd0', { y: 0.78 }, { glow: 3 })
  for (const a of [0, 2.1, 4.2]) add(it, box(0.06, 0.5, 0.06), MAT.iron, { x: Math.cos(a) * 0.42, y: 0.25, z: Math.sin(a) * 0.42 })
  add(it, box(0.4, 0.05, 0.4), '#ff7a2e', { y: 0.05 }, { glow: 3 })
  col(it, 0, 0.45, 0, 0.5, 0.45, 0.5)
  it.lamps.push({ x: 0, y: 1.2, z: 0, color: '#7dffd0', intensity: 6, distance: 7, flicker: true, switchable: false, label: 'cauldron' })
  it.spots.push({ name: 'cauldron', x: 0, y: 0, z: 0.95, facing: Math.PI })
  void rng
  return it
}

export function anvil(rng) {
  const it = newItem()
  add(it, new THREE.CylinderGeometry(0.35, 0.4, 0.6, 9), '#6b4c33', { y: 0.3 }, { surf: SURF.wood })
  add(it, box(0.9, 0.3, 0.35), '#3c3a40', { y: 0.75 }, { surf: SURF.metal })
  add(it, new THREE.ConeGeometry(0.15, 0.45, 4).rotateZ(Math.PI / 2), '#3c3a40', { x: 0.6, y: 0.77 }, { surf: SURF.metal })
  col(it, 0, 0.45, 0, 0.45, 0.45, 0.25)
  it.spots.push({ name: 'anvil', x: 0, y: 0, z: 0.75, facing: Math.PI })
  void rng
  return it
}

export function hayBale(rng, { s = 1 } = {}) {
  const it = newItem()
  add(it, box(1.1 * s, 0.5 * s, 0.6 * s), jitter('#d8bd6a', rng, 0.08), { y: 0.25 * s }, { surf: SURF.thatch, shade: 0.2 })
  for (const k of [-1, 1]) add(it, box(0.02, 0.52 * s, 0.62 * s), '#8a6a3a', { x: k * 0.3 * s, y: 0.25 * s })
  col(it, 0, 0.25 * s, 0, 0.55 * s, 0.25 * s, 0.3 * s)
  it.seats.push({ x: 0, y: 0.5 * s, z: 0.05, facing: 0 })
  return it
}

export function stall(rng, { w = 2.6, d = 2.4 } = {}) {
  // livestock stall: three plank walls open at the front
  const it = newItem(), c = jitter('#8a6a50', rng, 0.06)
  for (const s of [-1, 1]) {
    add(it, box(0.08, 1.2, d), c, { x: s * w / 2, y: 0.6 }, { surf: SURF.wood })
    col(it, s * w / 2, 0.6, 0, 0.05, 0.6, d / 2)
  }
  add(it, box(w, 1.2, 0.08), c, { y: 0.6, z: -d / 2 }, { surf: SURF.wood })
  add(it, box(w * 0.6, 0.35, 0.4), '#6b4c33', { y: 0.35, z: -d / 2 + 0.3 }, { surf: SURF.wood })
  add(it, box(w * 0.55, 0.1, 0.32), '#d8bd6a', { y: 0.5, z: -d / 2 + 0.3 }, { surf: SURF.thatch })
  for (let i = 0; i < 6; i++) add(it, box(0.4 + rng() * 0.4, 0.05, 0.3 + rng() * 0.3), '#cfb46a', { x: (rng() - 0.5) * w * 0.7, y: 0.02, z: (rng() - 0.5) * d * 0.6, ry: rng() * 3 }, { surf: SURF.thatch })
  return it
}

export function workbench(rng, { w = 2, tools = 'smith' } = {}) {
  const it = table(rng, { w, d: 0.8, h: 0.9, color: jitter('#6b4a32', rng, 0.06) })
  if (tools === 'alchemy') {
    for (let i = 0; i < 5; i++) add(it, new THREE.CylinderGeometry(0.04, 0.06, 0.2, 8), [MAT.glassViolet, MAT.glassTeal, '#ffcf7a'][i % 3], { x: -w / 2 + 0.3 + i * 0.25, y: 1.0, z: -0.2 }, { glow: 1.4 })
    add(it, new THREE.CylinderGeometry(0.09, 0.07, 0.1, 10), '#9d978d', { x: 0.3, y: 0.95 }, { surf: SURF.stone })
    add(it, box(0.4, 0.03, 0.3), '#e8dcc0', { x: w / 2 - 0.4, y: 0.92 })
    it.books.push({ x: w / 2 - 0.4, y: 1.0, z: 0, book: 'alchemy' })
  } else if (tools === 'flowers') {
    for (let i = 0; i < Math.floor(w / 0.35); i++) {
      const x = -w / 2 + 0.25 + i * 0.35
      add(it, new THREE.CylinderGeometry(0.11, 0.08, 0.16, 8), '#b8684a', { x, y: 0.98, z: (i % 2) * 0.2 - 0.1 }, { surf: SURF.brick })
      add(it, blob(0.13, 0, 0.2, i), jitter('#5c8a45', rng, 0.15), { x, y: 1.16, z: (i % 2) * 0.2 - 0.1 }, { sway: 0.2 })
      for (let k = 0; k < 3; k++) add(it, new THREE.SphereGeometry(0.04, 5, 4), [MAT.flowerPink, MAT.flowerGold, MAT.flowerViolet, MAT.flowerWhite][(i + k) % 4], { x: x + (rng() - 0.5) * 0.16, y: 1.24 + rng() * 0.05, z: (i % 2) * 0.2 - 0.1 + (rng() - 0.5) * 0.16 }, { glow: 0.12 })
    }
  } else if (tools === 'bakery') {
    add(it, blob(0.25, 1, 0.1, 3, 0.4), '#f0e2c4', { x: -0.3, y: 0.97 })
    add(it, new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8).rotateZ(Math.PI / 2), '#b08a5a', { x: 0.35, y: 0.95, z: 0.15 })
    add(it, box(0.5, 0.01, 0.4), '#f4efe6', { x: 0.4, y: 0.91, z: -0.1 })
  } else {
    for (let i = 0; i < 4; i++) add(it, box(0.05, 0.03, 0.3), '#8a8a92', { x: -w / 2 + 0.3 + i * 0.2, y: 0.92 }, { surf: SURF.metal })
  }
  it.spots.push({ name: 'workbench', x: 0, y: 0, z: 0.8, facing: Math.PI })
  return it
}

export function bar(rng, { w = 4 } = {}) {
  const it = counter(rng, { w, color: jitter('#5e4434', rng, 0.04), top: '#8a6448' })
  for (let i = 0; i < 4; i++) add(it, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), MAT.gold, { x: -w / 2 + 0.6 + i * 0.35, y: 1.2, z: -0.15 }, { surf: SURF.metal })
  for (let i = 0; i < 5; i++) {
    add(it, new THREE.CylinderGeometry(0.05, 0.045, 0.13, 8), '#c9a36a', { x: 0.4 + i * 0.25, y: 1.12, z: 0.12 })
    add(it, new THREE.CylinderGeometry(0.044, 0.044, 0.02, 8), '#f4ead2', { x: 0.4 + i * 0.25, y: 1.19, z: 0.12 })
  }
  it.pickups.push({ kind: 'mug', x: w / 2 - 0.4, y: 1.1, z: 0.1 })
  return it
}

export function globe(rng) {
  const it = newItem()
  add(it, new THREE.CylinderGeometry(0.05, 0.25, 0.9, 8), MAT.gold, { y: 0.45 }, { surf: SURF.metal })
  add(it, new THREE.SphereGeometry(0.32, 16, 12), '#668F91', { y: 1.2 }, { glow: 0.15 })
  add(it, new THREE.TorusGeometry(0.36, 0.015, 4, 24).rotateX(0.4), MAT.gold, { y: 1.2 }, { surf: SURF.metal })
  col(it, 0, 0.7, 0, 0.3, 0.7, 0.3)
  void rng
  return it
}

export function ladder(rng, { h = 2.6 } = {}) {
  const it = newItem(), c = jitter('#8a6448', rng, 0.05)
  for (const s of [-1, 1]) add(it, box(0.05, h, 0.05), c, { x: s * 0.2, y: h / 2, rx: -0.18 }, { surf: SURF.wood })
  for (let i = 0; i < Math.floor(h / 0.3); i++) add(it, box(0.4, 0.035, 0.035), c, { y: 0.25 + i * 0.3, z: -(0.25 + i * 0.3) * 0.18 }, { surf: SURF.wood })
  return it
}

export function weaponRack(rng) {
  const it = newItem()
  add(it, box(1.6, 0.08, 0.1), MAT.timber, { y: 1.6 }, { surf: SURF.wood })
  add(it, box(1.6, 0.08, 0.1), MAT.timber, { y: 0.6 }, { surf: SURF.wood })
  for (let i = 0; i < 5; i++) {
    add(it, box(0.05, 1.3, 0.015), '#b8bcc8', { x: -0.6 + i * 0.3, y: 1.15, z: 0.08 }, { surf: SURF.metal })
    add(it, box(0.2, 0.03, 0.04), MAT.gold, { x: -0.6 + i * 0.3, y: 0.52, z: 0.08 }, { surf: SURF.metal })
  }
  void rng
  return it
}

export function trough(rng, { w = 1.6 } = {}) {
  const it = newItem()
  add(it, box(w, 0.5, 0.55), '#7a5a44', { y: 0.25 }, { surf: SURF.wood })
  add(it, box(w - 0.1, 0.04, 0.45), '#3f6f7a', { y: 0.46 }, { surf: SURF.glass })
  col(it, 0, 0.25, 0, w / 2, 0.25, 0.28)
  void rng
  return it
}
