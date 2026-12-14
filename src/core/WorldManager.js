// Prepares the persistent, world-wide data before the player enters:
// distant terrain ring, distant forest LOD and the baked heightmap for water.
// Runs incrementally so the loading screen shows real progress.
import * as THREE from 'three'
import { CONFIG } from './GameConfig.js'
import { buildFarTerrain } from '../world/Terrain/TerrainBuilder.js'
import { generateChunkPlacements, TREES, STRIDE } from '../world/Vegetation/placement.js'
import { chunkManager, chunkOf } from '../world/Streaming/ChunkManager.js'

export const worldData = { ready: false, far: null, farTrees: null, heightTexture: null }

const nextFrame = () => new Promise((r) => setTimeout(r, 0))

export async function prepareWorld(onProgress, spawn) {
  if (worldData.ready) { onProgress(1, 'Ready'); return worldData }
  const t0 = performance.now()
  // 1. Distant terrain (0 - 45%)
  const gen = buildFarTerrain()
  let res
  while (true) {
    const step = gen.next()
    if (step.done) { res = step.value; break }
    onProgress(step.value * 0.45, 'Shaping the hills')
    await nextFrame()
  }
  worldData.far = res
  // Baked heightmap for water shading (shorelines, depth colour).
  const v = res.resolution
  const half = new Uint16Array(v * v)
  for (let i = 0; i < v * v; i++) half[i] = THREE.DataUtils.toHalfFloat(res.heightTex[i])
  const tex = new THREE.DataTexture(half, v, v, THREE.RedFormat, THREE.HalfFloatType)
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  worldData.heightTexture = tex

  // 2. Distant forests: tree placement over the playable area and the mountain ring (45 - 85%)
  const pad = 2
  const lo = -pad, hi = 10 + pad
  const acc = Object.fromEntries(TREES.map((t) => [t, []]))
  let done = 0
  const total = (hi - lo) * (hi - lo)
  for (let cz = lo; cz < hi; cz++) {
    for (let cx = lo; cx < hi; cx++) {
      const p = generateChunkPlacements(cx, cz, 1, true)
      for (const t of TREES) for (const val of p.species[t]) acc[t].push(val)
      done++
    }
    onProgress(0.45 + (done / total) * 0.4, 'Planting the forests')
    await nextFrame()
  }
  worldData.farTrees = Object.fromEntries(TREES.map((t) => [t, new Float32Array(acc[t])]))
  worldData.farTreeStride = STRIDE

  // 3. Detailed chunks around the spawn point (85 - 100%)
  chunkManager.update(spawn.x, spawn.z)
  const needed = chunkManager.queue.length
  let built = 0
  while (chunkManager.queue.length) {
    chunkManager.tick(1)
    built++
    onProgress(0.85 + (built / needed) * 0.15, 'Waking the valley')
    await nextFrame()
  }
  worldData.ready = true
  worldData.loadMs = performance.now() - t0
  onProgress(1, 'Ready')
  return worldData
}

export { chunkOf }
