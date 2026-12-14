// Village path network for villagers. Nodes are the places people go (doors,
// garden gates, market stalls, the square, the forge, fields, wells) plus points
// along the authored paths; edges join nodes that can see each other without
// walking through a wall, fence, stall or the fountain (tested against the real
// village colliders). Routes are found with A*.
import { getHeight, PATH_CURVES } from '../world/Terrain/heightfield.js'
import { BUILDINGS, MARKET, FIELDS, SQUARE, SITES } from '../world/Regions/settlements.js'
import { WATER_LEVEL } from '../world/Terrain/heightfield.js'

export const VILLAGE_BOUNDS = { x0: -62, x1: 66, z0: 8, z1: 118 }
const inBounds = (x, z, m = 0) => x > VILLAGE_BOUNDS.x0 - m && x < VILLAGE_BOUNDS.x1 + m && z > VILLAGE_BOUNDS.z0 - m && z < VILLAGE_BOUNDS.z1 + m

// --- obstacle field built from colliders ------------------------------------
const CELL = 4
let grid = null
let base = [], extra = []
const obstacleListeners = new Set()
/** Every collider the village knows about (for rain occlusion and other top-down queries). */
export const obstacleColliders = () => [...base, ...extra]
export const onObstaclesChanged = (fn) => { obstacleListeners.add(fn); return () => obstacleListeners.delete(fn) }

export function setObstacles(colliders) {
  base = colliders
  rebuildGrid()
}

/**
 * Add colliders from systems that place buildings later (e.g. the simulation's new
 * houses). Returns a function that removes them again. The nav graph rebuilds lazily.
 */
export function addObstacles(colliders) {
  extra = [...extra, ...colliders]
  rebuildGrid()
  return () => { extra = extra.filter((c) => !colliders.includes(c)); rebuildGrid() }
}

function rebuildGrid() {
  grid = new Map()
  for (const c of [...base, ...extra]) {
    if (c.rx || c.rz) continue
    const r = c.type === 'box' ? Math.hypot(c.hx, c.hz) : c.radius
    if (!inBounds(c.x, c.z, 10)) continue
    for (let gx = Math.floor((c.x - r) / CELL); gx <= Math.floor((c.x + r) / CELL); gx++)
      for (let gz = Math.floor((c.z - r) / CELL); gz <= Math.floor((c.z + r) / CELL); gz++) {
        const k = gx * 1000 + gz
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(c)
      }
  }
  graph = null
  obstacleListeners.forEach((fn) => fn())
}

export const obstaclesReady = () => grid !== null

export function blocked(x, z, pad = 0.35) {
  const g = getHeight(x, z)
  if (g < WATER_LEVEL + 0.15) return true
  if (Math.hypot(x - SQUARE.x, z - SQUARE.z) < 3.4 + pad) return true
  const list = grid?.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL))
  if (!list) return false
  for (const c of list) {
    if (c.type === 'cylinder') {
      if (c.y > g + 1.6 || c.y + c.halfHeight * 2 < g + 0.2) continue
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.radius + pad) ** 2) return true
    } else if (c.type === 'box') {
      if (c.y - c.hy > g + 1.6 || c.y + c.hy < g + 0.25) continue
      const dx = x - c.x, dz = z - c.z, ry = c.ry ?? 0
      const lx = dx * Math.cos(ry) - dz * Math.sin(ry), lz = dx * Math.sin(ry) + dz * Math.cos(ry)
      if (Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad) return true
    }
  }
  return false
}

export function clearLine(ax, az, bx, bz, pad = 0.3) {
  const len = Math.hypot(bx - ax, bz - az)
  const n = Math.ceil(len / 0.3)
  let prevH = getHeight(ax, az)
  for (let i = 1; i < n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t
    if (blocked(x, z, pad)) return false
    const h = getHeight(x, z)
    if (Math.abs(h - prevH) > 0.45) return false // too steep for a stroll
    prevH = h
  }
  return true
}

// --- nodes ------------------------------------------------------------------
const L = (o, lx, lz) => [o.x + lx * Math.cos(o.rot) + lz * Math.sin(o.rot), o.z - lx * Math.sin(o.rot) + lz * Math.cos(o.rot)]

export function doorX(b) { return b.kind === 'store' ? -1.4 : 0 }

