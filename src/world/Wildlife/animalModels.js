// Low-poly animal bodies built from primitives. Every vertex carries the body
// part it belongs to (aPart) and that part's joint (aPivot), so the vertex shader
// in Fauna.jsx can swing legs, lower heads, wag tails and flap wings per instance
// without skeletons: one draw call per species.
//
// Part ids: 0 body, 1 head and neck, 2 front-left leg, 3 front-right leg,
// 4 back-left leg, 5 back-right leg, 6 tail, 7 left wing, 8 right wing.
// Animals face +z, feet on y = 0, sizes in metres.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const PART = { body: 0, head: 1, fl: 2, fr: 3, bl: 4, br: 5, tail: 6, wingL: 7, wingR: 8 }

const _c = new THREE.Color()
function part(list, geo, color, partId, pivot, t = {}, shade = 0.18) {
  let g = geo.index ? geo.toNonIndexed() : geo
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(t.x ?? 0, t.y ?? 0, t.z ?? 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0)),
    new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1),
  ))
  if (g.attributes.uv) g.deleteAttribute('uv')
  g.computeVertexNormals()
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3), pa = new Float32Array(n), pv = new Float32Array(n * 3)
  g.computeBoundingBox()
  const { min, max } = g.boundingBox
  _c.set(color)
  for (let i = 0; i < n; i++) {
    const y = g.attributes.position.getY(i)
    // darker underneath, like soft ambient occlusion
    const k = 1 - shade + shade * (max.y > min.y ? (y - min.y) / (max.y - min.y) : 1)
    col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k
    pa[i] = partId
    pv[i * 3] = pivot[0]; pv[i * 3 + 1] = pivot[1]; pv[i * 3 + 2] = pivot[2]
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aPart', new THREE.BufferAttribute(pa, 1))
  g.setAttribute('aPivot', new THREE.BufferAttribute(pv, 3))
  list.push(g)
}

const sph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h)
const cyl = (rt, rb, h, s = 7) => new THREE.CylinderGeometry(rt, rb, h, s)
const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s)
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const ZERO = [0, 0, 0]

function finish(list) {
  const g = mergeGeometries(list, false)
  for (const p of list) p.dispose()
  g.computeBoundingSphere()
  return g
}

/** A straight leg from the hip down to a hoof: upper, lower and hoof. */
function leg(L, id, hip, len, rTop, rBot, col, hoof) {
  const [x, y, z] = hip
  part(L, cyl(rTop, rTop * 0.75, len * 0.5), col, id, hip, { x, y: y - len * 0.25, z })
  part(L, cyl(rTop * 0.7, rBot, len * 0.45), col, id, hip, { x, y: y - len * 0.72, z })
  part(L, cyl(rBot * 1.05, rBot * 1.2, len * 0.08), hoof, id, hip, { x, y: len * 0.04, z })
}

function eyes(L, head, x, y, z, r = 0.02) {
  for (const s of [-1, 1]) part(L, sph(r, 6, 5), '#141210', PART.head, head, { x: s * x, y, z }, 0)
}

