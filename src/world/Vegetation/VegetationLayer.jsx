// Near vegetation: ONE InstancedMesh per species, refilled from the active
// chunks whenever the streamed set changes (not every frame).
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SPECIES } from './geometries.js'
import { SPECIES_ORDER, STRIDE } from './placement.js'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { useWorldStore } from '../../store/worldStore.js'
import { runtime } from '../../core/runtime.js'
import { CONFIG } from '../../core/GameConfig.js'

const MAX = { oak: 3000, pine: 3000, maple: 1500, birch: 1500, willow: 600, blossom: 1200, sapling: 3000, bush: 6000, rock: 2500, log: 600, stump: 800, bigshroom: 400, fern: 16000, mushroom: 3000, grass: 22000, clover: 6000, litter: 9000, flower: 20000, reed: 4000, lily: 1500 }
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0)

function Species({ name, chunks, shadows }) {
  const ref = useRef()
  const spec = SPECIES[name]
  const geometry = useMemo(() => spec.build(), [spec])
  const material = useMemo(() => createLuminaraMaterial({ doubleSide: !!spec.doubleSide, keepNormal: !!spec.upNormals }), [spec])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])

  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    let n = 0
    const max = MAX[name]
    // nearest chunks first, so capped ground cover always fills around the player
    const p = runtime.player.position, CS = CONFIG.world.chunkSize, H = CONFIG.world.half
    const sorted = [...chunks].sort((a, b) => Math.hypot((a.cx + 0.5) * CS - H - p.x, (a.cz + 0.5) * CS - H - p.z) - Math.hypot((b.cx + 0.5) * CS - H - p.x, (b.cz + 0.5) * CS - H - p.z))
    for (const c of sorted) {
      const arr = c.placements.species[name]
      for (let i = 0; i < arr.length && n < max; i += STRIDE) {
        pos.set(arr[i], arr[i + 1], arr[i + 2])
        q.setFromAxisAngle(up, arr[i + 3])
        const s = arr[i + 4]
        scl.set(s, s, s)
        m4.compose(pos, q, scl)
        mesh.setMatrixAt(n, m4)
        mesh.setColorAt(n, col.setRGB(arr[i + 5], arr[i + 6], arr[i + 7]))
        n++
      }
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [chunks, name])

  return (
    <instancedMesh ref={ref} args={[geometry, material, MAX[name]]} castShadow={shadows && !!spec.castShadow} receiveShadow frustumCulled={false}>
    </instancedMesh>
  )
}

export default function VegetationLayer({ chunks }) {
  const shadows = useWorldStore((s) => s.qualitySettings().shadows)
  return SPECIES_ORDER.map((name) => <Species key={name} name={name} chunks={chunks} shadows={shadows} />)
}
