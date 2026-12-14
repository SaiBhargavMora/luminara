// Advances the celestial clock once per frame and pushes the result into the
// shared uniforms, scene fog and renderer exposure.
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import * as THREE from 'three'
import { CONFIG } from '../core/GameConfig.js'
import { runtime } from '../core/runtime.js'
import { sampleCelestial } from './CelestialClock.js'
import { celestialUniforms } from './celestialUniforms.js'
import { celestialEvents } from '../systems/EventSystem.js'
import { useWorldStore } from '../store/worldStore.js'


export default function CelestialDriver() {
  const { scene, gl } = useThree()
  useEffect(() => {
    scene.fog = new THREE.FogExp2('#888', 0.005)
    return () => { scene.fog = null }
  }, [scene])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    const speed = useWorldStore.getState().settings.timeSpeed
    runtime.elapsed += dt
    runtime.clockTime += (dt * speed) / CONFIG.clock.dayLengthSeconds
    celestialUniforms.uTime.value = runtime.elapsed
    const s = sampleCelestial(runtime.clockTime)
    celestialEvents.update(dt)
    if (scene.fog) { scene.fog.color.copy(s.fogColor); scene.fog.density = runtime.interior ? 0 : s.fogDensity }
    gl.toneMappingExposure = s.exposure
    const st = useWorldStore.getState()
    if (st.celestialPhase !== s.phaseName) st.setCelestialPhase(s.phaseName)
  }, -2)
  return null
}
