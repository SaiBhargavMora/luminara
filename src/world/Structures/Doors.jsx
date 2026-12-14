// Street doors of every enterable building: real hinged leaves that swing open
// when the player (or a villager) goes in or out, plus the "Enter" interaction.
// All leaves share one instanced mesh, so 15 doors cost one draw call.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { doorLeafParts } from './kit.js'
import { merge } from '../../core/geometryUtils.js'
import { stepDoor } from './doorState.js'
import { addInteractable } from '../../systems/Interaction.js'
import { enterInterior } from '../../systems/Travel.js'
import { interiorById, exteriorDoors } from '../Interiors/registry.js'

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1)

export default function Doors({ doors, material }) {
  const ref = useRef()
  const leaves = useMemo(() => doors.filter((d) => !d.noLeaf && interiorById[d.id]), [doors])
  const geometry = useMemo(() => merge(doorLeafParts(0.95, 1.75)), [])

  useEffect(() => {
    const offs = []
    for (const d of doors) {
      const r = interiorById[d.id]
      if (!r) continue
      exteriorDoors.set(d.id, d)
      const [x, y, z] = d.front
      offs.push(addInteractable({
        id: `door:${d.id}`, space: 'world', x, y: y + 1, z, radius: 2.0,
        prompt: () => ({ verb: 'Enter', label: r.name }),
        use: () => enterInterior(d.id),
      }))
    }
    return () => offs.forEach((f) => f())
  }, [doors])

  const apply = (dt) => {
    const im = ref.current
    if (!im) return
    leaves.forEach((d, i) => {
      const a = stepDoor(d.id, dt)
      // positive angle swings the leaf into the house
      _q.setFromEuler(_e.set(0, d.rot + a * 1.75, 0))
      im.setMatrixAt(i, _m.compose(_p.set(d.hinge[0], d.hinge[1], d.hinge[2]), _q, _s))
    })
    im.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => apply(0), [leaves])
  useFrame((_, dt) => apply(Math.min(dt, 0.1)))

  return <instancedMesh ref={ref} args={[geometry, material, leaves.length]} castShadow receiveShadow frustumCulled={false} />
}