export function deer({ stag = false } = {}) {
  const L = [], coat = '#8d5d3b', belly = '#e2cfb0', dark = '#2a211c'
  part(L, sph(0.32, 14, 10), coat, PART.body, ZERO, { y: 0.98, sx: 0.8, sy: 0.95, sz: 1.9 })
  part(L, sph(0.29, 12, 8), belly, PART.body, ZERO, { y: 0.86, sx: 0.72, sy: 0.62, sz: 1.7 }, 0.05)
  part(L, sph(0.17, 10, 8), '#f1e6d4', PART.body, ZERO, { y: 1.02, z: -0.5, sx: 0.9, sy: 0.9, sz: 0.5 }, 0.05)
  const nk = [0, 1.12, 0.42]
  part(L, cyl(0.075, 0.12, 0.56, 9), coat, PART.head, nk, { y: 1.33, z: 0.58, rx: 0.62 })
  part(L, sph(0.115, 10, 8), coat, PART.head, nk, { y: 1.58, z: 0.76, sz: 1.5, rx: 0.35 })
  part(L, sph(0.065, 8, 6), dark, PART.head, nk, { y: 1.5, z: 0.92, sz: 1.2 }, 0)
  part(L, sph(0.05, 8, 6), '#efe4d2', PART.head, nk, { y: 1.48, z: 0.86 }, 0)
  eyes(L, nk, 0.075, 1.62, 0.8, 0.022)
  for (const s of [-1, 1]) part(L, sph(0.06, 8, 6), coat, PART.head, nk, { x: s * 0.1, y: 1.71, z: 0.66, sx: 0.5, sy: 1.6, sz: 0.35, rz: s * -0.6 })
  if (stag) {
    for (const s of [-1, 1]) {
      const bx = s * 0.06, by = 1.7, bz = 0.7
      part(L, cyl(0.016, 0.022, 0.4, 5), '#d8c4a0', PART.head, nk, { x: bx + s * 0.07, y: by + 0.18, z: bz - 0.03, rz: -s * 0.38, rx: -0.2 })
      part(L, cyl(0.012, 0.016, 0.26, 5), '#d8c4a0', PART.head, nk, { x: bx + s * 0.2, y: by + 0.42, z: bz - 0.12, rz: -s * 0.15, rx: -0.5 })
      part(L, cyl(0.011, 0.014, 0.2, 5), '#d8c4a0', PART.head, nk, { x: bx + s * 0.12, y: by + 0.3, z: bz + 0.05, rz: -s * 0.1, rx: 0.5 })
      part(L, cyl(0.01, 0.013, 0.18, 5), '#d8c4a0', PART.head, nk, { x: bx + s * 0.26, y: by + 0.36, z: bz - 0.1, rz: -s * 1.0 })
    }
  }
  const hipY = 0.92
  leg(L, PART.fl, [0.12, hipY, 0.38], hipY, 0.075, 0.03, coat, dark)
  leg(L, PART.fr, [-0.12, hipY, 0.38], hipY, 0.075, 0.03, coat, dark)
  leg(L, PART.bl, [0.13, hipY, -0.4], hipY, 0.1, 0.03, coat, dark)
  leg(L, PART.br, [-0.13, hipY, -0.4], hipY, 0.1, 0.03, coat, dark)
  part(L, sph(0.07, 8, 6), coat, PART.tail, [0, 1.08, -0.55], { y: 1.05, z: -0.6, sy: 1.4, sz: 0.6 })
  return finish(L)
}

export function rabbit() {
  const L = [], fur = '#9c8468', light = '#e8dccb'
  part(L, sph(0.12, 12, 9), fur, PART.body, ZERO, { y: 0.15, z: -0.03, sy: 0.9, sz: 1.45 })
  part(L, sph(0.1, 10, 8), light, PART.body, ZERO, { y: 0.11, z: 0.0, sx: 0.8, sy: 0.6, sz: 1.3 }, 0.05)
  const nk = [0, 0.2, 0.1]
  part(L, sph(0.075, 10, 8), fur, PART.head, nk, { y: 0.25, z: 0.14, sz: 1.15 })
  part(L, sph(0.025, 6, 5), '#d8b0a8', PART.head, nk, { y: 0.23, z: 0.22 }, 0)
  eyes(L, nk, 0.045, 0.27, 0.17, 0.014)
  for (const s of [-1, 1]) part(L, sph(0.025, 8, 6), fur, PART.head, nk, { x: s * 0.03, y: 0.37, z: 0.1, sx: 0.9, sy: 3.6, sz: 0.5, rz: s * -0.2, rx: -0.3 })
  part(L, cyl(0.02, 0.018, 0.12, 6), fur, PART.fl, [0.04, 0.12, 0.08], { x: 0.04, y: 0.06, z: 0.1 })
  part(L, cyl(0.02, 0.018, 0.12, 6), fur, PART.fr, [-0.04, 0.12, 0.08], { x: -0.04, y: 0.06, z: 0.1 })
  part(L, sph(0.05, 8, 6), fur, PART.bl, [0.07, 0.15, -0.08], { x: 0.07, y: 0.08, z: -0.08, sy: 1.1, sz: 1.7 })
  part(L, sph(0.05, 8, 6), fur, PART.br, [-0.07, 0.15, -0.08], { x: -0.07, y: 0.08, z: -0.08, sy: 1.1, sz: 1.7 })
  part(L, sph(0.038, 8, 6), '#f6f1ea', PART.tail, [0, 0.17, -0.17], { y: 0.18, z: -0.19 }, 0)
  return finish(L)
}

