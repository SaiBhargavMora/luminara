// Builds terrain geometry (near chunks + distant ring) and physics height arrays
// from the shared height function. Normals are computed from the height function
// itself so neighbouring chunks share identical edge normals (no seams).
import * as THREE from 'three'
import { CONFIG } from '../../core/GameConfig.js'
import { getHeight, sampleBiome } from './heightfield.js'
import { terrainColor, groundKind } from './terrainColors.js'
const _gk = [0, 0]

const CS = CONFIG.world.chunkSize
const HALF = CONFIG.world.half
const _b = {}
const _c = new THREE.Color()

function gridIndices(n, withSkirt) {
  const v = n + 1
  const idx = []
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * v + i, b = a + 1, c = a + v, d = c + 1
    idx.push(a, c, b, b, c, d)
  }
  if (withSkirt) {
    // Skirt vertices are appended after the grid: one ring following the border.
    const ring = borderRing(n)
    const base = v * v
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length]
      const sa = base + k, sb = base + ((k + 1) % ring.length)
      idx.push(a, sa, b, b, sa, sb)
    }
  }
  return idx
}

function borderRing(n) {
  const v = n + 1, ring = []
  for (let i = 0; i < n; i++) ring.push(i) // top edge (j=0), left->right
  for (let j = 0; j < n; j++) ring.push(j * v + n) // right edge
  for (let i = n; i > 0; i--) ring.push(n * v + i) // bottom edge
  for (let j = n; j > 0; j--) ring.push(j * v) // left edge
  return ring
}

const indexCache = new Map()
function sharedIndex(n, skirt) {
  const key = `${n}-${skirt}`
  if (!indexCache.has(key)) indexCache.set(key, new THREE.BufferAttribute(new Uint32Array(gridIndices(n, skirt)), 1))
  return indexCache.get(key)
}

function fillGrid(minX, minZ, n, spacing, heightsOut) {
  const v = n + 1
  // Sample with a 1-vertex apron so normals at the border use true neighbours.
  const H = new Float32Array((v + 2) * (v + 2))
  for (let j = -1; j <= v; j++) for (let i = -1; i <= v; i++) {
    H[(j + 1) * (v + 2) + (i + 1)] = getHeight(minX + i * spacing, minZ + j * spacing)
  }
  const pos = new Float32Array(v * v * 3), nor = new Float32Array(v * v * 3), col = new Float32Array(v * v * 3), gnd = new Float32Array(v * v * 2)
  for (let j = 0; j < v; j++) for (let i = 0; i < v; i++) {
    const k = j * v + i
    const x = minX + i * spacing, z = minZ + j * spacing
    const h = H[(j + 1) * (v + 2) + (i + 1)]
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z
    const hl = H[(j + 1) * (v + 2) + i], hr = H[(j + 1) * (v + 2) + i + 2]
    const hd = H[j * (v + 2) + i + 1], hu = H[(j + 2) * (v + 2) + i + 1]
    let nx = hl - hr, ny = 2 * spacing, nz = hd - hu
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l
    nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz
    const b = sampleBiome(x, z, h, _b); b.x = x; b.z = z
    terrainColor(b, ny, _c)
    col[k * 3] = _c.r; col[k * 3 + 1] = _c.g; col[k * 3 + 2] = _c.b
    groundKind(b, _gk); gnd[k * 2] = _gk[0]; gnd[k * 2 + 1] = _gk[1]
    if (heightsOut) heightsOut[i * v + j] = h // Rapier order: x-major, z-minor
  }
  return { pos, nor, col, gnd }
}

export function buildChunkTerrain(cx, cz) {
  const spacing = CONFIG.terrain.nearSpacing
  const n = Math.round(CS / spacing)
  const v = n + 1
  const minX = cx * CS - HALF, minZ = cz * CS - HALF
  const heights = new Float32Array(v * v)
  const { pos, nor, col, gnd } = fillGrid(minX, minZ, n, spacing, heights)
  // Append skirt ring.
  const ring = borderRing(n)
  const total = v * v + ring.length
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), Cc = new Float32Array(total * 3), G = new Float32Array(total * 2)
  P.set(pos); N.set(nor); Cc.set(col); G.set(gnd)
  ring.forEach((src, k) => {
    const d = (v * v + k) * 3
    P[d] = pos[src * 3]; P[d + 1] = pos[src * 3 + 1] - CONFIG.terrain.skirtDepth; P[d + 2] = pos[src * 3 + 2]
    N[d] = nor[src * 3]; N[d + 1] = nor[src * 3 + 1]; N[d + 2] = nor[src * 3 + 2]
    Cc[d] = col[src * 3] * 0.8; Cc[d + 1] = col[src * 3 + 1] * 0.8; Cc[d + 2] = col[src * 3 + 2] * 0.8
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  g.setAttribute('color', new THREE.BufferAttribute(Cc, 3))
  g.setAttribute('ground', new THREE.BufferAttribute(G, 2))
  g.setIndex(sharedIndex(n, true))
  g.computeBoundingSphere()
  g.computeBoundingBox()
  return { geometry: g, heights, n, minX, minZ }
}

/** Whole distant ring at low resolution, built incrementally for real loading progress. */
export function* buildFarTerrain() {
  const ext = CONFIG.world.farExtent
  const spacing = CONFIG.terrain.farSpacing
  const n = Math.round((ext * 2) / spacing)
  const v = n + 1
  const pos = new Float32Array(v * v * 3), nor = new Float32Array(v * v * 3), col = new Float32Array(v * v * 3)
  const heightTex = new Float32Array(v * v)
  const rowsPerStep = 8
  for (let j0 = 0; j0 < v; j0 += rowsPerStep) {
    for (let j = j0; j < Math.min(v, j0 + rowsPerStep); j++) for (let i = 0; i < v; i++) {
      const k = j * v + i
      const x = -ext + i * spacing, z = -ext + j * spacing
      const h = getHeight(x, z)
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z
      heightTex[k] = h
      const e = 1
      const nx = getHeight(x - e, z) - getHeight(x + e, z), nz = getHeight(x, z - e) - getHeight(x, z + e), ny = 2 * e
      const l = Math.hypot(nx, ny, nz)
      nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l
      const b = sampleBiome(x, z, h, _b); b.x = x; b.z = z
      terrainColor(b, ny / l, _c)
      col[k * 3] = _c.r; col[k * 3 + 1] = _c.g; col[k * 3 + 2] = _c.b
    }
    yield j0 / v
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(sharedIndex(n, false))
  g.computeBoundingSphere()
  return { geometry: g, heightTex, resolution: v, extent: ext }
}
