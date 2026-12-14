import { useEffect, useRef } from 'react'
import { useRapier } from '@react-three/rapier'
import { chunkManager } from '../world/Streaming/ChunkManager.js'
import { createChunkHeightfield, createStaticColliders, removeBody } from './CollisionSystem.js'
import { runtime } from '../core/runtime.js'

// Keeps Rapier colliders (heightfield + trees + rocks) in sync with the physics chunk set.
export default function PhysicsChunks({ version }) {
  const { world, rapier } = useRapier()
  const bodies = useRef(new Map())
  useEffect(() => {
    chunkManager.forcePhysicsReady()
    const want = new Map(chunkManager.readyPhysicsChunks().map((c) => [c.key, c]))
    for (const [key, b] of bodies.current) {
      if (!want.has(key)) { removeBody(world, b.ground); removeBody(world, b.props); bodies.current.delete(key) }
    }
    for (const [key, c] of want) {
      if (bodies.current.has(key)) continue
      bodies.current.set(key, { ground: createChunkHeightfield(world, rapier, c), props: createStaticColliders(world, rapier, c.placements.colliders) })
    }
    runtime.stats.physicsChunks = bodies.current.size
  }, [version, world, rapier])
  useEffect(() => () => {
    for (const b of bodies.current.values()) { removeBody(world, b.ground); removeBody(world, b.props) }
    bodies.current.clear()
  }, [world])
  return null
}
