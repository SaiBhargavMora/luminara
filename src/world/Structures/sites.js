// Structures out in the wild: watchtowers, camps, docks, wells, a shepherd's
// shelter, an overlook, a hidden garden and a forest shrine. Each rewards a detour.
import * as THREE from 'three'
import { getHeight } from '../Terrain/heightfield.js'
import { rngFor } from '../../core/random.js'
import { blob, jaggedRock } from '../../core/geometryUtils.js'
import { box, P, MAT, ROOFS, jitter, gableRoof, ivy } from './kit.js'
import { put, colBox, colCyl, barrel, crate, sack, bench, lampPost, tent, campfire, woodpile, dock, watchtower, well, signpost, table, laundryLine } from './props.js'
import { SITES } from '../Regions/settlements.js'

const TENT_COLORS = ['#d9c7a0', '#9B85BB', '#668F91', '#c98f6a']

function camp(out, s, y, rng) {
  campfire(out, s.x, y, s.z, rng)
  const c = Math.cos(s.rot), sn = Math.sin(s.rot)
  const at = (lx, lz) => { const wx = s.x + lx * c + lz * sn, wz = s.z - lx * sn + lz * c; return [wx, getHeight(wx, wz), wz] }
  const tents = [[-3.6, -2.2, 0.5], [3.4, -2.6, -0.6]]
  tents.forEach(([lx, lz, r], i) => { const [wx, wy, wz] = at(lx, lz); tent(out, wx, wy, wz, s.rot + r, rng, TENT_COLORS[(i + Math.floor(rng() * 4)) % 4]) })
  const lp = []
  for (let i = 0; i < 3; i++) crate(lp, 2.6 + (i % 2) * 0.62, 2.2, Math.floor(i / 2) * 0.6, rng, 0.58, rng() * 0.4)
  barrel(lp, -2.8, 2.4, 0, rng)
  sack(lp, -2.2, 2.9, 0, rng)
  woodpile(lp, 0.5, -4.2, 0, 0.2, rng)
  // cooking tripod with a kettle over the fire
  for (let i = 0; i < 3; i++) { const a = i * 2.1; lp.push(P(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 4), MAT.iron, { x: Math.cos(a) * 0.55, y: 0.85, z: Math.sin(a) * 0.55, rz: Math.cos(a) * 0.3, rx: -Math.sin(a) * 0.3 })) }
  lp.push(P(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.8, 1), '#3c3a40', { y: 1.05 }))
  // string of lanterns between two poles
  for (const lx of [-4.6, 4.6]) lp.push(P(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 5), MAT.timber, { x: lx, y: 1.3, z: 1.2 }))
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6
    lp.push(P(new THREE.SphereGeometry(0.1, 6, 4), i % 2 ? '#ffd59a' : '#c9a8ff', { x: -4.6 + 9.2 * t, y: 2.45 - Math.sin(Math.PI * t) * 0.5, z: 1.2 }, { glow: 2.6, sway: 0.3 }))
  }
  put(out, lp, s.x, y, s.z, s.rot)
  colBox(out, s.x, y, s.z, s.rot, { lx: 2.9, ly: 0.5, lz: 2.2, hx: 0.7, hy: 0.6, hz: 0.35 })
  out.emitters.fires.push([s.x, y + 0.9, s.z])
}

function shelter(out, s, y, rng) {
  const lp = []
  // stone half-walls, timber posts, mossy gable roof, bench and a hay pile
  lp.push(P(box(4.6, 0.25, 3.4), MAT.stone, { y: 0.1 }))
  lp.push(P(box(4.4, 1.1, 0.5), jitter(MAT.stone, rng, 0.06), { y: 0.65, z: -1.45 }, { shade: 0.35 }))
  for (const sx of [-1, 1]) lp.push(P(box(0.5, 1.1, 2.4), jitter(MAT.stone, rng, 0.06), { x: sx * 1.95, y: 0.65, z: -0.4 }, { shade: 0.35 }))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lp.push(P(box(0.2, 2.6, 0.2), MAT.timber, { x: sx * 2.0, y: 1.3, z: sz * 1.45 }))
  gableRoof(lp, { w: 5, d: 3.8, y: 2.6, pitchH: 1.4, color: ROOFS.moss, overhang: 0.4, rng, moss: 0.4 })
  bench(lp, 0, 0.6, 0, Math.PI)
  for (let i = 0; i < 3; i++) lp.push(P(blob(0.6, 1, 0.2, i), '#d6bf72', { x: -1.2 + i * 0.4, y: 0.35, z: -0.8, sy: 0.6 }, { shade: 0.2 }))
  ivy(lp, { x: 1.8, y: 0.2, z: -1.2, ry: 0, w: 1.4, h: 1.2, rng })
  lp.push(P(box(0.25, 0.3, 0.25), '#ffd59a', { x: 2.0, y: 2.2, z: 1.6 }, { glow: 2.2 }))
  put(out, lp, s.x, y, s.z, s.rot)
  colBox(out, s.x, y, s.z, s.rot, { ly: 0.65, lz: -1.45, hx: 2.2, hy: 0.65, hz: 0.25 })
  for (const sx of [-1, 1]) colBox(out, s.x, y, s.z, s.rot, { lx: sx * 1.95, ly: 0.65, lz: -0.4, hx: 0.25, hy: 0.65, hz: 1.2 })
  // a few sheep-shaped boulders grazing nearby would be lovely; for now a fenced fold
}

