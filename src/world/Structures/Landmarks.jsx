// Hand-placed, persistent landmarks. These are NOT streamed: they are few, cheap
// (merged geometry) and must never reset when the player leaves and returns.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { createLuminaraMaterial } from '../../environment/materials.js'
import { createStaticColliders, removeBody } from '../../physics/CollisionSystem.js'
import Motes from './Motes.jsx'
import Doors from './Doors.jsx'
import { setObstacles, getGraph } from '../../npc/navgraph.js'
import { Smoke, LightPool } from './Effects.jsx'
import { buildVillage } from './village.js'
import { buildSites } from './sites.js'
import { merge } from '../../core/geometryUtils.js'
import { LAKE, HEART_TREE } from '../Regions/regions.js'
import { getHeight } from '../Terrain/heightfield.js'
import { buildWindmills, windmillBladesGeometry, buildBridges, buildHeartTree, buildRuins, buildObservatory, buildLanterns } from './buildings.js'

function useLandmarkData() {
  return useMemo(() => {
    const v = buildVillage()
    const sites = buildSites()
    const village = { geometry: merge(v.parts), colliders: v.colliders, doors: v.doors }
    const siteGeo = { geometry: merge(sites.parts), colliders: sites.colliders }
    const windmills = buildWindmills()
    const bridges = buildBridges()
    const heart = buildHeartTree()
    const ruins = buildRuins()
    const observatory = buildObservatory()
    const lanterns = buildLanterns()
    const colliders = [...village.colliders, ...siteGeo.colliders, ...windmills.colliders, ...bridges.colliders, ...heart.colliders, ...ruins.colliders, ...observatory.colliders, ...lanterns.colliders]
    const smoke = [...v.emitters.smoke, ...sites.emitters.smoke]
    const lights = [
      ...v.emitters.lights, ...sites.emitters.lights,
      ...[...v.emitters.fires, ...sites.emitters.fires].map((pos) => ({ pos, color: '#ff9a4a', intensity: 14, distance: 12, flicker: true })),
      { pos: heart.light, color: '#8ff0d4', intensity: 60, distance: 40 },
      { pos: ruins.light, color: '#b9a6ff', intensity: 30, distance: 26 },
    ]
    return { village, sites: siteGeo, windmills, bridges, heart, ruins, observatory, lanterns, colliders, smoke, lights }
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

export default function Landmarks({ physics = true }) {
  const d = useLandmarkData()
  const material = useMemo(() => createLuminaraMaterial({ wind: true, roughness: 0.85, surface: true }), [])
  const blades = useMemo(() => windmillBladesGeometry(), [])
  const { world, rapier } = useRapier()
  useEffect(() => { setObstacles([...d.village.colliders, ...d.sites.colliders, ...d.lanterns.colliders]); getGraph() }, [d])
  useEffect(() => {
    if (!physics) return
    const body = createStaticColliders(world, rapier, d.colliders)
    return () => removeBody(world, body)
  }, [world, rapier, d, physics])

  return (
    <group>
      <mesh geometry={d.village.geometry} material={material} castShadow receiveShadow />
      <Doors doors={d.village.doors} material={material} />
      <mesh geometry={d.sites.geometry} material={material} castShadow receiveShadow />
      <Smoke emitters={d.smoke} />
      <LightPool emitters={d.lights} />
      <mesh geometry={d.windmills.geometry} material={material} castShadow receiveShadow />
      {d.bridges.geometry && <mesh geometry={d.bridges.geometry} material={material} castShadow receiveShadow />}
      <mesh geometry={d.heart.geometry} material={material} castShadow receiveShadow />
      <mesh geometry={d.ruins.geometry} material={material} castShadow receiveShadow />
      <mesh geometry={d.observatory.geometry} material={material} castShadow receiveShadow />
      <Blades hubs={d.windmills.hubs} geometry={blades} material={material} />
      <Lanterns data={d.lanterns} material={material} />
      <Motes center={[HEART_TREE.x, getHeight(HEART_TREE.x, HEART_TREE.z) + 1, HEART_TREE.z]} radius={9} height={16} count={160} color="#bff7e8" seed={3} />
      <Motes center={[LAKE.x, 0.6, LAKE.z]} radius={LAKE.radius * 0.85} height={6} count={140} color="#cdb8ff" size={9} seed={9} minGlow={0.05} />
    </group>
  )
}
