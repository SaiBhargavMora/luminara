import { useCallback, useEffect, useState } from 'react'
import Game, { saveNow } from './Game.jsx'
import { CONFIG } from '../core/GameConfig.js'
import { runtime } from '../core/runtime.js'
import { prepareWorld } from '../core/WorldManager.js'
import { useWorldStore } from '../store/worldStore.js'
import { SaveSystem } from '../systems/SaveSystem.js'
import { attachInput } from '../systems/InputSystem.js'
import { celestialEvents } from '../systems/EventSystem.js'
import { chunkManager } from '../world/Streaming/ChunkManager.js'
import { HEART_TREE } from '../world/Regions/regions.js'
import * as Travel from '../systems/Travel.js'
import { listInteractables } from '../systems/Interaction.js'
import { villagers } from '../npc/VillagerSystem.js'
import { getGraph } from '../npc/navgraph.js'
import { hourOf } from '../core/gameTime.js'
import { fauna } from '../world/Wildlife/fauna.js'
import * as WeatherSystem from '../systems/WeatherSystem.js'
import { INTERIORS } from '../world/Interiors/registry.js'
import LoadingScreen from '../ui/LoadingScreen.jsx'
import MainMenu from '../ui/MainMenu.jsx'
import HUD from '../ui/HUD.jsx'
import PauseMenu from '../ui/PauseMenu.jsx'
import Settings from '../ui/Settings.jsx'
import About from '../ui/About.jsx'
import Chronicle from '../ui/Chronicle.jsx'
import { loadWorld, saveWorld, listeners as simListeners, getWorld } from '../sim/live.js'

const params = new URLSearchParams(location.search)
const debug = import.meta.env.DEV || params.has('debug')

function freshSpawn() {
  const s = CONFIG.player.spawn
  return { x: s.x, z: s.z, facing: s.yaw + Math.PI, yaw: s.yaw }
}