let graph = null
export function getGraph() {
  if (graph) return graph
  const nodes = [] // { id, x, z, key }
  const keyed = {}
  const add = (x, z, key = null, force = false) => {
    if (!force && blocked(x, z, 0.3)) return null
    for (const n of nodes) if ((n.x - x) ** 2 + (n.z - z) ** 2 < 0.8) { if (key) keyed[key] = n; return n }
    const n = { id: nodes.length, x, z, key, edges: [] }
    nodes.push(n)
    if (key) keyed[key] = n
    return n
  }
  for (const b of BUILDINGS) {
    const dx = doorX(b)
    const [fx, fz] = L(b, dx, b.d / 2 + 1.2)
    add(fx, fz, `door:${b.id}`, true)
    if (b.kind === 'cottage') { const [gx, gz] = L(b, 0, b.d / 2 + 4.3); add(gx, gz, `gate:${b.id}`, true) }
    if (b.kind === 'smith') { const [ax, az] = L(b, 0.4, 1.0); add(ax, az, 'anvil', true); const [bx2, bz2] = L(b, 0, b.d / 2 + 1.6); add(bx2, bz2, `door:${b.id}`, true) }
  }
  MARKET.forEach((m, i) => {
    const [vx, vz] = L(m, 0, -0.75); add(vx, vz, `stall:${i}:vendor`, true)
    const [cx, cz] = L(m, 0.2, 1.6); add(cx, cz, `stall:${i}:customer`, true)
    const [bx, bz] = L(m, -1.8, -0.4); add(bx, bz, null)
  })
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(SQUARE.x + Math.cos(a) * 5.0, SQUARE.z + Math.sin(a) * 5.0, `square:${i}`) }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; add(SQUARE.x + Math.cos(a) * 8.6, SQUARE.z + Math.sin(a) * 8.6, `squareOuter:${i}`) }
  FIELDS.forEach((f, i) => { for (const s of [-1, 1]) { const [x, z] = L(f, s * (f.w / 2 + 1.0), 0); add(x, z, `field:${i}:${s}`) } })
  for (const s of SITES) if (s.kind === 'well' && inBounds(s.x, s.z)) { const [x, z] = L(s, 0, 1.6); add(x, z, `well:${s.id}`) }
  const riverdock = SITES.find((s) => s.id === 'riverdock')
  if (riverdock) { const [x, z] = L(riverdock, 0, -1.5); add(x, z, 'dock', true) }
  // points along the authored paths inside the village
  for (const c of PATH_CURVES) {
    let acc = 0
    for (let i = 1; i < c.length; i++) {
      acc += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1])
      if (acc < 4.5) continue
      acc = 0
      if (inBounds(c[i][0], c[i][1])) add(c[i][0], c[i][1])
    }
  }
  // a loose lattice fills the gaps between paths and lanes
  for (let x = VILLAGE_BOUNDS.x0; x <= VILLAGE_BOUNDS.x1; x += 7) for (let z = VILLAGE_BOUNDS.z0; z <= VILLAGE_BOUNDS.z1; z += 7) add(x + ((z * 7) % 3), z + ((x * 3) % 3))
  // edges
  for (const a of nodes) for (const b of nodes) {
    if (b.id <= a.id) continue
    const d = Math.hypot(a.x - b.x, a.z - b.z)
    if (d > 11) continue
    if (!clearLine(a.x, a.z, b.x, b.z)) continue
    a.edges.push({ to: b.id, d }); b.edges.push({ to: a.id, d })
  }
  graph = { nodes, keyed }
  return graph
}

export function nearestNode(x, z) {
  const g = getGraph()
  let best = null, bd = Infinity
  for (const n of g.nodes) {
    if (!n.edges.length) continue
    const d = (n.x - x) ** 2 + (n.z - z) ** 2
    if (d < bd && (d < 4 || clearLine(x, z, n.x, n.z, 0.2))) { bd = d; best = n }
  }
  return best
}

/** A* from a world point to a node; returns a list of [x, z] waypoints. */
export function findPath(x, z, goal) {
  const g = getGraph()
  const start = nearestNode(x, z)
  if (!start || !goal) return null
  const open = new Map([[start.id, 0]]), came = new Map(), gs = new Map([[start.id, 0]])
  const hf = (n) => Math.hypot(n.x - goal.x, n.z - goal.z)
  const f = new Map([[start.id, hf(start)]])
  while (open.size) {
    let cur = null, cf = Infinity
    for (const [id] of open) { const v = f.get(id); if (v < cf) { cf = v; cur = id } }
    if (cur === goal.id) {
      const path = []
      for (let c = cur; c !== undefined; c = came.get(c)) path.unshift([g.nodes[c].x, g.nodes[c].z])
      return path
    }
    open.delete(cur)
    for (const e of g.nodes[cur].edges) {
      const t = gs.get(cur) + e.d
      if (t < (gs.get(e.to) ?? Infinity)) { came.set(e.to, cur); gs.set(e.to, t); f.set(e.to, t + hf(g.nodes[e.to])); open.set(e.to, true) }
    }
  }
  return null
}

export const nodeByKey = (key) => getGraph().keyed[key] ?? null
