import { useMemo } from 'react'
import { createTerrainMaterial } from '../../environment/materials.js'
import { worldData } from '../../core/WorldManager.js'

// Low-resolution terrain for the whole world + mountain ring. Fragments inside
// chunks that currently have detailed terrain are discarded via the near-mask.
export default function FarTerrain() {
  const material = useMemo(() => createTerrainMaterial({ far: true }), [])
  return <mesh geometry={worldData.far.geometry} material={material} receiveShadow frustumCulled={false} />
}
