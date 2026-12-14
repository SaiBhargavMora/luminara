// Distant forest LOD: every tree in the world as a very low-poly instance, hidden
// on the GPU wherever the detailed chunk is currently rendered (near-mask).
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { SPECIES } from './geometries.js'
import { TREES } from './placement.js'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { worldData } from '../../core/WorldManager.js'

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0)

function FarSpecies({ name }) {
  const ref = useRef()
  const data = worldData.farTrees[name]
  const stride = worldData.farTreeStride
  const count = data.length / stride
  const geometry = useMemo(() => SPECIES[name].far(), [name])
  const material = useMemo(() => createLuminaraMaterial({ farMask: true, wind: false }), [])
  useLayoutEffect(() => {
    const mesh = ref.current
    for (let i = 0, n = 0; n < count; i += stride, n++) {
      pos.set(data[i], data[i + 1], data[i + 2]); q.setFromAxisAngle(up, data[i + 3]); scl.setScalar(data[i + 4])
      mesh.setMatrixAt(n, m4.compose(pos, q, scl))
      mesh.setColorAt(n, col.setRGB(data[i + 5], data[i + 6], data[i + 7]))
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
  }, [data, count, stride])
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

export default function FarTrees() {
  return TREES.map((t) => <FarSpecies key={t} name={t} />)
}
