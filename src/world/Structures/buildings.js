// Procedural, original landmark geometry. Each builder returns { geometry, colliders }.
// Geometry is vertex-coloured and merged so whole landmark groups are one draw call.
import * as THREE from 'three'
import { colorize, place, merge, blob, jaggedRock } from '../../core/geometryUtils.js'
import { getHeight, PATH_CURVES } from '../Terrain/heightfield.js'
import { VILLAGE, WINDMILLS, HEART_TREE, OBSERVATORY, RUINS_CIRCLE, PATH_WIDTH, RIVER } from '../Regions/regions.js'
import { BRIDGES, isExcluded } from './layout.js'
import { rngFor } from '../../core/random.js'
import { riverDistance } from '../Terrain/heightfield.js'

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const rot2 = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]

function prism(w, h, d) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false })
  g.translate(0, 0, -d / 2)
  return g
}

// Transform a list of local parts into world space for a building at (x, y, z, rot).
function toWorld(parts, x, y, z, rot) {
  const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z)
  for (const p of parts) p.applyMatrix4(m)
  return parts
}

const WALLS = ['#e9dfc8', '#c9a982', '#b3ab9d']
const ROOFS = ['#7d6a96', '#56757a', '#9b5f4c']
const WOOD = '#5e4434'
const WINDOW = '#ffd58a'
const STONE = '#9d978d'