export function sheep() {
  const L = [], wool = '#ebe5d6', face = '#3a3330'
  part(L, sph(0.34, 14, 10), wool, PART.body, ZERO, { y: 0.66, sx: 0.95, sy: 0.85, sz: 1.35 }, 0.25)
  // lumpy fleece
  const lumps = [[0.22, 0.82, 0.18], [-0.2, 0.84, -0.05], [0.18, 0.78, -0.28], [-0.16, 0.72, 0.3], [0, 0.92, 0.0], [0.05, 0.88, -0.3], [-0.24, 0.62, -0.2], [0.26, 0.6, 0.05]]
  for (const [x, y, z] of lumps) part(L, sph(0.16, 8, 6), wool, PART.body, ZERO, { x, y, z }, 0.25)
  const nk = [0, 0.74, 0.38]
  part(L, sph(0.17, 10, 8), wool, PART.head, nk, { y: 0.82, z: 0.45, sz: 0.8 }, 0.2)
  part(L, sph(0.1, 10, 8), face, PART.head, nk, { y: 0.8, z: 0.6, sy: 1.05, sz: 1.5, rx: 0.4 })
  eyes(L, nk, 0.07, 0.86, 0.66, 0.016)
  for (const s of [-1, 1]) part(L, sph(0.05, 6, 5), face, PART.head, nk, { x: s * 0.12, y: 0.86, z: 0.52, sx: 1.8, sy: 0.6, sz: 0.8, rz: s * 0.3 })
  const hip = 0.46
  leg(L, PART.fl, [0.13, hip, 0.28], hip, 0.04, 0.03, face, '#1e1a18')
  leg(L, PART.fr, [-0.13, hip, 0.28], hip, 0.04, 0.03, face, '#1e1a18')
  leg(L, PART.bl, [0.13, hip, -0.28], hip, 0.045, 0.03, face, '#1e1a18')
  leg(L, PART.br, [-0.13, hip, -0.28], hip, 0.045, 0.03, face, '#1e1a18')
  part(L, sph(0.08, 8, 6), wool, PART.tail, [0, 0.72, -0.45], { y: 0.66, z: -0.5, sy: 1.4 }, 0.2)
  return finish(L)
}

export function cow() {
  const L = [], hide = '#7c4f33', white = '#efe8dc', pink = '#d9a39a', dark = '#2a211c'
  part(L, box(0.62, 0.62, 1.5), hide, PART.body, ZERO, { y: 1.08 })
  part(L, sph(0.36, 12, 8), hide, PART.body, ZERO, { y: 1.1, z: 0.55, sx: 0.88, sy: 0.92, sz: 0.8 })
  part(L, sph(0.36, 12, 8), hide, PART.body, ZERO, { y: 1.12, z: -0.6, sx: 0.88, sy: 0.92, sz: 0.7 })
  part(L, sph(0.3, 10, 8), white, PART.body, ZERO, { y: 0.88, z: 0.0, sx: 0.98, sy: 0.4, sz: 2.2 }, 0.05)
  part(L, sph(0.26, 10, 8), white, PART.body, ZERO, { x: 0.22, y: 1.2, z: -0.25, sx: 0.4, sy: 0.7, sz: 0.9 }, 0.05)
  part(L, sph(0.12, 8, 6), pink, PART.body, ZERO, { y: 0.72, z: -0.42, sx: 1.2, sy: 0.8 }, 0.1)
  const nk = [0, 1.18, 0.72]
  part(L, cyl(0.2, 0.26, 0.34, 10), hide, PART.head, nk, { y: 1.2, z: 0.88, rx: 1.0 })
  part(L, box(0.3, 0.34, 0.42), hide, PART.head, nk, { y: 1.22, z: 1.12, rx: 0.5 })
  part(L, box(0.16, 0.3, 0.3), white, PART.head, nk, { y: 1.28, z: 1.2, rx: 0.5, sx: 1.0 }, 0.05)
  part(L, box(0.28, 0.18, 0.16), pink, PART.head, nk, { y: 1.05, z: 1.3, rx: 0.5 }, 0.1)
  eyes(L, nk, 0.155, 1.33, 1.08, 0.028)
  for (const s of [-1, 1]) {
    part(L, sph(0.08, 8, 6), hide, PART.head, nk, { x: s * 0.24, y: 1.38, z: 0.98, sx: 1.8, sy: 0.5, sz: 0.9 })
    part(L, cone(0.035, 0.18, 6), '#e6dcc2', PART.head, nk, { x: s * 0.16, y: 1.5, z: 1.0, rz: -s * 0.9 })
  }
  const hip = 0.8
  leg(L, PART.fl, [0.2, hip, 0.55], hip, 0.09, 0.065, hide, dark)
  leg(L, PART.fr, [-0.2, hip, 0.55], hip, 0.09, 0.065, hide, dark)
  leg(L, PART.bl, [0.2, hip, -0.58], hip, 0.1, 0.065, hide, dark)
  leg(L, PART.br, [-0.2, hip, -0.58], hip, 0.1, 0.065, hide, dark)
  const tp = [0, 1.32, -0.88]
  part(L, cyl(0.025, 0.02, 0.8, 5), hide, PART.tail, tp, { y: 0.95, z: -0.9 })
  part(L, sph(0.06, 6, 5), dark, PART.tail, tp, { y: 0.55, z: -0.9, sy: 1.6 })
  return finish(L)
}

