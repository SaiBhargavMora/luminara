// The 3D scene: rendering layer only. Gameplay systems are mounted as small,
// independent components that read/write shared runtime state.
import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import { CONFIG } from '../core/GameConfig.js'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'
import CelestialDriver from '../celestial/CelestialDriver.jsx'
import CelestialSky from '../celestial/CelestialSky.jsx'
import Lighting from '../environment/Lighting.jsx'
import PostFX from '../environment/PostFX.jsx'
import WorldStreamer from '../world/Streaming/WorldStreamer.jsx'
import FarTerrain from '../world/Terrain/FarTerrain.jsx'
import FarTrees from '../world/Vegetation/FarTrees.jsx'
import Water from '../world/Water/Water.jsx'
import WaterFeatures from '../world/Water/WaterFeatures.jsx'
import Wildlife from '../world/Wildlife/Wildlife.jsx'
import Landmarks from '../world/Structures/Landmarks.jsx'
import Player from '../player/Player.jsx'
import CameraController from '../player/CameraController.jsx'
import MenuCamera from '../player/MenuCamera.jsx'
import { updateDiscovery } from '../systems/DiscoverySystem.js'
import { SaveSystem } from '../systems/SaveSystem.js'
import StatsProbe from '../ui/StatsProbe.jsx'
import AudioSystem from '../audio/AudioSystem.jsx'

function GameplaySystems() {
  const saveTimer = useRef({ t: 0 }).current
  useFrame((_, dt) => {
    const st = useWorldStore.getState()
    if (st.phase !== 'playing' || !runtime.player.ready) return
    updateDiscovery(dt, runtime.player.position)
    saveTimer.t += dt
    if (saveTimer.t > 10) { saveTimer.t = 0; saveNow() }
  })
  return null
}

export function saveNow() {
  if (!runtime.player.ready) return
  const p = runtime.player.position
  SaveSystem.saveGame({ player: { x: p.x, y: p.y, z: p.z, yaw: runtime.camera.yaw, facing: runtime.player.facing }, discovered: useWorldStore.getState().discovered, time: runtime.clockTime, worldState: {} })
}

export default function Game({ spawn }) {
  const phase = useWorldStore((s) => s.phase)
  const quality = useWorldStore((s) => s.quality)
  const q = CONFIG.quality[quality]
  const inWorld = phase === 'playing' || phase === 'paused'
  return (
    <Canvas
      shadows={q.shadows ? 'soft' : false}
      dpr={Math.min(q.dpr, Math.max(1, window.devicePixelRatio || 1))}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, preserveDrawingBuffer: !!window.__LUMINARA_CAPTURE__ }}
      camera={{ fov: CONFIG.camera.fov, near: 0.1, far: 2200, position: [0, 30, 60] }}
      onCreated={({ gl }) => { gl.domElement.id = 'luminara-canvas'; gl.info.autoReset = false }}
    >
      <Suspense fallback={null}>
        <CelestialDriver />
        <CelestialSky />
        <Lighting />
        <Physics timeStep="vary" gravity={[0, CONFIG.player.gravity, 0]}>
          <WorldStreamer />
          <Landmarks />
          {inWorld && <Player spawn={spawn} />}
          {inWorld ? <CameraController /> : <MenuCamera />}
        </Physics>
        <FarTerrain />
        <FarTrees />
        <Water />
        <WaterFeatures />
        <Wildlife />
        <GameplaySystems />
        <PostFX />
        <StatsProbe />
        <AudioSystem />
      </Suspense>
    </Canvas>
  )
}
