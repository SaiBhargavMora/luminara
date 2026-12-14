// Chunk streaming. Pure logic (no React): decides which chunks need detail and
// physics around the player, builds them incrementally (a budget per frame),
// caches built chunks (LRU) and disposes GPU resources on eviction.
import { CONFIG } from '../../core/GameConfig.js'
import { runtime } from '../../core/runtime.js'
import { buildChunkTerrain } from '../Terrain/TerrainBuilder.js'
import { generateChunkPlacements } from '../Vegetation/placement.js'

const CS = CONFIG.world.chunkSize
const HALF = CONFIG.world.half
export const GRID = CONFIG.world.size / CS // 10
export const keyOf = (cx, cz) => `${cx},${cz}`
export const chunkOf = (x) => Math.floor((x + HALF) / CS)

export class ChunkManager {
  constructor() {
    this.cache = new Map() // key -> { cx, cz, terrain, placements, lastUsed }
    this.queue = []
    this.detailKeys = new Set()
    this.physicsKeys = new Set()
    this.centre = null
    this.version = 0 // bumps when the set of renderable chunks changes
    this.physicsVersion = 0
    this.detailRadius = CONFIG.streaming.detailRadius
    this.densityScale = 1
    this.listeners = new Set()
    this.frame = 0
  }

  configure({ detailRadius, densityScale }) {
    let changed = false
    if (detailRadius != null && detailRadius !== this.detailRadius) { this.detailRadius = detailRadius; changed = true }
    if (densityScale != null && densityScale !== this.densityScale) {
      this.densityScale = densityScale
      for (const c of this.cache.values()) c.placements = null // re-place lazily
      changed = true
    }
    if (changed) { this.centre = null; this.version++ }
  }

  update(px, pz, vx = 0, vz = 0) {
    this.frame++
    const cx = chunkOf(px), cz = chunkOf(pz)
    // Preload one chunk ahead in the direction of travel.
    const sp = Math.hypot(vx, vz)
    const ax = sp > 1 ? Math.round(vx / sp) : 0, az = sp > 1 ? Math.round(vz / sp) : 0
    const sig = `${cx},${cz},${ax},${az},${this.detailRadius}`
    if (sig !== this.centre) {
      this.centre = sig
      const r = this.detailRadius, pr = CONFIG.streaming.physicsRadius, ahead = CONFIG.streaming.preloadAhead
      const want = new Map()
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) want.set(keyOf(cx + dx, cz + dz), Math.max(Math.abs(dx), Math.abs(dz)))
      for (let k = 1; k <= ahead; k++) {
        if (ax || az) for (let s = -r; s <= r; s++) {
          const ex = cx + ax * (r + k) + (az ? s : 0), ez = cz + az * (r + k) + (ax ? s : 0)
          if (!want.has(keyOf(ex, ez))) want.set(keyOf(ex, ez), r + k)
        }
      }
      this.detailKeys = new Set([...want.keys()].filter((k) => { const [x, z] = k.split(',').map(Number); return x >= 0 && z >= 0 && x < GRID && z < GRID }))
      const phys = new Set()
      for (let dz = -pr; dz <= pr; dz++) for (let dx = -pr; dx <= pr; dx++) {
        const x = cx + dx, z = cz + dz
        if (x >= 0 && z >= 0 && x < GRID && z < GRID) phys.add(keyOf(x, z))
      }
      if (ax || az) { const x = cx + ax * (pr + 1), z = cz + az * (pr + 1); if (x >= 0 && z >= 0 && x < GRID && z < GRID) phys.add(keyOf(x, z)) }
      this.physicsKeys = phys
      this.physicsVersion++
      // Queue missing chunks, nearest first.
      this.queue = [...this.detailKeys].filter((k) => !this.cache.get(k)?.terrain || !this.cache.get(k)?.placements)
        .sort((a, b) => want.get(a) - want.get(b))
      this.version++
    }
  }

  /** Build queued chunks within the per-frame budget. Returns true if anything changed. */
  tick(budget = CONFIG.streaming.buildsPerFrame) {
    let built = 0
    while (this.queue.length && built < budget) {
      const key = this.queue.shift()
      this.ensure(key)
      built++
    }
    if (built) { this.version++; this.evict() }
    for (const k of this.detailKeys) { const c = this.cache.get(k); if (c) c.lastUsed = this.frame }
    return built > 0
  }

  ensure(key) {
    const [cx, cz] = key.split(',').map(Number)
    let c = this.cache.get(key)
    if (!c) { c = { key, cx, cz, terrain: null, placements: null, lastUsed: this.frame }; this.cache.set(key, c) }
    const t0 = performance.now()
    if (!c.terrain) c.terrain = buildChunkTerrain(cx, cz)
    if (!c.placements) c.placements = generateChunkPlacements(cx, cz, this.densityScale)
    runtime.stats.chunkBuildMs = performance.now() - t0
    c.lastUsed = this.frame
    return c
  }

  isReady(key) { const c = this.cache.get(key); return !!(c && c.terrain && c.placements) }

  readyDetailChunks() { return [...this.detailKeys].filter((k) => this.isReady(k)).map((k) => this.cache.get(k)) }

  readyPhysicsChunks() { return [...this.physicsKeys].filter((k) => this.isReady(k)).map((k) => this.cache.get(k)) }

  /** Physics chunks are needed immediately (player safety): build synchronously if missing. */
  forcePhysicsReady() { for (const k of this.physicsKeys) if (!this.isReady(k)) this.ensure(k) }

  evict() {
    const max = CONFIG.streaming.cacheSize
    if (this.cache.size <= max) return
    const victims = [...this.cache.values()].filter((c) => !this.detailKeys.has(c.key) && !this.physicsKeys.has(c.key)).sort((a, b) => a.lastUsed - b.lastUsed)
    while (this.cache.size > max && victims.length) {
      const v = victims.shift()
      v.terrain?.geometry.dispose()
      this.cache.delete(v.key)
    }
  }
}

export const chunkManager = new ChunkManager()
