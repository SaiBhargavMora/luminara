// Sun/moon key light (with a shadow frustum that follows the player), hemisphere
// fill and a faint ambient. All values come from the celestial clock.
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { celestialState as S } from '../celestial/celestialUniforms.js'
import { runtime } from '../core/runtime.js'
import { useWorldStore } from '../store/worldStore.js'
import { daylight } from '../core/gameTime.js'
import * as THREE from 'three'

const _overcast = new THREE.Color('#aab3bd'), _flash = new THREE.Color('#dfe6ff')
const _warm = new THREE.Color('#f3e2c8'), _cool = new THREE.Color('#5a6690'), _floor = new THREE.Color('#5a4636')

export default function Lighting() {
  const sun = useRef(), hemi = useRef(), amb = useRef()
  const q = useWorldStore((s) => s.qualitySettings())
  useEffect(() => {
    const l = sun.current
    l.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize)
    l.shadow.map?.dispose(); l.shadow.map = null
    const c = l.shadow.camera
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 220
    c.updateProjectionMatrix()
    l.shadow.bias = -0.0006
    l.shadow.normalBias = 0.04
  }, [q.shadowMapSize])
  useFrame(() => {
    const p = runtime.player.position
    const l = sun.current
    // Snap the shadow camera to texel-sized steps to avoid shimmering.
    const step = 90 / q.shadowMapSize
    const tx = Math.round(p.x / step) * step, tz = Math.round(p.z / step) * step
    l.target.position.set(tx, p.y, tz)
    l.position.set(tx + S.lightDir.x * 120, p.y + Math.max(S.lightDir.y, 0.15) * 120, tz + S.lightDir.z * 120)
    l.target.updateMatrixWorld()
    if (runtime.interior) {
      // indoors: the sun only reaches in through the windows, so lamps and the
      // hearth do the work; a soft fill follows the daylight outside
      const d = daylight(runtime.clockTime)
      l.intensity = 0
      hemi.current.color.copy(_cool).lerp(_warm, d)
      hemi.current.groundColor.copy(_floor)
      hemi.current.intensity = 0.14 + d * 0.32
      amb.current.color.copy(hemi.current.color)
      amb.current.intensity = 0.04 + d * 0.06
      return
    }
    // clouds dim and soften the sun; overcast light is flatter and greyer
    const w = runtime.weather
    const flash = w.flash ?? 0
    l.color.copy(S.lightColor).lerp(_overcast, w.cloud * 0.45)
    l.intensity = S.lightIntensity * (1 - w.cloud * 0.72) * (1 - w.fog * 0.3)
    hemi.current.color.copy(S.hemiSky).lerp(_overcast, w.cloud * 0.5).lerp(_flash, Math.min(1, flash * 0.8))
    hemi.current.groundColor.copy(S.hemiGround)
    hemi.current.intensity = S.hemiIntensity * 1.1 * (1 - w.cloud * 0.18) + flash * 2.2
    amb.current.color.copy(hemi.current.color)
    amb.current.intensity = 0.12 + w.cloud * 0.05
  })
  return (
    <>
      <directionalLight ref={sun} castShadow={q.shadows} />
      <hemisphereLight ref={hemi} />
      <ambientLight ref={amb} />
    </>
  )
}
