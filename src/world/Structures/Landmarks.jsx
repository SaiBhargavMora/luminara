// Hand-placed, persistent landmarks. These are NOT streamed: they are few, cheap
// (merged geometry) and must never reset when the player leaves and returns.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { celestialUniforms } from '../../celestial/celestialUniforms.js'
import { createStaticColliders, removeBody } from '../../physics/CollisionSystem.js'
import Motes from './Motes.jsx'
import { LAKE, HEART_TREE } from '../Regions/regions.js'
import { getHeight } from '../Terrain/heightfield.js'
import { buildVillage, buildWindmills, windmillBladesGeometry, buildBridges, buildHeartTree, buildRuins, buildObservatory, buildLanterns } from './buildings.js'

function useLandmarkData() {
  return useMemo(() => {
    const village = buildVillage()
    const windmills = buildWindmills()
    const bridges = buildBridges()
    const heart = buildHeartTree()
    const ruins = buildRuins()
    const observatory = buildObservatory()
    const lanterns = buildLanterns()
    const colliders = [...village.colliders, ...windmills.colliders, ...bridges.colliders, ...heart.colliders, ...ruins.colliders, ...observatory.colliders, ...lanterns.colliders]
    return { village, windmills, bridges, heart, ruins, observatory, lanterns, colliders }
  }, [])
}

function Blades({ hubs, geometry, material }) {
  const refs = useRef([])
  useFrame((_, dt) => { hubs.forEach((h, i) => { if (refs.current[i]) refs.current[i].rotation.z += dt * h.speed }) })
  return hubs.map((h, i) => (
    <group key={i} position={[h.x, h.y, h.z]} rotation={[0, h.rot, 0]}>
      <mesh ref={(r) => (refs.current[i] = r)} geometry={geometry} material={material} castShadow />
    </group>
  ))
}

function Lanterns({ data, material }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    data.positions.forEach(([x, y, z], i) => ref.current.setMatrixAt(i, m.makeRotationY(i * 1.3).setPosition(x, y, z)))
    ref.current.instanceMatrix.needsUpdate = true
  }, [data])
  return <instancedMesh ref={ref} args={[data.geometry, material, data.positions.length]} castShadow frustumCulled={false} />
}

// Local lights that brighten as night falls (kept to a handful for performance).
function NightLight({ position, color, intensity, distance }) {
  const ref = useRef()
  useFrame(() => { if (ref.current) ref.current.intensity = intensity * (0.15 + celestialUniforms.uGlow.value) })
  return <pointLight ref={ref} position={position} color={color} distance={distance} decay={1.6} />
}

export default function Landmarks({ physics = true }) {
  const d = useLandmarkData()
  const material = useMemo(() => createLuminaraMaterial({ wind: true, roughness: 0.85 }), [])
  const blades = useMemo(() => windmillBladesGeometry(), [])
  const { world, rapier } = useRapier()
  useEffect(() => {
    if (!physics) return
    const body = createStaticColliders(world, rapier, d.colliders)
    return () => removeBody(world, body)
  }, [world, rapier, d, physics])

  return (
    <group>
      <mesh geometry={d.village.geometry} material={material} castShadow receiveShadow />
      <mesh geometry={d.windmills.geometry} material={material} castShadow receiveShadow />
      {d.bridges.geometry && <mesh geometry={d.bridges.geometry} material={material} castShadow receiveShadow />}
      <mesh geometry={d.heart.geometry} material={material} castShadow receiveShadow />
      <mesh geometry={d.ruins.geometry} material={material} castShadow receiveShadow />
      <mesh geometry={d.observatory.geometry} material={material} castShadow receiveShadow />
      <Blades hubs={d.windmills.hubs} geometry={blades} material={material} />
      <Lanterns data={d.lanterns} material={material} />
      <Motes center={[HEART_TREE.x, getHeight(HEART_TREE.x, HEART_TREE.z) + 1, HEART_TREE.z]} radius={9} height={16} count={160} color="#bff7e8" seed={3} />
      <Motes center={[LAKE.x, 0.6, LAKE.z]} radius={LAKE.radius * 0.85} height={6} count={140} color="#cdb8ff" size={9} seed={9} minGlow={0.05} />
      <NightLight position={d.heart.light} color="#8ff0d4" intensity={60} distance={40} />
      <NightLight position={d.village.fountainLight} color="#ffd59a" intensity={30} distance={30} />
      <NightLight position={d.ruins.light} color="#b9a6ff" intensity={30} distance={26} />
    </group>
  )
}
