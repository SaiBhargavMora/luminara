// Mounts the audio ecosystem inside the R3F canvas: keeps the listener on the camera,
// feeds the music, ambience and effects directors each frame, and wires world events
// (discoveries, celestial events, shooting stars) and menu buttons to sounds.
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { audio } from './AudioEngine.js'
import { MusicDirector } from './MusicDirector.js'
import { AmbienceDirector } from './AmbienceDirector.js'
import { SfxDirector } from './SfxDirector.js'
import { loadManifest } from './samples.js'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'
import { celestialEvents } from '../systems/EventSystem.js'
import { celestialUniforms } from '../celestial/celestialUniforms.js'

export const directors = { music: new MusicDirector(), ambience: new AmbienceDirector(), sfx: new SfxDirector() }

/** Starts audio on the first user gesture and keeps volumes in sync with settings. */
export function useAudioBootstrap() {
  useEffect(() => {
    let manifestReady = loadManifest()
    const start = () => { manifestReady.then(() => audio.init()) }
    const gestures = ['pointerdown', 'keydown', 'touchstart']
    gestures.forEach((g) => window.addEventListener(g, start, { capture: true }))
    const sync = (s) => audio.setVolumes(s.settings.audio ?? {})
    sync(useWorldStore.getState())
    const unsub = useWorldStore.subscribe((s, prev) => {
      if (s.settings.audio !== prev.settings.audio) sync(s)
      if (s.phase !== prev.phase || s.overlay !== prev.overlay) audio.setPaused(s.phase === 'paused' || (s.phase === 'playing' && !!s.overlay))
    })
    // Mute toggle
    const key = (e) => {
      if (e.code !== 'KeyM' || e.target?.tagName === 'INPUT') return
      const st = useWorldStore.getState()
      const a = { ...(st.settings.audio ?? {}) }
      a.muted = !a.muted
      st.setSetting('audio', a)
      st.pushToast({ kind: 'place', title: a.muted ? 'Sound muted' : 'Sound on', body: 'Press M to toggle', duration: 1800 })
    }
    window.addEventListener('keydown', key)
    // Menu sounds: soft hover ticks and harp plucks on any menu or panel button.
    let lastHover = null
    const over = (e) => {
      const b = e.target.closest?.('.menu button, .panel button, .seg button')
      if (b && b !== lastHover) { lastHover = b; directors.sfx.ui('hover') }
      if (!b) lastHover = null
    }
    const click = (e) => { if (e.target.closest?.('.menu button, .panel button')) directors.sfx.ui('click') }
    window.addEventListener('mouseover', over)
    window.addEventListener('click', click)
    return () => {
      gestures.forEach((g) => window.removeEventListener(g, start, { capture: true }))
      unsub(); window.removeEventListener('keydown', key)
      window.removeEventListener('mouseover', over); window.removeEventListener('click', click)
    }
  }, [])
}

export default function AudioSystem() {
  const camera = useThree((s) => s.camera)
  const tmp = useMemo(() => ({ fwd: new THREE.Vector3(), up: new THREE.Vector3() }), [])

  useEffect(() => {
    let lastStar = 0
    const offs = [
      celestialEvents.on('regionEntered', ({ isNew }) => (isNew ? directors.sfx.discovery('region') : directors.sfx.revisit())),
      celestialEvents.on('placeFound', () => directors.sfx.discovery('place')),
      celestialEvents.on('celestialEvent', (ev) => directors.sfx.celestial(ev.id)),
      celestialEvents.on('shootingStar', () => { const t = performance.now(); if (t - lastStar > 2500) { lastStar = t; directors.sfx.shootingStar() } }),
    ]
    if (window.__luminara) window.__luminara.audio = { engine: audio, directors, state: audioState }
    return () => offs.forEach((o) => o())
  }, [])

  useFrame((_, delta) => {
    if (!audio.ready) return
    const dt = Math.min(delta, 0.1)
    const st = useWorldStore.getState()
    camera.getWorldDirection(tmp.fwd)
    tmp.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    audio.setListener(camera.position, tmp.fwd, tmp.up)
    // 0 in daylight, 1 deep in the celestial night
    const night = THREE.MathUtils.smoothstep(celestialUniforms.uNight.value, 0.15, 0.85)
    const playing = st.phase === 'playing' || st.phase === 'paused'
    const p = runtime.player
    directors.music.update(dt, { phase: st.phase, region: st.currentRegion, night })
    directors.ambience.update(dt, { pos: playing && p.ready ? p.position : camera.position, night, playing: playing && p.ready, event: celestialEvents.active?.id })
    directors.sfx.update(dt, p, st.phase === 'playing' && p.ready)
  })
  return null
}

export function audioState() {
  return {
    context: audio.ctx?.state ?? 'not started',
    music: directors.music.state(),
    ambience: directors.ambience.state(),
    surface: directors.sfx.surface,
    steps: directors.sfx.stepCount,
    volumes: audio.volumes,
  }
}