export function buildVillage() {
  const parts = [], colliders = []
  for (const c of VILLAGE.cottages) {
    const { w, d, h, style } = c
    const lp = []
    const ground = Math.min(getHeight(c.x - w / 2, c.z), getHeight(c.x + w / 2, c.z), getHeight(c.x, c.z - d / 2), getHeight(c.x, c.z + d / 2))
    const roofH = w * 0.55
    lp.push(colorize(place(box(w + 0.3, 1.1, d + 0.3), { y: 0.05 }), STONE, { shade: 0.3 }))
    lp.push(colorize(place(box(w, h, d), { y: 0.6 + h / 2 }), WALLS[style], { shade: 0.15 }))
    // timber frame
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) lp.push(colorize(place(box(0.18, h, 0.18), { x: sx * w / 2, y: 0.6 + h / 2, z: sz * d / 2 }), WOOD))
    lp.push(colorize(place(box(w + 0.1, 0.16, d + 0.1), { y: 0.6 + h * 0.55 }), WOOD))
    lp.push(colorize(place(box(w + 0.1, 0.18, d + 0.1), { y: 0.6 + h }), WOOD))
    // roof with overhang
    lp.push(colorize(place(prism(w + 1.0, roofH, d + 0.9), { y: 0.6 + h }), ROOFS[style], { shade: 0.35, colorTop: new THREE.Color(ROOFS[style]).multiplyScalar(1.15) }))
    // chimney
    lp.push(colorize(place(box(0.55, 1.6, 0.55), { x: w * 0.22, y: 0.6 + h + roofH * 0.6, z: -d * 0.2 }), '#8f877c'))
    // door + lantern
    lp.push(colorize(place(box(0.85, 1.5, 0.1), { y: 0.6 + 0.75, z: d / 2 + 0.03 }), '#6b4a36'))
    lp.push(colorize(place(box(0.2, 0.28, 0.2), { x: 0.75, y: 2.0, z: d / 2 + 0.2 }), WINDOW, { glow: 2.2 }))
    // glowing windows (front and sides)
    for (const sx of [-0.3, 0.3]) lp.push(colorize(place(box(0.6, 0.6, 0.08), { x: sx * w * 1.15, y: 0.6 + h * 0.55, z: d / 2 + 0.03 }), WINDOW, { glow: 1.4 }))
    for (const s of [-1, 1]) lp.push(colorize(place(box(0.08, 0.6, 0.65), { x: s * (w / 2 + 0.03), y: 0.6 + h * 0.55 }), WINDOW, { glow: 1.4 }))
    lp.push(colorize(place(box(0.5, 0.5, 0.08), { y: 0.6 + h + roofH * 0.35, z: d / 2 + 0.46 }), WINDOW, { glow: 1.2 }))
    // flower boxes
    for (const sx of [-0.3, 0.3]) lp.push(colorize(place(box(0.75, 0.18, 0.25), { x: sx * w * 1.15, y: 0.6 + h * 0.55 - 0.42, z: d / 2 + 0.15 }), '#c48fae', { shade: -0.3, colorTop: '#e9c27a' }))
    if (c.shop) {
      lp.push(colorize(place(box(w * 0.8, 0.08, 1.3), { y: 0.6 + h * 0.78, z: d / 2 + 0.6, rx: 0.35 }), '#c86f6f', { colorTop: '#efe1c4' }))
      lp.push(colorize(place(box(0.9, 0.5, 0.06), { x: -w / 2 - 0.45, y: 0.6 + h * 0.75, z: d / 2 + 0.1, ry: Math.PI / 2 }), '#E5C991', { glow: 0.3 }))
    }
    parts.push(...toWorld(lp, c.x, ground, c.z, c.rot))
    colliders.push({ type: 'box', x: c.x, y: ground + (0.6 + h + roofH * 0.5) / 2, z: c.z, hx: w / 2 + 0.15, hy: (0.6 + h + roofH * 0.5) / 2, hz: d / 2 + 0.15, ry: c.rot })
    // garden fence: three sides
    const fence = []
    const fw = w + 3.2, fd = d + 3.6
    const ry = c.rot
    for (let i = 0; i <= 8; i++) {
      const t = i / 8 - 0.5
      for (const [fx, fz] of [[t * fw, -fd / 2], [-fw / 2, t * fd], [fw / 2, t * fd]]) {
        const [wx, wz] = rot2(fx, fz, ry)
        const gx = c.x + wx, gz = c.z + wz
        fence.push(colorize(place(box(0.1, 0.8, 0.1), { x: gx, y: getHeight(gx, gz) + 0.35, z: gz }), '#7a5a44'))
      }
    }
    for (const [fx, fz, len, a] of [[0, -fd / 2, fw, 0], [-fw / 2, 0, fd, Math.PI / 2], [fw / 2, 0, fd, Math.PI / 2]]) {
      const [wx, wz] = rot2(fx, fz, ry)
      const gx = c.x + wx, gz = c.z + wz
      fence.push(colorize(place(box(len, 0.08, 0.06), { x: gx, y: getHeight(gx, gz) + 0.55, z: gz, ry: ry + a }), '#8a6a50'))
      const [hx, hz] = [Math.sin(ry + a), Math.cos(ry + a)]
      colliders.push({ type: 'box', x: gx, y: getHeight(gx, gz) + 0.45, z: gz, hx: len / 2, hy: 0.45, hz: 0.08, ry: ry + a })
      void hx; void hz
    }
    parts.push(...fence)
  }
  // Fountain in the square
  const { x: fx, z: fz } = VILLAGE.square
  const fy = getHeight(fx, fz)
  const fp = []
  fp.push(colorize(new THREE.CylinderGeometry(2.6, 2.8, 0.7, 20).translate(0, 0.35, 0), STONE, { shade: 0.3 }))
  fp.push(colorize(new THREE.CylinderGeometry(2.25, 2.25, 0.05, 20).translate(0, 0.62, 0), '#6fb3b0', { glow: 0.5 }))
  fp.push(colorize(new THREE.CylinderGeometry(0.35, 0.5, 2.1, 10).translate(0, 1.05, 0), STONE))
  fp.push(colorize(new THREE.CylinderGeometry(1.0, 0.4, 0.4, 14).translate(0, 2.05, 0), STONE))
  fp.push(colorize(new THREE.OctahedronGeometry(0.42, 0).translate(0, 2.75, 0), '#a9f0e4', { glow: 2.5 }))
  parts.push(...toWorld(fp, fx, fy, fz, 0))
  colliders.push({ type: 'cylinder', x: fx, y: fy, z: fz, radius: 2.75, halfHeight: 0.4 }, { type: 'cylinder', x: fx, y: fy, z: fz, radius: 0.55, halfHeight: 1.3 })
  return { geometry: merge(parts), colliders, fountainLight: [fx, fy + 3, fz] }
}