function overlook(out, s, y, rng) {
  const lp = []
  // a curved stone balcony with a telescope and a bench facing the sky
  for (let i = 0; i < 9; i++) {
    const a = -1.2 + (i / 8) * 2.4
    lp.push(P(box(1.0, 0.7, 0.35), jitter(MAT.stone, rng, 0.06), { x: Math.sin(a) * 4, y: 0.35, z: Math.cos(a) * 4, ry: a }, { shade: 0.3 }))
  }
  lp.push(P(new THREE.CylinderGeometry(4.2, 4.4, 0.25, 20, 1, false, -1.3, 2.6), MAT.stone, { y: 0.02 }))
  bench(lp, -1.2, 1.2, 0, 0)
  bench(lp, 1.4, 1.0, 0, -0.2)
  // telescope
  for (let i = 0; i < 3; i++) { const a = i * 2.1; lp.push(P(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 4), MAT.gold, { x: 0.25 * Math.cos(a), y: 0.6, z: 2.4 + 0.25 * Math.sin(a), rz: Math.cos(a) * 0.25, rx: -Math.sin(a) * 0.25 })) }
  lp.push(P(new THREE.CylinderGeometry(0.1, 0.16, 1.4, 10).rotateX(Math.PI / 2 - 0.5), '#3a3550', { y: 1.4, z: 2.6 }))
  lp.push(P(new THREE.TorusGeometry(0.16, 0.03, 6, 12), MAT.gold, { y: 1.72, z: 3.2, rx: -0.5 }))
  lampPost(lp, -3.0, 2.2, 0)
  put(out, lp, s.x, y, s.z, s.rot)
  for (let i = 0; i < 9; i += 2) {
    const a = -1.2 + (i / 8) * 2.4
    const c = Math.cos(s.rot), sn = Math.sin(s.rot)
    const lx = Math.sin(a) * 4, lz = Math.cos(a) * 4
    colBox(out, s.x, y, s.z, s.rot, { lx, ly: 0.35, lz, hx: 1.1, hy: 0.4, hz: 0.25 })
    void c; void sn
  }
}

function garden(out, s, y, rng) {
  const lp = []
  // overgrown ring wall with a stone arch entrance, a ring of luminous flowers and a sundial
  const R = 5.5
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2
    if (Math.abs(a - Math.PI / 2) < 0.35) continue // the gate gap faces +x
    const h = 0.7 + rng() * 0.5
    lp.push(P(jaggedRock(0.55, i + 3).scale(1.2, h, 0.8), jitter(MAT.stone, rng, 0.08), { x: Math.sin(a) * R, y: h * 0.3, z: Math.cos(a) * R, ry: a }, { shade: 0.35, colorTop: MAT.moss }))
  }
  // the arch
  for (const sz of [-1, 1]) lp.push(P(box(0.6, 2.8, 0.6), MAT.stone, { x: R, y: 1.4, z: sz * 1.1 }, { shade: 0.3 }))
  const arch = new THREE.TorusGeometry(1.1, 0.3, 6, 12, Math.PI).rotateY(Math.PI / 2)
  lp.push(P(arch, MAT.stone, { x: R, y: 2.8 }, { shade: 0.3 }))
  ivy(lp, { x: R + 0.31, y: 0.4, z: -1.2, ry: Math.PI / 2, w: 1.1, h: 2.8, rng })
  ivy(lp, { x: R + 0.31, y: 1.8, z: 0.6, ry: Math.PI / 2, w: 1.4, h: 1.4, rng })
  // flower beds in concentric rings
  const cols = [MAT.flowerPink, MAT.flowerViolet, MAT.flowerGold, MAT.flowerWhite, '#8fe8ff']
  for (let ring = 0; ring < 2; ring++) {
    const rr = 2.2 + ring * 1.6, n = 14 + ring * 8
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.2
      const x = Math.sin(a) * rr, z = Math.cos(a) * rr
      lp.push(P(blob(0.22, 0, 0.2, i + ring * 30), '#5c8a45', { x, y: 0.15, z, sy: 0.7 }, { sway: 0.3 }))
      lp.push(P(new THREE.IcosahedronGeometry(0.11, 0), cols[(i + ring) % cols.length], { x, y: 0.45, z }, { glow: 0.9, sway: 0.5 }))
    }
  }
  // sundial on a pedestal
  lp.push(P(new THREE.CylinderGeometry(0.35, 0.45, 0.9, 8), MAT.stone, { y: 0.45 }))
  lp.push(P(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 16), '#cfc6b5', { y: 0.94 }))
  lp.push(P(new THREE.ConeGeometry(0.25, 0.4, 3).scale(0.2, 1, 1), MAT.gold, { y: 1.15 }))
  bench(lp, -2.5, 3.6, 0, Math.PI - 0.6)
  put(out, lp, s.x, y, s.z, s.rot)
  colCyl(out, s.x, y, s.z, 0.5, 0.5)
  out.emitters.lights.push({ pos: [s.x, y + 1.6, s.z], color: '#c9a8ff', intensity: 10, distance: 12 })
}