export default function App() {
  const phase = useWorldStore((s) => s.phase)
  const overlay = useWorldStore((s) => s.overlay)
  const [worldReady, setWorldReady] = useState(false)
  const [spawn, setSpawn] = useState(freshSpawn)
  const [error, setError] = useState(null)

  useEffect(() => {
    const st = useWorldStore.getState()
    if (params.has('t')) runtime.clockTime = parseFloat(params.get('t'))
    if (params.has('speed')) st.setSetting('timeSpeed', parseFloat(params.get('speed')))
    if (params.has('quality')) st.setQuality(params.get('quality'))
    const focus = { x: HEART_TREE.x + 8, z: HEART_TREE.z + 14 }
    prepareWorld((p, label) => st.setLoad(p, label), focus)
      .then(() => {
        setWorldReady(true)
        if (params.has('autostart')) {
          const sp = freshSpawn()
          if (params.has('pos')) { const [x, z] = params.get('pos').split(',').map(Number); sp.x = x; sp.z = z }
          if (params.has('yaw')) { sp.yaw = parseFloat(params.get('yaw')); sp.facing = sp.yaw + Math.PI }
          begin(sp)
        } else st.setPhase('menu')
      })
      .catch((e) => { console.error(e); setError(e) })
<<<<<<< HEAD
    loadWorld()
    window.__luminaraSim = { get world() { return getWorld() } }
    if (debug) window.__luminara = { runtime, store: useWorldStore, chunkManager, celestialEvents, CONFIG, travel: Travel, interiors: INTERIORS, listInteractables, villagers, navGraph: getGraph, hourOf }
=======
    if (debug) window.__luminara = { runtime, store: useWorldStore, chunkManager, celestialEvents, CONFIG, travel: Travel, interiors: INTERIORS, listInteractables, villagers, navGraph: getGraph, hourOf, fauna, weather: WeatherSystem }
>>>>>>> 685c3f706902403b71ef1260b9005d70f9b09a6c
  }, [])

  const begin = useCallback((sp) => {
    runtime.camera.yaw = sp.yaw
    runtime.camera.pitch = 0.1
    runtime.player.position.set(sp.x, 0, sp.z)
    chunkManager.update(sp.x, sp.z)
    chunkManager.forcePhysicsReady()
    setSpawn({ ...sp })
    useWorldStore.getState().setPhase('playing')
    requestLock()
  }, [])

  const enter = () => {
    SaveSystem.clear()
    useWorldStore.setState({ discovered: [], currentRegion: null, hasSave: false })
    begin(freshSpawn())
  }
  const cont = () => {
    const save = SaveSystem.loadGame()
    if (!save?.player) return enter()
    if (save.time != null) runtime.clockTime = save.time
    useWorldStore.setState({ discovered: save.discovered, currentRegion: null })
    begin({ x: save.player.x, y: save.player.y, z: save.player.z, yaw: save.player.yaw, facing: save.player.facing ?? save.player.yaw + Math.PI })
  }
  const pause = useCallback(() => {
    saveNow()
    useWorldStore.setState({ phase: 'paused', hasSave: true })
    if (document.pointerLockElement) document.exitPointerLock()
  }, [])
  const resume = () => { useWorldStore.getState().setOverlay(null); useWorldStore.getState().setPhase('playing'); requestLock() }
  const toMenu = () => { saveNow(); useWorldStore.setState({ phase: 'menu', overlay: null, hasSave: true, currentRegion: null }) }

  useEffect(() => {
    if (!worldReady) return
    return attachInput(() => document.getElementById('luminara-canvas'), {
      onPause: pause,
      isPlaying: () => useWorldStore.getState().phase === 'playing',
      onToggleStats: () => { const s = useWorldStore.getState(); s.setSetting('showStats', !s.settings.showStats) },
    })
  }, [worldReady, pause])

  useEffect(() => {
    const off = celestialEvents.on('celestialEvent', (ev) => useWorldStore.getState().pushToast({ kind: 'celestial', title: ev.title, body: ev.body, duration: 7000 }))
    // Big moments in the living world surface as toasts.
    const onEvent = (e) => { if (e.weight >= 2 && useWorldStore.getState().phase === 'playing') useWorldStore.getState().pushToast({ kind: 'chronicle', title: e.title, body: e.text.length > 110 ? e.text.slice(0, e.text.lastIndexOf(' ', 106)) + '…' : e.text, duration: 6500 }) }
    simListeners.add(onEvent)
    const save = () => { saveWorld(); if (useWorldStore.getState().phase === 'playing') saveNow() }
    window.addEventListener('beforeunload', save)
    return () => { off(); simListeners.delete(onEvent); window.removeEventListener('beforeunload', save) }
  }, [])

  if (error) return <div className="fatal"><h1>Luminara could not open</h1><p>{String(error.message || error)}</p><p>Your browser needs WebGL 2 and WebAssembly.</p></div>

  return (
    <>
      {worldReady && <div className="canvas-wrap"><Game spawn={spawn} /></div>}
      {(phase === 'loading' || !worldReady) && <LoadingScreen />}
      {worldReady && phase === 'menu' && <MainMenu onEnter={enter} onContinue={cont} />}
      {worldReady && (phase === 'playing' || phase === 'paused') && <HUD />}
      {worldReady && phase === 'playing' && <Chronicle />}
      {phase === 'paused' && !overlay && <PauseMenu onResume={resume} onMenu={toMenu} />}
      {overlay === 'settings' && <Settings />}
      {overlay === 'about' && <About />}
      <Fade />
      <pre id="luminara-stats" className="stats" />
    </>
  )
}

function Fade() {
  const fade = useWorldStore((s) => s.fade)
  return <div className={`screen-fade${fade ? ' on' : ''}`} />
}

function requestLock() {
  const c = document.getElementById('luminara-canvas')
  try { const r = c?.requestPointerLock?.(); r?.catch?.(() => {}) } catch { /* not available (e.g. automation) */ }
}