export function buildWindmills() {
  const parts = [], colliders = [], hubs = []
  for (const w of WINDMILLS) {
    const y = getHeight(w.x, w.z) - 0.3
    const lp = []
    lp.push(colorize(new THREE.CylinderGeometry(1.25, 1.95, 7.5, 10).translate(0, 3.75, 0), '#eee4d2', { shade: 0.3 }))
    lp.push(colorize(new THREE.CylinderGeometry(1.95, 2.05, 0.6, 10).translate(0, 0.3, 0), STONE))
    lp.push(colorize(new THREE.ConeGeometry(1.65, 2.2, 10).translate(0, 8.6, 0), '#7d6a96', { shade: 0.3 }))
    lp.push(colorize(place(box(0.9, 1.6, 0.1), { y: 0.95, z: 1.86, rx: -0.07 }), '#6b4a36'))
    lp.push(colorize(place(box(0.45, 0.6, 0.1), { y: 4.6, z: 1.52, rx: -0.07 }), WINDOW, { glow: 1.3 }))
    lp.push(colorize(place(box(0.45, 0.6, 0.1), { y: 6.4, z: 1.36, rx: -0.07, ry: 0 }), WINDOW, { glow: 1.3 }))
    parts.push(...toWorld(lp, w.x, y, w.z, w.rot))
    const [hx, hz] = rot2(0, 1.75, w.rot)
    hubs.push({ x: w.x + hx, y: y + 7.4, z: w.z + hz, rot: w.rot, speed: 0.35 + (w.x % 3) * 0.06 })
    colliders.push({ type: 'cylinder', x: w.x, y, z: w.z, radius: 1.95, halfHeight: 4.2 })
  }
  return { geometry: merge(parts), colliders, hubs }
}

export function windmillBladesGeometry() {
  const parts = [colorize(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 8).rotateX(Math.PI / 2), WOOD)]
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    const arm = place(box(0.16, 5.4, 0.1), { y: 2.9 })
    const sail = place(box(1.15, 4.2, 0.04), { x: 0.68, y: 3.3, z: 0.05 })
    for (const g of [arm, sail]) g.rotateZ(a)
    parts.push(colorize(arm, '#7a5a44'), colorize(sail, '#efe6d6', { shade: -0.1 }))
  }
  return merge(parts)
}

export function buildBridges() {
  const parts = [], colliders = []
  for (const b of BRIDGES) {
    const [[ax, az, ha], [bx, bz, hb]] = b.ends
    const segs = 14
    const profile = (t) => THREE.MathUtils.lerp(ha, hb, t) + 0.2 + Math.sin(Math.PI * t) * Math.max(0.9, b.y - Math.max(ha, hb) + 0.9)
    const dirx = (bx - ax) / b.length, dirz = (bz - az) / b.length
    const yaw = Math.atan2(dirx, dirz)
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, tm = (t0 + t1) / 2
      const y0 = profile(t0), y1 = profile(t1)
      const px = ax + dirx * b.length * tm, pz = az + dirz * b.length * tm
      const pitch = -Math.atan2(y1 - y0, b.length / segs)
      parts.push(colorize(place(box(b.width, 0.16, b.length / segs + 0.04), { x: px, y: (y0 + y1) / 2, z: pz, ry: yaw, rx: pitch }), i % 2 ? '#a0785a' : '#94704f'))
      colliders.push({ type: 'box', x: px, y: (y0 + y1) / 2 - 0.05, z: pz, hx: b.width / 2, hy: 0.12, hz: b.length / segs / 2 + 0.05, ry: yaw, rx: pitch })
      for (const s of [-1, 1]) {
        const ox = Math.cos(yaw) * s * (b.width / 2 - 0.08), oz = -Math.sin(yaw) * s * (b.width / 2 - 0.08)
        if (i % 2 === 0) parts.push(colorize(place(box(0.14, 1.0, 0.14), { x: px + ox, y: (y0 + y1) / 2 + 0.5, z: pz + oz }), '#6b4d38'))
        parts.push(colorize(place(box(0.09, 0.09, b.length / segs + 0.05), { x: px + ox, y: (y0 + y1) / 2 + 0.95, z: pz + oz, ry: yaw, rx: pitch }), '#7a5a44'))
        colliders.push({ type: 'box', x: px + ox, y: (y0 + y1) / 2 + 0.55, z: pz + oz, hx: 0.08, hy: 0.55, hz: b.length / segs / 2, ry: yaw, rx: pitch })
      }
    }
    // little lanterns on the bridge ends
    for (const [ex, ez, eh] of b.ends) parts.push(colorize(place(box(0.22, 0.3, 0.22), { x: ex + Math.cos(yaw) * 1.4, y: eh + 1.4, z: ez - Math.sin(yaw) * 1.4 }), WINDOW, { glow: 2 }))
  }
  return { geometry: parts.length ? merge(parts) : null, colliders }
}