function shrine(out, s, y, rng) {
  const lp = []
  // stepped plinth, a little roofed alcove, candles, offering stones and moss
  lp.push(P(box(3.2, 0.3, 3.2), jitter(MAT.stone, rng, 0.06), { y: 0.15 }, { shade: 0.3, colorTop: MAT.moss }))
  lp.push(P(box(2.4, 0.3, 2.4), jitter(MAT.stone, rng, 0.06), { y: 0.45 }, { shade: 0.3, colorTop: MAT.moss }))
  for (const sx of [-1, 1]) lp.push(P(box(0.3, 1.8, 0.3), MAT.stoneDark, { x: sx * 0.8, y: 1.5, z: -0.4 }))
  lp.push(P(box(1.9, 0.18, 1.2), MAT.stoneDark, { y: 2.45, z: -0.4 }))
  gableRoof(lp, { w: 2.2, d: 1.6, y: 2.55, pitchH: 0.8, color: ROOFS.moss, overhang: 0.15, rng, moss: 0.6 })
  lp.push(P(new THREE.OctahedronGeometry(0.3, 0), '#9ff0d8', { y: 1.4, z: -0.4 }, { glow: 2.4 }))
  for (let i = 0; i < 5; i++) lp.push(P(new THREE.CylinderGeometry(0.05, 0.05, 0.22 + rng() * 0.2, 6), '#f4efe6', { x: -0.7 + i * 0.35, y: 0.72, z: 0.6 + (i % 2) * 0.2 }))
  for (let i = 0; i < 5; i++) lp.push(P(new THREE.SphereGeometry(0.06, 5, 4).scale(0.8, 1.4, 0.8), '#ffcf7a', { x: -0.7 + i * 0.35, y: 0.95, z: 0.6 + (i % 2) * 0.2 }, { glow: 3.5, sway: 0.2 }))
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; lp.push(P(jaggedRock(0.25, i + 11), MAT.stone, { x: Math.cos(a) * 2.2, y: 0.12, z: Math.sin(a) * 2.2 }, { colorTop: MAT.moss })) }
  ivy(lp, { x: 0.8, y: 0.6, z: -0.24, ry: 0, w: 0.6, h: 1.6, rng })
  put(out, lp, s.x, y, s.z, s.rot)
  colBox(out, s.x, y, s.z, s.rot, { ly: 0.3, hx: 1.6, hy: 0.3, hz: 1.6 })
  colBox(out, s.x, y, s.z, s.rot, { ly: 1.5, lz: -0.4, hx: 1.0, hy: 1.2, hz: 0.3 })
  out.emitters.lights.push({ pos: [s.x, y + 1.6, s.z], color: '#9ff0d8', intensity: 10, distance: 12 })
}

/** Builds every outdoor site. Docks are placed at the water line, not on the pad. */
export function buildSites() {
  const out = { parts: [], colliders: [], emitters: { smoke: [], fires: [], lights: [] } }
  for (const s of SITES) {
    const rng = rngFor(Math.round(s.x * 10), Math.round(s.z * 10), 91)
    const y = getHeight(s.x, s.z)
    switch (s.kind) {
      case 'watchtower': watchtower(out, s.x, y, s.z, s.rot, rng); break
      case 'camp': camp(out, s, y, rng); break
      case 'dock': dock(out, s.x, Math.max(y, 0) + 0.45, s.z, s.rot, s.length ?? 8, rng); break
      case 'well': well(out, s.x, y, s.z, s.rot, rng); break
      case 'shelter': shelter(out, s, y, rng); break
      case 'overlook': overlook(out, s, y, rng); break
      case 'garden': garden(out, s, y, rng); break
      case 'shrine': shrine(out, s, y, rng); break
    }
    // a signpost on the approach to each named site
    if (s.name && s.kind !== 'dock') {
      const c = Math.cos(s.rot), sn = Math.sin(s.rot)
      const lx = 5.5, lz = 5.5
      const wx = s.x + lx * c + lz * sn, wz = s.z - lx * sn + lz * c
      signpost(out, wx, getHeight(wx, wz), wz, s.rot, 2, rng)
    }
  }
  return out
}


