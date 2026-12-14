import { useMemo } from 'react'
import * as THREE from 'three'
import { createTerrainMaterial } from '../../environment/materials.js'

export default function TerrainChunks({ chunks }) {
  const material = useMemo(() => {
    const m = createTerrainMaterial({ far: false })
    m.side = THREE.DoubleSide // skirts
    return m
  }, [])
  return chunks.map((c) => <mesh key={c.key} geometry={c.terrain.geometry} material={material} receiveShadow />)
}
