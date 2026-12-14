import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { chunkManager, GRID } from './ChunkManager.js'
import { runtime } from '../../core/runtime.js'
import { nearMaskTexture } from '../../environment/materials.js'
import TerrainChunks from '../Terrain/TerrainChunks.jsx'
import VegetationLayer from '../Vegetation/VegetationLayer.jsx'
import PhysicsChunks from '../../physics/PhysicsChunks.jsx'
import { useWorldStore } from '../../store/worldStore.js'

export default function WorldStreamer({ physics = true }) {
  const [version, setVersion] = useState(chunkManager.version)
  const last = useRef(-1)
  const q = useWorldStore((s) => s.qualitySettings())
  useEffect(() => { chunkManager.configure({ detailRadius: q.detailRadius, densityScale: q.vegetationDensity }) }, [q])

  useFrame(() => {
    const p = runtime.player.position, v = runtime.player.velocity
    chunkManager.update(p.x, p.z, v.x, v.z)
    chunkManager.tick()
    if (chunkManager.version !== last.current) { last.current = chunkManager.version; setVersion(chunkManager.version) }
  })

  const chunks = useMemo(() => chunkManager.readyDetailChunks(), [version])

  useEffect(() => {
    const d = nearMaskTexture.image.data
    d.fill(0)
    for (const c of chunks) d[(c.cz * GRID + c.cx) * 4] = 255
    nearMaskTexture.needsUpdate = true
    runtime.stats.chunksLoaded = chunks.length
  }, [chunks])

  return (
    <>
      <TerrainChunks chunks={chunks} />
      <VegetationLayer chunks={chunks} />
      {physics && <PhysicsChunks version={version} />}
    </>
  )
}