export function goat() {
  const L = [], coat = '#d8d0c0', dark = '#3a3330'
  part(L, sph(0.26, 12, 9), coat, PART.body, ZERO, { y: 0.62, sx: 0.85, sy: 0.85, sz: 1.6 })
  const nk = [0, 0.7, 0.32]
  part(L, cyl(0.06, 0.1, 0.34, 8), coat, PART.head, nk, { y: 0.84, z: 0.4, rx: 0.5 })
  part(L, sph(0.09, 10, 8), coat, PART.head, nk, { y: 0.98, z: 0.52, sz: 1.6, rx: 0.6 })
  part(L, sph(0.04, 6, 5), dark, PART.head, nk, { y: 0.9, z: 0.64 }, 0)
  part(L, cone(0.03, 0.14, 5), '#bdb3a0', PART.head, nk, { y: 0.83, z: 0.58, rx: Math.PI })
  eyes(L, nk, 0.06, 1.02, 0.56, 0.015)
  for (const s of [-1, 1]) {
    part(L, sph(0.04, 6, 5), coat, PART.head, nk, { x: s * 0.1, y: 1.0, z: 0.46, sx: 2, sy: 0.6, sz: 0.8, rz: s * 0.4 })
    part(L, cyl(0.012, 0.025, 0.24, 5), '#6b6156', PART.head, nk, { x: s * 0.045, y: 1.13, z: 0.4, rx: -0.9 })
  }
  const hip = 0.44
  leg(L, PART.fl, [0.1, hip, 0.26], hip, 0.035, 0.022, coat, dark)
  leg(L, PART.fr, [-0.1, hip, 0.26], hip, 0.035, 0.022, coat, dark)
  leg(L, PART.bl, [0.1, hip, -0.26], hip, 0.04, 0.022, coat, dark)
  leg(L, PART.br, [-0.1, hip, -0.26], hip, 0.04, 0.022, coat, dark)
  part(L, cone(0.04, 0.12, 5), coat, PART.tail, [0, 0.74, -0.38], { y: 0.78, z: -0.42, rx: -0.6 })
  return finish(L)
}

