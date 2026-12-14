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
import Fauna from '../world/Wildlife/Fauna.jsx'
import Landmarks from '../world/Structures/Landmarks.jsx'
import SimVillage from '../world/Living/SimVillage.jsx'
import Player from '../player/Player.jsx'
import CameraController from '../player/CameraController.jsx'
import MenuCamera from '../player/MenuCamera.jsx'
import { updateDiscovery } from '../systems/DiscoverySystem.js'
import { SaveSystem } from '../systems/SaveSystem.js'
import StatsProbe from '../ui/StatsProbe.jsx'
import Interior from '../world/Interiors/Interior.jsx'
import Pickups from '../world/Interiors/Pickups.jsx'
import Villagers from '../npc/Villagers.jsx'
import { updateInteraction } from '../systems/Interaction.js'
import { updateWeather } from '../systems/WeatherSystem.js'
import Weather, { WeatherUniforms } from '../world/Weather/Weather.jsx'
import { interiorById } from '../world/Interiors/registry.js'
import { tickWorld } from '../sim/live.js'

// Everything that only exists outdoors. Hidden (not unmounted) while inside a
// building, so the GPU skips the valley entirely and coming back out is instant.
function Outdoors({ children }) {
  const ref = useRef()
  useFrame(() => { if (ref.current) ref.current.visible = !runtime.interior })
  return <group ref={ref}>{children}</group>
}

function GameplaySystems() {
  const saveTimer = useRef({ t: 0 }).current
  useFrame((_, dt) => {
    const st = useWorldStore.getState()
    if (st.phase !== 'playing' || !runtime.player.ready) return
    updateInteraction(dt)
    updateWeather(dt)
    tickWorld(runtime.clockTime) // the living world keeps time with the sky
    if (!runtime.interior) updateDiscovery(dt, runtime.player.position)
    saveTimer.t += dt
    if (saveTimer.t > 10) { saveTimer.t = 0; saveNow() }
  })
  return null
}

export function saveNow() {
  if (!runtime.player.ready) return
  let p = runtime.player.position
  // inside a building, save the doorstep instead (interiors are entered through doors)
  if (runtime.interior) { const r = interiorById[runtime.interior.id]; const b = r.building; p = { x: b.x + Math.sin(b.rot) * (b.d / 2 + 1.4), y: 0, z: b.z + Math.cos(b.rot) * (b.d / 2 + 1.4) } }
  SaveSystem.saveGame({ player: { x: p.x, y: p.y, z: p.z, yaw: runtime.camera.yaw, facing: runtime.player.facing }, discovered: useWorldStore.getState().discovered, time: runtime.clockTime, worldState: {} })
}

export default function Game({ spawn }) {
  const phase = useWorldStore((s) => s.phase)
  const quality = useWorldStore((s) => s.quality)
  const q = CONFIG.quality[quality]
  const inWorld = phase === 'playing' || phase === 'paused'
  const interior = useWorldStore((s) => s.interior)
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
        <Outdoors><CelestialSky /></Outdoors>
        <Lighting />
        <Physics timeStep="vary" gravity={[0, CONFIG.player.gravity, 0]}>
          <Outdoors>
            <WorldStreamer />
            <Landmarks />
            <SimVillage />
          </Outdoors>
          {interior && <Interior key={interior} id={interior} />}
          {inWorld && <Pickups />}
          {inWorld && <Villagers />}
          {inWorld && <Player spawn={spawn} />}
          {inWorld ? <CameraController /> : <MenuCamera />}
        </Physics>
        <Outdoors>
          <FarTerrain />
          <FarTrees />
          <Water />
          <WaterFeatures />
          <Wildlife />
          <Fauna />
          <Weather />
        </Outdoors>
        <WeatherUniforms />
        <GameplaySystems />
        <PostFX />
        <StatsProbe />
      </Suspense>
    </Canvas>
  )
}