export function buildHeartTree() {
  const { x, z } = HEART_TREE
  const y = getHeight(x, z) - 0.4
  const parts = []
  const trunk = new THREE.CylinderGeometry(1.1, 2.0, 11, 12, 8)
  const p = trunk.attributes.position
  for (let i = 0; i < p.count; i++) {
    const py = p.getY(i) + 5.5
    const a = py * 0.18
    const px = p.getX(i), pz = p.getZ(i)
    p.setXYZ(i, px * Math.cos(a) - pz * Math.sin(a) + Math.sin(py * 0.3) * 0.4, py, px * Math.sin(a) + pz * Math.cos(a))
  }
  trunk.computeVertexNormals()
  parts.push(colorize(trunk, '#6e5848', { shade: 0.4, colorTop: '#8a7262' }))
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3
    const root = new THREE.CylinderGeometry(0.2, 0.6, 4.5, 6)
    root.rotateZ(1.15); root.translate(2.0, 0.4, 0); root.rotateY(a)
    parts.push(colorize(root, '#6a5444', { shade: 0.3 }))
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const br = new THREE.CylinderGeometry(0.25, 0.55, 5, 6)
    br.rotateZ(-0.95); br.translate(2.0, 10, 0); br.rotateY(a)
    parts.push(colorize(br, '#6e5848'))
  }
  const rng = rngFor(1, 2, 3)
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, r = 2 + rng() * 5.5
    const by = 11 + rng() * 4.5 - r * 0.25
    const rad = 2.2 + rng() * 1.8
    const lum = rng() < 0.35
    parts.push(colorize(place(blob(rad, 2, 0.15, i * 1.9, 0.8), { x: Math.cos(a) * r, y: by, z: Math.sin(a) * r }),
      lum ? '#5fb8a4' : '#4f8a74', { shade: 0.5, colorTop: lum ? '#a8e6cf' : '#9fd6b2', glow: lum ? 0.28 : 0.06, sway: 0.25 }))
  }
  // Glowing heart-seeds among the roots
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2
    parts.push(colorize(place(new THREE.OctahedronGeometry(0.22, 0), { x: Math.cos(a) * 3.6, y: 0.7, z: Math.sin(a) * 3.6 }), '#bff7e8', { glow: 3 }))
  }
  const geometry = merge(toWorld(parts, x, y, z, 0))
  return { geometry, colliders: [{ type: 'cylinder', x, y, z, radius: 2.0, halfHeight: 6 }], light: [x, y + 12, z] }
}