export function chicken() {
  const L = [], fea = '#e9e1d2', red = '#c4372c', yel = '#e0a83a'
  part(L, sph(0.12, 10, 8), fea, PART.body, ZERO, { y: 0.27, sx: 0.9, sz: 1.3 })
  const nk = [0, 0.32, 0.08]
  part(L, sph(0.062, 8, 6), fea, PART.head, nk, { y: 0.44, z: 0.13 })
  part(L, box(0.012, 0.05, 0.06), red, PART.head, nk, { y: 0.5, z: 0.13 }, 0)
  part(L, sph(0.018, 6, 5), red, PART.head, nk, { y: 0.39, z: 0.18, sy: 1.6 }, 0)
  part(L, cone(0.018, 0.05, 5), yel, PART.head, nk, { y: 0.43, z: 0.2, rx: Math.PI / 2 }, 0)
  eyes(L, nk, 0.045, 0.455, 0.15, 0.01)
  part(L, cyl(0.008, 0.008, 0.16, 4), yel, PART.fl, [0.04, 0.17, 0.0], { x: 0.04, y: 0.08, z: 0 }, 0)
  part(L, box(0.04, 0.008, 0.06), yel, PART.fl, [0.04, 0.17, 0.0], { x: 0.04, y: 0.005, z: 0.02 }, 0)
  part(L, cyl(0.008, 0.008, 0.16, 4), yel, PART.fr, [-0.04, 0.17, 0.0], { x: -0.04, y: 0.08, z: 0 }, 0)
  part(L, box(0.04, 0.008, 0.06), yel, PART.fr, [-0.04, 0.17, 0.0], { x: -0.04, y: 0.005, z: 0.02 }, 0)
  part(L, sph(0.06, 8, 6), fea, PART.wingL, [0.09, 0.32, 0.02], { x: 0.09, y: 0.27, z: -0.02, sx: 0.35, sz: 1.5 })
  part(L, sph(0.06, 8, 6), fea, PART.wingR, [-0.09, 0.32, 0.02], { x: -0.09, y: 0.27, z: -0.02, sx: 0.35, sz: 1.5 })
  part(L, sph(0.07, 8, 6), fea, PART.tail, [0, 0.3, -0.12], { y: 0.36, z: -0.16, sx: 0.4, sy: 1.3, rx: -0.5 })
  return finish(L)
}

/** Small ground bird (sparrow/finch sized, scaled up a little to read at distance). */
export function bird() {
  const L = [], fea = '#6b5644', breast = '#c9a27c'
  part(L, sph(0.055, 8, 6), fea, PART.body, ZERO, { y: 0.08, sz: 1.7 })
  part(L, sph(0.045, 8, 6), breast, PART.body, ZERO, { y: 0.07, z: 0.03, sx: 0.85, sy: 0.85, sz: 1.2 }, 0.05)
  const nk = [0, 0.1, 0.06]
  part(L, sph(0.038, 8, 6), fea, PART.head, nk, { y: 0.13, z: 0.08 })
  part(L, cone(0.012, 0.035, 4), '#3a2e24', PART.head, nk, { y: 0.125, z: 0.125, rx: Math.PI / 2 }, 0)
  eyes(L, nk, 0.026, 0.14, 0.1, 0.007)
  part(L, cyl(0.004, 0.004, 0.05, 3), '#3a2e24', PART.fl, [0.015, 0.05, 0], { x: 0.015, y: 0.025 }, 0)
  part(L, cyl(0.004, 0.004, 0.05, 3), '#3a2e24', PART.fr, [-0.015, 0.05, 0], { x: -0.015, y: 0.025 }, 0)
  part(L, box(0.17, 0.008, 0.07), fea, PART.wingL, [0.035, 0.1, 0.0], { x: 0.12, y: 0.1, z: -0.01 })
  part(L, box(0.17, 0.008, 0.07), fea, PART.wingR, [-0.035, 0.1, 0.0], { x: -0.12, y: 0.1, z: -0.01 })
  part(L, box(0.05, 0.006, 0.08), fea, PART.tail, [0, 0.09, -0.08], { y: 0.09, z: -0.12 })
  return finish(L)
}

/** Fish for the lake and ponds: body, tail fin (part 6) and dorsal fin. */
export function fish() {
  const L = [], scale = '#6f8a86', belly = '#d8d6c2'
  part(L, sph(0.08, 10, 8), scale, PART.body, ZERO, { sx: 0.45, sy: 0.75, sz: 2.4 })
  part(L, sph(0.07, 8, 6), belly, PART.body, ZERO, { y: -0.02, sx: 0.4, sy: 0.5, sz: 2.1 }, 0)
  part(L, box(0.005, 0.06, 0.1), scale, PART.body, ZERO, { y: 0.07, z: -0.02 })
  part(L, box(0.006, 0.12, 0.09), scale, PART.tail, [0, 0, -0.17], { z: -0.22 })
  eyes(L, ZERO, 0.03, 0.015, 0.13, 0.01)
  return finish(L)
}

export const MODELS = { deer: () => deer(), stag: () => deer({ stag: true }), rabbit, sheep, cow, goat, chicken, bird, fish }