export function buildRuins() {
  const parts = [], colliders = []
  const { x: cx, z: cz } = RUINS_CIRCLE
  const rng = rngFor(7, 7, 7)
  const stone = '#a29d94', mossy = '#7f9566'
  // Stone circle
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2
    const r = 9.5
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
    const y = getHeight(x, z) - 0.3
    if (i === 4) { // fallen stone
      parts.push(colorize(place(box(1.3, 0.9, 3.6), { x, y: y + 0.45, z, ry: a + 0.4 }), stone, { shade: 0.3, colorTop: mossy }))
      colliders.push({ type: 'box', x, y: y + 0.45, z, hx: 0.65, hy: 0.45, hz: 1.8, ry: a + 0.4 })
      continue
    }
    const h = 3 + rng() * 1.8
    const lean = (rng() - 0.5) * 0.15
    parts.push(colorize(place(box(1.2, h, 0.8), { x, y: y + h / 2, z, ry: -a + Math.PI / 2, rz: lean }), stone, { shade: 0.45, colorTop: i % 3 ? stone : mossy }))
    parts.push(colorize(place(box(0.5, 0.5, 0.06), { x: x - Math.cos(a) * 0.42, y: y + h * 0.6, z: z - Math.sin(a) * 0.42, ry: -a + Math.PI / 2 }), '#c9b8ff', { glow: 1.6 }))
    colliders.push({ type: 'box', x, y: y + h / 2, z, hx: 0.6, hy: h / 2, hz: 0.4, ry: -a + Math.PI / 2 })
    if (i % 3 === 0) { // lintel connecting pairs
      const a2 = ((i + 1) / 11) * Math.PI * 2
      const mx = cx + Math.cos((a + a2) / 2) * r, mz = cz + Math.sin((a + a2) / 2) * r
      parts.push(colorize(place(box(0.8, 0.6, 6.2), { x: mx, y: y + h + 0.25, z: mz, ry: -(a + a2) / 2 }), stone, { shade: 0.2 }))
    }
  }
  // Altar with rune ring
  const ay = getHeight(cx, cz)
  parts.push(colorize(new THREE.CylinderGeometry(2.2, 2.6, 0.8, 8).translate(cx, ay + 0.2, cz), stone, { shade: 0.4 }))
  parts.push(colorize(new THREE.TorusGeometry(1.7, 0.06, 6, 40).rotateX(Math.PI / 2).translate(cx, ay + 0.65, cz), '#d7c6ff', { glow: 2.2 }))
  parts.push(colorize(new THREE.OctahedronGeometry(0.55, 0).translate(cx, ay + 1.8, cz), '#b9a6ff', { glow: 2.6 }))
  colliders.push({ type: 'cylinder', x: cx, y: ay - 0.2, z: cz, radius: 2.5, halfHeight: 0.4 })
  // Broken colonnade along the approach
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1
    const t = Math.floor(i / 2)
    const x = cx + 4 + side * 3.2 + t * 0.6, z = cz + 16 + t * 6
    const y = getHeight(x, z) - 0.2
    const h = [4.2, 2.1, 3.4, 1.2, 4.6, 2.8, 1.6, 3.9][i]
    parts.push(colorize(new THREE.CylinderGeometry(0.55, 0.62, h, 10).translate(x, y + h / 2, z), '#b2ab9f', { shade: 0.4, colorTop: h < 2 ? mossy : '#b2ab9f' }))
    parts.push(colorize(place(box(1.5, 0.35, 1.5), { x, y: y + 0.17, z }), stone))
    colliders.push({ type: 'cylinder', x, y, z, radius: 0.62, halfHeight: h / 2 })
    if (h < 2) { // fallen drum nearby
      parts.push(colorize(new THREE.CylinderGeometry(0.55, 0.55, 1.6, 10).rotateZ(Math.PI / 2).rotateY(rng() * 3).translate(x + side * 1.6, y + 0.45, z + 1), stone, { colorTop: mossy }))
    }
  }
  // Scattered rubble
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2, r = 12 + rng() * 14
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
    parts.push(colorize(place(jaggedRock(0.35 + rng() * 0.4, i), { x, y: getHeight(x, z), z }), stone, { colorTop: mossy }))
  }
  return { geometry: merge(parts), colliders, light: [cx, ay + 2.5, cz] }
}

export function buildObservatory() {
  const { x, z } = OBSERVATORY
  const y = getHeight(x, z) - 0.2
  const lp = []
  lp.push(colorize(new THREE.CylinderGeometry(6.2, 6.6, 0.8, 24).translate(0, 0.4, 0), '#a39c90', { shade: 0.3 }))
  lp.push(colorize(new THREE.CylinderGeometry(3.0, 3.4, 6.5, 16).translate(0, 4.05, 0), '#c7bfb0', { shade: 0.35 }))
  lp.push(colorize(new THREE.TorusGeometry(3.15, 0.18, 6, 24).rotateX(Math.PI / 2).translate(0, 7.2, 0), '#E5C991'))
  lp.push(colorize(new THREE.SphereGeometry(3.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 7.3, 0), '#34496e', { shade: -0.2 }))
  lp.push(colorize(place(box(0.7, 0.1, 3.4), { y: 9.1, z: 0.3, rx: -0.55 }), '#E5C991', { glow: 0.9 }))
  lp.push(colorize(new THREE.CylinderGeometry(0.35, 0.5, 4, 10).rotateX(-1.05).translate(0, 9.6, 1.3), '#b5924f', { shade: -0.2 }))
  lp.push(colorize(place(box(1.1, 2, 0.1), { y: 1.8, z: 3.25 }), '#5a4232'))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5
    lp.push(colorize(place(box(0.5, 0.8, 0.1), { x: Math.sin(a) * 3.12, y: 5.2, z: Math.cos(a) * 3.12, ry: a }), WINDOW, { glow: 1.5 }))
  }
  // star-chart ring on the platform
  lp.push(colorize(new THREE.TorusGeometry(5.2, 0.05, 4, 48).rotateX(Math.PI / 2).translate(0, 0.82, 0), '#E5C991', { glow: 1.2 }))
  const geometry = merge(toWorld(lp, x, y, z, Math.PI * 0.6))
  return { geometry, colliders: [{ type: 'cylinder', x, y: y - 0.2, z, radius: 6.4, halfHeight: 0.5 }, { type: 'cylinder', x, y, z, radius: 3.3, halfHeight: 5 }] }
}

export function buildLanterns() {
  const positions = [], colliders = []
  for (const curve of PATH_CURVES) {
    let acc = 0
    for (let i = 1; i < curve.length; i++) {
      const [x0, z0] = curve[i - 1], [x1, z1] = curve[i]
      const seg = Math.hypot(x1 - x0, z1 - z0)
      acc += seg
      if (acc < 16) continue
      acc = 0
      const nx = -(z1 - z0) / seg, nz = (x1 - x0) / seg
      const side = i % 2 ? 1 : -1
      const x = x1 + nx * side * (PATH_WIDTH + 1.1), z = z1 + nz * side * (PATH_WIDTH + 1.1)
      if (Math.max(Math.abs(x), Math.abs(z)) > 185) continue
      if (riverDistance(x, z) < RIVER.width + 3 || isExcluded(x, z, -2)) continue
      const y = getHeight(x, z)
      if (y < 0.6) continue
      positions.push([x, y, z])
      colliders.push({ type: 'cylinder', x, y, z, radius: 0.12, halfHeight: 0.9 })
    }
  }
  const geometry = merge([
    colorize(new THREE.CylinderGeometry(0.06, 0.09, 1.9, 6).translate(0, 0.95, 0), '#4d3b30'),
    colorize(place(box(0.5, 0.06, 0.06), { x: 0.2, y: 1.85 }), '#4d3b30'),
    colorize(place(box(0.24, 0.32, 0.24), { x: 0.4, y: 1.6 }), WINDOW, { glow: 2.4 }),
    colorize(new THREE.ConeGeometry(0.22, 0.18, 4).rotateY(Math.PI / 4).translate(0.4, 1.84, 0), '#3d3a45'),
  ])
  return { geometry, positions, colliders }
}
